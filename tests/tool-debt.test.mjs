// Tests for scripts/tool-debt.mjs: repo resolution, worst-cost sorting, issue formatting,
// closed-issue state_reason classification, workaround-marker auditing, and CLI invocation.
// Run with `node --test`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  classifyIssueState,
  extractMarkers,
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

test("classifyIssueState marks only explicit completed closures as ready-to-retire", () => {
  const withIssue = { cost: ["silent-miss"], issue: "https://github.com/jmajerus/a-mcp/issues/1" };
  assert.equal(classifyIssueState(withIssue, { ok: true, state: "open", state_reason: null }), "open");
  assert.equal(classifyIssueState(withIssue, { ok: true, state: "closed", state_reason: "completed" }), "ready-to-retire");
  assert.equal(classifyIssueState(withIssue, { ok: true, state: "closed", state_reason: "not_planned" }), "closed-not-planned");
  assert.equal(classifyIssueState(withIssue, { ok: true, state: "closed", state_reason: "duplicate" }), "closed-duplicate");
  assert.equal(classifyIssueState(withIssue, { ok: true, state: "closed", state_reason: null }), "closed-unknown");
  assert.equal(classifyIssueState(withIssue, { ok: true, state: "closed", state_reason: "unexpected" }), "closed-unknown");
  assert.equal(classifyIssueState({ cost: ["silent-miss"] }, null), "needs-issue");
  assert.equal(classifyIssueState({ cost: ["extra-call"] }, null), "no-issue");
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

test("findUnlistedToolUsers flags paragraphs carrying workaround clues and ignores unrelated tool uses", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tool-debt-test-"));
  try {
    fs.mkdirSync(path.join(dir, "shared"));
    fs.mkdirSync(path.join(dir, "skill-carries"));
    fs.mkdirSync(path.join(dir, "skill-unrelated"));
    fs.writeFileSync(path.join(dir, "shared/library.md"), "If `foo_tool` returns none, retry with `keys.alt`.\n");
    fs.symlinkSync("../shared/library.md", path.join(dir, "skill-carries/library.md"));
    fs.writeFileSync(path.join(dir, "skill-carries/SKILL.md"), "Call `foo_tool`; if it returns none, retry with `keys.alt`.\n");
    fs.writeFileSync(path.join(dir, "skill-unrelated/SKILL.md"), "Call `foo_tool` to look up items.\n\nA retry on `other_tool` is safe.\n");

    const entries = [{
      id: "foo-quirk",
      service: "a-mcp",
      tools: ["foo_tool"],
      problem: "foo_tool misses primary keys.",
      workaround: "If foo_tool returns none, retry with keys.alt.",
      in: ["shared/library.md"],
      issue: "https://github.com/jmajerus/a-mcp/issues/1",
    }];

    assert.ok(extractMarkers(entries[0]).includes("keys.alt"));

    const all = findUnlistedToolUsers(dir, entries);
    assert.deepEqual(all, [{
      file: "skill-carries/SKILL.md",
      id: "foo-quirk",
      service: "a-mcp",
      tools: ["foo_tool"],
      markers: ["keys.alt", "retry", "returns none"],
      issue: "https://github.com/jmajerus/a-mcp/issues/1",
    }]);

    // Unrelated call to foo_tool (with "retry" only in a different paragraph) is not flagged.
    assert.deepEqual(findUnlistedToolUsers(dir, entries, ["skill-unrelated/SKILL.md"]), []);
    // Symlinked library.md is ignored even if passed in onlyFiles.
    assert.deepEqual(findUnlistedToolUsers(dir, entries, ["skill-carries/library.md"]), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI audit reports zero unlisted workaround copies on the current repository", () => {
  const res = spawnSync(process.execPath, [SCRIPT, "audit", "--strict"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stdout + res.stderr);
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
  // A fixture repository, so the test neither depends on which entries are live nor passes vacuously once the last
  // one is retired. The script finds its repository from its own location, so a copy of it runs against the fixture.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tool-debt-file-"));
  try {
    fs.mkdirSync(path.join(dir, "scripts"));
    fs.copyFileSync(SCRIPT, path.join(dir, "scripts/tool-debt.mjs"));
    const entry = {
      id: "foo-quirk",
      service: "quote-mcp",
      tools: ["foo_tool"],
      problem: "foo_tool misses primary keys.",
      workaround: "Retry with keys.alt.",
      wanted: "foo_tool accepts every key.",
      cost: ["extra-call", "silent-miss"],
      in: ["shared/library.md"],
      issue: "https://github.com/jmajerus/quote-mcp/issues/1",
    };
    const before = `${JSON.stringify({ workarounds: [entry] }, null, 2)}\n`;
    fs.writeFileSync(path.join(dir, "workarounds.json"), before);
    const res = spawnSync(process.execPath, [path.join(dir, "scripts/tool-debt.mjs"), "file", entry.id, "--force"], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    assert.ok(res.stdout.includes(`[dry-run] Would file issue in ${resolveRepo(entry.service)}`), res.stdout);
    assert.match(res.stdout, /## Workaround to drop once fixed/);
    assert.equal(fs.readFileSync(path.join(dir, "workarounds.json"), "utf8"), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
