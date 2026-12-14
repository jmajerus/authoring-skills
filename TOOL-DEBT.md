# Tool debt: working around a tool, and retiring the workaround

Read this before you change a skill to route around a tool that is wrong or incomplete. The fields of
[workarounds.json](workarounds.json) and the meaning of each cost kind are in the [README](README.md#checks).

Patching the skill is the cheapest fix when you find the problem, but its cost comes back on every run. Each run
pays for the extra calls and the extra instructions, and an agent that misses the step can put a wrong answer in
the finished piece. workarounds.json keeps that cost visible and assigns it to the tool that should pay it.

## 1. Spot it

Ask: would a correct tool make this step unnecessary? If so, the step is tool debt. Typical signs are an extra
call, a retry with another key, a judgment the tool could make itself, or a result the agent must read with
suspicion (a note to check, a field to ignore).

A step forced by which portal a tool sits in (a tool that only `authoring-ext` exposes, say) is not tool debt.
That belongs to authoring-ops-mcp's suite config. Neither are editorial rules (like asking before a write or
saving a complete thought) or limits of the source material itself (an EPUB having no printed pages, or a damaged
scan): list only faults a tool can fix.

## 2. Record it

In the same commit as the skill change, add an entry to workarounds.json. If the same fault already has an entry,
extend it instead: add your file to `in`, and widen `cost` or `wanted` if they no longer cover it. Fill in `id`,
`service`, `tools`, `problem`, `workaround`, `wanted`, `cost`, and `in`.

- **`problem`**: what the tool does wrong, in one sentence its developer can act on.
- **`wanted`**: the tool behaviour that would let the skills drop the step. Make it specific enough to serve as
  the issue's acceptance criterion.
- **`cost`**: list every kind that applies. Check them worst first:
  1. `silent-miss`: would an agent that skips the step get a wrong or empty answer, with nothing to say so?
  2. `degraded`: is the result still worse than a fixed tool would give, even with the step?
  3. Then `judgment`, `manual`, `extra-call`, and `context`.
- **`in`**: every file that explicitly states or reminds the agent of the step (even when it also points to
  shared/library.md for details)—not skills that merely link library.md at the top. A symlinked copy of a shared
  file is not a separate copy: list the shared file once. Search the skills for other wordings of the same step
  before you settle the list.

`node --test` checks the entry's shape, its cost kinds, that its tools are in tools-used.json under its service,
and that each `in` file exists and names one of its tools.

**Example** (since retired; see step 6). `search_quotes` found nothing when given a non-Zotero key from
`holdings.quotes.work` (such as `calibre:<uuid>` or a book id like `main:412`), so when `holdings` said a work had
quotes and that search returned none, the skills retried with the work's `quote:<id>` from `keys.quote`. The step
was skipped easily, and skipping it reported "no saved quotes" for a work that had some, so the cost included
`silent-miss`:

```json
{
  "id": "search-quotes-by-quote-key",
  "service": "quote-mcp",
  "tools": ["search_quotes"],
  "problem": "search_quotes resolves only quote:<id> and zotero: keys as work, so the key holdings gives in holdings.quotes.work (such as calibre:<uuid>, or a book id like main:412) finds no quotes.",
  "workaround": "When holdings says a work has quotes and search_quotes returns none, retry with the quote:<id> from holdings' keys.quote.",
  "wanted": "search_quotes finds a work's quotes by any key holdings gives for it: zotero:…, calibre:<uuid>, a book id, a citekey, or quote:<id>.",
  "cost": ["extra-call", "silent-miss"],
  "in": ["shared/library.md", "book-brief/SKILL.md", "paper-brief/SKILL.md", "quote-audit/SKILL.md", "quote-harvest/SKILL.md"],
  "issue": "https://github.com/jmajerus/quote-mcp/issues/46"
}
```

## 3. File the issue

Every `silent-miss` or `degraded` entry needs an issue. For other entries, an issue is encouraged.

- File it in the repository whose code runs. For a forked service, that is the fork, not upstream. For example,
  zotero-mcp runs from jmajerus/zotero-mcp.
