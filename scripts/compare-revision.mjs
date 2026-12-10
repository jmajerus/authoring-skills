#!/usr/bin/env node
// Compares a revised draft with its original, for the revision-pass skill. A revision pass may
// change prose; this checks that it changed nothing else, and lists the small words that carry a
// claim's strength or logic wherever they were added or removed.
//
// Usage: node compare-revision.mjs <original.md> <revised.md>
//        node compare-revision.mjs --paragraphs <draft.md>    (the paragraph numbers, P1, P2…)
//
// Pandoc, when it is installed, reads both drafts with iasp-mcp's reader options, and what is
// locked is decided from its parse, so the check sees what a reader of the rendered piece will.
// Without Pandoc, or with COMPARE_REVISION_PARSER=fallback, a line scanner stands in. That is a
// backstop written for the Markdown these drafts use, not a Markdown parser; where it can't tell
// what a line is, it errs toward locking it. The report's `parser` says which one ran.
//
// Locked (must be identical, in order, and by the same paragraph): front matter other than
// ai-disclosure and provenance; HTML comments, including <!-- quote <id> --> markers, and other raw
// markup; code and math; headings and rules; IASP fences and their attributes; block quotes;
// footnotes; paragraphs inside .epigraph or .disclosure blocks, and a paragraph after a quote marker
// that has no quotation marks to show where the quote is; inline spans with attributes; links and
// URLs; citations; footnote references; words inside quotation marks; numbers with their sign (not
// digits after a letter, as in W3C). Quotation-mark style, dash style, emphasis markers, and line
// wrapping are not differences, except inside a comment, which is compared as written.
// .draft blocks (IASP stage notes) are set aside: the original's must all still be there, exactly
// as they were, and any the revision added are counted.
// Paragraphs: the same number, none moved, and none replaced by one that shares almost no words
// (a short one: no words, and little of its spelling). A tight list or a table is one paragraph.
// Watched (reported, never a failure on its own): per paragraph, negations, modals, hedges,
// evidence verbs, quantifiers, and connectives that were added or removed; and names. Names are
// told by their capital letters, which is a guess, and an approved edit may name whom a pronoun
// means, so they are reported for a person to settle. A capitalized word seen only at the start of
// a sentence may not be a name at all: those are listed apart, as maybe_removed and maybe_added.
//
// Prints JSON. Exits 1 when a locked item, the front matter, the original's .draft blocks, or the
// number or order of paragraphs changed, or a paragraph was replaced; 2 on a usage
// error, or when Pandoc fails or is a version this script does not know.
import { spawnSync } from "node:child_process";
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
const QUOTE_MARKER = /<!--\s*(?:corpus:)?quote\s+\d+(?:(?!-->)[\s\S])*-->\s*$/;
const BARE_URL = /<https?:\/\/[^>\s]+>|https?:\/\/[^\s)>\]]+/g;
// Digits glued to a letter before them belong to a name (W3C, MP3), not a number. Digits
// with a letter after them stay locked: 3D is a name, but 1990s, 5km, and 3rd are figures.
// A sign belongs to its number (-5, +3, −2) unless it follows a word or another number.
const NUMBER = /(?:(?<![\p{L}\p{N}])[+\-−](?=\d))?(?<!\p{L})\d(?:[\d,.:/–-]*\d)?/gu;

const label = (s) => norm(s).toLowerCase();
const cut = (s, n = 160) => (s == null ? null : s.length > n ? `${s.slice(0, n)}…` : s);

function usage(message) {
  if (message) console.error(message);
  console.error("Usage: node compare-revision.mjs <original.md> <revised.md>\n" +
    "       node compare-revision.mjs --paragraphs <draft.md>");
  process.exit(2);
}

function fail(message) {
  console.error(`${message}\nTo check without Pandoc, less strictly, set COMPARE_REVISION_PARSER=fallback.`);
  process.exit(2);
}

// A crash must not look like exit 1, which means the drafts differ.
process.on("uncaughtException", (e) => fail(`compare-revision failed: ${e.stack ?? e}`));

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

// ---- Pandoc: what is locked, from the parse that renders the draft ----

// iasp-mcp's reader (PANDOC_READER in its src/render.ts), so the check sees what readers will.
const READER = "markdown+citations+fancy_lists+fenced_divs+header_attributes+link_attributes+smart";
const KNOWN_API = "1.23"; // the pandoc-api-version the walker below was written against

