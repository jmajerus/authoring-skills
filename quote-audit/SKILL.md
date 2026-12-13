---
name: quote-audit
description: Audit saved quotes in the owner's quote store for one book, paper, concept, project tag, or quote-mcp worklist queue, through the Authoring Portal MCP servers (holdings, corpus, papers, quote), using authoring-ext beside authoring when attached. Checks transcribed or flagged quotes against e-book text and indexed paper PDFs, finds short fragments to extend, spots PDF page offsets and edited-volume chapter authors, flags duplicates and tag debt, and applies approved writes after one checkpoint (pin_page_labels, add_quote with extends, propose_quote_fix, update_quote, and explicitly approved delete_quote for agent-saved duplicates). Use whenever the session has the portal's tools (find_work, search_quotes, read_book, read_paper, propose_quote_fix) and the person asks to audit, clean up, verify, deduplicate, or work through saved quotes. For collecting new quotes, use quote-harvest; for checking a draft, draft-check.
---

# Quote audit

Over time a quote store collects debt: paper-book transcriptions whose e-book is now in the
library, `ocr_suspect`, `no_locator`, or `anchor_lost` flags waiting to be settled, short
fragments that cut off mid-thought, PDF page-number offsets, duplicate saves, and free-text
tags that never matched a concept. You audit one bounded slice of the store, check every claim
against the book files, and apply only the fixes the owner approves.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, the two page
numbers, and how much of a passage to save. This skill also uses `get_book_outline` and
`propose_quote_fix` from the base portal, and works best with the `authoring-ext` portal
connected beside `authoring` for `worklist`, `pin_page_labels`, `update_quote`, and
`delete_quote`. If `authoring-ext` is not attached, proceed with the base portal tools and list
any book-level page pins, tag updates, or deletions under **Manual items** instead. Tool names
carry a prefix that changes between sessions; find a tool by the end of its name.

## Rules

- Work on one bounded slice at a time: one book, one concept, one `project:<slug>` tag, or one
  `worklist` queue. If the owner asks broadly ("audit my quote store"), call `worklist` with no
  `queue` (when available) to show the queue counts and ask which queue, book, concept, or
  project to start with rather than pulling the whole store.
- Never delete quotes without explicit per-item approval at the checkpoint. `delete_quote` only
  removes quotes an agent saved (`add_quote`) or that came from `corpus-mcp`; quotes imported
  from a Zotero note or the old site cannot be deleted by an agent (list those for the owner to
  remove).
