---
name: ghost-publish
description: Prepare, check, save, or re-render a finished IASP Markdown essay on the owner's Ghost site through the Authoring Portal MCP server (iasp), requiring authoring-ext beside authoring. Checks or updates front-matter AI disclosure (ai_disclosure, including migrating legacy .ai.json sidecars), validates the piece (validate_markdown), saves or revises a Ghost draft (publish_to_ghost, never publishing live), inspects an existing post's status and body fingerprint (get_ghost_post), and dry-runs then applies renderer updates safely (rerender_ghost_post) after one checkpoint. Use whenever the session has authoring-ext's publishing tools and the person asks to send an essay to Ghost, update a Ghost draft, check a Ghost post, set AI disclosure, or re-render a Ghost post after an IASP update. For wiring a human draft into IASP first, use portal-prepare.
---

# Ghost publish

This skill takes any finished IASP Markdown piece—whether drafted by a person and wired with
`portal-prepare`, or drafted by `portal-article`, `book-review`, or `review-essay`—and handles
its Ghost lifecycle safely: AI disclosure, validation, saving or revising a Ghost draft,
checking a post's live status, and re-rendering existing posts after an IASP renderer upgrade.

This skill **requires the `authoring-ext` portal connected beside `authoring`** for
`publish_to_ghost`, `get_ghost_post`, `rerender_ghost_post`, and `ai_disclosure`, alongside
`validate_markdown` and `render_document` from `authoring`. If `authoring-ext` is not
connected, say so plainly and stop (you can still validate or render a local `ghost` preview
with `validate_markdown` / `render_document` if the owner wants). Tool names carry a prefix
that changes between sessions; find a tool by the end of its name.

## Rules

- **`publish_to_ghost` only ever writes drafts.** A person reviews the draft at `preview_url`
  and publishes it in Ghost. Published or scheduled posts are refused by `publish_to_ghost`—to
  revise content on a published post, the owner must unpublish it in Ghost first, then you
  revise the draft and they republish.
- **Concept Clusters essays:** If the essay is a Concept Clusters catalogue essay or a puzzle's
  extended lesson *and* the session has Concept Clusters' `save_essay`, stop and tell the owner
  to use `save_essay` instead (Concept Clusters keeps the source and calls `publish_to_ghost`
  with its stamped `credit`). Otherwise, pass `for: { kind: "catalogue" | "puzzle", id }` so
  Ghost's webhook links the essay automatically when published.
- **Always validate before sending to Ghost** (`validate_markdown`), and **always dry-run
  re-renders first** (`rerender_ghost_post` with `apply: false`).
- **One checkpoint before every write** (`ai_disclosure` `update`/`migrate`,
  `publish_to_ghost`, or `rerender_ghost_post` with `apply: true`).

## Switches

Read switches from the arguments as `name=value`; anything else is the article path/source or
post id.

