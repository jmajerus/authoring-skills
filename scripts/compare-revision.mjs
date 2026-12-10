#!/usr/bin/env node
// Compares a revised draft with its original, for the revision-pass skill. A revision pass may
// change prose; this checks that it changed nothing else, and lists the small words that carry a
// claim's strength or logic wherever they were added or removed.
//
// Usage: node compare-revision.mjs <original.md> <revised.md>
//        node compare-revision.mjs --paragraphs <draft.md>    (the paragraph numbers, P1, P2…)
//
// Locked (must be identical, in order): front matter other than ai-disclosure and provenance;
// HTML comments, including <!-- quote <id> --> markers; code; headings and rules; IASP fence
// lines; block quotes; footnote definitions; paragraphs inside .epigraph or .disclosure blocks,
// and a paragraph after a quote marker that has no quotation marks to show where the quote is;
// inline spans with attributes; links and URLs; citations; footnote references; words inside
// quotation marks; numbers (not digits inside a word such as W3C). Quotation-mark style, dash style, emphasis markers, and line wrapping
// are not differences.
// .draft blocks (IASP stage notes) are set aside: the original's must all still be there, and
// any the revision added are counted.
// Watched (reported, never a failure on its own): per paragraph, negations, modals, hedges,
// evidence verbs, quantifiers, and connectives that were added or removed.
//
// Prints JSON. Exits 1 when a locked item, the front matter, the original's .draft blocks, or the
// number of paragraphs changed; 2 on a usage error.
import fs from "node:fs";
import path from "node:path";

const CATEGORIES = ["comments", "code", "headings", "fences", "block_quotes", "footnotes",
  "locked_paragraphs", "spans", "links", "citations", "footnote_refs", "quoted", "numbers"];

const WATCH = new Set([
  // negation
  "not", "no", "never", "none", "nothing", "nobody", "nowhere", "neither", "nor", "without",
  // modals
  "may", "might", "can", "could", "must", "should", "would", "will", "shall",
  // hedges and evidence
  "perhaps", "possibly", "probably", "likely", "unlikely", "arguably", "apparently", "seemingly",
  "seem", "seems", "seemed", "appear", "appears", "appeared", "suggest", "suggests", "suggested",
  "indicate", "indicates", "indicated", "show", "shows", "showed", "shown", "prove", "proves",
  "proved", "proven", "demonstrate", "demonstrates", "demonstrated", "establish", "establishes",
  "established", "confirm", "confirms", "confirmed",
  // quantity and frequency
  "all", "every", "each", "any", "some", "many", "most", "few", "several", "only", "always",
  "often", "sometimes", "usually", "generally", "typically", "rarely", "seldom", "mostly",
  "largely", "partly", "entirely", "completely", "fully", "solely", "merely", "almost", "nearly",
  "roughly", "approximately",
  // connectives
  "because", "since", "so", "therefore", "thus", "hence", "consequently", "accordingly", "but",
  "however", "although", "though", "yet", "despite", "whereas", "while", "if", "unless", "instead",
]);

const MARK = "\u0002"; // stands in for a <!-- quote <id> --> marker
const HIDE = "\u0001"; // stands in for any other comment
const FN_DEF = /^\[\^[^\]]+\]:/;
const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;

