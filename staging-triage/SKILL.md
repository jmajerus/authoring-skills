---
name: staging-triage
description: Inspect books in Zotero's Corpus MCP/Staging collection or works flagged cannot_cite on a shelf or topic, verify metadata against each e-book's title and copyright pages through the Authoring Portal MCP servers (holdings, corpus, zotero), using authoring-ext beside authoring when attached. Lists the exact staging collection (zotero_search_collections, zotero_get_collection_items) when authoring-ext is present, applies approved Zotero updates, filings, and pin_citekey calls after one checkpoint, and removes verified clean items from staging (zotero_set_item_collections) only on explicit approval. Never deletes Zotero items or replaces pinned citekeys. Use whenever the session has the portal's tools (find_work, read_book, zotero_search_items, zotero_update_item, pin_citekey) and the person asks to triage Zotero staging, review needs-review items, fix book metadata, or make books citable. For topic gaps, use reading-gaps.
---

# Staging triage

The article skills file newly cited e-books into `Corpus MCP/Staging` as Calibre gives them—
complete with split surnames, marketing blurbs in titles, missing ISBNs, or editors filed as
authors—so those problems are never hidden. Checking a batch of staged or uncatalogued books by
hand means opening each file's title and copyright pages. You do that reading, compare what the
book itself prints against Zotero and Corpus, and propose clean metadata, citekey, and optional
promotion actions behind one checkpoint.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, and
`cannot_cite`. This skill also uses `cite_passage`, `pin_citekey`, and the base zotero tools
(`zotero_search_items`, `zotero_get_item_metadata`, `zotero_add_item`, `zotero_update_item`,
`zotero_write_capabilities`), and works best with the `authoring-ext` portal connected beside
`authoring` for `zotero_search_collections`, `zotero_get_collection_items`, and
`zotero_set_item_collections`. If `authoring-ext` is not attached, fall back to
`zotero_search_items` listing by `tag: ["corpus-mcp:needs-review"]`, note that untagged items in the staging
collection were not enumerated, and leave moving items out of staging to the owner. Tool names
carry a prefix that changes between sessions; find a tool by the end of its name.

## Rules

- **Never** delete Zotero items or replace an already pinned citekey (`pin_citekey` with
  `replace`).
- **Never** move items out of `Corpus MCP/Staging` unless the owner explicitly approves
  promotion at the checkpoint (and only for items that are verified clean, `matched`, and have
  no unresolved issues).
- **Never** fill in bibliographic fields from general knowledge. Every proposed change must
  come from the e-book's own title page, copyright/colophon page, `cite_passage`, or
  `zotero_get_item_metadata`. If the book file omits a publisher, year, or ISBN, say so.
- Never use unverified `isbn_candidates`; use only an ISBN printed on the copyright page or
  returned in `cite_passage`'s verified `isbn` field.
- Work in a bounded batch (`limit`, default 12 books) so every book's front matter is actually
  read.

## Switches

Read switches from the arguments as `name=value`; anything else is the request.

| Switch | Default | Values |
|---|---|---|
| `mode` | `fix` | `fix`: inspect, then ask once before applying approved Zotero/pin updates. `report`: strictly read-only triage checklist |
| `limit` | `12` | maximum books to inspect in one pass |
| `staging` | `Corpus MCP/Staging` | Zotero staging collection path (`Parent/Child`) |
| `promote` | `ask` | `ask`: offer `zotero_set_item_collections` removal from `staging` for verified clean items at the checkpoint (when `authoring-ext` is attached). `no`: never propose moving items out of staging |

## 1. Collect the batch

Choose the source from the request:

