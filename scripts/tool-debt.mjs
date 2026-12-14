#!/usr/bin/env node
// Helper for managing tool debt in workarounds.json (see TOOL-DEBT.md).
// Subcommands:
//   node scripts/tool-debt.mjs status [--offline] [--json]
//   node scripts/tool-debt.mjs file <id> [--repo owner/repo] [--apply] [--force]
//   node scripts/tool-debt.mjs audit [--base <git-ref>] [--strict] [--markdown]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = path.join(import.meta.dirname, "..");

/** Cost severity order, worst first (matches authoring-ops-mcp and TOOL-DEBT.md). */
export const COST_ORDER = ["silent-miss", "degraded", "judgment", "manual", "extra-call", "context"];
export const HARMFUL_COSTS = new Set(["silent-miss", "degraded"]);

/** Default GitHub repository owner for suite services (including forks such as jmajerus/zotero-mcp). */
export const DEFAULT_OWNER = "jmajerus";

/** Known overrides when a service's running repo does not match `${DEFAULT_OWNER}/${service}`. */
export const SERVICE_REPOS = {
  "zotero-mcp": "jmajerus/zotero-mcp",
};

/** Resolve the GitHub `owner/repo` where an issue for `service` should be filed. */
export function resolveRepo(service, explicit) {
  if (explicit) return explicit;
  return SERVICE_REPOS[service] ?? `${DEFAULT_OWNER}/${service}`;
}

/** Parse owner/repo and number from a GitHub issue URL, or return undefined. */
export function parseIssueUrl(url) {
  const m = typeof url === "string" ? url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)$/) : null;
  return m ? { repo: m[1], number: Number(m[2]) } : undefined;
}

/** Rank of the worst cost kind on an entry (lower is worse). */
export function worstCostRank(entry) {
  const ranks = (entry.cost ?? []).map((c) => {
    const i = COST_ORDER.indexOf(c);
    return i === -1 ? COST_ORDER.length : i;
  });
  return ranks.length ? Math.min(...ranks) : COST_ORDER.length;
}

/** Sort workaround entries worst cost first, then by number of skill files carrying them, then id. */
export function sortWorkarounds(entries) {
  return [...entries].sort((a, b) =>
    worstCostRank(a) - worstCostRank(b)
    || (b.in?.length ?? 0) - (a.in?.length ?? 0)
    || a.id.localeCompare(b.id));
}

/** Format a GitHub issue title and body from a workarounds.json entry. */
export function formatIssue(entry) {
  const tools = entry.tools.map((t) => `\`${t}\``).join(", ");
  const title = `${entry.tools.join(", ")}: ${entry.id.replace(/-/g, " ")}`;
  const files = entry.in.map((f) => `- [ ] \`${f}\``).join("\n");
  const costs = entry.cost.map((c) => `\`${c}\``).join(", ");
  const body = [
    "## Problem",
    "",
    entry.problem,
    "",
    "## Wanted",
    "",
    entry.wanted,
    "",
    "## Current skill workaround",
    "",
    entry.workaround,
    "",
    `- **Service:** \`${entry.service}\``,
    `- **Tools:** ${tools}`,
    `- **Cost:** ${costs}`,
    `- **Tracked as:** \`${entry.id}\` in \`jmajerus/authoring-skills\` (\`workarounds.json\`)`,
    "",
    "## Workaround to drop once fixed",
    "",
    files,
    "",
    "*(When this issue closes, `authoring-ops-mcp` raises `workarounds:issue-closed:" + entry.id + "` so `authoring-skills` can verify `wanted` against the live tool and retire the workaround.)*",
  ].join("\n");
  return { title, body };
}

/** Workaround-specific prose cues used alongside dotted/colon identifiers and quoted phrases. */
const CUE_PHRASES = [
  "loose-match",
  "loose match",
  "looser match",
  "fallback",
  "retry",
  "returns none",
  "different number",
  "never report",
  "never be reported",
  "count equal to",
  "there may be more",
];

