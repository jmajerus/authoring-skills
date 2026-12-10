#!/usr/bin/env node
// Compares a revised draft with its original, for the revision-pass skill. A revision pass may
// change prose; this checks that it changed nothing else, and lists the small words that carry a
// claim's strength or logic wherever they were added or removed.
//
// Usage: node compare-revision.mjs <original.md> <revised.md>
//        node compare-revision.mjs --paragraphs <draft.md>    (the paragraph numbers, P1, P2…)
//
// Locked (must be identical, in order, and by the same paragraph): front matter other than ai-disclosure and provenance;
// HTML comments, including <!-- quote <id> --> markers; code, fenced or indented, with any comment
// inside it compared as written; headings and rules; IASP fence lines, exactly; block quotes,
// lazy continuation lines included; footnote definitions, indented up to three spaces or not; paragraphs inside .epigraph or .disclosure blocks,
// and a paragraph after a quote marker that has no quotation marks to show where the quote is;
// inline spans with attributes; links and URLs; citations; footnote references; words inside
// quotation marks, however long; numbers with their sign (not digits inside a word such as W3C). Quotation-mark style, dash style,
// emphasis markers, and line wrapping are not differences, except in a fence line or a .draft note.
// .draft blocks (IASP stage notes) are set aside: the original's must all still be there, exactly
// as they were, and any the revision added are counted.
// Paragraphs: the same number, none moved, and none replaced by one that shares almost no words
// (a short one: no words, and little of its spelling).
// This is a backstop written for the Markdown these drafts use, not a full CommonMark parser. Where
// it can't tell what a line is, it errs toward locking it.
// Watched (reported, never a failure on its own): per paragraph, negations, modals, hedges,
// evidence verbs, quantifiers, and connectives that were added or removed; and names. Names are
// told by their capital letters, which is a guess, and an approved edit may name whom a pronoun
// means, so they are reported for a person to settle. A capitalized word seen only at the start of
// a sentence may not be a name at all: those are listed apart, as maybe_removed and maybe_added.
//
// Prints JSON. Exits 1 when a locked item, the front matter, the original's .draft blocks, or the
// number or order of paragraphs changed, or a paragraph was replaced; 2 on a usage error.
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

// Capitalized at the start of a sentence, these are not names.
const OPENERS = new Set(("the a an this that these those it its he she they we you i his her their our my your " +
  "in on at to for from by of with as and or when where what which who whose why how there here then than before " +
  "after both such other another also even still now once one two three more less until during through under over " +
  "between among about into again let just is are was were be do does did has have had").split(" "));

const MARK = "\u0002"; // stands in for a <!-- quote <id> --> marker
const HIDE = "\u0001"; // stands in for any other comment
const FN_DEF = /^\s{0,3}\[\^[^\]]+\]:/;
// A reference link's definition: [id]: url "title"
const LINK_DEF = /^\s{0,3}\[(?![\^@])([^\[\]]+)\]:\s*(?:<[^>]*>|\S+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?(?:\s*\{[^}]*\})?\s*$/;
const LINK_TITLE = /^\s+(?:"[^"]*"|'[^']*'|\([^)]*\))\s*$/;
const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;

