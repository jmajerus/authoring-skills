// Tests for scripts/tool-debt.mjs: repo resolution, worst-cost sorting, issue formatting,
// unlisted-file auditing, and offline/dry-run CLI invocation.
// Run with `node --test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  findUnlistedToolUsers,
  formatIssue,
  parseIssueUrl,
  resolveRepo,
  sortWorkarounds,
} from "../scripts/tool-debt.mjs";

const ROOT = path.join(import.meta.dirname, "..");
const SCRIPT = path.join(ROOT, "scripts/tool-debt.mjs");

test("resolveRepo maps suite services and forks, and honours explicit override", () => {
  assert.equal(resolveRepo("quote-mcp"), "jmajerus/quote-mcp");
  assert.equal(resolveRepo("zotero-mcp"), "jmajerus/zotero-mcp");
  assert.equal(resolveRepo("corpus-mcp", "other/fork"), "other/fork");
});

test("parseIssueUrl extracts repo and issue number only from GitHub issue URLs", () => {
  assert.deepEqual(parseIssueUrl("https://github.com/jmajerus/quote-mcp/issues/46"), { repo: "jmajerus/quote-mcp", number: 46 });
  assert.equal(parseIssueUrl("https://github.com/jmajerus/quote-mcp/pull/46"), undefined);
  assert.equal(parseIssueUrl("not-a-url"), undefined);
});

test("sortWorkarounds orders by worst cost, then file count, then id", () => {
  const sorted = sortWorkarounds([
    { id: "b-context", cost: ["context"], in: ["a.md", "b.md", "c.md"] },
    { id: "a-silent", cost: ["extra-call", "silent-miss"], in: ["a.md"] },
    { id: "c-silent-many", cost: ["silent-miss"], in: ["a.md", "b.md"] },
    { id: "d-degraded", cost: ["degraded"], in: ["a.md"] },
  ]);
  assert.deepEqual(sorted.map((w) => w.id), ["c-silent-many", "a-silent", "d-degraded", "b-context"]);
});

test("formatIssue produces actionable title and body with checklist for every in file", () => {
  const { title, body } = formatIssue({
    id: "search-quotes-by-quote-key",
    service: "quote-mcp",
    tools: ["search_quotes"],
    problem: "search_quotes rejects calibre keys.",
    workaround: "Retry with quote:<id>.",
    wanted: "Accept any key holdings gives.",
    cost: ["extra-call", "silent-miss"],
    in: ["shared/library.md", "book-brief/SKILL.md"],
  });
  assert.equal(title, "search_quotes: search quotes by quote key");
  assert.match(body, /## Problem\n\nsearch_quotes rejects calibre keys\./);
  assert.match(body, /## Wanted\n\nAccept any key holdings gives\./);
  assert.match(body, /- \[ \] `shared\/library\.md`/);
  assert.match(body, /- \[ \] `book-brief\/SKILL\.md`/);
  assert.match(body, /workarounds:issue-closed:search-quotes-by-quote-key/);
});

test("findUnlistedToolUsers flags real files naming a workaround tool outside `in` and skips symlinks", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tool-debt-test-"));
  try {
    fs.mkdirSync(path.join(dir, "shared"));
    fs.mkdirSync(path.join(dir, "skill-a"));
    fs.mkdirSync(path.join(dir, "skill-b"));
    fs.writeFileSync(path.join(dir, "shared/library.md"), "Call `foo_tool` carefully.\n");
    fs.symlinkSync("../shared/library.md", path.join(dir, "skill-a/library.md"));
    fs.writeFileSync(path.join(dir, "skill-a/SKILL.md"), "Read library.md. Calls `foo_tool`.\n");
    fs.writeFileSync(path.join(dir, "skill-b/SKILL.md"), "Calls `other_tool` only.\n");

    const entries = [{
      id: "foo-quirk",
      service: "a-mcp",
      tools: ["foo_tool"],
      in: ["shared/library.md"],
      issue: "https://github.com/jmajerus/a-mcp/issues/1",
    }];

    const all = findUnlistedToolUsers(dir, entries);
    assert.deepEqual(all, [{
      file: "skill-a/SKILL.md",
      id: "foo-quirk",
      service: "a-mcp",
      tools: ["foo_tool"],
      issue: "https://github.com/jmajerus/a-mcp/issues/1",
    }]);

    // Scoped to only untouched file returns nothing.
    assert.deepEqual(findUnlistedToolUsers(dir, entries, ["skill-b/SKILL.md"]), []);
    // Symlinked library.md is ignored even if passed in onlyFiles.
    assert.deepEqual(findUnlistedToolUsers(dir, entries, ["skill-a/library.md"]), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI status --offline --json reports all workarounds.json entries", () => {
  const res = spawnSync(process.execPath, [SCRIPT, "status", "--offline", "--json"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  const parsed = JSON.parse(res.stdout);
  const { workarounds } = JSON.parse(fs.readFileSync(path.join(ROOT, "workarounds.json"), "utf8"));
  assert.equal(parsed.total, workarounds.length);
  assert.ok(parsed.workarounds.every((w) => w.action === "unchecked" || w.action === "needs-issue" || w.action === "no-issue"));
});

test("CLI file --force prints dry-run preview without modifying workarounds.json", () => {
  const before = fs.readFileSync(path.join(ROOT, "workarounds.json"), "utf8");
  const res = spawnSync(process.execPath, [SCRIPT, "file", "search-quotes-by-quote-key", "--force"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[dry-run\] Would file issue in jmajerus\/quote-mcp/);
  assert.match(res.stdout, /## Workaround to drop once fixed/);
  assert.equal(fs.readFileSync(path.join(ROOT, "workarounds.json"), "utf8"), before);
});
