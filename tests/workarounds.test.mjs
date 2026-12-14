// workarounds.json lists each place where a skill routes around a tool: which tool, what's wrong with it, what
// the skill does instead, and what that costs. The suite's ops server reads it and shows it as tool debt, owned
// by each service's repository. This test keeps the list honest: each entry has the shape ops expects, names
// tools the skills use, and points at files that still carry the workaround.
// Run with `node --test`.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.join(import.meta.dirname, "..");
const file = JSON.parse(fs.readFileSync(path.join(ROOT, "workarounds.json"), "utf8"));
const toolsUsed = JSON.parse(fs.readFileSync(path.join(ROOT, "tools-used.json"), "utf8"));

// The cost kinds, as authoring-ops-mcp's brief (docs/dev-briefs/tool-workarounds.md) defines them.
const COST_KINDS = ["extra-call", "context", "judgment", "silent-miss", "degraded", "manual"];
const FIELDS = ["id", "service", "tools", "problem", "workaround", "wanted", "cost", "in", "issue"];
const TEXT_FIELDS = ["problem", "workaround", "wanted"];
const LISTS = ["tools", "cost", "in"];
const ISSUE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/;

const entries = file.workarounds;
const label = (w, i) => (typeof w?.id === "string" ? w.id : `entry ${i}`);

test("workarounds.json holds a workarounds list, and nothing else", () => {
  assert.ok(file && typeof file === "object" && !Array.isArray(file), "workarounds.json is an object");
  assert.deepEqual(Object.keys(file).filter((k) => k !== "workarounds"), [], "workarounds.json's only key is workarounds");
  assert.ok(Array.isArray(entries), "workarounds is a list");
});

test("each entry has the fields ops reads, and only those", () => {
  entries.forEach((w, i) => {
    const name = label(w, i);
    assert.ok(w && typeof w === "object" && !Array.isArray(w), `${name} is an object`);
    assert.deepEqual(Object.keys(w).filter((k) => !FIELDS.includes(k)), [], `${name} has a field ops doesn't read`);
    assert.match(w.id ?? "", /^[a-z0-9]+(-[a-z0-9]+)*$/, `${name}'s id is not a kebab-case slug`);
    assert.equal(typeof w.service, "string", `${name} names no service`);
    for (const field of TEXT_FIELDS) {
      assert.ok(typeof w[field] === "string" && w[field].trim(), `${name}'s ${field} is empty`);
    }
    for (const field of LISTS) {
      assert.ok(Array.isArray(w[field]) && w[field].length > 0, `${name}'s ${field} is not a non-empty list`);
      assert.ok(w[field].every((v) => typeof v === "string" && v), `${name}'s ${field} holds something other than names`);
      assert.equal(new Set(w[field]).size, w[field].length, `${name}'s ${field} names something twice`);
    }
    if ("issue" in w) assert.match(w.issue, ISSUE, `${name}'s issue is not a GitHub issue URL`);
  });
});

test("ids are unique", () => {
  const ids = entries.map((w) => w.id);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(twice, [], `ids used twice: ${twice.join(", ")}`);
});

test("each cost is one of the kinds", () => {
  for (const [i, w] of entries.entries()) {
    const unknown = w.cost.filter((c) => !COST_KINDS.includes(c));
    assert.deepEqual(unknown, [], `${label(w, i)} has cost kinds ${unknown.join(", ")}; use ${COST_KINDS.join(", ")}`);
  }
});

test("each tool is in tools-used.json under the entry's service", () => {
  for (const [i, w] of entries.entries()) {
    const listed = [...(toolsUsed.used?.[w.service] ?? []), ...(toolsUsed.mentioned?.[w.service] ?? [])];
    const missing = w.tools.filter((t) => !listed.includes(t));
    assert.deepEqual(missing, [], `${label(w, i)}: tools-used.json lists no ${missing.join(", ")} under ${w.service}`);
  }
});

test("each in file exists and names one of the entry's tools in backticks", () => {
  const root = fs.realpathSync(ROOT);
  for (const [i, w] of entries.entries()) {
    for (const rel of w.in) {
      const where = `${label(w, i)}'s in ${rel}`;
      const full = path.resolve(root, rel);
      assert.ok(full.startsWith(root + path.sep), `${where} is outside the repository`);
      assert.ok(fs.existsSync(full), `${where} does not exist`);
      // A link to a shared file is not another copy of the workaround: name the shared file once instead. Resolving
      // the whole path catches a link at any step (a linked folder as well as a linked file), so a path that passes
      // is where the file really is, inside the repository.
      assert.equal(fs.realpathSync(full), full, `${where} goes through a link; name the file it points to`);
      const text = fs.readFileSync(full, "utf8");
      const named = w.tools.filter((t) => text.includes(`\`${t}\``));
      assert.ok(named.length > 0, `${where} names none of ${w.tools.join(", ")} in backticks`);
    }
  }
});