const norm = (s) => s.replace(/[\u0001\u0002]/g, " ").replace(/\s+/g, " ").trim();
const normQuote = (s) => norm(s.replace(/[“”"]/g, "").replace(/[‘’']/g, "'")
  .replace(/[‐‑‒–—―]/g, "-").replace(/[*_]/g, ""));
const label = (s) => norm(s).toLowerCase();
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

// Whether a line opens a block of its own, so it can't be a lazy line of a block quote.
function startsBlock(line) {
  return /^\s{0,3}(?:`{3,}|~{3,}|:{3,}|#{1,6}(?:\s|$)|([-*_])(?:\s*\1){2,}\s*$|(?:[-*+]|\d+[.)])\s)/.test(line)
    || FN_DEF.test(line) || /^(?: {4}|\t)/.test(line);
}

function parse(body) {
  const items = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  const draftBlocks = [];
  const paragraphs = [];
  const linkIds = new Set();
  // Every item keeps the paragraph it is in (or, for a block, the number of paragraphs before it).
  const add = (category, text, at = paragraphs.length) => items[category].push({ text, at });

  const raw = []; // each comment as written, to put back inside code
  const text = body.replace(/<!--[\s\S]*?-->/g, (m) => {
    raw.push(m);
    add("comments", norm(m), 0); // placed when its line is reached, below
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
  let comments = 0; // how many comments have been reached
  let last = null; // kind of the last non-blank line: "marker", "comment", or something else

  const endPara = () => { if (para) { paragraphs.push(para); para = null; } };
  const endBq = () => { if (bq) { add("block_quotes", normQuote(bq.join(" "))); bq = null; } };
  const endFn = () => { if (fn) { add("footnotes", normQuote(fn.lines.join(" "))); fn = null; } };
  const lockedHere = () => {
    const found = stack.find((e) => e.classes.includes("epigraph") || e.classes.includes("disclosure"));
    return found ? (found.classes.includes("epigraph") ? "epigraph" : "disclosure") : null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const blank = line.trim() === "";

    const firstComment = comments;
    comments += (line.match(/[\u0001\u0002]/g) ?? []).length;
    const placeComments = (at) => { for (let k = firstComment; k < comments; k++) items.comments[k].at = at; };
    // The line as written, comments and all, for code.
    const asWritten = () => { let k = firstComment; return line.replace(/[\u0001\u0002]/g, () => raw[k++]); };
    placeComments(paragraphs.length + (para ? 1 : 0));

    if (code) {
      code.lines.push(asWritten());
      if (new RegExp(`^\\s{0,3}${code.fence[0] === "`" ? "`" : "~"}{${code.fence.length},}\\s*$`).test(line)) {
        add("code", code.lines.join("\n"));
        code = null;
      }
      continue;
    }
    if (draft) {
      draft.lines.push(line);
      if (/^\s{0,3}:{3,}/.test(line)) {
        draft.depth += /^\s{0,3}:{3,}\s*$/.test(line) ? -1 : 1;
        if (draft.depth === 0) { draftBlocks.push(draft.lines.join("\n")); draft = null; }
      }
      continue;
    }
    if (fn) {
      const indented = /^(?: {4}|\t)/.test(line);
      if (blank) { fn.lines.push(""); fn.sawBlank = true; continue; }
      if (!FN_DEF.test(line) && (indented || !fn.sawBlank)) { fn.lines.push(line); fn.sawBlank = false; continue; }
      endFn();
    }
    if (bq && !/^\s{0,3}>/.test(line)) {
      // A line that starts no block of its own continues the quoted paragraph (a lazy line).
      if (!blank && !startsBlock(line) && line.replace(/[\u0001\u0002\s]/g, "") !== "") {
        bq.push(line);
        continue;
      }
      endBq();
    }

    if (blank) { endPara(); continue; }

    // An indented code block: four spaces or a tab where no paragraph is running. Inside a list
    // this may be a continued item instead; it is locked either way.
    if (!para && /^(?: {4}|\t)/.test(line)) {
      const block = [asWritten()];
      while (i + 1 < lines.length && (/^(?: {4}|\t)/.test(lines[i + 1]) ||
        (lines[i + 1].trim() === "" && /^(?: {4}|\t)/.test(lines[i + 2] ?? "")))) {
        i++;
        const before = comments;
        comments += (lines[i].match(/[\u0001\u0002]/g) ?? []).length;
        let k = before;
        block.push(lines[i].replace(/[\u0001\u0002]/g, () => raw[k++]));
      }
      add("code", block.join("\n"));
      last = "code";
      continue;
    }

    const codeOpen = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (codeOpen) { endPara(); code = { fence: codeOpen[1], lines: [asWritten()] }; last = "code"; continue; }

    if (/^\s{0,3}:{3,}/.test(line)) {
      endPara();
      last = "fence";
      if (/^\s{0,3}:{3,}\s*$/.test(line)) { stack.pop(); add("fences", line); continue; }
      const classes = fenceClasses(line);
      if (classes.includes("draft")) { draft = { depth: 1, lines: [line] }; continue; }
      stack.push({ classes });
      add("fences", line);
      continue;
    }
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(line)) { endPara(); add("headings", norm(line)); last = "heading"; continue; }
    // A Setext heading: the lines above are its text. Under a list or a table the line is a rule.
    const underline = /^\s{0,3}(=+|-{2,})\s*$/.exec(line);
    if (underline && para && !LIST_MARKER.test(para.lines[0]) && !/^\s*\|/.test(para.lines[0])) {
      add("headings", `${norm(para.lines.join(" "))} ${underline[1][0].repeat(3)}`);
      para = null;
      last = "heading";
      continue;
    }
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) { endPara(); add("headings", "---"); last = "rule"; continue; }
    if (/^\s{0,3}>/.test(line)) {
      endPara();
      (bq ??= []).push(line.replace(/^\s{0,3}>\s?/, ""));
      last = "block_quote";
      continue;
    }
    if (FN_DEF.test(line)) { endPara(); fn = { lines: [line], sawBlank: false }; last = "footnote"; continue; }

    const def = para ? null : LINK_DEF.exec(line);
    if (def) {
      linkIds.add(label(def[1]));
      // Its title may be on the next line.
      const title = LINK_TITLE.test(lines[i + 1] ?? "") ? lines[++i] : "";
      add("links", norm(`${line} ${title}`));
      last = "link definition";
      continue;
    }

    const bare = line.replace(/[\u0001\u0002\s]/g, "");
    if (bare === "") {
      endPara();
      last = line.includes(MARK) ? "marker" : "comment";
      continue;
    }

    para ??= { start: i + 1, lines: [], marked: last === "marker", lockedBy: lockedHere() };
    para.lines.push(line);
    placeComments(paragraphs.length + 1);
    last = "prose";
  }
  endPara(); endBq(); endFn();
  if (code) add("code", code.lines.join("\n"));
  if (draft) draftBlocks.push(draft.lines.join("\n"));

  paragraphs.forEach((p, n) => {
    p.id = `P${n + 1}`;
    p.raw = p.lines.join(" ").replace(/[\u0001\u0002]/g, " ");
    const withoutCitations = p.raw.replace(/\[[^\[\]]*@[^\[\]]*\]/g, " ");
    if (!p.lockedBy && p.marked && !/[“"‘]/.test(withoutCitations)) p.lockedBy = "quote marker";
    p.starts = norm(p.raw.replace(/\[\^[^\]\s]+\]/g, "").replace(/\[[^\[\]]*@[^\[\]]*\]/g, "")
      .replace(/\]\([^)]*\)/g, "]").replace(/[*_#>\[\]]/g, "")).split(" ").slice(0, 8).join(" ");
    p.words = (p.raw.replace(/\]\([^)]*\)/g, "]").replace(/\[[^\[\]]*@[^\[\]]*\]/g, " ")
      .match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
    if (p.lockedBy) { add("locked_paragraphs", normQuote(p.raw), n + 1); p.watch = null; return; }
    let s = p.lines.map((l) => l.replace(LIST_MARKER, ". ")).join(" ").replace(/[\u0001\u0002]/g, " ");
    const take = (re, category, f = norm) => {
      s = s.replace(re, (m) => {
        add(category, f(m), n + 1);
        return category === "quoted" && /[.?!…].$/u.test(m) ? ". " : " "; // a quotation can end the sentence
      });
    };
    take(/(`+)[^`]*?\1(?!`)/g, "code");
    take(/!?\[(?:[^\[\]]|\[[^\[\]]*\])*\]\((?:[^()]|\([^()]*\))*\)/g, "links");
    s = s.replace(/!?\[((?:[^\[\]]|\[[^\[\]]*\])*)\](?:\[([^\[\]]*)\])?/g, (m, words, id) => {
      if (!linkIds.has(label(id || words))) return m;
      add("links", norm(m), n + 1);
      return " ";
    });
    take(/\[[^\[\]]*\]\{[^}]*\}/g, "spans");
    take(/\[[^\[\]]*@[^\[\]]*\]/g, "citations");
    take(/\[\^[^\]\s]+\]/g, "footnote_refs", (m) => m);
    s = s.replace(/(^|[\s(;])@([\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*)/gu, (m, pre, key) => {
      add("citations", `@${key.replace(/[.:]+$/, "")}`, n + 1);
      return `${pre} `;
    });
    take(/<https?:\/\/[^>\s]+>|https?:\/\/[^\s)>\]]+/g, "links");
    // A straight single quote opens a quotation only where no letter comes before it, and not in a
    // clipped word ('90s, 'em). A plural possessive inside one ('the writers' own') ends it early.
    take(/“[^”]*”|"[^"]*"|‘(?:[^‘’]|’(?=\p{L}))*’(?!\p{L})|(?<![\p{L}\p{N}'’])'(?!\d\ds?\b|(?:tis|twas|em|til|cause|n)\b)(?=[^\s'])(?:[^']|'(?=\p{L}))*(?<=\S)'(?![\p{L}\p{N}])/giu, "quoted", normQuote);
    // Digits glued to a letter before them belong to a name (W3C, MP3), not a number.
    // A sign belongs to its number (-5, +3, −2) unless it follows a word or another number.
    take(/(?:(?<![\p{L}\p{N}])[+\-−](?=\d))?(?<!\p{L})\d(?:[\d,.:/–-]*\d)?/gu, "numbers", (m) => m);
    p.watch = watched(s);
    p.prose = s;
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

