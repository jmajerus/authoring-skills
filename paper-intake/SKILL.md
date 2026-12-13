---
name: paper-intake
description: Bring scholarly papers into Zotero and papers-mcp through the Authoring Portal MCP servers (papers, zotero), requiring authoring-ext beside authoring. Handles DOIs, arXiv IDs, PMIDs, or pasted references (identify_paper, file_paper), Zotero papers missing PDFs (intake_worklist), PDFs dropped into the upload-paper folder (upload_worklist, file_uploads), and paper-like Calibre records moving out of corpus-mcp (calibre_worklist, file_calibre_papers). Presents all prepared Zotero writes at one checkpoint, runs approved zotero_add_item, zotero_attach_file, zotero_batch_update, and zotero_update_item calls in order, and triggers papers-mcp refresh. Use whenever the session has authoring-ext's papers intake tools and the person asks to add a paper, check paper intake or upload-paper, attach open-access PDFs, or migrate papers from Calibre to Zotero. For e-book staging, use staging-triage.
---

# Paper intake

Scholarly papers—journal articles, conference papers, preprints, reports, theses, and book
chapters—live as Zotero items indexed by `papers-mcp` rather than as Calibre e-books.
`papers-mcp` identifies papers, checks for free open-access PDFs, matches dropped PDFs, and
prepares exact `zotero-mcp` calls, **without writing to Zotero itself**. You inspect the intake
source, surface anything that needs human confirmation, show the complete batch at one
checkpoint, execute only the approved Zotero writes in order, and refresh `papers-mcp`.

This skill **requires the `authoring-ext` portal connected beside `authoring`** for
`identify_paper`, `file_paper`, `intake_worklist`, `upload_worklist`, `file_uploads`,
`calibre_worklist`, `file_calibre_papers`, `refresh`, `zotero_attach_file`, and
`zotero_batch_update`, alongside `zotero_add_item`, `zotero_update_item`, and
`zotero_write_capabilities` from `authoring`. If `authoring-ext` is not connected, say so
plainly and stop—the base `authoring` portal does not expose the intake tools. Tool names carry
a prefix that changes between sessions; find a tool by the end of its name.

## Rules

- **Never** file a pasted reference or an unmatched PDF/Calibre record without the owner
  confirming its DOI first.
- **Never** execute any Zotero write (`zotero_add_item`, `zotero_attach_file`,
  `zotero_batch_update`, `zotero_update_item`) before the owner approves the prepared batch at
  the checkpoint.
- **Never** file books here (`file_paper` refuses books—those belong in Calibre).
- Work in bounded batches (`limit`, default 25) so every title, author, DOI, and target
  collection is reviewable.

## Switches

Read switches from the arguments as `name=value`; anything else is the request.

| Switch | Default | Values |
|---|---|---|
| `mode` | `file` | `file`: inspect and prepare, then ask once before running approved Zotero writes. `report`: strictly read-only inventory of what is waiting |
| `limit` | `25` | maximum items to inspect or prepare in one pass |
| `collection` | server staging default | optional Zotero collection path overriding `papers-mcp`'s staging collection |
| `check_open_access` | `false` | `true`: ask OpenAlex about DOIs not checked in 30 days when calling `intake_worklist` |

## 1. Choose the intake lane and inspect (read-only / lookup)

Pick the lane from what the owner asked (if they asked broadly "what's waiting in paper
intake?", check counts across `intake_worklist`, `upload_worklist`, and `calibre_worklist` and
ask which lane to process first):

1. **Identifiers or pasted references.**
   - Call `identify_paper` for each DOI, arXiv ID, PMID, URL, or pasted reference.
   - Report the resolved metadata (title, authors, year, venue, identifier), whether Zotero
     already has the item (with or without a PDF), and whether a free copy exists.
   - For pasted references (or ambiguous matches), show Crossref's candidates and wait for the
     owner to confirm the DOI—never guess.
   - For confirmed identifiers (or Zotero keys/citekeys of papers already in Zotero without a
     PDF), call `file_paper` (`papers`, plus optional `collection`) to prepare the exact
     `zotero-mcp` calls.
