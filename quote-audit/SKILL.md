---
name: quote-audit
description: Audit saved quotes in the owner's quote store for one book, one concept, or one project tag, through the Authoring Portal MCP servers (holdings, corpus, quote). Checks transcribed or flagged quotes against newly held e-book text, finds short fragments that should be extended to read on their own, spots printed-page offsets and edited-volume chapter authors, flags duplicates and non-concept tags, and applies approved extensions (add_quote with extends) and fix proposals (propose_quote_fix) after one checkpoint. Use whenever the session has the portal's tools (names ending in find_work, search_quotes, read_book, propose_quote_fix) and the person asks to audit, clean up, verify, upgrade, deduplicate, or tidy saved quotes for a book, concept, or project. For collecting new quotes from an e-book, use quote-harvest; for checking a draft's quotes, draft-check.
---

# Quote audit

Over time a quote store collects debt: paper-book transcriptions whose e-book is now in the
library, `ocr_suspect` or `no_locator` flags waiting to be settled, short fragments that cut
off mid-thought, page-number offsets, duplicate saves, and free-text tags that never matched a
concept. You audit one bounded slice of the store, check every claim against the book files,
and apply only the fixes the owner approves.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, the two page
numbers, and how much of a passage to save. This skill also uses `get_book_outline` and
`propose_quote_fix`. Tool names carry a prefix that changes between sessions; find a tool by
the end of its name.

## Rules

- Work on one bounded slice at a time: one book, one concept, or one `project:<slug>` tag. If
  the owner asks broadly ("audit my quote store"), ask which book, concept, or project to
  start with rather than pulling the whole store.
- Never delete quotes (`quote-mcp` cannot delete quotes; list redundant or superseded ids for
  the owner to remove).
- Never silently rewrite a human-saved or promoted quote. Use `add_quote` with `extends` only
  on agent-saved verified fragments (and follow [library.md](library.md#how-much-to-save) if
  it answers `not-extendable`), and use `propose_quote_fix` for every wording, `page_label`,
  or `chapter_author` correction so a person accepts it.
- Never judge a passage from a search snippet: always `read_book` a page either side before
  proposing an extension or a wording fix.

## Switches

Read switches from the arguments as `name=value`; anything else is the scope.

| Switch | Default | Values |
|---|---|---|
| `mode` | `fix` | `fix`: audit, then ask once before applying approved `add_quote` (`extends`) and `propose_quote_fix` calls. `report`: strictly read-only audit |
| `limit` | `50` | maximum quotes to audit in one pass (page with `offset` if more exist, and say how many remain) |

## 1. Load the slice

Resolve the scope first:

- **One book.** `find_work` with the title, author, or key to get its `holdings`, `book_id`
  (if it has `holdings.text`), and `keys`. Then `search_quotes` with `work` (if that returns
  none when `holdings.quotes` is set, retry with `quote:<id>` from `keys.quote`, per
  [library.md](library.md#keys)).
- **One concept.** `list_concepts` and `get_concept` to confirm the `scheme:slug` key, then
  `search_quotes` with `concept`.
- **One project.** `search_quotes` with `tag: "project:<slug>"`.

Page with `offset` up to `limit` and note `total`. Call `get_quote` when a search row omits
full text, flags, or provenance needed for the checks below. For every work represented in the
slice, call `find_work` with its key so you know whether the library now holds `holdings.text`.

## 2. Run the five checks (read-only)

1. **Transcribed or flagged quotes whose work now has text.**
   Whenever a work has both `holdings.quotes` and `holdings.text`, check its `transcribed`
   quotes—prioritising any flagged `ocr_suspect` or `no_locator`, or graded below A:
   - `search_corpus` with `book_id` and two or three short four-to-six-word runs from the
     quote, then `read_book` a page either side of the hit.
   - Compare word for word and compare `locator` with `page_label` (or `section` for an EPUB).
   - Sort each result: **matches** (confirmable against the e-book), **differs** (show both
     versions and plan a `propose_quote_fix` with `rationale` and `evidence`), or **not
     found** (try another run and check `get_work` for another edition before reporting).
2. **Fragments that cannot stand alone.**
   Read each quote on its own. Flag any that begin mid-sentence or with a dangling reference
   ("This view…", "But…", "Yet…"), cut off a sentence before its turn, or omit an immediate
   qualification (per [library.md](library.md#how-much-to-save)). Where `holdings.text` exists,
   `read_book` a page either side and note the shortest complete-thought passage (usually two
   to five sentences) to propose via `add_quote` (`extends`).
3. **Printed-page offsets and edited volumes.**
   When auditing a PDF book with `holdings.text`, check `get_book_outline` or the printed
   contents pages against `page_label` on one or two chapter openings. A constant offset means
   every quote from that book carries the wrong `page_label`: plan batched `propose_quote_fix`
   calls naming the offset and citing the contents page and chapter opening as `evidence`.
   Likewise, in an edited volume, flag quotes attributed to the editor where the chapter has
   its own author (`propose_quote_fix` with `chapter_author`).
4. **Duplicates and overlapping saves.**
   Within each work, compare quotes for exact duplicates, near-duplicates, or a short quote
   whose words sit inside a longer saved quote. List each pair by id, locator, and first words
   for the owner to decide which to remove.
5. **Tags and concepts.**
   Check every quote's tags against `list_concepts`. Flag:
   - quotes with no concept tags at all (suggesting matching concept labels from the store)
   - free-text tags that match no concept (typos, near-synonyms of an existing concept, or
     project-only tags worth keeping as-is vs. cleaning up)

Do not pad findings. If a slice is clean, say so plainly and stop.

## 3. One checkpoint

If `mode=report`, or if nothing in step 2 calls for a write, present the audit report and stop.

Otherwise ask once, in a message complete in itself:

1. **Summary counts**: quotes audited (out of `total`), and counts for each of the five checks.
2. **Proposed extensions** (`add_quote` with `extends`): numbered list showing quote id, work,
   current text, proposed extended text, and why the fragment cannot stand alone.
3. **Proposed quote fixes** (`propose_quote_fix`): numbered list showing quote id, work,
   current wording / `page_label` / author, proposed value, and the `file_page` evidence.
4. **Manual items (not written by the agent)**: duplicate pairs to delete, unmatched tags to
   review, and quotes not found in the e-book.
5. **How to answer** ("all", "all except 2 and 5", "fixes only", "report only") and **that
   nothing has been written yet**.

## 4. Apply approved writes

- **Extensions.** Call `add_quote` with `work`, `text`, `file_page`, `extends` = the fragment
  id, and `request_id: "audit-ext-<id>"`. If it answers `not-extendable` (a person saved,
  edited, or promoted the quote), do not force it: either save a standalone verified quote
  with `comment` noting `"extends #<id>"` if the owner approved that fallback, or report it as
  needing manual editing.
- **Fix proposals.** Call `propose_quote_fix` for each approved wording, `page_label`, or
  `chapter_author` correction, including a clear `rationale` and exact `evidence` (book id,
  `file_page`, contents/chapter opening). Each proposal waits for the owner to accept.

Never invent wording to make a check pass; if `add_quote` refuses text due to PDF damage
(dropped ligatures), report the damage instead.

## 5. Hand over

- Scope audited (`N` of `total` quotes; offer to continue at the next `offset` if more remain)
- Extensions applied (quote ids and `extended` status) and any `not-extendable` fallbacks
- `propose_quote_fix` calls submitted and waiting for human acceptance
- Manual cleanup list for the owner: duplicate quote ids to remove, quotes not found in the
  e-book, and unmatched tags / untagged quotes
- Any damaged PDF text or edition mismatch encountered
