---
name: portal-prepare
description: Prepare a draft the person wrote themselves for the Authoring Portal (holdings, corpus, papers, quote, terminology, zotero, iasp) without altering their prose. Matches unmarked quotes to saved quotes, e-book text, or indexed paper PDFs, saves newly verified citations, inserts quote markers, Pandoc citekeys, and provenance footnotes, files uncatalogued books to Zotero staging, wraps the piece in IASP markup (proposing optional notes at the checkpoint), checks prose preservation with a local script, validates with iasp-mcp, and renders to HTML, Markdown, Ghost, PDF, and EPUB. Use whenever the session has the portal's tools (find_work, search_corpus, search_papers, add_quote, cite_quote, validate_markdown, render_document) and the person asks to prepare, wire, mark up, format, or render a draft they wrote, or save its quotes and build publication copies. For an agent-drafted essay, use portal-article; for a read-only check only, draft-check; for local Pandoc without IASP, cited-article.
---

# Portal prepare

The writer has already written the piece. Your job is the wiring: trace every quotation to the
library, save newly verified citations, replace informal citations with Pandoc citekeys and
provenance footnotes, file uncatalogued books to Zotero staging, wrap the piece in IASP
structure, validate it, and render it. The writer's prose is theirs; you do not rewrite,
tighten, proofread, or reorder it.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, the two page
numbers, and how much of a passage to save. This skill also uses `get_book_outline`,
`propose_quote_fix`, `cite_passage`, `pin_citekey`, the zotero tools (`zotero_search_items`,
`zotero_add_item`, `zotero_get_item_metadata`, `zotero_update_item`,
`zotero_write_capabilities`), and iasp's `get_authoring_guide`, `validate_markdown`, and
`render_document`. Tool names carry a prefix that changes between sessions; find a tool by the
end of its name.

[portal-article](../portal-article/SKILL.md) and [draft-check](../draft-check/SKILL.md) are
this skill's models; several steps below refer to them for details shared across the suite.

**Citations are not collected passages.** Every quote you save is saved because the draft cites
it. It is a citation, evidence for one point in one piece, not an addition to the owner's
collection of passages worth keeping. Propose none of them for the collection, not even a
shortlist. Say in the handover that the saved quotes are citations and give their project tag.

## Rules

- Never change the original file. The prepared copy goes into `<name>.prepared.md` (beside the
  original, or in `out`).
- Never alter the writer's prose, headings, lists, tables, links, code, numbers, original
  footnotes, comments, or `.draft` notes. If a prose sentence looks awkward or has a typo,
  leave it and suggest `copyedit` or `revision-pass` in the handover.
- Never silently alter a quotation to match a book. When a quotation in the draft differs from
  its source, show both at the checkpoint and let the writer decide.
- Never fabricate a `<!-- quote <id> -->` marker or a citekey for a work the library cannot
  check or does not hold.

## Switches

Read switches from the arguments as `name=value`; anything else is the request.

| Switch | Default | Values |
|---|---|---|
| `formats` | `md,ghost,html,pdf,epub` (`ghost` first for a blog) | comma-separated formats for `render_document`, or `none` to prepare and validate without rendering |
| `notes` | `propose` | `propose`: offer optional IASP notes (`.scope`, `.context`, `.disclosure`, `.epigraph`) at the checkpoint when they fit. `none`: strict wiring only, no added note blocks |
| `file` | `auto` | `auto`: file uncatalogued books to `Corpus MCP/Staging` after approval. `off`: do not file; let the renderer use Calibre records and list unfiled works in the handover |
| `project` | the draft's slug | quote tag, saved as `project:<value>` |
| `out` | beside the original | folder for the prepared copy and any saved renders |

## 1. Inventory the draft

Read the whole draft (a path, or save pasted text to a file first so the check script can
compare files). List every item that will need wiring or preservation:

- block quotes and attributed run-in quotations (more than four words, or shorter if
  distinctive)
- existing `<!-- quote <id> -->` (or legacy `<!-- corpus:quote <id> -->`) markers
- citations: existing Pandoc citekeys (`[@key, p. 44]`), footnotes, and informal prose or
  parenthetical citations such as `(*Title*, p. 74)`, `(Lerner, p. 107)`, or a trailing
  `> — Author, chap. 3` line inside a block quote