// The capitalized words of a paragraph's prose, and whether each starts a sentence.
function capitals(s) {
  const found = [];
  const re = /(?<![\p{L}\p{N}'’])(?:\p{Lu}[\p{L}\p{N}'’-]*|\p{Ll}+\p{Lu}[\p{L}\p{N}'’-]*)/gu;
  for (const m of s.matchAll(re)) {
    const word = m[0].replace(/['’]s?$/, "").replace(/-+$/, "");
    if (OPENERS.has(word.toLowerCase()) || WATCH.has(word.toLowerCase()) || /^I['’]/.test(word)) continue;
    const before = s.slice(0, m.index);
    found.push({ word, start: /(?:^|[.?!:|…]["'”’)*_\]]*\s)[\s"'“‘(*_\[|]*$/u.test(before) });
  }
  return found;
}

// Names added to or removed from each paragraph. A capitalized word is a name if either draft has
// it inside a sentence. One seen only at sentence starts is a maybe, and only when the other
// version of the paragraph lacks the word altogether.
function nameChanges(as, bs) {
  for (const p of [...as, ...bs]) if (p.prose != null) p.capitals = capitals(p.prose);
  const names = new Set([...as, ...bs].flatMap((p) => p.capitals ?? []).filter((c) => !c.start).map((c) => c.word));
  const tally = (p) => {
    const counts = new Map();
    for (const { word } of p.capitals) counts.set(word, (counts.get(word) ?? 0) + 1);
    return counts;
  };
  const changes = [];
  as.forEach((p, i) => {
    const q = bs[i];
    if (!p.capitals || !q.capitals) return;
    const [x, y] = [tally(p), tally(q)];
    const out = { removed: {}, added: {}, maybe_removed: [], maybe_added: [] };
    const has = (r, w) => wordsOf(r).has(w.toLowerCase());
    for (const w of new Set([...x.keys(), ...y.keys()])) {
      const d = (y.get(w) ?? 0) - (x.get(w) ?? 0);
      if (names.has(w)) {
        if (d < 0) out.removed[w] = -d;
        if (d > 0) out.added[w] = d;
      } else if (d < 0 && !has(q, w)) out.maybe_removed.push(w);
      else if (d > 0 && !has(p, w)) out.maybe_added.push(w);
    }
    const kept = Object.fromEntries(Object.entries(out).filter(([, v]) => Object.keys(v).length));
    if (Object.keys(kept).length) changes.push({ paragraph: p.id, line: p.start, starts: p.starts, ...kept });
  });
  return changes;
}

// A paragraph's words, lowercase, with how often each occurs.
function wordsOf(p) {
  if (!p.bag) {
    p.bag = new Map();
    for (const w of p.raw.toLowerCase().match(/[\p{L}\p{N}]+(?:['’]\p{L}+)?/gu) ?? []) p.bag.set(w, (p.bag.get(w) ?? 0) + 1);
  }
  return p.bag;
}

// How much two paragraphs share, 0 to 1 (Dice, over the words `keep` accepts).
function likeness(p, q, keep = () => true) {
  let shared = 0;
  let total = 0;
  const [x, y] = [wordsOf(p), wordsOf(q)];
  for (const [w, n] of x) if (keep(w)) { total += n; shared += Math.min(n, y.get(w) ?? 0); }
  for (const [w, n] of y) if (keep(w)) total += n;
  return total ? (2 * shared) / total : 1;
}

// How much of their spelling two paragraphs share, 0 to 1 (Dice, over letter pairs), so a short
// paragraph with a typo fixed is not taken for a replacement.
function spelling(p, q) {
  const pairs = (s) => {
    const t = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
    const out = new Map();
    for (let k = 0; k < t.length - 1; k++) { const g = t.slice(k, k + 2); if (!g.includes(" ")) out.set(g, (out.get(g) ?? 0) + 1); }
    return out;
  };
  const [x, y] = [pairs(p.raw), pairs(q.raw)];
  let shared = 0;
  let total = 0;
  for (const [g, n] of x) { total += n; shared += Math.min(n, y.get(g) ?? 0); }
  for (const [, n] of y) total += n;
  return total ? (2 * shared) / total : 1;
}

// Paragraphs that moved, and paragraphs replaced by something else in the same place. The
// thresholds leave room for heavy line edits: an edited paragraph keeps most of its longer words.
function orderChanges(as, bs) {
  const own = as.map((p, i) => likeness(p, bs[i]));
  const moved = [];
  const replaced = [];
  as.forEach((p, i) => {
    if (own[i] >= 0.8) return;
    let best = -1;
    let score = Math.max(0.6, own[i] + 0.2);
    bs.forEach((q, j) => {
      if (j === i) return;
      const l = likeness(p, q);
      // Paragraph j's own original must fit that place less well, or the two are merely alike.
      if (l > score && l > own[j]) { best = j; score = l; }
    });
    if (best !== -1) moved.push({ paragraph: p.id, to: bs[best].id, starts: p.starts });
    else if (p.words >= 8 ? likeness(p, bs[i], (w) => w.length > 3 && !WATCH.has(w)) < 0.2
      : likeness(p, bs[i]) === 0 && spelling(p, bs[i]) < 0.5) {
      replaced.push({ paragraph: p.id, line: p.start, starts: p.starts });
    }
  });
  return { moved, replaced };
}

// What was removed from and added to a sequence, by a longest-common-subsequence diff, so one
// dropped item does not make everything after it look changed. A changed item appears as one
// removed and one added. Lists stop at 20 entries each. With `placed`, an item that is now in
// another paragraph is a difference too.
function differences(as, bs, placed) {
  const key = (x) => (placed ? `${x.at} ${x.text}` : x.text);
  const a = as.map(key);
  const b = bs.map(key);
  const entry = (list, k) => ({ item: k + 1, near: list[k].at ? `P${list[k].at}` : "start", text: cut(list[k].text) });
  if (a.length === b.length && a.every((x, i) => x === b[i])) return null;
  const n = a.length;
  const m = b.length;
  if ((n + 1) * (m + 1) > 20_000_000) {
    // Too long to diff (a whole book at once): list the first positions that differ.
    const at = [];
    for (let k = 0; k < Math.max(n, m) && at.length < 20; k++) if (a[k] !== b[k]) at.push(k);
    return {
      removed: at.filter((k) => k < n).map((k) => entry(as, k)),
      added: at.filter((k) => k < m).map((k) => entry(bs, k)),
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
    else if (j < m && (i === n || lcs[i][j + 1] >= lcs[i + 1][j])) { added.push(entry(bs, j)); j++; }
    else { removed.push(entry(as, i)); i++; }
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

const sameCount = A.paragraphs.length === B.paragraphs.length;
const locked = {};
for (const c of CATEGORIES) {
  const diff = differences(A.items[c], B.items[c], sameCount);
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

const paragraphs = { original: A.paragraphs.length, revised: B.paragraphs.length, same_count: sameCount,
  ...(sameCount ? orderChanges(A.paragraphs, B.paragraphs) : { moved: [], replaced: [] }) };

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
  ok: Object.values(locked).every((l) => l.same) && frontMatter.same && !missing.length && sameCount
    && !paragraphs.moved.length && !paragraphs.replaced.length,
  locked,
  front_matter: frontMatter,
  draft_notes: draftNotes,
  paragraphs,
  watched: paragraphs.same_count ? watchedChanges : "not compared: the number of paragraphs changed",
  names: sameCount ? nameChanges(A.paragraphs, B.paragraphs) : "not compared: the number of paragraphs changed",
  prose_words: { original: sum(A.paragraphs), revised: sum(B.paragraphs) },
};
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
