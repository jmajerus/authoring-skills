#!/usr/bin/env node
// Checks a cited-article draft: marked quotes against their saved text, citekeys against the
// bibliography, and a Pandoc build. Prints JSON; exits 1 when something is wrong.
// Usage: node check-draft.mjs <draft.md> [--quotes <file.json>]   (file: { "<id>": "<prose>" })
// Markers are <!-- quote <id> --> (a quote-mcp id) on the line before a block quote, or before a
// paragraph that quotes inside a sentence (a run-in quote). Concept tags may follow the id. A draft from before the quotes moved there has
// <!-- corpus:quote <id> --> (a corpus-mcp id), whose saved text is keyed "corpus:<id>".
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const draft = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--quotes");
const quotesFile = args.includes("--quotes") ? args[args.indexOf("--quotes") + 1] : undefined;
if (!draft) {
  console.error("Usage: node check-draft.mjs <draft.md> [--quotes <file.json>]");
  process.exit(2);
}
const dir = path.dirname(path.resolve(draft));
const source = fs.readFileSync(draft, "utf8");

// Front matter: only the fields this check needs, as one value or a [list].
const fm = /^---\n([\s\S]*?)\n---\n/.exec(source);
const field = (name) => {
  const m = fm && new RegExp(`^${name}:\\s*(.*)$`, "m").exec(fm[1]);
  if (!m) return [];
  return m[1].replace(/^\[|\]$/g, "").split(",").map((v) => v.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
};
const body = fm ? source.slice(fm[0].length) : source;
const unpinned = field("corpus-unpinned");

// Text the reader never sees: comments (kept apart, they hold the markers) and code.
const visible = body.replace(/<!--[\s\S]*?-->/g, "").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");

// Citekeys in bracketed citations, as Pandoc reads them.
const citekeys = new Set();
for (const group of visible.match(/\[[^\[\]]*@[^\[\]]*\]/g) ?? [])
  for (const m of group.matchAll(/(?:^|[\s\[;-])@([\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*)/gu)) citekeys.add(m[1].replace(/[.:]+$/, ""));

const bibKeys = new Set();
const bibliography = [];
for (const file of field("bibliography")) {
  const full = path.resolve(dir, file);
  if (!fs.existsSync(full)) { bibliography.push({ file, missing: true }); continue; }
  const text = fs.readFileSync(full, "utf8");
  // A CSL JSON bibliography (readings' entries, from readings-mcp's cite_passage) is a list of items keyed by id.
  if (/\.json$/i.test(file)) {
    let items;
    try { items = JSON.parse(text); } catch { bibliography.push({ file, unreadable: true }); continue; }
    bibliography.push({ file });
    for (const item of Array.isArray(items) ? items : [items]) if (item?.id) bibKeys.add(String(item.id));
    continue;
  }
  bibliography.push({ file });
  for (const m of text.matchAll(/@\w+\s*\{\s*([^,\s]+)\s*,/g)) bibKeys.add(m[1]);
}

// Block quotes, each with the marker on the line before it (if any).
const lines = body.split("\n");
const blocks = [];
for (let i = 0; i < lines.length; i++) {
  if (!/^\s{0,3}>/.test(lines[i]) || (i > 0 && /^\s{0,3}>/.test(lines[i - 1]))) continue;
  let end = i;
  while (end + 1 < lines.length && /^\s{0,3}>/.test(lines[end + 1])) end++;
  const marker = i > 0 ? /<!--\s*(corpus:)?quote\s+(\d+)(?:\s[^>]*)?-->/.exec(lines[i - 1]) : null;
  blocks.push({ line: i + 1, id: marker ? `${marker[1] ?? ""}${marker[2]}` : null, text: lines.slice(i, end + 1).map((l) => l.replace(/^\s{0,3}>\s?/, "")).join("\n") });
  i = end;
}

// Quoted words only: no citations, footnote references, or line wrapping.
const words = (t) => t.replace(/\[\^[^\]]+\]/g, "").replace(/\[[^\[\]]*@[^\[\]]*\]/g, "").replace(/\s+/g, " ").trim();

// An excerpt quotes part of its saved passage: one run of it, or runs joined by an ellipsis, in
// order. A run quoted inside a sentence may give up its closing punctuation to the host sentence.
// Each run must begin and end on a word boundary, so a cut through a word ("e middle", "the cla")
// is a changed quote, not an excerpt.
const ELLIPSIS = /\s*(?:\[…\]|\[\.\.\.\]|…|\.\.\.)\s*/;
const WORD_CHAR = /[\p{L}\p{N}]/u;
const findWhole = (want, run, from) => {
  for (let at = want.indexOf(run, from); at >= 0; at = want.indexOf(run, at + 1)) {
    const before = at > 0 ? want[at - 1] : "";
    const after = want[at + run.length] ?? "";
    const startsMidWord = WORD_CHAR.test(run[0]) && WORD_CHAR.test(before);
    const endsMidWord = WORD_CHAR.test(run[run.length - 1]) && WORD_CHAR.test(after);
    if (!startsMidWord && !endsMidWord) return at;
  }
  return -1;
};
const isExcerpt = (text, want) => {
  const runs = text.split(ELLIPSIS).map((r) => r.trim().replace(/[.,;:!?]+$/, "")).filter(Boolean);
  let from = 0;
  for (const run of runs) {
    const at = findWhole(want, run, from);
    if (at < 0) return false;
    from = at + run.length;
  }
  return runs.length > 0;
};

const saved = quotesFile ? JSON.parse(fs.readFileSync(quotesFile, "utf8")) : null;
const quotes = blocks.filter((b) => b.id !== null).map((b) => {
  const text = words(b.text);
  const out = { id: b.id, line: b.line, text };
  if (saved) {
    const want = saved[b.id] === undefined ? undefined : words(saved[b.id]);
    if (want === undefined) out.problem = "no saved text given for this quote";
    else if (want !== text && isExcerpt(text, want)) out.excerpt = true;
    else if (want !== text) {
      let at = 0;
      while (at < want.length && want[at] === text[at]) at++;
      out.problem = "differs from the saved quote";
      out.saved_at_difference = want.slice(Math.max(0, at - 30), at + 30);
      out.draft_at_difference = text.slice(Math.max(0, at - 30), at + 30);
    }
  }
  return out;
});

// Run-in quotes: a marker on the line before an ordinary paragraph. The saved words must appear in
// that paragraph unchanged, or one of the paragraph's quotations must be an excerpt of them.
const marker = /^\s*<!--\s*(corpus:)?quote\s+(\d+)(?:\s[^>]*)?-->\s*$/;
for (let i = 0; i < lines.length; i++) {
  const m = marker.exec(lines[i]);
  if (!m || /^\s{0,3}>/.test(lines[i + 1] ?? "")) continue;
  let end = i + 1;
  while (end < lines.length && lines[end].trim() !== "") end++;
  const id = `${m[1] ?? ""}${m[2]}`;
  const para = words(lines.slice(i + 1, end).join(" "));
  const out = { id, line: i + 2, kind: "run-in" };
  if (!para) out.problem = "the marker is not followed by a paragraph or block quote";
  else if (saved) {
    // A sentence quoted inside another gives up its closing punctuation to the host sentence.
    const want = saved[id] === undefined ? undefined : words(saved[id]).replace(/[.,;:]+$/, "");
    const quoted = [...para.matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1]);
    const excerpt = want === undefined ? undefined : quoted.find((q) => isExcerpt(q, want));
    if (want === undefined) out.problem = "no saved text given for this quote";
    else if (para.includes(want)) out.text = want;
    else if (excerpt !== undefined) Object.assign(out, { text: excerpt, excerpt: true });
    else out.problem = "the saved quote does not appear word for word in this paragraph";
  }
  quotes.push(out);
}

let pandoc;
const run = spawnSync("pandoc", [path.basename(draft), "--citeproc", "-t", "plain", "-o", process.platform === "win32" ? "NUL" : "/dev/null"], { cwd: dir, encoding: "utf8" });
if (run.error) pandoc = { ran: false, reason: run.error.message };
else pandoc = { ran: true, exit: run.status, warnings: run.stderr.split("\n").map((l) => l.trim()).filter(Boolean) };

const report = {
  draft,
  quotes,
  unmarked_block_quotes: blocks.filter((b) => b.id === null).map((b) => ({ line: b.line, text: words(b.text).slice(0, 80) })),
  citekeys: [...citekeys],
  missing_from_bibliography: [...citekeys].filter((k) => !bibKeys.has(k)),
  unpinned,
  bibliography,
  pandoc,
};
report.ok = quotes.every((q) => !q.problem) && !report.unmarked_block_quotes.length && !report.missing_from_bibliography.length &&
  !unpinned.length && bibliography.every((b) => !b.missing && !b.unreadable) && (!pandoc.ran || (pandoc.exit === 0 && !pandoc.warnings.length));
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