// Pandoc's version, or null to use the fallback scanner.
function findPandoc() {
  if (process.env.COMPARE_REVISION_PARSER === "fallback") return null;
  const run = spawnSync("pandoc", ["--version"], { encoding: "utf8" });
  if (run.error?.code === "ENOENT") return null;
  const version = /^pandoc\S*\s+(\S+)/.exec(run.stdout ?? "")?.[1];
  if (run.error || run.status !== 0 || !version) fail(`pandoc is installed but did not run: ${run.error?.message ?? run.stderr}`);
  return version;
}

function pandocAst(body, reader) {
  const run = spawnSync("pandoc", ["-f", reader, "-t", "json"], { input: body, encoding: "utf8", maxBuffer: 1 << 30 });
  if (run.error || run.status !== 0) fail(`pandoc could not read the draft: ${run.error?.message ?? run.stderr}`);
  const ast = JSON.parse(run.stdout);
  const api = (ast["pandoc-api-version"] ?? []).join(".");
  if (!`${api}.`.startsWith(`${KNOWN_API}.`)) fail(`this Pandoc's AST is version ${api || "unknown"}; this script knows ${KNOWN_API}`);
  return ast;
}

const unknown = (node) => fail(`Pandoc gave a node this script doesn't know: ${node?.t}`);
const hasRole = ([, classes], role) => classes.some((c) => c.split(".").includes(role)); // note.draft is one class
const isDraft = (node) => node?.t === "Div" && hasRole(node.c[0], "draft");
const cellsOf = (table) => [table[3][1], ...table[4].flatMap((b) => [b[2], b[3]]), table[5][1]]
  .flatMap((rows) => rows.flatMap((row) => row[1].map((cell) => cell[4])));
// An inline node's contents, for one that only styles its words.
const STYLES = new Set(["Emph", "Strong", "Strikeout", "Superscript", "Subscript"]);

