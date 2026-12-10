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
