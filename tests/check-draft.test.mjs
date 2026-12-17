// check-draft accepts a quote that uses part of its saved passage (an excerpt) and still refuses a
// quote whose words differ. Run with `node --test`. Needs pandoc on the PATH for the build step to count.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const CHECK = path.join(import.meta.dirname, "..", "scripts/check-draft.mjs");
const SAVED = { 1: "The first sentence sets it up. The middle sentence makes the claim. The last sentence qualifies it." };

const check = (body) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "check-draft-"));
  fs.writeFileSync(path.join(dir, "draft.md"), `---\ntitle: Test\n---\n\n${body}\n`);
  fs.writeFileSync(path.join(dir, "quotes.json"), JSON.stringify(SAVED));
  const run = spawnSync(process.execPath, [CHECK, path.join(dir, "draft.md"), "--quotes", path.join(dir, "quotes.json")], { encoding: "utf8" });
  return JSON.parse(run.stdout);
};

test("a block quote of the whole saved passage passes as it is", () => {
  const report = check(`<!-- quote 1 -->\n> ${SAVED[1]}`);
  assert.equal(report.ok, true, JSON.stringify(report, null, 2));
  assert.equal(report.quotes[0].excerpt, undefined);
});

test("a block quote of one run of the saved passage is an excerpt", () => {
  const report = check("<!-- quote 1 -->\n> The middle sentence makes the claim.");
  assert.equal(report.ok, true, JSON.stringify(report, null, 2));
  assert.equal(report.quotes[0].excerpt, true);
});

test("runs joined by an ellipsis, in order, are an excerpt", () => {
  const report = check("<!-- quote 1 -->\n> The first sentence sets it up. … The last sentence qualifies it.");
  assert.equal(report.ok, true, JSON.stringify(report, null, 2));
  assert.equal(report.quotes[0].excerpt, true);
});

test("runs out of order are not an excerpt", () => {
  const report = check("<!-- quote 1 -->\n> The last sentence qualifies it. … The first sentence sets it up.");
  assert.equal(report.ok, false);
  assert.match(report.quotes[0].problem, /differs/);
});

test("a run that starts partway through a word is not an excerpt", () => {
  const report = check("<!-- quote 1 -->\n> e middle sentence makes the claim.");
  assert.equal(report.ok, false);
  assert.match(report.quotes[0].problem, /differs/);
});

test("a run that ends partway through a word is not an excerpt", () => {
  const report = check("<!-- quote 1 -->\n> The middle sentence makes the cla.");
  assert.equal(report.ok, false);
  assert.match(report.quotes[0].problem, /differs/);
});

test("a run-in quote of part of a word is not an excerpt", () => {
  const report = check("<!-- quote 1 -->\nThe author calls it an “aim” and moves on.");
  assert.equal(report.ok, false);
  assert.match(report.quotes[0].problem, /does not appear/);
});

test("a block quote with a changed word differs", () => {
  const report = check("<!-- quote 1 -->\n> The middle sentence makes a claim.");
  assert.equal(report.ok, false);
  assert.match(report.quotes[0].problem, /differs/);
});

test("a run-in quote of one run of the saved passage is an excerpt", () => {
  const report = check("<!-- quote 1 -->\nThe author is direct: “The middle sentence makes the claim,” and moves on.");
  assert.equal(report.ok, true, JSON.stringify(report, null, 2));
  assert.equal(report.quotes[0].excerpt, true);
  assert.equal(report.quotes[0].text, "The middle sentence makes the claim,");
});

test("a run-in quote of other words fails", () => {
  const report = check("<!-- quote 1 -->\nThe author is direct: “The middle sentence makes no claim,” and moves on.");
  assert.equal(report.ok, false);
  assert.match(report.quotes[0].problem, /does not appear/);
});

// A piece that cites readings lists readings.json (CSL JSON items from readings-mcp) beside references.bib.
const checkWith = (frontMatter, files, body) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "check-draft-"));
  fs.writeFileSync(path.join(dir, "draft.md"), `---\ntitle: Test\n${frontMatter}\n---\n\n${body}\n`);
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  const run = spawnSync(process.execPath, [CHECK, path.join(dir, "draft.md")], { encoding: "utf8" });
  return JSON.parse(run.stdout);
};
const BIB = "@book{smith2020book,\n  title = {A Book},\n  author = {Smith, Ann},\n  year = {2020}\n}\n";
const CSL = JSON.stringify([{ id: "doe2025tyranny", type: "article-magazine", title: "The Tyranny of Metrics", author: [{ family: "Doe", given: "Jane" }], issued: { "date-parts": [[2025]] } }]);

test("citekeys are found in a CSL JSON bibliography beside a BibTeX one", () => {
  const report = checkWith("bibliography: [references.bib, readings.json]", { "references.bib": BIB, "readings.json": CSL },
    "As Smith says [@smith2020book, p. 4], and Doe agrees [@doe2025tyranny, para. 12].");
  assert.deepEqual(report.missing_from_bibliography, [], JSON.stringify(report, null, 2));
  assert.deepEqual(report.bibliography.map((b) => b.file), ["references.bib", "readings.json"]);
});

test("a key in neither bibliography is missing", () => {
  const report = checkWith("bibliography: [references.bib, readings.json]", { "references.bib": BIB, "readings.json": CSL },
    "Nobody said it [@nobody2020].");
  assert.equal(report.ok, false);
  assert.deepEqual(report.missing_from_bibliography, ["nobody2020"]);
});

test("a CSL JSON bibliography that does not parse fails the check", () => {
  const report = checkWith("bibliography: readings.json", { "readings.json": "[{ not json" }, "Doe agrees [@doe2025tyranny].");
  assert.equal(report.ok, false);
  assert.equal(report.bibliography[0].unreadable, true);
});