- Never silently rewrite a human-saved or promoted quote. Use `add_quote` with `extends` only
  on agent-saved verified fragments (and follow [library.md](library.md#how-much-to-save) if
  it answers `not-extendable`), and use `propose_quote_fix` for every wording, single-quote
  `page_label`, or `chapter_author` correction so a person accepts it.
- Never remove a `private` tag (only a person may take it off).
- Never judge a passage from a search snippet: always `read_book` a page either side before
  proposing an extension, a wording fix, or a `pin_page_labels` range.

## Switches

Read switches from the arguments as `name=value`; anything else is the scope.

| Switch | Default | Values |
|---|---|---|
| `mode` | `fix` | `fix`: audit, then ask once before applying approved writes. `report`: strictly read-only audit |
| `limit` | `50` | maximum quotes to audit in one pass (page with `offset` if more exist, and say how many remain) |

## 1. Load the slice

Resolve the scope first:

- **Worklist queue** (requires `authoring-ext` `worklist`). Call `worklist` with no `queue` for
  overview counts across queues (`no_locator`, `ocr_suspect`, `anchor_lost`, `anchor_missing`,
  `unresolved_tags`, `chapter_author`, `unbalanced_quotes`, `commentary_mixed`,
  `kindle_locator`, `proposals`, etc.). Then call `worklist` with the chosen `queue` (and
  `work` when also scoped to one book), `limit`, and `offset`.
- **One book.** `find_work` with the title, author, or key to get its `holdings`, `book_id`
  (if it has `holdings.text`), and `keys`. Then `search_quotes` with `work` (if that returns
  none when `holdings.quotes` is set, retry with `quote:<id>` from `keys.quote`, per
  [library.md](library.md#keys)).
- **One concept.** `list_concepts` and `get_concept` to confirm the `scheme:slug` key, then
  `search_quotes` with `concept`.
- **One project.** `search_quotes` with `tag: "project:<slug>"`.

Page with `offset` up to `limit` and note `total`. Call `get_quote` when a search or worklist
row omits full text, flags, pending proposals, or provenance needed for the checks below. For
every work represented in the slice, call `find_work` with its key so you know whether the
library now holds `holdings.text`.

## 2. Run the five checks (read-only)

1. **Transcribed or flagged quotes whose work now has text.**
   Whenever a work has both `holdings.quotes` and `holdings.text`, check its `transcribed`
   quotes—prioritising any flagged `ocr_suspect`, `no_locator`, `anchor_lost`, or
   `anchor_missing`, or graded below A:
   - For a Calibre e-book (`holdings.text.book_id`), `search_corpus` with `book_id` and two or
     three short four-to-six-word runs from the quote, then `read_book` a page either side of
     the hit. For an indexed paper (the `service === "papers-mcp"` entry in `holdings.text` or
     `holdings.text.also`), pass that entry's `paper` key to `search_papers` and `read_paper`
     the same way.
   - Compare word for word and compare `locator` with `page_label` (or `section` for an EPUB).
   - Sort each result: **matches** (confirmable against the file), **differs** (show both
     versions and plan a `propose_quote_fix` with `rationale` and `evidence`), or **not
     found** (try another run and check `get_work` for another edition before reporting).
2. **Fragments that cannot stand alone.**
   Read each quote on its own. Flag any that begin mid-sentence or with a dangling reference
   ("This view…", "But…", "Yet…"), cut off a sentence before its turn, or omit an immediate
   qualification (per [library.md](library.md#how-much-to-save)). Where `holdings.text` exists,
   `read_book` or `read_paper` a page either side and note the shortest complete-thought
   passage (usually two to five sentences) to propose via `add_quote` (`extends`; note that a
   paper quote can only be extended against a paper and a book quote against a book).
3. **Printed-page offsets and edited volumes.**
   When auditing a PDF book or indexed paper with `holdings.text`, inspect `get_book_outline`'s
   or `get_paper_outline`'s `page_labels` field (which reports where `page_label` comes from
   and suggests a pin from the contents and folios) and verify against `read_book`/`read_paper`
   (and `render_page` to visually confirm the printed folio on the page):
   - If the PDF has a systematic offset and `pin_page_labels` is available (on `corpus-mcp` for
     books with `book_id`, or `papers-mcp` for papers with `paper` and optional `attachment`):
     plan one `pin_page_labels` call (`file_page` and `page_label`, or `ranges` for roman front
     matter plus an arabic body) instead of per-quote `propose_quote_fix` calls. Note that the
     next refresh (~10 minutes) updates every quote saved from that book or paper automatically.
   - If `pin_page_labels` is not available, or only one quote carries a wrong locator: plan
     `propose_quote_fix` with `page_label`, `rationale`, and `evidence`.
   - In an edited volume, flag quotes attributed to the editor where the chapter has its own
     author (`propose_quote_fix` with `chapter_author`).
4. **Duplicates and overlapping saves.**
   Within each work, compare quotes for exact duplicates, near-duplicates, or a short quote
   whose words sit inside a longer saved quote. Check provenance:
   - **Agent-saved or `corpus-mcp` duplicates** (when `delete_quote` is available): propose
     `delete_quote` on the redundant id with a clear `reason`, keeping the stronger or older
     canonical quote.
   - **Zotero-note or old-site imported duplicates** (or whenever `delete_quote` is absent):
     list each pair by id, locator, and first words for the owner to remove manually.
5. **Tags and concepts.**
   Check every quote's tags against `list_concepts`. Distinguish:
   - **Fixable tag debt** (missing obvious concept tags, typos, or near-synonyms of an existing
     concept): when `update_quote` is available, plan `update_quote` with `add_tags` /
     `remove_tags` and `reason` (otherwise list for manual editing).
   - **Recurring non-concept themes** (genuinely new ideas that have no concept yet): leave the
     tags on the quotes alone and note them as candidates for `concept-audit` (`propose_term`).

Do not pad findings. If a slice is clean, say so plainly and stop.

## 3. One checkpoint

If `mode=report`, or if nothing in step 2 calls for a write, present the audit report and stop.

Otherwise ask once, in a message complete in itself:

1. **Summary counts**: quotes audited (out of `total`), and counts for each of the five checks.
2. **Proposed book-level page pins** (`pin_page_labels`, when available): numbered list showing
   `book_id`, title, `file_page`/`page_label` (or `ranges`), and the contents/chapter pages
   checked.
3. **Proposed extensions** (`add_quote` with `extends`): numbered list showing quote id, work,
   current text, proposed extended text, and why the fragment cannot stand alone.
4. **Proposed quote fixes** (`propose_quote_fix`): numbered list showing quote id, work,
   current wording / `page_label` / author, proposed value, and the `file_page` evidence.
5. **Proposed tag or comment updates** (`update_quote`, when available): numbered list showing
   quote id, work, `add_tags` / `remove_tags` / `comment`, and `reason`.
6. **Proposed duplicate deletions** (`delete_quote`, when available—clearly flagged as
   destructive, agent-saved / `corpus-mcp` quotes only): numbered list showing the quote id to
   delete, the canonical quote id kept, first words, and `reason`.
7. **Manual items (not written by the agent)**: Zotero-imported duplicate pairs, quotes not
   found in the e-book, and recurring free-text tags worth promoting via `concept-audit`.
8. **How to answer** ("all", "all except deletes", "pins and fixes only", "all except 2 and 5",
   "report only") and **that nothing has been written yet**.

## 4. Apply approved writes

- **Book-level page pins.** Call `pin_page_labels` for each approved PDF numbering fix and note
  that `quote-mcp` will follow on corpus-mcp's next refresh (~10 minutes).
- **Extensions.** Call `add_quote` with `work`, `text`, `file_page`, `extends` = the fragment
  id, and `request_id: "audit-ext-<id>"`. If it answers `not-extendable` (a person saved,
  edited, or promoted the quote), do not force it: either save a standalone verified quote
  with `comment` noting `"extends #<id>"` if the owner approved that fallback, or report it as
  needing manual editing.
- **Fix proposals.** Call `propose_quote_fix` for each approved wording, `page_label`, or
  `chapter_author` correction, including a clear `rationale` and exact `evidence` (book id,
  `file_page`, contents/chapter opening). Each proposal waits for the owner to accept.
- **Tag or comment updates.** Call `update_quote` with `id`, `add_tags`, `remove_tags`,
  `comment`, and `reason` for each approved change. Never attempt to remove `private`.
- **Duplicate deletions.** Call `delete_quote` with `id` and `reason` **only** for deletions
  the owner explicitly approved. If `delete_quote` refuses a quote because it came from a
  Zotero note or the old site, leave it untouched and move it to the manual cleanup list.

Never invent wording to make a check pass; if `add_quote` refuses text due to PDF damage
(dropped ligatures), report the damage instead.

## 5. Hand over

- Scope audited (`N` of `total` quotes; offer to continue at the next `offset` if more remain)
- Book-level `pin_page_labels` updates applied (and reminder that quote locators follow on the
  next refresh)
- Extensions applied (quote ids and `extended` status) and any `not-extendable` fallbacks
- `propose_quote_fix` calls submitted and waiting for human acceptance
- `update_quote` tag/comment changes and explicitly approved `delete_quote` removals applied
- Manual cleanup list for the owner: Zotero-imported duplicates, quotes not found in the
  e-book, and recurring free-text tags for `concept-audit`
- Any damaged PDF text or edition mismatch encountered
