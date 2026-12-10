// compare-revision.mjs is the check copyedit and revision-pass run after applying edits: anything locked must come
// through unchanged, and the small words that carry a claim's strength must be reported where they changed.
// The fixtures are a trimmed copy of a real IASP essay (original.md) and a draft with harder cases (edge.md),
// each with revisions that should pass or fail.
// Everything runs twice: with Pandoc, when it is installed, and with the fallback scanner. Run with `node --test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test as nodeTest } from "node:test";

const ROOT = path.join(import.meta.dirname, "..");
const SCRIPT = path.join(ROOT, "scripts", "compare-revision.mjs");
const FIX = path.join(import.meta.dirname, "fixtures", "revision");

const changed = (report) => Object.entries(report.locked).filter(([, v]) => !v.same).map(([k]) => k).sort();
const HAS_PANDOC = !spawnSync("pandoc", ["--version"]).error;
const skip = HAS_PANDOC ? false : "Pandoc is not installed";

for (const mode of ["pandoc", "fallback"]) {
  const PANDOC = mode === "pandoc";
  const env = { ...process.env, COMPARE_REVISION_PARSER: PANDOC ? "" : "fallback" };
  const test = (name, run) => nodeTest(`${mode}: ${name}`, { skip: PANDOC && skip }, run);

  function compare(a, b) {
    const run = spawnSync(process.execPath, [SCRIPT, a, b], { encoding: "utf8", env });
    return { exit: run.status, report: run.stdout ? JSON.parse(run.stdout) : null };
  }
  const fixture = (name) => path.join(FIX, `${name}.md`);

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
    const run = spawnSync(process.execPath, [SCRIPT, "--paragraphs", fixture("edge")], { encoding: "utf8", env });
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

  test("a fence and its attributes are locked", () => {
    fails("::: {.note}\nText.\n:::\n", "::: {.note .insight}\nText.\n:::\n", ["fences"]);
    fails("::: {.note}\nText.\n:::\n\nMore.\n", "::: {.note}\nText.\n\nMore.\n:::\n", ["fences"]);
    // Spelling that Pandoc reads the same is no difference to it.
    if (PANDOC) return passes("::: {.note}\nText.\n:::\n", "::::  {.note}\nText.\n::::\n");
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
    // Pandoc prints '90s … writers' as a quotation, so that is what a reader sees, and it is locked.
    (PANDOC ? fails : passes)("In the '90s the really big writers' rooms grew.\n", "In the '90s the big writers' rooms grew.\n");
  });

  test("indented footnote definitions are locked", () => {
    fails("Text.[^n]\n\n  [^n]: A note checked against the e-book.\n", "Text.[^n]\n\n  [^n]: A note verified against the e-book.\n", ["footnotes"]);
  });

  test("a comment inside code is compared as written", () => {
    fails("Text.\n\n```html\n<!-- old -->\n```\n", "Text.\n\n```html\n<!-- new -->\n```\n", PANDOC ? ["code"] : ["code", "comments"]);
    fails("Text.\n\n    <!-- old --> x\n", "Text.\n\n    <!-- new --> x\n", PANDOC ? ["code"] : ["code", "comments"]);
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

  test("digits with a letter after them stay locked", () => {
    for (const [a, b] of [["1990s", "1980s"], ["5km", "50km"], ["3rd", "4th"]]) {
      fails(`It was the ${a} mark.\n`, `It was the ${b} mark.\n`, ["numbers"]);
    }
  });

  test("a comment is compared as written, spaces and all", () => {
    fails("Text.\n\n<!-- old -->\n", "Text.\n\n<!--  old -->\n", ["comments"]);
    fails("Some <!-- old --> text.\n", "Some <!--  old --> text.\n", ["comments"]);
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

  test("the report says which parser ran", () => {
    const { report } = compare(fixture("original"), fixture("same"));
    assert.equal(report.parser, mode);
    assert.equal(typeof report[PANDOC ? "pandoc_version" : "parser_note"], "string");
  });

  test("the paragraph map numbers a list or a table as one paragraph, as the comparison does", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "revision-"));
    const write = (name, last) => {
      fs.writeFileSync(path.join(dir, name), `Opening words.\n\n| a | b |\n|---|---|\n| c | d |\n\n- one\n- two\n\n${last} it may be.\n`);
      return path.join(dir, name);
    };
    const [a, b] = [write("a.md", "Perhaps"), write("b.md", "Surely")];
    const map = JSON.parse(spawnSync(process.execPath, [SCRIPT, "--paragraphs", a], { encoding: "utf8", env }).stdout);
    assert.deepEqual(map.map((p) => [p.paragraph, p.line]), [["P1", 1], ["P2", 3], ["P3", 7], ["P4", 10]]);
    assert.equal(compare(a, b).report.watched[0].paragraph, "P4");
  });
}

// What only Pandoc's parse can see.
const strict = (name, run) => nodeTest(`pandoc: ${name}`, { skip }, run);
function pandocCompare(a, b, env = { ...process.env, COMPARE_REVISION_PARSER: "" }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "revision-"));
  fs.writeFileSync(path.join(dir, "a.md"), a);
  fs.writeFileSync(path.join(dir, "b.md"), b);
  const run = spawnSync(process.execPath, [SCRIPT, path.join(dir, "a.md"), path.join(dir, "b.md")], { encoding: "utf8", env });
  return { exit: run.status, stderr: run.stderr, report: run.stdout ? JSON.parse(run.stdout) : null };
}

