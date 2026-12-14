# Working in authoring-skills

This repository holds the Authoring Portal's Agent Skills and the metadata files that
`authoring-ops-mcp` reads on every release tag (`vX.Y.Z`). Read [README.md](README.md) for the
skill inventory and [TOOL-DEBT.md](TOOL-DEBT.md) before patching around a faulty tool.

## Required files to keep in step

When editing or adding skills, update these in the **same commit** and run `node --test`:

- **`tools-used.json`** (`used` and `mentioned`): add or remove any MCP tool a skill starts or
  stops calling or naming. Portal ownership (`authoring` vs. `authoring-ext`) belongs to
  `authoring-ops-mcp`, not here.
- **`skill-groups.json`**: every skill folder with a `SKILL.md` must appear in exactly one group.
- **`workarounds.json`**: if a skill change routes around a faulty or incomplete tool (extra call,
  key retry, prose warning to guard against a bad return shape, manual fallback), record or extend
  its entry per [TOOL-DEBT.md](TOOL-DEBT.md). Do not record portal-placement rules, editorial
  rules, or source-material limits.
- **Front matter**: every `SKILL.md` must have `name` matching its folder and `description`
  <= 1024 characters. Relative links (including `library.md -> ../shared/library.md`) must resolve.

## Tool-debt commands and retirement workflow

- Check current debt and live GitHub issue states: `node scripts/tool-debt.mjs status`
- Preview or file a GitHub issue for an entry: `node scripts/tool-debt.mjs file <id>` (dry-run by
  default; pass `--apply` to create the issue and write its URL into `workarounds.json`)
- Check whether any skill names a tool with an open workaround without being in `in`:
  `node scripts/tool-debt.mjs audit`

### Retiring closed workarounds (with the Authoring Portal connected)

When asked to retire closed workarounds (or when `authoring-ops-mcp`'s `findings(workarounds: true)`
or `node scripts/tool-debt.mjs status` reports a closed issue):

1. Inspect each closed entry's `state_reason`:
   - **`completed`**: test `wanted` against the **live** MCP tool through the portal first (a
     closed issue alone does not confirm the fix is deployed or complete).
   - **`not_planned` / `duplicate`**: follow Step 6 of [TOOL-DEBT.md](TOOL-DEBT.md) (re-point to
     the superseding issue or confirm with the owner before dropping).
2. If the live tool satisfies `wanted`:
   - Remove the workaround from every file in `in`, and grep the repo for any remaining wording of
     the same step outside `in`.
   - Delete the entry from `workarounds.json` (or narrow `cost` / `wanted` / `in` and file a
     follow-up issue if the fix was partial).
   - Update `tools-used.json` if the skills no longer call or mention a tool.
3. Run `node --test` and open a PR for the owner to review, merge, and tag. Never auto-merge or
   tag without approval.
