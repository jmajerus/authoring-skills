// compare-prepared.mjs is the check portal-prepare runs after wiring a human-written draft:
// prose, quotations, headings, code, links, spans, existing citations, original footnotes,
// comments, .draft notes, and existing front matter must come through untouched while IASP
// structure, quote markers, citekeys, provenance footnotes, and approved notes are added.
// Runs twice: with Pandoc (when installed) and with the fallback scanner. Run with `node --test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test as nodeTest } from "node:test";

const ROOT = path.join(import.meta.dirname, "..");
const SCRIPT = path.join(ROOT, "scripts", "compare-prepared.mjs");
const FIX = path.join(import.meta.dirname, "fixtures", "prepare");

const HAS_PANDOC = !spawnSync("pandoc", ["--version"]).error;
const skip = HAS_PANDOC ? false : "Pandoc is not installed";

for (const mode of ["pandoc", "fallback"]) {
  const PANDOC = mode === "pandoc";
  const env = { ...process.env, COMPARE_PREPARED_PARSER: PANDOC ? "" : "fallback" };
  const test = (name, run) => nodeTest(`${mode}: ${name}`, { skip: PANDOC && skip }, run);

  function compare(a, b) {
    const run = spawnSync(process.execPath, [SCRIPT, a, b], { encoding: "utf8", env });
    return { exit: run.status, stderr: run.stderr, report: run.stdout ? JSON.parse(run.stdout) : null };
  }

  function compareText(a, b) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "prepare-"));
    fs.writeFileSync(path.join(dir, "a.md"), a);
    fs.writeFileSync(path.join(dir, "b.md"), b);
    return compare(path.join(dir, "a.md"), path.join(dir, "b.md"));
  }

  const fixture = (name) => path.join(FIX, `${name}.md`);

  test("an identical copy passes with no wiring reported", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "prepare-"));
    const copy = path.join(dir, "copy.md");
    fs.copyFileSync(fixture("original"), copy);
    const { exit, report } = compare(fixture("original"), copy);
    assert.equal(exit, 0);
    assert.equal(report.ok, true);
    assert.equal(report.parser, mode);
    assert.equal(report.added_wiring.article_wrapper, false);
    assert.equal(report.added_wiring.references_heading, false);
    assert.equal(report.added_wiring.quote_markers, 0);
    assert.equal(report.added_wiring.citations, 0);
    assert.equal(report.added_wiring.footnotes, 0);
    assert.deepEqual(report.replaced_citations, []);
  });

  test("a properly wired IASP copy passes and audits all added wiring", () => {
    const { exit, report } = compare(fixture("original"), fixture("prepared_ok"));
    assert.equal(exit, 0, JSON.stringify(report, null, 2));
    assert.equal(report.ok, true);
    assert.equal(report.prose.same, true);
    assert.equal(report.quotes.same, true);
    assert.equal(report.front_matter.ok, true);
    assert.deepEqual(report.front_matter.original_keys_changed, []);
    assert.deepEqual(report.front_matter.original_keys_removed, []);
    assert.equal(report.added_wiring.article_wrapper, true);
    assert.equal(report.added_wiring.references_heading, true);
    assert.equal(report.added_wiring.quote_markers, 3);
    assert.equal(report.added_wiring.citations, 3);
    assert.equal(report.added_wiring.footnotes, 3);
    assert.equal(report.added_wiring.iasp_blocks.length, 3);
    assert.equal(report.added_wiring.iasp_blocks[0].wraps_existing_quote, true);
    assert.equal(report.replaced_citations.length, 2);
    assert.equal(report.replaced_citations[0].removed, "(Lerner, p. 107)");
    assert.equal(report.replaced_citations[0].added, "[@lerner1985, p. 107]");
    assert.match(report.replaced_citations[1].removed, /Miller/);
    assert.equal(report.replaced_citations[1].added, "[@miller2012, chap. 3]");
  });

  test("silent prose edits and altered numbers fail", () => {
    const { exit, report } = compare(fixture("original"), fixture("prepared_prose_bad"));
    assert.equal(exit, 1);
    assert.equal(report.ok, false);
    assert.equal(report.prose.same, false);
    assert.deepEqual(report.prose.changed.map((c) => c.paragraph), ["P1", "P2"]);
  });

  test("a changed quotation fails quotes while keeping prose.same true", () => {
    const { exit, report } = compare(fixture("original"), fixture("prepared_quote_changed"));
    assert.equal(exit, 1);
    assert.equal(report.ok, false);
    assert.equal(report.prose.same, true);
    assert.equal(report.quotes.same, false);
    assert.equal(report.quotes.changed.length, 1);
    assert.equal(report.quotes.changed[0].kind, "inline");
    assert.equal(report.quotes.changed[0].paragraph, "P1");
  });

  test("merging, splitting, dropping, or reordering paragraphs fails", () => {
    const orig = "First paragraph stays here.\n\nSecond paragraph stays here.\n";
    assert.equal(compareText(orig, "First paragraph stays here. Second paragraph stays here.\n").exit, 1);
    assert.equal(compareText(orig, "First paragraph.\n\nStays here.\n\nSecond paragraph stays here.\n").exit, 1);
    assert.equal(compareText(orig, "First paragraph stays here.\n").exit, 1);
    assert.equal(compareText(orig, "Second paragraph stays here.\n\nFirst paragraph stays here.\n").exit, 1);
  });

  test("headings must survive; trailing ## References is allowed, other added headings fail", () => {
    const orig = "# Title\n\nOpening text.\n\n## Section\n\nMore text.\n";
    assert.equal(compareText(orig, `${orig}\n## References\n`).exit, 0);
    assert.equal(compareText(orig, "# New Title\n\nOpening text.\n\n## Section\n\nMore text.\n").exit, 1);
    assert.equal(compareText(orig, "# Title\n\n### Added Subtitle\n\nOpening text.\n\n## Section\n\nMore text.\n").exit, 1);
    assert.equal(compareText(orig, "# Title\n\nOpening text.\n\nMore text.\n").exit, 1);
  });

  test("existing IASP notes in the original are checked in place, not skipped", () => {
    const orig = "Opening.\n\n::: {.note .scope}\nMy own scope note.\n:::\n";
    const ok = "::: {.article}\n\nOpening.\n\n::: {.note .scope}\nMy own scope note.\n:::\n\n::: {.note .context}\nAdded context.\n:::\n\n## References\n\n:::\n";
    const edited = "::: {.article}\n\nOpening.\n\n::: {.note .scope}\nMy revised scope note.\n:::\n\n## References\n\n:::\n";
    const dropped = "::: {.article}\n\nOpening.\n\n## References\n\n:::\n";

    const rOk = compareText(orig, ok);
    assert.equal(rOk.exit, 0, JSON.stringify(rOk.report, null, 2));
    assert.equal(rOk.report.added_wiring.iasp_blocks.length, 1);
    assert.deepEqual(rOk.report.added_wiring.iasp_blocks[0].classes, [".note", ".context"]);

    assert.equal(compareText(orig, edited).exit, 1);
    assert.equal(compareText(orig, dropped).exit, 1);
  });

  test("existing .draft notes must survive verbatim", () => {
    const orig = "Prose.\n\n::: {.note .draft}\nKeep *this* note.\n:::\n";
    assert.equal(compareText(orig, `::: {.article}\n\n${orig}\n## References\n\n:::\n`).exit, 0);
    assert.equal(compareText(orig, "::: {.article}\n\nProse.\n\n::: {.note .draft}\nKeep this note.\n:::\n\n:::\n").exit, 1);
    assert.equal(compareText(orig, "::: {.article}\n\nProse.\n\n:::\n").exit, 1);
  });

  test("front matter preserves existing keys, allows removing bibliography and adding IASP keys", () => {
    const orig = "---\ntitle: Draft\nauthor: John\nbibliography: refs.bib\n---\n\nText.\n";
    const ok = "---\ntitle: \"Draft\"\nauthor: \"John\"\nversion: \"0.1.0\"\nlink-citations: true\ncorpus-project: draft\n---\n\nText.\n";
    const rOk = compareText(orig, ok);
    assert.equal(rOk.exit, 0, JSON.stringify(rOk.report, null, 2));
    assert.equal(rOk.report.front_matter.bibliography_removed, true);

    const badAuthor = "---\ntitle: Draft\nauthor: Someone Else\n---\n\nText.\n";
    assert.equal(compareText(orig, badAuthor).exit, 1);
    const droppedAuthor = "---\ntitle: Draft\n---\n\nText.\n";
    assert.equal(compareText(orig, droppedAuthor).exit, 1);
  });

  test("partially cited drafts keep existing citekeys and markers while adding new ones", () => {
    const orig = "<!-- quote 1 -->\nAs Lerner notes, \"blame is a discharge\" [@lerner1985, p. 107] and Miller adds \"anxiety drives it\" (Miller, p. 12).\n";
    const ok = "<!-- quote 1 -->\n<!-- quote 2 -->\nAs Lerner notes, \"blame is a discharge\" [@lerner1985, p. 107] and Miller adds \"anxiety drives it\" [@miller2012, p. 12].[^m]\n\n[^m]: Miller, p. 12.\n";
    const rOk = compareText(orig, ok);
    assert.equal(rOk.exit, 0, JSON.stringify(rOk.report, null, 2));
    assert.equal(rOk.report.added_wiring.citations, 1);
    assert.equal(rOk.report.added_wiring.quote_markers, 1);
    assert.equal(rOk.report.replaced_citations.length, 1);

    // Changing an existing citation fails.
    const badCite = orig.replace("[@lerner1985, p. 107]", "[@lerner1985, p. 108]");
    assert.equal(compareText(orig, badCite).exit, 1);

    // Changing an existing quote marker fails.
    const badMarker = orig.replace("<!-- quote 1 -->", "<!-- quote 99 -->");
    assert.equal(compareText(orig, badMarker).exit, 1);
  });

  test("American and British quote punctuation shifts pass only when a citation is added", () => {
    const am = 'She wrote, "words matter."\n';
    const br = 'She wrote, "words matter".\n';
    const wired = '<!-- quote 1 -->\nShe wrote, "words matter" [@a2020, p. 1].[^1]\n\n[^1]: Note.\n';
    assert.equal(compareText(am, wired).exit, 0);
    assert.equal(compareText(br, wired).exit, 0);
    // Dropping the period without adding a citation fails.
    assert.equal(compareText(am, 'She wrote, "words matter"\n').exit, 1);
  });

  test("removing a parenthetical without an added citation, or replacing prose parentheticals, fails", () => {
    const orig = "This claim (which matters greatly) holds true.\n";
    assert.equal(compareText(orig, "This claim holds true.\n").exit, 1);
    assert.equal(compareText(orig, "This claim [@a2020] holds true.\n").exit, 1);
    assert.equal(compareText("The system (which launched in 1999) broke.\n", "The system [@a2020] broke.\n").exit, 1);
    assert.equal(compareText("Some think so (Not everyone agrees with this).\n", "Some think so [@a2020].\n").exit, 1);
    assert.equal(compareText("This claim holds true here.\n", "This claim [@a2020] here.\n").exit, 1);
    // Non-citation trailing dash or parenthetical inside a block quote also fails.
    assert.equal(compareText("> Quoted words.\n> — which nobody expected.\n", "> Quoted words.\n> [@a2020]\n").exit, 1);
    assert.equal(compareText("> Quoted words (which nobody expected).\n", "> Quoted words.\n> [@a2020]\n").exit, 1);
    // Recognizable informal citation forms pass and are audited.
    for (const cite of ["(Lerner 1985)", "(*The Dance of Anger*, p. 74)", "(ibid., p. 12)", "(Harriet Lerner)", "(Miller, 44-45)"]) {
      const r = compareText(`The point stands ${cite}.\n`, "The point stands [@lerner1985].\n");
      assert.equal(r.exit, 0, `expected ${cite} to pass`);
      assert.equal(r.report.replaced_citations[0].removed, cite);
    }
    const bqAttr = compareText("> Quoted words.\n> — Harriet Lerner, The Dance of Anger\n", "> Quoted words.\n> [@lerner1985]\n");
    assert.equal(bqAttr.exit, 0, JSON.stringify(bqAttr.report, null, 2));
  });

  test("an original ::: {.article} wrapper and its attributes must survive untouched", () => {
    const wrapped = '::: {#main .article lang="en"}\n\n# Title\n\nProse here.\n\n:::\n';
    const same = '::: {#main .article lang="en"}\n\n# Title\n\nProse here.\n\n## References\n\n:::\n';
    const unwrapped = "# Title\n\nProse here.\n\n## References\n";
    const changedAttr = "::: {.article}\n\n# Title\n\nProse here.\n\n## References\n\n:::\n";

    const ok = compareText(wrapped, same);
    assert.equal(ok.exit, 0, JSON.stringify(ok.report, null, 2));
    assert.equal(ok.report.preserved.article_wrapper.same, true);
    assert.equal(ok.report.added_wiring.article_wrapper, false);

    const drop = compareText(wrapped, unwrapped);
    assert.equal(drop.exit, 1);
    assert.equal(drop.report.preserved.article_wrapper.same, false);

    const alter = compareText(wrapped, changedAttr);
    assert.equal(alter.exit, 1);
    assert.equal(alter.report.preserved.article_wrapper.same, false);
  });

  test("existing footnotes, links, code, and comments must survive; arbitrary new comments fail", () => {
    const orig = "<!-- keep -->\nSee [it](https://example.org) and `x = 1`.[^a]\n\n[^a]: Original note.\n";
    const ok = "<!-- keep -->\n<!-- quote 5 -->\nSee [it](https://example.org) and `x = 1` [@k, p. 2].[^a][^b]\n\n[^a]: Original note.\n\n[^b]: Added note.\n";
    assert.equal(compareText(orig, ok).exit, 0);
    assert.equal(compareText(orig, orig.replace("Original note.", "Edited note.")).exit, 1);
    assert.equal(compareText(orig, orig.replace("https://example.org", "https://example.com")).exit, 1);
    assert.equal(compareText(orig, orig.replace("`x = 1`", "`x = 2`")).exit, 1);
    assert.equal(compareText(orig, orig.replace("<!-- keep -->", "<!-- changed -->")).exit, 1);
    assert.equal(compareText(orig, `<!-- stray -->\n${orig}`).exit, 1);
  });

  test("multi-paragraph block quotes, lists, tables, and two run-in quotes in one paragraph pass", () => {
    const orig = [
      "> First quoted paragraph.",
      ">",
      "> Second quoted paragraph.",
      "",
      'Both "first words" (Author A, p. 1) and "second words" (Author B, p. 2) appear here.',
      "",
      "- one item",
      "- two items",
      "",
      "| col | val |",
      "|---|---|",
      "| a | 42 |",
      "",
    ].join("\n");
    const wired = [
      "::: {.article}",
      "",
      "<!-- quote 1 -->",
      "> First quoted paragraph.",
      ">",
      "> Second quoted paragraph.[^q1]",
      "> [@book1, p. 10]",
      "",
      "<!-- quote 2 -->",
      "<!-- quote 3 -->",
      'Both "first words" [@a, p. 1][^q2] and "second words" [@b, p. 2][^q3] appear here.',
      "",
      "- one item",
      "- two items",
      "",
      "| col | val |",
      "|---|---|",
      "| a | 42 |",
      "",
      "[^q1]: Book 1, p. 10.",
      "",
      "[^q2]: Author A, p. 1.",
      "",
      "[^q3]: Author B, p. 2.",
      "",
      "## References",
      "",
      ":::",
      "",
    ].join("\n");
    const r = compareText(orig, wired);
    assert.equal(r.exit, 0, JSON.stringify(r.report, null, 2));
    assert.equal(r.report.added_wiring.quote_markers, 3);
    assert.equal(r.report.added_wiring.citations, 3);
    assert.equal(r.report.replaced_citations.length, 2);

    // Changing a table cell or a list item fails.
    assert.equal(compareText(orig, wired.replace("| a | 42 |", "| a | 43 |")).exit, 1);
    assert.equal(compareText(orig, wired.replace("- two items", "- three items")).exit, 1);
  });
}

