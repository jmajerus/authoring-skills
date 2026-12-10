// compare-revision.mjs is the check copyedit and revision-pass run after applying edits: anything locked must come
// through unchanged, and the small words that carry a claim's strength must be reported where they changed.
// The fixtures are a trimmed copy of a real IASP essay (original.md) and a draft with harder cases (edge.md),
// each with revisions that should pass or fail. Run with `node --test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.join(import.meta.dirname, "..");
const SCRIPT = path.join(ROOT, "scripts", "compare-revision.mjs");
const FIX = path.join(import.meta.dirname, "fixtures", "revision");

function compare(a, b) {
  const run = spawnSync(process.execPath, [SCRIPT, a, b], { encoding: "utf8" });
  return { exit: run.status, report: run.stdout ? JSON.parse(run.stdout) : null };
}
const fixture = (name) => path.join(FIX, `${name}.md`);
const changed = (report) => Object.entries(report.locked).filter(([, v]) => !v.same).map(([k]) => k).sort();

test("an identical copy passes", () => {
  const { exit, report } = compare(fixture("original"), fixture("same"));
  assert.equal(exit, 0);
  assert.deepEqual(report.watched, []);
});

test("prose edits, a .draft note, curly quotes, and a disclosure change pass", () => {
  const { exit, report } = compare(fixture("original"), fixture("rev_ok"));
  assert.equal(exit, 0);
  assert.equal(report.draft_notes.added, 1);
  assert.equal(report.front_matter.disclosure_or_provenance_changed, true);
  // The concision edit dropped a "because": reported, not failed.
  assert.deepEqual(report.watched.map((w) => [w.paragraph, w.removed]), [["P5", { because: 1 }]]);
});

test("every locked change is caught", () => {
  const { exit, report } = compare(fixture("original"), fixture("rev_bad"));
  assert.equal(exit, 1);
  assert.deepEqual(changed(report),
    ["block_quotes", "citations", "footnotes", "links", "locked_paragraphs", "numbers", "quoted"]);
  // Both the epigraph and the disclosure note are listed, not only the first.
  assert.equal(report.locked.locked_paragraphs.removed.length, 2);
  assert.deepEqual(report.watched.map((w) => [w.paragraph, w.removed]), [["P3", { might: 1 }]]);
});

test("a merged paragraph fails and stops the watched comparison", () => {
  const { exit, report } = compare(fixture("original"), fixture("rev_merge"));
  assert.equal(exit, 1);
  assert.equal(report.paragraphs.same_count, false);
  assert.equal(typeof report.watched, "string");
});

test("a .draft note the writer left must survive", () => {
  const { exit, report } = compare(fixture("orig_withdraft"), fixture("rev_dropdraft"));
  assert.equal(exit, 1);
  assert.equal(report.draft_notes.missing.length, 1);
});

test("run-in quotes, code, nested notes, and long footnotes are parsed", () => {
  const ok = compare(fixture("edge"), fixture("edge_ok"));
  assert.equal(ok.exit, 0);
  assert.deepEqual(ok.report.watched.map((w) => [w.paragraph, w.removed]), [["P5", { some: 1 }]]);
  const counts = Object.fromEntries(Object.entries(ok.report.locked).map(([k, v]) => [k, v.original]));
  assert.equal(counts.fences, 2, "fence lines inside code are not fences");
  assert.equal(counts.block_quotes, 0, "> lines inside code are not block quotes");
  assert.equal(counts.footnotes, 1, "an indented second paragraph belongs to its footnote");
  assert.equal(ok.report.draft_notes.original, 1);

  const bad = compare(fixture("edge"), fixture("edge_bad"));
  assert.equal(bad.exit, 1);
  assert.deepEqual(changed(bad.report), ["citations", "footnote_refs", "footnotes", "locked_paragraphs", "spans"]);
});

test("the paragraph map numbers prose and marks locked paragraphs", () => {
  const run = spawnSync(process.execPath, [SCRIPT, "--paragraphs", fixture("edge")], { encoding: "utf8" });
  const map = JSON.parse(run.stdout);
  assert.equal(map[1].locked, "quote marker");
  assert.equal(map.length, 6);
});