strict("each locked construct is caught, however it is written", () => {
  const cases = {
    "inline footnote": ["Text.^[A checked note.]", "Text.^[A verified note.]", ["footnotes"]],
    "footnote inside a block quote": ["> Quoted.[^n]\n\n[^n]: One.", "> Quoted.[^n]\n\n[^n]: Two.", ["footnotes"]],
    "code inside a list": ["- item\n\n  ```\n  old\n  ```", "- item\n\n  ```\n  new\n  ```", ["code"]],
    "math": ["So $x=1$ holds.", "So $x=2$ holds.", ["code"]],
    "block quote inside a list": ["- item\n\n  > old words", "- item\n\n  > new words", ["block_quotes"]],
    "span": ["Some [old]{.draft} words.", "Some [new]{.draft} words.", ["spans"]],
    "small capitals": ["Some [old]{.smallcaps} words.", "Some [new]{.smallcaps} words.", ["spans"]],
    "span attribute": ["Some [old]{.a} words.", "Some [old]{.b} words.", ["spans"]],
    "link title": ['See [it](http://a.b "Old").', 'See [it](http://a.b "New").', ["links"]],
    "image": ["See ![alt](a.png) here.", "See ![alt](b.png) here.", ["links"]],
    "citation suffix": ["As said [see @a, p. 4].", "As said [see @a, p. 5].", ["citations"]],
    "citation inside a quotation": ['He said "yes [@a]" then.', 'He said "yes [@b]" then.', ["citations", "quoted"]],
    "citation with brackets in it": ["So [@a, p. 4 [sic]; @b].", "So [@a, p. 4 [sic]; @c].", ["citations"]],
    "quotation across emphasis": ['He said "yes *and* no" then.', 'He said "yes *or* no" then.', ["quoted"]],
    "quotation Pandoc can't pair": ['*He said “yes* and no” then.', '*He said “yes* or no” then.', ["quoted"]],
    "raw HTML": ["Some <b>bold</b> words.", "Some <i>bold</i> words.", ["comments"]],
    "heading attributes": ["# Title {.old}\n\nText.", "# Title {.new}\n\nText.", ["headings"]],
    "dotted epigraph": ["::: note.epigraph\nOld words.\n:::", "::: note.epigraph\nNew words.\n:::", ["locked_paragraphs"]],
    "list inside a disclosure": ["::: {.note .disclosure}\n- old\n- words\n:::", "::: {.note .disclosure}\n- new\n- words\n:::", ["locked_paragraphs"]],
    "a number in a table": ["| a | b |\n|---|---|\n| c | 41 |", "| a | b |\n|---|---|\n| c | 42 |", ["numbers"]],
  };
  for (const [name, [a, b, kinds]] of Object.entries(cases)) {
    const same = pandocCompare(`${a}\n`, `${a}\n`);
    assert.equal(same.exit, 0, `${name}: an identical copy passes ${same.stderr}`);
    const { exit, report, stderr } = pandocCompare(`${a}\n`, `${b}\n`);
    assert.equal(exit, 1, `${name}: ${stderr}`);
    assert.deepEqual(changed(report), kinds, name);
  }
});