const norm = (s) => s.replace(/[\u0001\u0002]/g, " ").replace(/\s+/g, " ").trim();
const normQuote = (s) => norm(s.replace(/[“”"]/g, "").replace(/[‘’']/g, "'")
  .replace(/[‐‑‒–—―]/g, "-").replace(/[*_]/g, ""));
const cut = (s, n = 160) => (s == null ? null : s.length > n ? `${s.slice(0, n)}…` : s);

function usage(message) {
  if (message) console.error(message);
  console.error("Usage: node compare-revision.mjs <original.md> <revised.md>\n" +
    "       node compare-revision.mjs --paragraphs <draft.md>");
  process.exit(2);
}

function read(file) {
  if (!fs.existsSync(file)) usage(`No such file: ${file}`);
  return fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
}

function splitFrontMatter(src) {
  const m = /^---\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*\n/.exec(src);
  if (!m) return { fm: null, body: src };
  // Keep the body's line numbers matching the file's.
  return { fm: m[1], body: "\n".repeat(m[0].split("\n").length - 1) + src.slice(m[0].length) };
}

// Front matter with the ai-disclosure and provenance blocks set apart, since the disclosure step
// may change them.
function frontMatterParts(fm) {
  if (fm == null) return { kept: null, disclosure: null };
  const kept = [];
  const disclosure = [];
  let inDisclosure = false;
  for (const line of fm.split("\n")) {
    const key = /^([A-Za-z0-9_-]+)\s*:/.exec(line);
    if (key) inDisclosure = key[1] === "ai-disclosure" || key[1] === "provenance";
    (inDisclosure ? disclosure : kept).push(line);
  }
  return { kept: kept.join("\n").trim(), disclosure: disclosure.join("\n").trim() };
}

function fenceClasses(line) {
  const attrs = line.replace(/^\s*:{3,}\s*/, "").replace(/\s*:*\s*$/, "").trim();
  if (attrs.startsWith("{")) return [...attrs.matchAll(/(?:^|[\s{])\.([\w-]+)/g)].map((m) => m[1]);
  return attrs.split(/[\s.]+/).filter(Boolean);
}

function parse(body) {
  const items = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  const draftBlocks = [];
  const paragraphs = [];

  const text = body.replace(/<!--[\s\S]*?-->/g, (m) => {
    items.comments.push(norm(m));
    const lines = m.split("\n").length - 1;
    // Keep the line count so paragraph line numbers stay right.
    return (/^<!--\s*(?:corpus:)?quote\s+\d+/.test(m) ? MARK : HIDE) + "\n".repeat(lines);
  });
  const lines = text.split("\n");

  const stack = [];
  let code = null; // { fence, lines }
  let draft = null; // { depth, lines }
  let bq = null; // lines
  let fn = null; // { lines, sawBlank }
  let para = null;
  let last = null; // kind of the last non-blank line: "marker", "comment", or something else

  const endPara = () => { if (para) { paragraphs.push(para); para = null; } };
  const endBq = () => { if (bq) { items.block_quotes.push(normQuote(bq.join(" "))); bq = null; } };
  const endFn = () => { if (fn) { items.footnotes.push(normQuote(fn.lines.join(" "))); fn = null; } };
  const lockedHere = () => {
    const found = stack.find((e) => e.classes.includes("epigraph") || e.classes.includes("disclosure"));
    return found ? (found.classes.includes("epigraph") ? "epigraph" : "disclosure") : null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const blank = line.trim() === "";

    if (code) {
      code.lines.push(line);
      if (new RegExp(`^\\s{0,3}${code.fence[0] === "`" ? "`" : "~"}{${code.fence.length},}\\s*$`).test(line)) {
        items.code.push(code.lines.join("\n"));
        code = null;
      }
      continue;
    }
    if (draft) {
      draft.lines.push(line);
      if (/^\s{0,3}:{3,}/.test(line)) {
        draft.depth += /^\s{0,3}:{3,}\s*$/.test(line) ? -1 : 1;
        if (draft.depth === 0) { draftBlocks.push(normQuote(draft.lines.join("\n"))); draft = null; }
      }
      continue;
    }
    if (fn) {
      const indented = /^(?: {4}|\t)/.test(line);
      if (blank) { fn.lines.push(""); fn.sawBlank = true; continue; }
      if (!FN_DEF.test(line) && (indented || !fn.sawBlank)) { fn.lines.push(line); fn.sawBlank = false; continue; }
      endFn();
    }
    if (bq && !/^\s{0,3}>/.test(line)) endBq();

    if (blank) { endPara(); continue; }

    const codeOpen = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (codeOpen) { endPara(); code = { fence: codeOpen[1], lines: [line] }; last = "code"; continue; }

    if (/^\s{0,3}:{3,}/.test(line)) {
      endPara();
      last = "fence";
      if (/^\s{0,3}:{3,}\s*$/.test(line)) { stack.pop(); items.fences.push(":::"); continue; }
      const classes = fenceClasses(line);
      if (classes.includes("draft")) { draft = { depth: 1, lines: [line] }; continue; }
      stack.push({ classes });
      items.fences.push(norm(line.replace(/^\s*:{3,}/, ":::")));
      continue;
    }
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(line)) { endPara(); items.headings.push(norm(line)); last = "heading"; continue; }
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) { endPara(); items.headings.push("---"); last = "rule"; continue; }
    if (/^\s{0,3}>/.test(line)) {
      endPara();
      (bq ??= []).push(line.replace(/^\s{0,3}>\s?/, ""));
      last = "block_quote";
      continue;
    }
    if (FN_DEF.test(line)) { endPara(); fn = { lines: [line], sawBlank: false }; last = "footnote"; continue; }

    const bare = line.replace(/[\u0001\u0002\s]/g, "");
    if (bare === "") {
      endPara();
      last = line.includes(MARK) ? "marker" : "comment";
      continue;
    }

    para ??= { start: i + 1, lines: [], marked: last === "marker", lockedBy: lockedHere() };
    para.lines.push(line);
    last = "prose";
  }
  endPara(); endBq(); endFn();
  if (code) items.code.push(code.lines.join("\n"));
  if (draft) draftBlocks.push(normQuote(draft.lines.join("\n")));

  paragraphs.forEach((p, n) => {
    p.id = `P${n + 1}`;
    p.raw = p.lines.join(" ").replace(/[\u0001\u0002]/g, " ");
    const withoutCitations = p.raw.replace(/\[[^\[\]]*@[^\[\]]*\]/g, " ");
    if (!p.lockedBy && p.marked && !/[“"‘]/.test(withoutCitations)) p.lockedBy = "quote marker";
    p.starts = norm(p.raw.replace(/\[\^[^\]\s]+\]/g, "").replace(/\[[^\[\]]*@[^\[\]]*\]/g, "")
      .replace(/\]\([^)]*\)/g, "]").replace(/[*_#>\[\]]/g, "")).split(" ").slice(0, 8).join(" ");
    p.words = (p.raw.replace(/\]\([^)]*\)/g, "]").replace(/\[[^\[\]]*@[^\[\]]*\]/g, " ")
      .match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
    if (p.lockedBy) { items.locked_paragraphs.push(normQuote(p.raw)); p.watch = null; return; }
    let s = p.lines.map((l) => l.replace(LIST_MARKER, "")).join(" ").replace(/[\u0001\u0002]/g, " ");
    const take = (re, list, f = norm) => { s = s.replace(re, (m) => { list.push(f(m)); return " "; }); };
    take(/(`+)[^`]*?\1(?!`)/g, items.code);
    take(/!?\[(?:[^\[\]]|\[[^\[\]]*\])*\]\((?:[^()]|\([^()]*\))*\)/g, items.links);
    take(/\[[^\[\]]*\]\{[^}]*\}/g, items.spans);
    take(/\[[^\[\]]*@[^\[\]]*\]/g, items.citations);
    take(/\[\^[^\]\s]+\]/g, items.footnote_refs, (m) => m);
    s = s.replace(/(^|[\s(;])@([\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*)/gu, (m, pre, key) => {
      items.citations.push(`@${key.replace(/[.:]+$/, "")}`);
      return `${pre} `;
    });
    take(/<https?:\/\/[^>\s]+>|https?:\/\/[^\s)>\]]+/g, items.links);
    take(/“[^”]*”|"[^"]*"|‘(?:[^‘’]|’(?=\p{L})){0,200}’(?!\p{L})/gu, items.quoted, normQuote);
    // Digits glued to a letter before them belong to a name (W3C, MP3), not a number.
    take(/(?<!\p{L})\d(?:[\d,.:/–-]*\d)?/gu, items.numbers, (m) => m);
    p.watch = watched(s);
  });

  return { items, draftBlocks, paragraphs };
}

function watched(s) {
  const t = s.toLowerCase()
    .replace(/\bcan['’]t\b/g, "can not").replace(/\bcannot\b/g, "can not")
    .replace(/\bwon['’]t\b/g, "will not").replace(/\bshan['’]t\b/g, "shall not")
    .replace(/n['’]t\b/g, " not");
  const counts = new Map();
  for (const w of t.match(/\p{L}+/gu) ?? []) if (WATCH.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return counts;
}

// What was removed from and added to a sequence, by a longest-common-subsequence diff, so one
// dropped item does not make everything after it look changed. A changed item appears as one
// removed and one added. Lists stop at 20 entries each.
function differences(a, b) {
  if (a.length === b.length && a.every((x, i) => x === b[i])) return null;
  const n = a.length;
  const m = b.length;
  if ((n + 1) * (m + 1) > 20_000_000) {
    // Too long to diff (a whole book at once): list the first positions that differ.
    const at = [];
    for (let k = 0; k < Math.max(n, m) && at.length < 20; k++) if (a[k] !== b[k]) at.push(k);
    return {
      removed: at.filter((k) => k < n).map((k) => ({ item: k + 1, text: cut(a[k]) })),
      added: at.filter((k) => k < m).map((k) => ({ item: k + 1, text: cut(b[k]) })),
      note: "compared by position; check one chapter at a time for an exact list",
    };
  }
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  const removed = [];
  const added = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { i++; j++; }
    else if (j < m && (i === n || lcs[i][j + 1] >= lcs[i + 1][j])) { added.push({ item: j + 1, text: cut(b[j]) }); j++; }
    else { removed.push({ item: i + 1, text: cut(a[i]) }); i++; }
  }
  return { removed: removed.slice(0, 20), added: added.slice(0, 20) };
}

const args = process.argv.slice(2);

if (args[0] === "--paragraphs") {
  if (!args[1]) usage();
  const { body } = splitFrontMatter(read(args[1]));
  const { paragraphs } = parse(body);
  console.log(JSON.stringify(paragraphs.map((p) => ({
    paragraph: p.id, line: p.start, starts: p.starts, words: p.words,
    ...(p.lockedBy ? { locked: p.lockedBy } : {}),
  })), null, 2));
  process.exit(0);
}

const [origFile, revFile] = args;
if (!origFile || !revFile) usage();
if (path.resolve(origFile) === path.resolve(revFile)) usage("Give the original and the revised copy as two different files.");

const orig = splitFrontMatter(read(origFile));
const rev = splitFrontMatter(read(revFile));
const A = parse(orig.body);
const B = parse(rev.body);

const locked = {};
for (const c of CATEGORIES) {
  const diff = differences(A.items[c], B.items[c]);
  locked[c] = { same: !diff, original: A.items[c].length, revised: B.items[c].length, ...(diff ?? {}) };
}

const fa = frontMatterParts(orig.fm);
const fb = frontMatterParts(rev.fm);
const frontMatter = { same: fa.kept === fb.kept, disclosure_or_provenance_changed: fa.disclosure !== fb.disclosure };

const remaining = [...B.draftBlocks];
const missing = [];
for (const d of A.draftBlocks) {
  const at = remaining.indexOf(d);
  if (at === -1) missing.push(cut(d));
  else remaining.splice(at, 1);
}
const draftNotes = { original: A.draftBlocks.length, added: remaining.length, ...(missing.length ? { missing } : {}) };

const paragraphs = { original: A.paragraphs.length, revised: B.paragraphs.length, same_count: A.paragraphs.length === B.paragraphs.length };

const watchedChanges = [];
if (paragraphs.same_count) {
  A.paragraphs.forEach((p, i) => {
    const q = B.paragraphs[i];
    if (!p.watch || !q.watch) return;
    const removed = {};
    const added = {};
    for (const w of new Set([...p.watch.keys(), ...q.watch.keys()])) {
      const d = (q.watch.get(w) ?? 0) - (p.watch.get(w) ?? 0);
      if (d < 0) removed[w] = -d;
      if (d > 0) added[w] = d;
    }
    if (Object.keys(removed).length || Object.keys(added).length) {
      watchedChanges.push({ paragraph: p.id, line: p.start, starts: p.starts, ...(Object.keys(removed).length ? { removed } : {}), ...(Object.keys(added).length ? { added } : {}) });
    }
  });
}

const sum = (ps) => ps.reduce((n, p) => n + p.words, 0);
const report = {
  original: origFile,
  revised: revFile,
  ok: Object.values(locked).every((l) => l.same) && frontMatter.same && !missing.length && paragraphs.same_count,
  locked,
  front_matter: frontMatter,
  draft_notes: draftNotes,
  paragraphs,
  watched: paragraphs.same_count ? watchedChanges : "not compared: the number of paragraphs changed",
  prose_words: { original: sum(A.paragraphs), revised: sum(B.paragraphs) },
};
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
