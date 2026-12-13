// tools-used.json lists the MCP tools the skills call, by each service's own names (the portal adds a prefix).
// The suite's ops server reads it and reports when a service stops listing one, so a rename shows before a
// skill trips over it mid-run. This test keeps the list honest in one direction: every tool it names is one a
// skill names. The other direction (a tool a skill names that the list leaves out) needs the services' live
// listings, so the ops server checks that.
// Run with `node --test`.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.join(import.meta.dirname, "..");
// Three sections, each by service. core: tools the skills call through the skills' portal (authoring), which must
// have each one. extended: tools called only by skills that use another portal added beside it (such as
// authoring-ext); the ops server checks that some portal lists them, without forcing them into authoring.
// mentioned: tools the skills' text names but no skill calls (one a skill tells the owner to use), watched for
// renames with no portal requirement. A tool is in one section only.
const SECTIONS = ["core", "extended", "mentioned"];
const file = JSON.parse(fs.readFileSync(path.join(ROOT, "tools-used.json"), "utf8"));
const { core = {} } = file;

const skills = fs.readdirSync(ROOT).filter((d) => fs.existsSync(path.join(ROOT, d, "SKILL.md")));
// A skill's text is its SKILL.md and the Markdown beside it (a symlink to a shared file is read through).
const text = skills.flatMap((skill) => fs.readdirSync(path.join(ROOT, skill)).filter((f) => f.endsWith(".md"))
  .map((f) => fs.readFileSync(path.join(ROOT, skill, f), "utf8"))).join("\n");
const named = new Set([...text.matchAll(/`([a-z][a-z0-9_]*)`/g)].map((m) => m[1]));

test("tools-used.json has the sections core, extended, and mentioned, and nothing else", () => {
  assert.deepEqual(Object.keys(file).filter((k) => !SECTIONS.includes(k)), [], "tools-used.json's keys are core, extended, and mentioned");
  assert.ok(Object.keys(core).length > 0, "core names no service");
});

for (const section of SECTIONS) {
  test(`${section} maps services to tool names, each named in a skill`, () => {
    const by = file[section] ?? {};
    assert.ok(by && typeof by === "object" && !Array.isArray(by), `${section} is an object of services`);
    for (const [service, tools] of Object.entries(by)) {
      assert.match(service, /^[a-z][a-z0-9-]*$/, `${service} is not a service name`);
      assert.ok(Array.isArray(tools) && tools.length > 0, `${section}.${service} lists no tools`);
      assert.equal(new Set(tools).size, tools.length, `${section}.${service} lists a tool twice`);
      const unnamed = tools.filter((tool) => !named.has(tool));
      assert.deepEqual(unnamed, [], `no skill names ${unnamed.join(", ")}; drop it from ${section}.${service} or name it in the skill`);
    }
  });
}

test("a tool is in one section only", () => {
  const seen = new Map();
  for (const section of SECTIONS) {
    for (const [service, tools] of Object.entries(file[section] ?? {})) {
      for (const tool of tools) {
        const before = seen.get(`${service} ${tool}`);
        assert.equal(before, undefined, `${service}'s ${tool} is in both ${before} and ${section}`);
        seen.set(`${service} ${tool}`, section);
      }
    }
  }
});