strict("a paragraph that opens with a bold link is found in the source", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "revision-"));
  fs.writeFileSync(path.join(dir, "a.md"), "# Title\n\n**[Read it](http://a.b)**, as it was.\n");
  const run = spawnSync(process.execPath, [SCRIPT, "--paragraphs", path.join(dir, "a.md")], { encoding: "utf8" });
  assert.equal(JSON.parse(run.stdout)[0].line, 3);
});

strict("every kind of block is read", () => {
  const doc = "Term\n:   Definition.\n\n| line one\n| line two\n\n1. loose\n\n2. list\n\n![Caption](a.png)\n\n" +
    "+---+\n| - a |\n+---+\n\n***\n\n<div>\n\nHTML div.\n\n</div>\n\nH~2~O x^2^ ~~gone~~ [u]{.underline}\n";
  const { exit, stderr } = pandocCompare(doc, doc);
  assert.equal(exit, 0, stderr);
});

strict("YAML in the body is compared, though Pandoc doesn't print it", () => {
  const draft = (v) => `Text.\n\n---\nkey: ${v}\n---\n\nMore.\n`;
  assert.equal(pandocCompare(draft("old"), draft("new")).exit, 1);
});

strict("only the prose counts in deciding whether a paragraph was replaced", () => {
  const quote = '"a long quotation that stays just as it was in both of the drafts"';
  const a = `The committee reported after eleven months of argument: ${quote}.\n`;
  const b = `Penguins swim remarkably beneath antarctic glaciers, whispering: ${quote}.\n`;
  assert.deepEqual(pandocCompare(a, b).report.paragraphs.replaced.map((p) => p.paragraph), ["P1"]);
  // A short lead-in to a long quotation can be reworded.
  assert.equal(pandocCompare(`She once argued that ${quote}.\n`, `She had argued: ${quote}.\n`).exit, 0);
});

strict("a footnote's number is not part of a .draft note", () => {
  const note = (cite) => `::: {.note .draft}\nCheck ${cite}.\n:::\n`;
  const { exit, report } = pandocCompare(`Text.\n\n${note("[@a]")}`, `Text.\n\n${note("[@z]")}\n${note("[@a]")}`);
  assert.equal(exit, 0);
  assert.equal(report.draft_notes.added, 1);
});

// A stand-in pandoc on an otherwise empty PATH.
function withPandoc(script) {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "pandoc-"));
  if (script) fs.writeFileSync(path.join(bin, "pandoc"), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return pandocCompare("Text.\n", "Text.\n", { PATH: bin });
}

nodeTest("without Pandoc the fallback scanner runs", () => {
  const { exit, report } = withPandoc(null);
  assert.equal(exit, 0);
  assert.equal(report.parser, "fallback");
});

nodeTest("a Pandoc whose AST the script doesn't know, or that fails, is an error, not a pass", () => {
  const version = 'if [ "$1" = --version ]; then echo "pandoc 9.9"; exit 0; fi';
  const newer = withPandoc(`${version}\necho '{"pandoc-api-version":[2,0],"meta":{},"blocks":[]}'`);
  assert.equal(newer.exit, 2);
  assert.match(newer.stderr, /version 2\.0/);
  const node = withPandoc(`${version}\necho '{"pandoc-api-version":[1,23,1],"meta":{},"blocks":[{"t":"Novel"}]}'`);
  assert.equal(node.exit, 2);
  assert.match(node.stderr, /Novel/);
  assert.equal(withPandoc(`${version}\nexit 3`).exit, 2);
  assert.equal(withPandoc(`${version}\necho nonsense`).exit, 2);
});