- In the body, restate `problem` and `wanted`, and name the skill files that carry the workaround.
- Put the issue's URL in the entry's `issue`.

`node scripts/tool-debt.mjs file <id>` previews the formatted issue body for the target repository (dry-run by
default); re-running with `--apply` creates it via `gh` and writes the returned URL into `workarounds.json`. Add
a concrete reproduction example to the issue afterward when helpful.

**Example.** [quote-mcp#46](https://github.com/jmajerus/quote-mcp/issues/46) gives a live case: the same work's
keys, one that finds its quote and two that don't. It names the cause, `workKey()`. It restates `wanted` as
the keys `search_quotes` should accept, and its "Workaround to drop" section names the skill files. When the
files change later, `in` is the list to trust; update the issue if you can.

## 4. Ship it

The entry reaches authoring-ops-mcp with the next skills tag (`vX.Y.Z` on main), which ops syncs automatically.

## 5. What ops does with it

- **Service page:** each service's page gets a Workarounds section, worst first. Each entry shows its cost pills,
  how many skill files carry it, and its issue with that issue's state. Each tool in the page's tool table links
  to its entry.
- **/tools:** a card reads "N workarounds in the skills, K that can harm the piece", and each affected tool row
  carries a `workaround` link to its entry on the service page.
- **Overview:** each service's workaround count links to its page.
- **`status` and `findings` MCP tools:** `status` (base portal) includes `workarounds: N` on each affected service;
  `findings` (`authoring-ext`) with `workarounds: true` returns the full list by service.

A workaround raises no finding just for being there. Findings, all of the drift kind, fire only when something
changes or needs a decision:

| Finding | When | Fixed in |
|---|---|---|
| `workarounds:no-issue:<id>` | A `silent-miss` or `degraded` entry has no `issue`. | The service's repository, or its fork. |
| `workarounds:tool-gone:<id>` | The service no longer lists a tool the entry names. If the tool was renamed, update the entry. If it was replaced, the workaround may no longer be needed. | This repository. |
| `workarounds:issue-closed:<id>` | The entry's issue is closed. Ops reads issue state hourly, or at once on a manual poll. | This repository (step 6). |

## 6. Retire it

Run `node scripts/tool-debt.mjs status` (or check `findings(workarounds: true)` through `authoring-ops-mcp`) to
see which entries have closed issues and each issue's `state_reason`. When an issue closes as completed, check
through the portal that the live tool does what `wanted` says. The closing commit alone is not enough. Then, in
one commit:

- remove the workaround from every file in `in`, grep for any remaining wording of it in other skill files, and
  delete the entry;
- update tools-used.json if the skills no longer call a tool;
- run `node --test` to confirm every file, link, and JSON list is clean.

An agent session connected to the Authoring Portal can run this retirement check and open the cleanup PR (see
[AGENTS.md](AGENTS.md)); keep the merge and tag manual. Then tag. The finding clears when ops syncs the tag.

If the fix is partial, narrow the entry instead: trim `cost`, `wanted`, and `in` to what is still true, file a
follow-up issue, and put its URL in `issue`.

If the issue closed without a fix:
- **Duplicate or superseded:** point `issue` at the open superseding issue.
- **Closed as not planned (accepted limitation):** drop the entry if it is no longer tracked as debt—removing
  `issue` alone on a `silent-miss` or `degraded` entry will immediately trigger `workarounds:no-issue:<id>`.

**Example.** quote-mcp#46 closed as completed, and ops raised `workarounds:issue-closed:search-quotes-by-quote-key`.

1. `find_work` for the work in the issue ("50 Algorithms Every Programmer Should Know") gave
   `holdings.quotes.work` as `calibre:…`. Through the portal, `search_quotes` with that key, with its book id
   (`main:412`), with a Zotero work's `zotero:` key, and with its citekey each found the work's quotes, as
   `wanted` asked.
2. The retry came out of library.md's Keys section and the steps in book-brief, paper-brief, quote-audit, and
   quote-harvest; a grep found no other wording of it; and the entry was deleted. The skills still call
   `search_quotes`, so tools-used.json stayed as it was.
3. `node --test` passed, and the change went to a PR for the owner to merge and tag.