- existing front matter (`title`, `subtitle`, `author`, `date`), headings, and any existing
  IASP blocks or `.draft` notes

## 2. Match against the library (read-only)

Nothing is saved or filed in this step.

- **Already-marked quotes.** Call `validate_markdown` once with the draft's text in `markdown`
  (or `cite_quote` per id) to see which marked quotes already match, which are excerpts, and
  which differ. For a legacy `<!-- corpus:quote <id> -->` marker, find the matching quote in
  quote-mcp (`search_quotes`) so the marker can be updated.
- **Unmarked quotes.** Trace each one as [draft-check](../draft-check/SKILL.md) step 3:
  1. Search `quote-mcp` first (`search_quotes` with four-to-six-word runs, `author` or `work`
     when known). If a saved quote already contains the draft's words and reads cleanly on its
     own, reuse its id (whole or as an excerpt). If a saved quote is a fragment of the passage
     needed, plan to extend it with `add_quote` (`extends`), per
     [library.md](library.md#how-much-to-save).
  2. Otherwise `find_work` for the source. Check `holdings.text` (and `holdings.text.also` for a
     dual-held work with both a Calibre copy and an indexed paper):
     - For a Calibre e-book (`holdings.text.book_id`), `search_corpus` with `book_id` and short
       runs, then `read_book` a page either side to confirm sentence boundaries, `file_page`,
       `page_label` or `section`, and any printed-page offset (using `get_book_outline` or the
       contents pages as in [book-review](../book-review/SKILL.md) step 1).
     - For an indexed paper (the `service === "papers-mcp"` entry in `holdings.text` or
       `holdings.text.also`), pass that entry's `paper` key to `search_papers` with short runs,
       then `read_paper` a page either side, checking `get_paper_outline` (and `render_page` if
       needed) to confirm printed page labels.
  3. Classify each quotation:
     - **Reuse** — already in the quote store (matches or clean excerpt)
     - **Save new** — matches e-book text; plan the complete-thought passage to save as a
       `verified` citation
     - **Differs** — words in the draft differ from the saved quote or e-book; record both
       versions (and for a `transcribed` quote, note that only the printed book settles it)
     - **Cannot verify** — work has no text and no saved quote, or is not in the library; leave
       unmarked
- **Works and citekeys.** For every cited work, `find_work` (and `get_work` on
  `ambiguous_edition`) to record its holdings, `citekey`, and `cannot_cite` (`not_in_zotero`,
  `no_citekey`, `ambiguous_edition`). Note which works need filing to Zotero staging and
  pinning.
- **Optional IASP notes** (`notes=propose` only). Check whether any optional block genuinely
  serves this draft without crowding it (respecting portal-article's one-per-300-words budget):
  - `{.epigraph}` if the draft already opens with a standalone quote before its first paragraph
  - `{.note .context concepts="scheme:slug …"}` if `list_concepts` / `get_concept` / `get_term`
    surface a thesaurus link that illuminates the piece
  - `{.note .scope}` if the piece makes a thesis whose limits are worth stating
  - `{.note .disclosure}` (or `ai-disclosure.statement` in front matter) only if the writer
    wants a provenance note; remember the human wrote the prose, so any disclosure must say
    that the author wrote the piece and the agent verified quotations, wired citations, and
    prepared it—never that an AI drafted it

## 3. One checkpoint

Ask once, in a message complete in itself (the writer may see only the question):

1. **Quotations**, numbered in draft order: line, first words, work and place, and proposed
   action (`reuse #<id>`, `save new verified citation` with the planned passage length,
   `differs` showing draft vs. source and asking whether to restore the source's words, or
   `cannot verify — leave unmarked`). State plainly that newly saved quotes are citations for
   this piece (`project:<slug>`), not additions to the owner's collection.
2. **Citations and footnotes**: each informal citation proposed to be replaced with a Pandoc
   `[@key, locator]` citation, and the provenance footnote convention (one per quote, or one
   per source if the draft already uses that).
3. **Zotero filing and quote fixes**: books to file to `Corpus MCP/Staging` (unless
   `file=off`), any `ambiguous_edition` the writer must settle, and any `propose_quote_fix`
   calls needed (page-label offsets or edited-volume chapter authors).
4. **IASP structure and optional notes**: front matter fields (`title`, `subtitle` if present,
   `author` — keep the writer's byline if present, or ask whether to include it),
   `::: {.article}` and `## References`, plus any optional blocks proposed under
   `notes=propose` with their draft wording clearly labelled as optional.
5. **How to answer** ("all", "all except the context note", "restore quote 3; skip notes",
   "file=off") and **that nothing has been saved, filed, or written yet**.

## 4. Secure the quotes

For each approved new quotation (and any approved fragment extension), follow
[portal-article](../portal-article/SKILL.md) step 4 and [book-review](../book-review/SKILL.md)
step 6:

- `add_quote` with `work` = book id (for a Calibre e-book) or the work's Zotero key / citekey
  (for an indexed paper), `text` = the complete-thought passage from `read_book` or
  `read_paper`, `file_page` = the file page, `tags` = `["project:<project>", <matched concept
  labels>]`, `comment` = a public-safe line on what the passage does in the author's argument
  and in the piece, and `request_id` = `<project>-<n>` (or `extends` = fragment id when
  extending an agent-saved fragment).
- Call `propose_quote_fix` for any printed-page offset or edited-volume `chapter_author`
  approved at step 3.
- Call `cite_quote` for every quote (reused and new) and keep its `quote`, `citekey`,
  `locator_text`, `position`, and `warnings`.
- Call `cite_passage` once per new Calibre book to be filed (and on papers when confirming CSL
  locators).

## 5. File and pin the books

Skip if `file=off`. Indexed papers from `papers-mcp` are already in Zotero (only flag a paper
if `cannot_cite` reports `no_citekey`). Otherwise follow
[portal-article](../portal-article/SKILL.md) step 5 for each cited Calibre book where
`book.zotero` is null:

1. Check first with `zotero_search_items`. If a note at the top of the result says it fell back
   to looser matches, every item in it is a loose match and the book is not in Zotero.
2. File with `zotero_add_item` (`source_type: "bibtex"`, `collections: ["Corpus MCP/Staging"]`,
   `create_missing_collections: true`, `tags: ["corpus-mcp"]`, adding
   `"corpus-mcp:needs-review"` when `cite_passage` warned about missing metadata). If writing
   fails, call `zotero_write_capabilities`, report what it says, and continue without filing.
3. Read each new item back (`zotero_get_item_metadata`, `format: "json"`) and confirm `extra`
   holds both `Citation Key:` and `Calibre UUID:`; add a missing `Calibre UUID:` with
   `zotero_update_item`, keeping existing `extra` lines.
4. `pin_citekey` for each book until `zotero_state` is `matched`.

File metadata as given and report oddities in the handover. Never delete Zotero items, move
them out of staging, or replace a pinned key.

## 6. Write the prepared copy

If adding IASP blocks, call `get_authoring_guide` with topics `overview`, `wrappers`, and
`note-variants` once. Write the prepared copy to `<name>.prepared.md` beside the original (or
in `out`), leaving the original untouched.

Apply only the wiring approved at step 3:

- **Front matter.** Preserve every existing key (such as `title`, `subtitle`, `author`,
  `date`), adding missing IASP fields (`title`, `version: "0.1.0"`, `lang`,
  `link-citations: true`, `corpus-project: <project>`). Leave `bibliography` out so iasp-mcp
  resolves citekeys from Zotero and Calibre. Keep the writer's `author` line if they have or
  asked for one.
- **Article wrapper.** Wrap the body in `::: {.article}` and end with `## References` before
  the closing `:::`, unless the draft already has them.
- **Quote markers.** Put `<!-- quote <id> -->` on its own line before every verified or
  transcribed block quote and every paragraph containing a matched run-in quote. When one
  paragraph quotes two saved quotes, put each marker on its own line above it (if an older iasp
  server warns about an empty passage, report it in the handover rather than splitting the
  writer's paragraph without asking).
- **Citations.** Add `[@key, p. 145]`, `[@key, chap. 7]`, or `[@key, "Chapter Title"]` on a
  final `>` line of each block quote and after run-in quotes (replacing only the informal
  citations approved at step 3; shifting a comma or full stop outside a closing quotation mark
  before an inserted citation is allowed). Restore differing quotation words only where the
  writer explicitly approved it at step 3.
- **Footnotes.** Add provenance footnotes (work, chapter or page, edition, and "checked
  against the e-book" or "transcribed from the print edition") using labels that do not collide
  with any footnotes already in the draft. Leave existing footnotes untouched.
- **Optional IASP blocks.** Add only the blocks the writer approved at step 3.

## 7. Check prose preservation and IASP validity

1. **Prose preservation.** Run:

       node <skill dir>/compare-prepared.mjs <original.md> <prepared.md>

   It needs Node 18 or later; Pandoc is recommended (without it, a simpler fallback scanner
   runs and the report says so in `parser`). Read the JSON report:
   - `prose.same` must be `true`. Any entry in `prose.changed` or a paragraph-count mismatch is
     your error: restore the writer's prose and run the check again.
   - `preserved` (`headings`, `links`, `code`, `spans`, `footnotes`, `existing_citations`,
     `existing_quote_markers`, `comments`, `draft_notes`) and `front_matter.ok` must all pass.
     Restore anything you accidentally altered.
   - `quotes.same` must be `true`, **except** for quotations whose wording the writer explicitly
     approved restoring at step 3; if `quotes.changed` is non-empty, confirm every single entry
     is a writer-approved restoration and name it in the handover. Restore any other.
   - `replaced_citations` lists every informal parenthetical or block-quote attribution line
     removed where a Pandoc citation was inserted. Confirm every entry was an approved informal
     citation from step 3; restore any real prose parenthetical that was caught by mistake.
   - `added_wiring.iasp_blocks` lists every newly added IASP block; confirm each was approved.
   - Without a shell, compare every paragraph, heading, quotation, and original footnote side
     by side by hand, and say in the handover that the check was done by hand.

2. **IASP validation.** Call `validate_markdown` with the prepared copy's text in `markdown`.
   Fix any wiring errors (never by rewriting the writer's prose), re-run
   `compare-prepared.mjs`, and validate again until only explainable warnings remain (such as
   `excerpt`, pending `propose_quote_fix` `locator: "differs"`, or an intentionally unmarked
   block quote from an unverifiable source).

## 8. Render

Skip if `formats=none`. Otherwise follow [portal-article](../portal-article/SKILL.md) step 8:

- `render_document` with `markdown` = the prepared copy, `formats` from the switch,
  `output_dir` and `output_basename` of the slug, and `validate_epub: true`. Pass
  `bibtex_content` only for cited sources the library does not hold at all.
- Check `provenance.checks` and `bibliography` in the reply (noting any `missing`,
  `ambiguous`, or unexpected `corpus`-only entry for a filed book).
- Fetch and read the Markdown render through once for doubled titles or broken reference-list
  entries.

## 9. Hand over

Start with where `<name>.prepared.md` is (confirming the original is untouched) and the render
links to read first. Then, briefly:

- **Prose check**: result of `compare-prepared.mjs` (and which `parser` ran: `pandoc` or
  `fallback`), every entry in `replaced_citations`, any writer-approved quote restorations in
  `quotes.changed`, and any IASP blocks added
- **IASP check & render**: `validate_markdown` / `provenance.checks` results and `bibliography`
  sources (or which checks were skipped if a server was unavailable)
- **Quotes**: each quote's source, place, citekey, reused vs. newly saved, and verified /
  transcribed / unverifiable; newly saved citation ids and `project:<slug>` tag, stated plainly
  as citations saved for this piece with none proposed for the collection
- **Pending items**: `propose_quote_fix` calls waiting on the owner, books filed to Zotero
  staging and any metadata oddities there, unfiled books if `file=off`, and any unverifiable
  quotations left unmarked
- **Next**: replace the original with `<name>.prepared.md` once satisfied (or edit the prepared
  copy and ask to validate and render again); if you saw prose typos or rough sentences you
  left alone, point to `copyedit` or `revision-pass`

Don't overwrite the original, move files, publish, or commit unless asked.