2. **Zotero papers missing PDFs (`intake_worklist`).**
   - Call `intake_worklist` (`limit`, and `check_open_access: true` when requested) to see papers
     grouped into `free_copy`, `no_free_copy`, `not_checked`, `no_doi`, plus pending lookups.
   - For `free_copy` items (up to `limit`), call `file_paper` to prepare `zotero_attach_file`
     (with `open_access: true`) and any missing-citekey `zotero_update_item` calls.
3. **Dropped PDFs in `upload-paper` (`upload_worklist`).**
   - Call `upload_worklist` (optionally filtered by `state`, with `limit`).
   - For `add` and `attach` files (matched DOI/arXiv ID confirmed against page 1), call
     `file_uploads` (`files`, optional `collection`) to prepare the `zotero-mcp` calls.
   - List `match` / `confirm` files with their candidates so the owner can supply a confirmed
     `doi` (for a single-file `file_uploads` call). Note `filed` files the owner can safely
     clear from the folder, and any `unreadable` files.
4. **Calibre records that look like papers (`calibre_worklist`).**
   - Call `calibre_worklist` (optionally filtered by `state`, with `limit`).
   - For `add` and `attach` records, call `file_calibre_papers` (`calibre` UUIDs, optional
     `collection`) to prepare the `zotero_add_item`, `zotero_attach_file`,
     `zotero_batch_update` (recording `Calibre UUID` in `extra`), and `zotero_update_item`
     (`citation_key`) calls.
   - List `match` / `confirm` / `in_zotero_not_paper` records for the owner to either confirm a
     `doi` or mark `return_as_book: true` (keeping them as books in `corpus-mcp`).

## 2. One checkpoint

If `mode=report`, or if nothing is ready to write, present the structured status report and
stop.

Otherwise ask once, in a message complete in itself:

1. **Batch summary**: lane(s) inspected, ready-to-file count, and items waiting on human input.
2. **Prepared Zotero filings**: numbered table or list showing each paper's action (`add +
   attach`, `attach PDF`, `Calibre migration`), title, authors, year, DOI/arXiv ID, minted or
   existing citekey, PDF source, and destination collection.
3. **Proposed skips or returns** (only if requested): items to mark `skip: true` (`file_paper`
   / `file_uploads`) or `return_as_book: true` (`file_calibre_papers`), with `reason`.
4. **Waiting on owner confirmation**: pasted references or `match`/`confirm` files with their
   candidate DOIs, plus any `filed` upload PDFs ready for manual cleanup.
5. **How to answer** ("all", "all except 3", "confirm #4 as 10.xxxx/…", "return #5 as book",
   "skip #6", "report only") and **that nothing has been written to Zotero yet**.

## 3. Execute approved calls in order and refresh

- Before or on the first write failure, call `zotero_write_capabilities`; if Zotero is
  read-only, report what it says and stop without pretending anything was filed.
- For any newly confirmed single-item DOI, skip, or `return_as_book`, call `file_paper`,
  `file_uploads`, or `file_calibre_papers` first so `papers-mcp` records the decision and
  hands back the exact calls.
- For each approved item, run its prepared `zotero-mcp` calls **in the exact order returned**:
  - `zotero_add_item` (into staging; check whether it created a new item or reported the paper
    already in the library)
  - `zotero_attach_file`
  - `zotero_batch_update` (for Calibre migrations, setting `Calibre UUID` in `extra`)
  - `zotero_update_item` (setting `citation_key` — **skip** any call marked `when: "added"` if
    `zotero_add_item` reported the paper was already in the library)
- Never alter a prepared call's citekey, URL, or `Calibre UUID` by hand.
- Once all approved Zotero writes finish, call `refresh` on `papers-mcp` so newly attached PDFs
  are synced and indexed right away. Note that a freshly attached PDF can take a minute to
  reach WebDAV; if `refresh` reports it still missing, say so plainly (it will index on the
  next scheduled refresh).

## 4. Hand over

- Papers added or given PDFs (title, citekey, Zotero item key, PDF status after `refresh`)
- Items skipped or returned to Calibre as books
- Any prepared calls that failed or were skipped due to `already in library`
- Remaining items waiting on DOI confirmation, manual PDF download (`no_free_copy` / `no_doi`),
  or cleanup (`filed` files in `upload-paper`), plus any remainder beyond `limit`