const normalizeText = (s) => s.toLowerCase().replace(/`/g, "").replace(/\s+/g, " ");

/**
 * Extract workaround-specific markers from an entry's `workaround` and `problem` text so `audit`
 * flags files that appear to carry the workaround itself rather than any unrelated call to the tool.
 */
export function extractMarkers(entry) {
  const toolSet = new Set((entry.tools ?? []).map((t) => t.toLowerCase()));
  const src = `${entry.workaround ?? ""} ${entry.problem ?? ""}`;
  const markers = new Set();

  // Dotted or colon-scoped identifiers (e.g. work.id, keys.quote, quote:<id>, holdings.quotes.work).
  for (const m of src.matchAll(/\b[a-z][a-z0-9_]*[.:][a-z0-9_<>:.-]+/gi)) {
    const tok = m[0].replace(/[.,;:]+$/, "").toLowerCase();
    if (!toolSet.has(tok) && tok !== "zotero:" && tok.length >= 5) markers.add(tok);
  }
  // Quoted phrases in the workaround text (e.g. "there may be more").
  for (const m of (entry.workaround ?? "").matchAll(/"([^"]{5,})"/g)) {
    markers.add(normalizeText(m[1]));
  }
  // Recognized workaround cue phrases present in the entry.
  const norm = normalizeText(src);
  for (const cue of CUE_PHRASES) {
    if (norm.includes(cue)) {
      markers.add(cue);
      if (cue.includes("-")) markers.add(cue.replace(/-/g, " "));
      if (cue.includes(" ")) markers.add(cue.replace(/ /g, "-"));
    }
  }
  return [...markers].sort();
}

/** Classify a workaround entry's action status from its issue field and GitHub issue state/state_reason. */
export function classifyIssueState(entry, issueInfo, { offline = false } = {}) {
  const harmful = (entry.cost ?? []).some((c) => HARMFUL_COSTS.has(c));
  if (!entry.issue) return harmful ? "needs-issue" : "no-issue";
  if (offline) return "unchecked";
  if (!issueInfo?.ok) return `error: ${issueInfo?.error ?? "unknown"}`;
  if (issueInfo.state === "open") return "open";
  if (issueInfo.state === "closed") {
    if (issueInfo.state_reason === "completed") return "ready-to-retire";
    if (issueInfo.state_reason === "not_planned") return "closed-not-planned";
    if (issueInfo.state_reason === "duplicate") return "closed-duplicate";
    return "closed-unknown";
  }
  return `unknown-state: ${issueInfo.state}`;
}

/**
 * Find skill Markdown files (not symlinks) that appear to carry a workaround—a paragraph naming one
 * of the entry's tools in backticks AND matching a workaround-specific marker—without being listed
 * in that workaround's `in` array. Optionally restrict to `onlyFiles` (repo-relative paths).
 */
export function findUnlistedToolUsers(root, entries, onlyFiles) {
  const realRoot = fs.realpathSync(root);
  const candidates = [];

  if (onlyFiles) {
    for (const rel of onlyFiles) {
      const full = path.resolve(realRoot, rel);
      if (!full.startsWith(realRoot + path.sep) || !fs.existsSync(full)) continue;
      if (fs.lstatSync(full).isSymbolicLink()) continue;
      if (!rel.endsWith(".md")) continue;
      if (rel === "shared/library.md" || /^[^/]+\/SKILL\.md$/.test(rel)) candidates.push(rel);
    }
  } else {
    if (fs.existsSync(path.join(realRoot, "shared/library.md"))) candidates.push("shared/library.md");
    for (const name of fs.readdirSync(realRoot).sort()) {
      const skillMd = path.join(realRoot, name, "SKILL.md");
      if (fs.existsSync(skillMd) && !fs.lstatSync(skillMd).isSymbolicLink()) {
        candidates.push(`${name}/SKILL.md`);
      }
    }
  }

  const hits = [];
  for (const rel of [...new Set(candidates)].sort()) {
    const paragraphs = fs.readFileSync(path.join(realRoot, rel), "utf8").split(/\n\s*\n/);
    for (const entry of entries) {
      if (entry.in.includes(rel)) continue;
      const markers = extractMarkers(entry);
      if (!markers.length) continue;
      const matchedTools = new Set();
      const matchedMarkers = new Set();
      for (const para of paragraphs) {
        const paraTools = entry.tools.filter((t) => para.includes(`\`${t}\``));
        if (!paraTools.length) continue;
        const norm = normalizeText(para);
        const paraMarkers = markers.filter((m) => norm.includes(m));
        if (!paraMarkers.length) continue;
        for (const t of paraTools) matchedTools.add(t);
        for (const m of paraMarkers) matchedMarkers.add(m);
      }
      if (matchedMarkers.size) {
        hits.push({
          file: rel,
          id: entry.id,
          service: entry.service,
          tools: [...matchedTools],
          markers: [...matchedMarkers].sort(),
          issue: entry.issue ?? null,
        });
      }
    }
  }
  return hits;
}