test("digits inside a name are not numbers; a changed figure still fails", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "revision-"));
  const write = (name, body) => { fs.writeFileSync(path.join(dir, name), body); return path.join(dir, name); };
  const original = write("a.md", "It holds thirteen schemes in SKOS. One in 277 papers was affected.\n");
  assert.equal(compare(original, write("b.md", "It holds thirteen schemes in SKOS, the W3C's model. One in 277 papers was affected.\n")).exit, 0);
  assert.equal(compare(original, write("c.md", "It holds thirteen schemes in SKOS. One in 278 papers was affected.\n")).exit, 1);
});

// Writes two drafts to a temporary folder and compares them.
function compareText(a, b) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "revision-"));
  fs.writeFileSync(path.join(dir, "a.md"), a);
  fs.writeFileSync(path.join(dir, "b.md"), b);
  return compare(path.join(dir, "a.md"), path.join(dir, "b.md"));
}
const fails = (a, b, kinds) => {
  const { exit, report } = compareText(a, b);
  assert.equal(exit, 1, `should fail: ${b}`);
  if (kinds) assert.deepEqual(changed(report), kinds);
  return report;
};
const passes = (a, b) => {
  const { exit, report } = compareText(a, b);
  assert.equal(exit, 0, `should pass: ${JSON.stringify(report)}`);
  return report;
};

test("a changed name is reported, and does not fail the check", () => {
  const start = passes("John reviewed the draft.\n", "Jane reviewed the draft.\n");
  assert.deepEqual([start.names[0].maybe_removed, start.names[0].maybe_added], [["John"], ["Jane"]]);
  const inside = passes("The draft was read by Mary Smith.\n", "The draft was read by Mary Smyth.\n");
  assert.deepEqual([inside.names[0].removed, inside.names[0].added], [{ Smith: 1 }, { Smyth: 1 }]);
  // Known from elsewhere in the draft to be a name, so no longer a maybe.
  const known = passes("John read it.\n\nWe thanked John.\n", "Jane read it.\n\nWe thanked John.\n");
  assert.deepEqual(known.names[0].removed, { John: 1 });
  // A new opening word that the paragraph already had is not a name.
  assert.deepEqual(passes("Some text was here.\n", "Text was here.\n").names, []);
});

test("a writer's .draft note must survive exactly", () => {
  const note = (words) => `Prose here.\n\n::: {.note .draft}\n${words}\n:::\n`;
  passes(note("Writer's *note*."), note("Writer's *note*."));
  for (const words of ["Writer's note.", "Writers *note*.", "Writer’s *note*."]) {
    assert.equal(fails(note("Writer's *note*."), note(words)).draft_notes.missing.length, 1);
  }
});

test("a locked item that moves to another paragraph fails", () => {
  fails("It opened in 2026.\n\nIt closed later.\n", "It opened.\n\nIt closed later in 2026.\n", ["numbers"]);
  fails("# T\n\nFirst one.\n\n## H\n\nSecond one.\n", "# T\n\n## H\n\nFirst one.\n\nSecond one.\n", ["headings"]);
  fails("First one.\n\n<!-- c -->\n\nSecond one.\n", "First one.\n\nSecond one.\n\n<!-- c -->\n", ["comments"]);
  // Rewrapping a line around a comment moves nothing.
  passes("A one <!-- c --> two\nthree.\n", "A one\n<!-- c --> two three.\n");
});

test("moved and replaced paragraphs fail; a heavy edit passes", () => {
  const a = "The library keeps every book on a shelf.";
  const b = "Visitors seldom notice the catalogue near the door.";
  const swapped = fails(`${a}\n\n${b}\n`, `${b}\n\n${a}\n`);
  assert.deepEqual(swapped.paragraphs.moved.map((m) => [m.paragraph, m.to]), [["P1", "P2"], ["P2", "P1"]]);
  const replaced = fails(`${a}\n\n${b}\n`, `${a}\n\nPenguins swim remarkably well beneath antarctic ice.\n`);
  assert.deepEqual(replaced.paragraphs.replaced.map((r) => r.paragraph), ["P2"]);
  passes(`${a}\n\n${b}\n`, `The library shelves every book.\n\nFew visitors notice the catalogue.\n`);
});

test("a fence line is compared exactly", () => {
  fails("::: {.note}\nText.\n:::\n", ":::  {.note}\nText.\n:::\n", ["fences"]);
  fails("::: {.note}\nText.\n:::\n", ":::: {.note}\nText.\n::::\n", ["fences"]);
});