// Error handling & fallback detection.
function withPandoc(script) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "prepare-pandoc-"));
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  if (script) fs.writeFileSync(path.join(bin, "pandoc"), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "a.md"), "Text.\n");
  fs.writeFileSync(path.join(dir, "b.md"), "Text.\n");
  const run = spawnSync(process.execPath, [SCRIPT, path.join(dir, "a.md"), path.join(dir, "b.md")], {
    encoding: "utf8",
    env: { PATH: bin },
  });
  return { exit: run.status, stderr: run.stderr, report: run.stdout ? JSON.parse(run.stdout) : null };
}

nodeTest("without Pandoc the fallback scanner runs", () => {
  const { exit, report } = withPandoc(null);
  assert.equal(exit, 0);
  assert.equal(report.parser, "fallback");
});

nodeTest("unknown Pandoc AST version, unknown node, or Pandoc error exits 2", () => {
  const version = 'if [ "$1" = --version ]; then echo "pandoc 9.9"; exit 0; fi';
  assert.equal(withPandoc(`${version}\necho '{"pandoc-api-version":[2,0],"meta":{},"blocks":[]}'`).exit, 2);
  assert.equal(withPandoc(`${version}\necho '{"pandoc-api-version":[1,23,1],"meta":{},"blocks":[{"t":"Novel"}]}'`).exit, 2);
  assert.equal(withPandoc(`${version}\nexit 3`).exit, 2);
});

nodeTest("same file or missing file exits 2", () => {
  const same = spawnSync(process.execPath, [SCRIPT, path.join(FIX, "original.md"), path.join(FIX, "original.md")], { encoding: "utf8" });
  assert.equal(same.status, 2);
  const missing = spawnSync(process.execPath, [SCRIPT, path.join(FIX, "nope.md"), path.join(FIX, "original.md")], { encoding: "utf8" });
  assert.equal(missing.status, 2);
});
