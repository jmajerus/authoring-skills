// skill-groups.json puts the skills in named groups, in the order they're shown: the ops server's skills page and
// its list_skills follow it. Every skill folder is in exactly one group, and every skill a group names has a
// folder, so a new skill can't land without its group.
// Run with `node --test`.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.join(import.meta.dirname, "..");
const { groups } = JSON.parse(fs.readFileSync(path.join(ROOT, "skill-groups.json"), "utf8"));
const skills = fs.readdirSync(ROOT).filter((d) => fs.existsSync(path.join(ROOT, d, "SKILL.md")));

test("skill-groups.json lists named groups, each with skills", () => {
  assert.ok(Array.isArray(groups) && groups.length > 0, "groups is a list");
  const names = groups.map((g) => g.name);
  for (const g of groups) {
    assert.ok(typeof g.name === "string" && g.name.trim() === g.name && g.name, `${JSON.stringify(g.name)} is not a group name`);
    assert.ok(g.about === undefined || (typeof g.about === "string" && g.about.trim().length > 0), `${g.name}'s about is not text`);
    assert.ok(Array.isArray(g.skills) && g.skills.length > 0, `${g.name} has no skills`);
    assert.equal(new Set(g.skills).size, g.skills.length, `${g.name} lists a skill twice`);
  }
  assert.equal(new Set(names).size, names.length, "a group name is used twice");
});

test("every skill is in exactly one group", () => {
  for (const skill of skills) {
    const in_ = groups.filter((g) => g.skills.includes(skill)).map((g) => g.name);
    assert.equal(in_.length, 1, `${skill} is in ${in_.length ? in_.join(" and ") : "no group"}`);
  }
});

test("every skill a group names is here", () => {
  const unknown = groups.flatMap((g) => g.skills.filter((s) => !skills.includes(s)).map((s) => `${s} (${g.name})`));
  assert.deepEqual(unknown, [], `no folder for ${unknown.join(", ")}`);
});