test("Setext headings are locked, and a rule or a list is not mistaken for one", () => {
  for (const line of ["===", "---"]) fails(`Old Title\n${line}\n\nText.\n`, `New Title\n${line}\n\nText.\n`, ["headings"]);
  passes("Text to trim.\n\n---\n\nMore.\n", "Text.\n\n---\n\nMore.\n");
  passes("- one long item\n- two\n---\n", "- one item\n- two\n---\n");
});

test("reference links and their definitions are locked", () => {
  const draft = (use, def = '[id]: https://example.org "Title"') => `See ${use} for more.\n\n${def}\n`;
  for (const [from, to] of [["[the page][id]", "[this page][id]"], ["[the page][id]", "[the page][other]"], ["[id][]", "[the id][]"], ["[id]", "the id"]]) {
    fails(draft(from), draft(to), ["links"]);
  }
  fails(draft("[the page][id]"), draft("[the page][id]", "[id]: https://example.com"), ["links"]);
  passes("See [the old] page.\n", "See [the] page.\n"); // no definition, so not a link
});

test("straight single quotation marks lock their words; apostrophes don't", () => {
  fails("They call it 'fixed' today.\n", "They call it 'mended' today.\n", ["quoted"]);
  fails("She wrote 'it doesn't matter' there.\n", "She wrote 'it doesn't count' there.\n", ["quoted"]);
  passes("They call it 'fixed' now.\n", "They call it ‘fixed’ now.\n");
  passes("The writers' really long notes and the editors' notes.\n", "The writers' long notes and the editors' notes.\n");
  passes("In the '90s the really big writers' rooms grew.\n", "In the '90s the big writers' rooms grew.\n");
});

test("indented footnote definitions are locked", () => {
  fails("Text.[^n]\n\n  [^n]: A note checked against the e-book.\n", "Text.[^n]\n\n  [^n]: A note verified against the e-book.\n", ["footnotes"]);
});

test("a comment inside code is compared as written", () => {
  fails("Text.\n\n```html\n<!-- old -->\n```\n", "Text.\n\n```html\n<!-- new -->\n```\n", ["code", "comments"]);
  fails("Text.\n\n    <!-- old --> x\n", "Text.\n\n    <!-- new --> x\n", ["code", "comments"]);
});

test("a lazy continuation line belongs to its block quote", () => {
  fails("> The quoted words\ncontinue on this line.\n\nProse.\n", "> The quoted words\ncarry on along this line.\n\nProse.\n", ["block_quotes"]);
  // A heading, a list, or a fence after a quote is not a lazy line.
  passes("> Quoted.\n# Heading\n\nSome really plain prose.\n", "> Quoted.\n# Heading\n\nSome plain prose.\n");
});

test("indented code blocks are locked", () => {
  fails("Text.\n\n    const a = 1;\n    const b = 2;\n", "Text.\n\n    const a = 1;\n    const c = 2;\n", ["code"]);
  fails("Text.\n\n    one line\n\n    after a blank\n", "Text.\n\n    one line\n\n    after the blank\n", ["code"]);
  // An indented line that continues a paragraph is prose.
  passes("A paragraph that is really\n    long and wrapped.\n", "A paragraph that is\n    long and wrapped.\n");
});

test("a single-quoted passage of any length is locked", () => {
  const long = (word) => `She wrote '${"many words of the passage ".repeat(12)}and ${word} at the end' that day.\n`;
  fails(long("this"), long("that"), ["quoted"]);
  const curly = (word) => `She wrote ‘${"many words of the passage ".repeat(12)}and ${word} at the end’ that day.\n`;
  fails(curly("this"), curly("that"), ["quoted"]);
});

test("a number keeps its sign", () => {
  fails("The change was -5 points.\n", "The change was 5 points.\n", ["numbers"]);
  fails("The change was −5 points.\n", "The change was +5 points.\n", ["numbers"]);
  passes("COVID-19 and pages 10-12 were very hard.\n", "COVID-19 and pages 10-12 were hard.\n");
});

test("a short paragraph can't be replaced; a typo in one can be fixed", () => {
  const replaced = fails("Long enough opening paragraph stays here.\n\nNo evidence.\n", "Long enough opening paragraph stays here.\n\nPenguins.\n");
  assert.deepEqual(replaced.paragraphs.replaced.map((r) => r.paragraph), ["P2"]);
  passes("Long enough opening paragraph stays here.\n\nRecieve.\n", "Long enough opening paragraph stays here.\n\nReceive.\n");
});
