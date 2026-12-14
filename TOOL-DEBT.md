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
That belongs to authoring-ops-mcp's suite config.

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
- **`in`**: every file that tells the agent to take the step, including a skill that does so by pointing to
  shared/library.md. A symlinked copy of a shared file is not a separate copy: list the shared file once. Search
  the skills for other wordings of the same step before you settle the list.

`node --test` checks the entry's shape, its cost kinds, that its tools are in tools-used.json under its service,
and that each `in` file exists and names one of its tools.

**Example.** `search_quotes` finds nothing when given the work key that holdings hands out, so the skills retry
with the work's `quote:<id>`. The step is skipped easily, and skipping it reports "no saved quotes" for a work
that has some, so the cost includes `silent-miss`:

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
- **/tools:** a card reads "N workarounds in the skills, K that can harm the piece".
- **Overview:** each service's workaround count links to its page.
- **`findings` MCP tool:** call it with `workarounds: true` to get the list by service.

A workaround raises no finding just for being there. Findings, all of the drift kind, fire only when something
changes or needs a decision:

| Finding | When | Fixed in |
|---|---|---|
| `workarounds:no-issue:<id>` | A `silent-miss` or `degraded` entry has no `issue`. | The service's repository, or its fork. |
| `workarounds:tool-gone:<id>` | The service no longer lists a tool the entry names. If the tool was renamed, update the entry. If it was replaced, the workaround may no longer be needed. | This repository. |
| `workarounds:issue-closed:<id>` | The entry's issue is closed. Ops reads issue state hourly, or at once on a manual poll. | This repository (step 6). |

## 6. Retire it

When the issue closes, check through the portal that the live tool does what `wanted` says. The closing commit
alone is not enough. Then, in one commit:

- remove the workaround from every file in `in`, and delete the entry;
- update tools-used.json if the skills no longer call a tool.

Then tag. The finding clears when ops syncs the tag.

If the fix is partial, narrow the entry instead: trim `cost`, `wanted`, and `in` to what is still true, file a
follow-up issue, and put its URL in `issue`.

**Example.** When quote-mcp#46 closes, ops raises `workarounds:issue-closed:search-quotes-by-quote-key`.

1. Call `find_work` for the work in the issue ("50 Algorithms Every Programmer Should Know"). Then call
   `search_quotes` with its `holdings.quotes.work` key (`calibre:…`), and again with its book id (`main:412`).
   Both should find its quote.
2. If they do, delete the retry from library.md's Keys section and from the steps in book-brief, paper-brief,
   quote-audit, and quote-harvest, and delete the entry. The skills still call `search_quotes`, so
   tools-used.json stays as it is.
3. Commit, and tag.