| Switch | Default | Values |
|---|---|---|
| `mode` | `draft` | `draft`: check disclosure, validate, and save/revise a Ghost draft. `status`: read-only check via `get_ghost_post`. `rerender`: dry-run and (if approved) apply `rerender_ghost_post` after a renderer change. `disclosure`: inspect/update/migrate AI disclosure only |
| `stage` | `final` | `final` or `draft` IASP build stage |
| `csl` | server default | optional citation style (default is the server's Ghost footnote style, normally `chicago-notes-bibliography`; pass `chicago-author-date` for parenthetical citations) |

## Mode 1: Save or revise a Ghost draft (`mode=draft`, default)

1. **Inspect AI disclosure.**
   - For an article on disk, call `ai_disclosure` with `article` and `action: "get"` to preview
     the printed disclosure block, its `source` (`statement`, `legacy`, `credit`, or `none`),
     and any warnings (such as a deprecated `.ai.json` sidecar that can be migrated into front
     matter with `action: "migrate"`).
   - If the piece has no disclosure configured yet (or the owner wants to set or change
     `placement`, `statement`, or `technical_note`), prepare an `ai_disclosure` `update` (or
     `migrate`) call for the checkpoint.
   - Note: if a caller passes `credit: { provenance, placement? }` to `publish_to_ghost`, that
     replaces front-matter `provenance` and `ai-disclosure`.
2. **Validate the IASP source.**
   - Call `validate_markdown` on `source` / `markdown` with `stage`.
   - If validation reports errors (broken quote markers, missing citations, malformed blocks),
     stop and hand them back rather than sending a broken draft to Ghost. Surface any warnings
     at the checkpoint.
3. **Check existing post state (when revising a known `post_id`).**
   - Call `get_ghost_post` with `post_id` to confirm its `status` (must be `draft`, not
     `published` or `scheduled`) and compare `body_sha256` against any saved `rendered_sha256`
     so you warn the owner before replacing edits made directly in Ghost.
4. **One checkpoint.** Show:
   - Action: **create new Ghost draft** or **revise existing draft (`post_id`)**
   - Title, excerpt (≤300 chars), tags (note: passing `tags` replaces the post's tags; omitting
     uses front-matter tags or preserves an existing draft's tags), `stage`, `csl`, and any
     `for` target (`catalogue` / `puzzle`)
   - AI disclosure preview (plus any planned `ai_disclosure` `update` / `migrate` edit)
   - Validation summary (clean, or exact warnings) and any Ghost-edit warning if `body_sha256`
     drifted
   - How to answer ("publish draft", "update disclosure and publish draft", "change tags to …",
     "cancel") and **that nothing has been written to Ghost yet**.
5. **Apply once approved.**
   - Run any approved `ai_disclosure` `update` / `migrate` call first, then call
     `publish_to_ghost` (`source` or `markdown`, plus approved `title`, `post_id`, `excerpt`,
     `tags`, `for`, `stage`, `bibliography`/`bibtex_content`, `csl`, `credit`).
   - Hand back `preview_url`, `editor_url`, `url_when_published`, `id` (`post_id`),
     `rendered_sha256`, and `iasp` (`vocabulary` and `renderer`), reminding the owner to keep
     `id` and `rendered_sha256` beside the source for future revisions or re-renders.

## Mode 2: Check post status (`mode=status`)

Call `get_ghost_post` (`post_id`) and report `status`, `title`, `slug`, `url`, `custom_excerpt`,
`reading_time`, `tags`, `updated_at`, and `body_sha256`. If the owner supplied a saved
`rendered_sha256`, state plainly whether the post matches it or was edited in Ghost. Strictly
read-only.

## Mode 3: Re-render after an IASP renderer update (`mode=rerender`)

1. **Dry-run first.** Call `rerender_ghost_post` with `post_id`, `markdown`, `rendered_sha256`,
   `apply: false`, and the same `stage`, `bibliography`/`bibtex_content`, `csl`, and `credit`
   the post was originally rendered with.
2. **Read the outcome:**
   - `unchanged` or `not in Ghost` — report it and stop.
   - `edited in Ghost` — stop and tell the owner that a person edited the body in Ghost; those
     edits belong in the Markdown source before saving again.
   - `text would change` — refused on a published post; report the exact first difference and
     explain that content changes go through unpublish → revise → publish in Ghost.
   - `would update` — present one checkpoint summarizing the post, its status (noting that
     updating a `published` post fires Ghost's `post.published.edited` webhook), and confirming
     words and links are unchanged.
3. **Apply once approved.** Call `rerender_ghost_post` with `apply: true` and the identical
   arguments, then hand back the updated `rendered_sha256` and `iasp` edition to save for the
   next re-render.

## Mode 4: AI disclosure only (`mode=disclosure`)

Call `ai_disclosure` (`action: "get"`) to inspect front matter and preview the printed block.
If changes or `.ai.json` migration are needed, show the exact proposed `placement`,
`statement`, and `technical_note` at one checkpoint, apply once approved (`action: "update"` or
`action: "migrate"`), and show the resulting preview.