- **Staging review** (default when asked to triage staging or `needs-review` items):
  - **When `zotero_search_collections` and `zotero_get_collection_items` are available**
    (`authoring-ext`): call `zotero_search_collections` with the leaf name of `staging` (e.g.
    `"Staging"`), confirm the match whose parent is `"Corpus MCP"` (or the parent named in
    `staging`), and call `zotero_get_collection_items` with `collection_key`,
    `detail: "summary"`, `limit`, and `offset` as needed. This enumerates every item in the
    staging collection, whether tagged `corpus-mcp:needs-review` or not.
  - **Fallback (base portal only)**: call `zotero_search_items` with no `query` and
    `tag: ["corpus-mcp:needs-review"]` (or `["corpus-mcp"]` for everything the skills filed),
    with a `limit` large enough for the batch. Listing by tag never falls back to looser
    matches, so every item returned has the tag. For titles and authors the owner names, pick
    them from the `corpus-mcp` list rather than searching by `query`. Note in the report that
    untagged items in `staging` could not be listed without `authoring-ext`.
  - For each item in the batch, call `zotero_get_item_metadata` (`format: "json"`). To pair it
    with `holdings.text` (`book_id`) and `cannot_cite`, call `find_work` with `key` set to
    `calibre:<uuid>` (normalising any `Calibre UUID: <uuid>` line in `extra` to the `calibre:`
    prefix documented in [library.md](library.md#keys)) or `zotero:<library>/<item>`, falling
    back to a title/author `query` only if neither key matches.
- **Shelf or topic readiness** (when asked to make a shelf, topic, or `reading-gaps` list
  citable): use `list_shelves` and `list_books` (with `shelf`), or `search_corpus` for a topic,
  then `find_work` on the works to gather those with `cannot_cite` (`not_in_zotero`,
  `no_citekey`, `ambiguous_edition`).

Cap the batch at `limit` and note how many more items remain if the set is larger.

## 2. Read each book's title and copyright pages (read-only)

For every book in the batch that has `holdings.text`:

1. Call `read_book` starting at `file_page: 1` for the opening pages (usually the first 8–12
   file pages; stop once you have seen both the title page and the copyright/colophon page).
   Record the exact `file_page` where each fact is printed.
2. Compare what the book itself prints with the Zotero item (or `cite_passage` BibTeX for an
   uncatalogued book):
   - **Title and subtitle**: strip stray marketing blurbs or series text stuck to Calibre's
     title, preserving the actual title and subtitle from the title page.
   - **Creators**: author(s) vs. editor(s), compound surnames split across fields, missing
     co-authors or translators printed on the title page.
   - **Publication details**: publisher, place, and year (when the copyright page shows both an
     original year and a reprint/edition year, note which edition the e-book file actually is).
   - **ISBN**: exact ISBN printed on the copyright page (noting paperback vs. e-book ISBN when
     both appear).
3. Check **Corpus ↔ Zotero linkage**:
   - Confirm whether `extra` holds `Calibre UUID: <uuid>` (from `cite_passage`'s BibTeX `note`
     when missing) and `Citation Key: <key>` (or `citationKey`).
   - When an existing Zotero item has no citekey (`no_citekey`) and the work has
     `holdings.text`, call `cite_passage` (with `book_id` and `file_page: 1`) to obtain its
     deterministic `proposed_citekey` (and `Calibre UUID:` from the BibTeX `note` if also
     missing). Never invent a citekey by hand.
   - Note whether `pin_citekey` is needed to bring `zotero_state` to `matched`.
   - For `ambiguous_edition`, call `get_work` to list every candidate Zotero record side by
     side. Never guess which edition the owner means.

For a work without `holdings.text`, check `zotero_get_item_metadata` and `get_work` only, and
mark front-matter verification as unavailable (if it is also `no_citekey`, put it under **Needs
human decision** so the owner supplies the citekey).

## 3. Classify each book

Sort the batch into four clear groups:

- **Ready to promote** — metadata matches the title/copyright page, `Calibre UUID:` is in
  place, and citekey is `matched` (or only needs `pin_citekey`). Clean to remove from
  `staging`.
- **Fixable metadata or linkage** — concrete field diffs proven from the title/copyright page,
  missing `Calibre UUID:`, or `no_citekey` on a book with text (`cite_passage`'s
  `proposed_citekey` → `zotero_update_item` with `fields: {citation_key: …}` → `pin_citekey`).
  Once fixed and `matched`, also eligible for promotion if the owner approves.
- **Uncatalogued (`not_in_zotero`)** — check first with `zotero_search_items` (in case Corpus's
  30-minute mirror is stale; if a note at the top of the result says it fell back to looser
  matches, every item in it is a loose match and the book is not there), then plan
  `cite_passage` → `zotero_add_item` into `staging` → `zotero_update_item` (if title-page
  corrections, `citation_key`, or `Calibre UUID:` are needed) → `pin_citekey`. Leave newly
  filed items in `staging` until reviewed.
- **Needs human decision** — `ambiguous_edition` (candidates listed), `no_citekey` with no
  `holdings.text`, missing/unreadable copyright page, or a citekey conflict with an existing
  pin.

## 4. One checkpoint

If `mode=report`, or if no writes are needed, deliver the triage checklist and stop.

Otherwise ask once, in a message complete in itself:

1. **Batch summary**: total books inspected (out of collection total when known), and counts in
   each of the four groups.
2. **Proposed Zotero updates** (`zotero_update_item`): numbered by book, showing each field
   change (`current → from title/copyright page, file_page N`), any `proposed_citekey` from
   `cite_passage` to set via `fields: {citation_key: …}` and pin, any `Calibre UUID:` line to
   append to `extra`, and whether to clear the `"corpus-mcp:needs-review"` tag once every
   finding on that book is fixed.
3. **Proposed new filings** (`zotero_add_item` into `staging` + `pin_citekey`): book,
   `proposed_citekey`, and any title-page metadata corrections.
4. **Optional staging promotions** (`zotero_set_item_collections`, only when `promote=ask` and
   `authoring-ext` is attached): list the clean, verified items (already ready, or clean once
   their updates above succeed) that can be removed from `staging` (`remove_from: [staging]`,
   plus optional `add_to` if the owner names a destination collection). State clearly that
   items stay in `staging` unless the owner opts in to promoting them.
5. **Items needing human action**: any `ambiguous_edition`, textless `no_citekey`, or
   unreadable front matter (plus ready-to-promote items if `promote=no` or `authoring-ext` is
   absent).
6. **How to answer** ("all updates, no promotions", "all updates and promote ready items",
   "all except 3", "pin only", "report only") and **that nothing has been changed yet**.

## 5. Apply approved writes

- Before or on the first write failure, call `zotero_write_capabilities`; if Zotero is
  read-only, report what it says and hand over the exact manual edits instead.
- For each approved **update**: call `zotero_update_item`, keeping every existing line of
  `extra` when adding `Calibre UUID:`, and setting `fields: {citation_key: <proposed_citekey>}`
  for any `no_citekey` item whose `proposed_citekey` came from `cite_passage`. Clear
  `"corpus-mcp:needs-review"` only when approved and no unresolved issues remain on that item.
- For each approved **new filing**: call `cite_passage`, `zotero_add_item` into `staging` with
  `tags: ["corpus-mcp"]` (adding `"corpus-mcp:needs-review"` if any field could not be
  verified from the book), and read back with `zotero_get_item_metadata` (`format: "json"`) to
  confirm `extra` carries both `Citation Key:` and `Calibre UUID:` (setting `citation_key` from
  `proposed_citekey` or appending `Calibre UUID:` via `zotero_update_item` if either was
  dropped).
- For each updated or filed book without a matched pin: call `pin_citekey` with the item's key
  (or `proposed_citekey` once set on the item) and verify `zotero_state` is `matched`. If
  `zotero_note` reports a remaining mismatch, fix it or report it plainly—and do **not**
  promote that item.
- For each **explicitly approved promotion** (only when `zotero_set_item_collections` is
  available and every update + `pin_citekey` check on that item succeeded with `matched`): call
  `zotero_set_item_collections` with `item_keys`, `remove_from: [staging]` (and `add_to` only
  if the owner named a destination collection).

## 6. Hand over

- **Promoted out of staging** (when approved): each item moved via
  `zotero_set_item_collections`, with title, citekey, and Zotero key
- **Ready for the owner to move out of staging** (when left in staging): each clean, `matched`
  item
- **Changes applied**: exact metadata updates, filings, and `pin_citekey` states
- **Still waiting on the owner**: `ambiguous_edition` choices, unreadable copyright pages,
  citekey conflicts, and any remaining items beyond `limit`
- **No destructive actions taken**: confirm nothing was deleted or re-pinned with `replace`