/** Read GitHub issue state and state_reason via `gh api`. */
function fetchIssueState(url) {
  const parsed = parseIssueUrl(url);
  if (!parsed) return { ok: false, error: "invalid issue URL" };
  const res = spawnSync("gh", ["api", `repos/${parsed.repo}/issues/${parsed.number}`], { encoding: "utf8" });
  if (res.status !== 0) {
    return { ok: false, error: (res.stderr || res.stdout || "gh api failed").trim().split("\n")[0] };
  }
  try {
    const data = JSON.parse(res.stdout);
    return { ok: true, state: data.state, state_reason: data.state_reason ?? null, title: data.title ?? null };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function loadWorkarounds(root) {
  const file = path.join(root, "workarounds.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  return { file, data, entries: data.workarounds ?? [] };
}

function changedFilesSince(root, baseRef) {
  const res = spawnSync("git", ["-C", root, "diff", "--name-only", `${baseRef}...HEAD`], { encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`git diff against ${baseRef} failed: ${(res.stderr || "").trim()}`);
  }
  return res.stdout.split("\n").map((s) => s.trim()).filter(Boolean);
}

function cmdStatus(root, args) {
  const offline = args.includes("--offline");
  const asJson = args.includes("--json");
  const { entries } = loadWorkarounds(root);
  const sorted = sortWorkarounds(entries);

  const rows = sorted.map((entry) => {
    const harmful = entry.cost.some((c) => HARMFUL_COSTS.has(c));
    const issueInfo = entry.issue && !offline ? fetchIssueState(entry.issue) : null;
    const action = classifyIssueState(entry, issueInfo, { offline });
    return {
      id: entry.id,
      service: entry.service,
      tools: entry.tools,
      cost: entry.cost,
      harmful,
      files: entry.in.length,
      in: entry.in,
      issue: entry.issue ?? null,
      ...(issueInfo ? { issue_state: issueInfo.ok ? issueInfo.state : null, state_reason: issueInfo.ok ? issueInfo.state_reason : null } : {}),
      action,
    };
  });

  if (asJson) {
    console.log(JSON.stringify({ total: rows.length, harmful: rows.filter((r) => r.harmful).length, workarounds: rows }, null, 2));
    return 0;
  }

  console.log(`Tool debt: ${rows.length} workarounds (${rows.filter((r) => r.harmful).length} silent-miss/degraded)\n`);
  for (const r of rows) {
    const statusTag = r.action === "ready-to-retire" ? "READY TO RETIRE (closed/completed)"
      : r.action === "closed-not-planned" ? "CLOSED NOT PLANNED (drop or re-file)"
        : r.action === "closed-duplicate" ? "CLOSED DUPLICATE (update issue URL)"
          : r.action === "closed-unknown" ? "CLOSED (unknown reason — inspect manually)"
            : r.action === "needs-issue" ? "NEEDS ISSUE (harmful cost)"
              : r.action;
    console.log(`- ${r.id} [${r.service}: ${r.tools.join(", ")}]`);
    console.log(`  cost: ${r.cost.join(", ")} · files: ${r.files} · status: ${statusTag}`);
    if (r.issue) console.log(`  issue: ${r.issue}`);
  }
  return 0;
}

function cmdFile(root, args) {
  const apply = args.includes("--apply");
  const force = args.includes("--force");
  const repoIdx = args.indexOf("--repo");
  const explicitRepo = repoIdx !== -1 ? args[repoIdx + 1] : undefined;
  const id = args.find((a, i) => !a.startsWith("--") && (repoIdx === -1 || i !== repoIdx + 1));
  if (!id) {
    console.error("Usage: node scripts/tool-debt.mjs file <id> [--repo owner/repo] [--apply] [--force]");
    return 2;
  }
  const { file, data, entries } = loadWorkarounds(root);
  const entry = entries.find((w) => w.id === id);
  if (!entry) {
    console.error(`No workaround with id "${id}". Known ids: ${entries.map((w) => w.id).join(", ")}`);
    return 2;
  }
  if (entry.issue && !force) {
    console.error(`${id} already has issue ${entry.issue} (pass --force to file another).`);
    return 1;
  }
  const repo = resolveRepo(entry.service, explicitRepo);
  const { title, body } = formatIssue(entry);

  if (!apply) {
    console.log(`[dry-run] Would file issue in ${repo}\n`);
    console.log(`Title: ${title}\n`);
    console.log(body);
    console.log(`\nRe-run with --apply to create the issue and record its URL in workarounds.json.`);
    return 0;
  }

  const res = spawnSync("gh", ["issue", "create", "--repo", repo, "--title", title, "--body", body], { encoding: "utf8" });
  if (res.status !== 0) {
    console.error((res.stderr || res.stdout || "gh issue create failed").trim());
    return 1;
  }
  const url = res.stdout.trim().split("\n").pop()?.trim();
  if (!parseIssueUrl(url)) {
    console.error(`Issue created, but could not parse URL from gh output: ${res.stdout}`);
    return 1;
  }
  entry.issue = url;
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Created ${url} and recorded it in workarounds.json.`);
  return 0;
}

function cmdAudit(root, args) {
  const baseIdx = args.indexOf("--base");
  const baseRef = baseIdx !== -1 ? args[baseIdx + 1] : undefined;
  const strict = args.includes("--strict");
  const markdown = args.includes("--markdown");
  const { entries } = loadWorkarounds(root);
  const onlyFiles = baseRef ? changedFilesSince(root, baseRef) : undefined;
  const hits = findUnlistedToolUsers(root, entries, onlyFiles);

  if (!hits.length) {
    if (!markdown) console.log(baseRef ? `No changed skill files outside workarounds.json's \`in\` lists.` : `Every skill file naming a workaround tool is already listed in \`in\`.`);
    return 0;
  }

  if (markdown) {
    console.log("### Tool-debt notice\n");
    console.log("The following skill file(s) appear to carry an existing workaround from `workarounds.json` but are not in its `in` list. Check whether they should be added to `in`:\n");
    console.log("| File | Workaround | Matched clues | Issue |");
    console.log("|---|---|---|---|");
    for (const h of hits) {
      console.log(`| \`${h.file}\` | \`${h.id}\` (\`${h.service}\`) | ${h.markers.map((m) => `\`${m}\``).join(", ")} | ${h.issue ?? "—"} |`);
    }
  } else {
    console.log(`Found ${hits.length} skill file(s) carrying workaround clues outside \`in\`:`);
    for (const h of hits) {
      console.log(`- ${h.file}: ${h.id} (${h.service}; matched ${h.markers.join(", ")})`);
    }
  }
  return strict ? 1 : 0;
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "-h" || cmd === "--help") {
    console.log("Usage:");
    console.log("  node scripts/tool-debt.mjs status [--offline] [--json]");
    console.log("  node scripts/tool-debt.mjs file <id> [--repo owner/repo] [--apply] [--force]");
    console.log("  node scripts/tool-debt.mjs audit [--base <git-ref>] [--strict] [--markdown]");
    process.exit(0);
  }
  if (cmd === "status") process.exit(cmdStatus(DEFAULT_ROOT, rest));
  if (cmd === "file") process.exit(cmdFile(DEFAULT_ROOT, rest));
  if (cmd === "audit") process.exit(cmdAudit(DEFAULT_ROOT, rest));
  console.error(`Unknown subcommand "${cmd}". Run with --help for usage.`);
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