function parseWithPandoc(body) {
  const ast = pandocAst(body, READER);
  const items = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  const paragraphs = [];
  let at = 0; // the paragraph being read, or for a block the number of paragraphs before it
  let last = null; // "marker" after a quote marker
  const add = (category, text) => items[category].push({ text: category === "comments" ? text.trim() : norm(text), at });

  // A locked node written out, to compare and to show. `notes` records the footnotes inside it.
  const attr = ([id, classes, pairs]) => {
    const parts = [id && `#${id}`, ...classes.map((c) => `.${c}`), ...pairs.map(([k, v]) => `${k}="${v}"`)].filter(Boolean);
    return parts.length ? `{${parts.join(" ")}}` : "";
  };
  const tidy = (s) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[‐‑‒–—―]/g, "-");
  const target = ([url, title]) => (title ? `${url} "${title}"` : url);
  const note = (blocks) => { add("footnotes", blocksText(blocks)); add("footnote_refs", "[^]"); };
  const cite = (list) => list.map((c) => {
    const [before, after] = [text(c.citationPrefix), text(c.citationSuffix)];
    const id = `${c.citationMode.t === "SuppressAuthor" ? "-" : ""}@${c.citationId}`;
    return c.citationMode.t === "AuthorInText" ? `${id}${after ? ` [${after}]` : ""}` : `${before} ${id}${after}`.trim();
  }).join("; ");
  const citeText = (c) => (c[0][0]?.citationMode.t === "AuthorInText" ? cite(c[0]) : `[${cite(c[0])}]`);

  function text(inlines, notes = true) {
    const t = (x) => text(x, notes);
    return inlines.map((x) => {
      switch (x.t) {
        case "Str": return tidy(x.c);
        case "Space": case "SoftBreak": case "LineBreak": return " ";
        case "Emph": case "Strong": return t(x.c);
        case "Strikeout": return `~~${t(x.c)}~~`;
        case "Superscript": return `^${t(x.c)}^`;
        case "Subscript": return `~${t(x.c)}~`;
        case "SmallCaps": return `[${t(x.c)}]{.smallcaps}`;
        case "Underline": return `[${t(x.c)}]{.underline}`;
        case "Quoted": return x.c[0].t === "SingleQuote" ? `'${t(x.c[1])}'` : `"${t(x.c[1])}"`;
        case "Cite": return citeText(x.c);
        case "Code": return `\`${x.c[1]}\`${attr(x.c[0])}`;
        case "Math": return x.c[0].t === "DisplayMath" ? `$$${x.c[1]}$$` : `$${x.c[1]}$`;
        case "RawInline": return x.c[1];
        case "Link": return `[${t(x.c[1])}](${target(x.c[2])})${attr(x.c[0])}`;
        case "Image": return `![${t(x.c[1])}](${target(x.c[2])})${attr(x.c[0])}`;
        case "Note": if (notes) note(x.c); return "[^]";
        case "Span": return `[${t(x.c[1])}]${attr(x.c[0]) || "{}"}`;
        default: return unknown(x);
      }
    }).join("");
  }

  function blocksText(blocks) {
    return blocks.map((b) => {
      switch (b.t) {
        case "Plain": case "Para": return text(b.c);
        case "LineBlock": return b.c.map((l) => text(l)).join(" | ");
        case "CodeBlock": return `\`\`\`${attr(b.c[0])} ${b.c[1]}\`\`\``;
        case "RawBlock": return b.c[1];
        case "BlockQuote": return `> ${blocksText(b.c)}`;
        case "BulletList": return b.c.map((i) => `- ${blocksText(i)}`).join(" ");
        case "OrderedList": return b.c[1].map((i, k) => `${b.c[0][0] + k}. ${blocksText(i)}`).join(" ");
        case "DefinitionList": return b.c.map(([term, defs]) => `${text(term)}: ${defs.map(blocksText).join(" : ")}`).join(" ");
        case "Header": return `${"#".repeat(b.c[0])} ${text(b.c[2])} ${attr(b.c[1])}`;
        case "HorizontalRule": return "---";
        case "Table": return `${cellsOf(b.c).map(blocksText).join(" | ")} ${blocksText(b.c[1][1])}`;
        case "Figure": return `${blocksText(b.c[2])} ${blocksText(b.c[1][1])}`;
        case "Div": return `::: ${attr(b.c[0])} ${blocksText(b.c[1])} :::`;
        default: return unknown(b);
      }
    }).join(" / ");
  }

  // A paragraph as it reads, without its notes and citations.
  const reading = (inlines) => inlines.map((x) => {
    if (x.t === "Str") return x.c;
    if (x.t === "Space" || x.t === "SoftBreak" || x.t === "LineBreak") return " ";
    if (x.t === "Code") return x.c[1];
    if (x.t === "Quoted") return `“${reading(x.c[1])}”`;
    if (x.t === "Span" || x.t === "Link" || x.t === "Image") return reading(x.c[1]);
    if (STYLES.has(x.t) || x.t === "SmallCaps" || x.t === "Underline") return reading(x.c);
    return " ";
  }).join("");

  // The words that can be found as they are in the source, up to the first thing that can't.
  function lead(inlines) {
    let out = "";
    let done = false;
    const read = (list) => {
      for (const x of list) {
        if (done) return;
        if (["Cite", "Note", "Math", "RawInline", "Image"].includes(x.t)) done = out.trim() !== "";
        else if (STYLES.has(x.t)) read(x.c);
        else {
          out += reading([x]);
          done = x.t === "Link" || x.t === "Span";
        }
      }
    };
    read(inlines);
    return out;
  }

  const hasQuotation = (inlines) => inlines.some((x) => {
    if (x.t === "Quoted") return true;
    if (x.t === "Str") return /[“"‘]/.test(x.c);
    if (x.t === "Span" || x.t === "Link") return hasQuotation(x.c[1]);
    return (STYLES.has(x.t) || x.t === "SmallCaps" || x.t === "Underline") && hasQuotation(x.c);
  });

  // A paragraph's editable words. Whatever is locked is recorded and left out.
  const prose = (inlines) => inlines.map((x) => {
    const lock = (category) => { add(category, text([x])); return " "; };
    switch (x.t) {
      case "Str": return x.c;
      case "Space": case "SoftBreak": case "LineBreak": return " ";
      case "Emph": case "Strong": case "Strikeout": case "Superscript": case "Subscript": return prose(x.c);
      case "Quoted": {
        const words = text(x.c[1], false);
        add("quoted", x.c[0].t === "SingleQuote" ? `'${words}'` : words);
        prose(x.c[1]); // a citation, link, or note inside it
        return /[.?!…]['"]?$/u.test(words) ? ". " : " "; // a quotation can end the sentence
      }
      case "Cite": return lock("citations");
      case "Code": case "Math": return lock("code");
      case "Link": case "Image": return lock("links");
      case "Span": case "SmallCaps": case "Underline": return lock("spans");
      case "RawInline": return lock("comments");
      case "Note": note(x.c); return " ";
      default: return unknown(x);
    }
  }).join("");

  // One paragraph. A tight list or a table is one, its items or cells the `groups`.
  function paragraph(groups, lockedBy) {
    if (!groups.length) return;
    at = paragraphs.length + 1;
    const first = groups[0][0];
    const marked = last === "marker" || (first?.t === "RawInline" && QUOTE_MARKER.test(first.c[1]));
    if (!lockedBy && marked && !groups.some(hasQuotation)) lockedBy = "quote marker";
    const whole = norm(groups.map(reading).join(" "));
    const p = {
      id: `P${at}`, start: null, lockedBy, lead: lead(groups[0]), raw: whole, watch: null,
      starts: tidy(whole).split(" ").slice(0, 8).join(" "),
      words: (whole.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length,
    };
    if (lockedBy) add("locked_paragraphs", groups.map((g) => text(g)).join(" | "));
    else {
      let s = groups.map(prose).join(". ");
      // What is left in the text: a bare URL, and quotation marks Pandoc could not pair.
      s = s.replace(BARE_URL, (m) => { add("links", m); return " "; });
      s = s.replace(/“[^”]*”|"[^"]*"|‘(?:[^‘’]|’(?=\p{L}))*’(?!\p{L})/gu, (m) => { add("quoted", normQuote(m)); return " "; });
      // The moved and replaced tests, like the watched words, look at the editable words only.
      p.raw = s;
      p.proseWords = (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
      s = s.replace(NUMBER, (m) => { add("numbers", m); return " "; });
      p.watch = watched(s);
      p.prose = s;
    }
    paragraphs.push(p);
    last = "prose";
  }

  const itemsOf = (b) => (b.t === "OrderedList" ? b.c[1] : b.c);
  const isList = (b) => b.t === "BulletList" || b.t === "OrderedList";
  const isTight = (b) => itemsOf(b).every((item) => item.every((x) => x.t === "Plain" || (isList(x) && isTight(x))));
  const groupsOf = (b) => itemsOf(b).flatMap((item) => item.flatMap((x) => (x.t === "Plain" ? [x.c] : groupsOf(x))));

  function walk(blocks, lockedBy) {
    for (const b of blocks) {
      at = paragraphs.length;
      switch (b.t) {
        case "Para": case "Plain": paragraph([b.c], lockedBy); continue;
        case "LineBlock": paragraph(b.c, lockedBy); continue;
        case "BulletList": case "OrderedList":
          if (isTight(b)) paragraph(groupsOf(b), lockedBy);
          else for (const item of itemsOf(b)) walk(item, lockedBy);
          continue;
        case "DefinitionList":
          for (const [term, defs] of b.c) { paragraph([term], lockedBy); for (const d of defs) walk(d, lockedBy); }
          continue;
        case "Table": {
          const inside = [...cellsOf(b.c), b.c[1][1]].flat();
          paragraph(inside.filter((x) => x.t === "Plain" || x.t === "Para").map((x) => x.c), lockedBy);
          walk(inside.filter((x) => x.t !== "Plain" && x.t !== "Para"), lockedBy);
          continue;
        }
        case "Figure":
          add("links", `caption: ${blocksText(b.c[1][1])}`);
          walk(b.c[2], lockedBy);
          continue;
        case "Div": {
          last = "fence";
          if (isDraft(b)) continue;
          add("fences", `::: ${attr(b.c[0])}`);
          const role = ["epigraph", "disclosure"].find((r) => hasRole(b.c[0], r));
          walk(b.c[1], lockedBy ?? role);
          at = paragraphs.length;
          add("fences", ":::");
          last = "fence";
          continue;
        }
        case "RawBlock": add("comments", b.c[1]); last = QUOTE_MARKER.test(b.c[1]) ? "marker" : "comment"; continue;
        case "CodeBlock": items.code.push({ text: blocksText([b]), at }); break;
        case "BlockQuote": add("block_quotes", blocksText(b.c)); break;
        case "Header": case "HorizontalRule": add("headings", blocksText([b])); break;
        default: unknown(b);
      }
      last = "block";
    }
  }
  walk(ast.blocks);
  findLines(paragraphs, body);

  // Where a citation falls in the document's order is not part of what it says.
  const exact = (x) => JSON.stringify(x, (k, v) => (k === "citationNoteNum" || k === "citationHash" ? undefined : v));
  // The writer's notes must survive to the letter, so read them without smart typography.
  const draftBlocks = [];
  const findDrafts = (x) => {
    if (isDraft(x)) draftBlocks.push({ key: exact(x), text: norm(reading(inlinesIn(x))) });
    else if (x && typeof x === "object") Object.values(x).forEach(findDrafts);
  };
  if (/draft/.test(body)) findDrafts(pandocAst(body, READER.replace("+smart", "-smart")).blocks);

  // A YAML block in the body is metadata to Pandoc, not text: compare it as such.
  return { items, draftBlocks, paragraphs, meta: exact(ast.meta) };
}

// All the inline text under a block, for showing it.
function inlinesIn(node) {
  if (Array.isArray(node)) return node.flatMap(inlinesIn);
  if (node?.t === "Str") return [node];
  if (node?.t === "Space" || node?.t === "SoftBreak") return [node];
  if (node?.t === "Para" || node?.t === "Plain") return [...node.c.flatMap(inlinesIn), { t: "Space" }];
  return node && typeof node === "object" ? Object.values(node).flatMap(inlinesIn) : [];
}

// Pandoc's Markdown reader doesn't say where a block was, so find each paragraph's opening words
// in the source, in order. For showing only: null where they can't be found.
function findLines(paragraphs, body) {
  let letters = "";
  const lineOf = [];
  body.split("\n").forEach((line, i) => {
    for (const ch of line.toLowerCase().match(/[\p{L}\p{N}]/gu) ?? []) { letters += ch; for (let k = 0; k < ch.length; k++) lineOf.push(i + 1); }
  });
  let from = 0;
  for (const p of paragraphs) {
    const opening = (p.lead.toLowerCase().match(/[\p{L}\p{N}]/gu) ?? []).slice(0, 40).join("");
    if (!opening) continue;
    const first = letters.indexOf(opening, from);
    let k = first;
    // Prefer a place where the words open a line.
    while (k > 0 && lineOf[k - 1] === lineOf[k]) k = letters.indexOf(opening, k + 1);
    if (k === -1) k = first;
    if (k === -1) continue;
    p.start = lineOf[k];
    from = k + opening.length;
  }
}

// ---- Without Pandoc: the fallback scanner ----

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

function scan(body) {
  const items = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  const draftBlocks = [];
  const paragraphs = [];
  const linkIds = new Set();
  // Every item keeps the paragraph it is in (or, for a block, the number of paragraphs before it).
  const add = (category, text, at = paragraphs.length) => items[category].push({ text, at });

  const raw = []; // each comment as written, to put back inside code
  const text = body.replace(/<!--[\s\S]*?-->/g, (m) => {
    raw.push(m);
    add("comments", m, 0); // placed when its line is reached, below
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
    take(BARE_URL, "links");
    // A straight single quote opens a quotation only where no letter comes before it, and not in a
    // clipped word ('90s, 'em). A plural possessive inside one ('the writers' own') ends it early.
    take(/“[^”]*”|"[^"]*"|‘(?:[^‘’]|’(?=\p{L}))*’(?!\p{L})|(?<![\p{L}\p{N}'’])'(?!\d\ds?\b|(?:tis|twas|em|til|cause|n)\b)(?=[^\s'])(?:[^']|'(?=\p{L}))*(?<=\S)'(?![\p{L}\p{N}])/giu, "quoted", normQuote);
    take(NUMBER, "numbers", (m) => m);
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
    else if ((p.proseWords ?? p.words) >= 8 ? likeness(p, bs[i], (w) => w.length > 3 && !WATCH.has(w)) < 0.2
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
const pandoc = args[0] && (args[0] === "--paragraphs" || args[1]) ? findPandoc() : null;
const parse = pandoc ? parseWithPandoc : scan;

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
const frontMatter = { same: fa.kept === fb.kept && A.meta === B.meta, disclosure_or_provenance_changed: fa.disclosure !== fb.disclosure };

const remaining = [...B.draftBlocks];
const missing = [];
for (const d of A.draftBlocks) {
  const at = remaining.findIndex((x) => (x.key ?? x) === (d.key ?? d));
  if (at === -1) missing.push(cut(d.text ?? d));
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
  ...(pandoc ? { parser: "pandoc", pandoc_version: pandoc }
    : { parser: "fallback", parser_note: "Pandoc was not used, so the drafts were read by a simpler scanner. This check is less strict." }),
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
