---
name: cited-article
description: Write an article, essay, or book chapter or section that quotes books from the Calibre libraries, and the owner's saved articles, web pages, and scanned chapters, through the Corpus, Readings, and Quote MCP tools, for any writer, not only editors. Each passage is saved as a verified quote and cited with a footnote; works not yet in Zotero are filed to a staging collection. Hands over an editable Markdown source and a formatted copy anyone can read. Use when asked to write, outline, check, or format a piece that quotes or cites books in the corpus, such as "write a short piece quoting my books on X".
---

# Cited article

The agent finds, checks, files, drafts, and formats. Books are searched and
read with the Corpus MCP tools (corpus-mcp); the owner's articles, web pages,
documents, and scanned book chapters (readings) with the Readings MCP tools
(readings-mcp); quotes are saved and cited with the Quote MCP tools
(quote-mcp), which check each one against the work's text. Filing data and citekey pins stay in corpus-mcp. The human picks the
passages, edits the prose, and publishes. Two files come out:

- `<slug>.md`, the **source**: Markdown with citekeys (`[@key, chap. 2]`)
  that Pandoc formats. This is the file to edit.
- `<slug>.formatted.html` (and any other formats asked for), the
  **formatted copy**: the same piece with citations and a reference list
  written out. This is the file to read and share. The agent makes it again
  after every change.

Don't assume the human knows Pandoc, citekeys, or BibTeX. Explain them in
plain words when they come up, and run every command yourself.

## Switches

Read switches from the arguments as `name=value`; anything else in the
arguments is the brief. `form` sets the defaults for the others; a switch
given explicitly wins. Defaults:

| Switch | Default | Values |
|---|---|---|
| `form` | `article` | `article`: a short piece, 600–900 words. `chapter`: a book chapter or section, 3,000–8,000 words, outlined and approved before any prose (see [Chapters](#chapters)). |
| `draft` | `full` | `full`: finished prose. `outline`: headings, placed quotes with citations, and bullet notes on what each section argues; no prose. |
| `file` | `auto` | `auto`: file books that are not in Zotero into the staging collection. `ask`: show the BibTeX and wait for the human to file them. `off`: don't file; keys stay unpinned. |
| `staging` | `Corpus MCP/Staging` | Zotero collection path for newly filed books. Readings go to readings-mcp's own staging collection ([library.md](library.md#filing-a-reading)). |
| `bib` | `generate` | `generate`: write `references.bib` beside the draft. A path: a bibliography shared with other pieces, such as a book's other chapters. Add entries for books missing from it at the end, never changing existing ones; if the file says it's generated (a Better BibTeX or Zotero export header), only report what's missing. |
| `project` | the draft's slug | Quote tag, saved as `project:<value>`. For a chapter, use the book's project and the chapter both: `project:<book>` and `project:<book>/<slug>`. |
| `candidates` | `5` | Passages to offer at the gather checkpoint. For a chapter, per section: `3`. |
| `dir` | `drafts/<slug>/` | Where the draft goes: `<slug>.md` and `references.bib`. Without a `drafts/` folder in the working directory, use the session's scratchpad (or a temporary folder) and say where. |
| `render` | `html` (chapter: `html,epub`) | Formats of the formatted copy, comma-separated: `html`, `md`, `docx`, `epub`, or `none`. A draft path instead: run only Verify and Format on it (for "check and format my draft"). |
| `verify` | — | A draft path: run only Verify on it. |

## Phases and checkpoints

Stop at each **checkpoint** and wait for the human, unless they have already
answered it (for example by naming the passages to use).

### 1. Brief

Settle the topic or argument, audience, and length (by `form`). Ask only
about what the arguments leave open. Pick a short slug. For a chapter, also
ask which book it belongs to, where it sits (what comes before and after),
and whether there's a shared bibliography to use.

### 2. Gather

`search_corpus` and `search_readings` with several phrasings, then
`read_book` or `read_reading` around the best hits until each passage's
sentence boundaries and context are clear. Offer `candidates` passages, each
with: the work, its chapter or section (`section`) or printed page, the
passage, a line of context either side, and why it fits. For a scanned
excerpt of a book (`coverage: "excerpt"`), name the book.

**Checkpoint: the human chooses passages** (or asks for more, or brings their own).

### 3. Secure

For each chosen passage:

1. quote-mcp's `add_quote` with `work` = the book id (`main:42`) or the
   reading's key (`reading:<uuid>`), the text
   (the complete thought the cited words belong to, as
   [library.md](library.md#how-much-to-save) describes; it may be longer than
   what the draft quotes), `file_page` = the `file_page` `read_book` or
   `read_reading` reported
   (the position in the file, where the check starts looking; the place to
   cite comes back from the book: its printed page, or its chapter or section
   when it has no printed pages; leave `page_label` out unless you checked the
   printed number with `render_page`),
   `tags: ["project:<project>", <themes>]`, `comment` = what the passage does
   in the author's argument and in the piece, and `request_id` = `<slug>-<n>`, so a
   retry doesn't save it twice. When nothing is saved, the error lists the
   closest passages: quote again from those; never save altered text. A
   status other than `verified` means the words weren't checked against the
   book; say so before using the quote. Read the answer's `warnings`: they say
   when a page given wasn't used, or was kept unverified (flag
   `unverified_page`: check it before citing the page).
2. quote-mcp's `cite_quote` with the quote id. Keep `quote` (the prose text
   to put in the draft), `csl`, `locator`, `position`, `citekey`, `book`
   (corpus-mcp's record of the book: `book_id`, `citekey`, `citekey_source`,
   `zotero`), `editions`, and `warnings`.
3. Once per book, corpus-mcp's `cite_passage` with `book.book_id` and the
   same `file_page`, for the filing data: `bibtex`, `isbn`, `proposed_citekey`, and
   its `warnings`. If citing a Zotero edition, also obtain that edition's
   BibTeX record for the bibliography. Once per reading that is not an
   excerpt, readings-mcp's `cite_passage` with `reading` = its key and the
   same `file_page`, for its `csl` item (the bibliography entry, with the
   citekey as `id`), `citekey`, `citekey_source`, and `warnings`. A scanned
   excerpt (`coverage: "excerpt"`) is never cited as a reading: once per
   book, take the book's BibTeX record from Zotero instead
   (`zotero_get_item_metadata` with the item key from the book's
   `zotero:<library>/<key>` and `format: "bibtex"`).
4. Settle the citekey (below).

#### Citekeys and Zotero filing

- **Known** (`book.citekey` is set, from Calibre or a pin): use it. If
  `cite_quote` has a different `citekey`, use `book.citekey` and mention the
  difference in the handover.
- **In Zotero, not pinned** (`book.zotero` is set, `book.citekey` is null):
  use `cite_quote`'s `citekey` if it has one; otherwise read the item's key
  (`zotero_get_item_metadata` format `json`: `citationKey`, or a
  `Citation Key:` line in `extra`). Then `pin_citekey` (corpus-mcp) with
  `book.book_id` and the key.
- **Several editions** (`editions` is set): this rule overrides the bullets above; cite the edition the page belongs
  to, by that edition's `citekey`, only when its BibTeX record will be in the
  bibliography, and say which one in the footnote. Otherwise use the key from
  `cite_passage`'s BibTeX entry.
- **Not in Zotero** (`book.zotero` is null) — by `file`:
  - `auto`:
    1. Look first: `zotero_search_items` for the title and first author. The
       Corpus mirror syncs every 30 minutes, so `book.zotero: null` may be stale.
       If a note at the top of the result says it fell back to looser matches, every
       item in it is a loose match: there is no match. Otherwise, if an item is the
       book, treat it as "in Zotero".
    2. File: `zotero_add_item` with `source` = `cite_passage`'s `bibtex` (add
       `isbn = {…}` when `isbn` is set; never use `isbn_candidates`),
       `source_type: "bibtex"`, `collections: [<staging>]`,
       `create_missing_collections: true`, `tags: ["corpus-mcp"]`, plus
       `corpus-mcp:needs-review` when `warnings` mention missing metadata.
    3. Check: `zotero_get_item_metadata` format `json`. Corpus matches books by
       a `Calibre UUID: <uuid>` line in `extra` (the uuid is in the BibTeX
       `note`); if it's missing, add it with `zotero_update_item`, keeping
       what `extra` already has.
    4. `pin_citekey` with the item's key. If no key was kept, pin
       `proposed_citekey` and set it on the item with `zotero_update_item`
       `fields: {citation_key: …}`.
       `pin_citekey` completes the filing: its `zotero_state` is `matched`
       once every server knows the book by its key. Otherwise `zotero_note`
       says why; fix that and call it again with the same key.
    5. If writing fails, call `zotero_write_capabilities`, report what it
       says, and continue as `ask`.
  - `ask`: give the human the BibTeX for each book and wait. Then look the
    book up again and continue as "In Zotero, not pinned".
  - `off`: use `proposed_citekey` and list it under `corpus-unpinned` in the
    draft's front matter.

- **A scanned excerpt** (`coverage: "excerpt"`): cite it as its book, by
  the book's citekey (`get_work` with the excerpt's `reading:<uuid>` returns
  the book). Never file it. If it is not yet linked to its book, link it as
  [library.md](library.md#filing-a-reading) describes; if the book is not in
  Zotero, it has no citekey, so say so and leave the passage out.
- **Any other reading**: use readings-mcp `cite_passage`'s `citekey`. If
  the reading is not in Zotero (holdings keys it `reading:<uuid>`), by `file`:
  - `auto`: look first, as for a book (step 1 above), then file it as
    [library.md](library.md#filing-a-reading) describes. If writing fails,
    continue as `ask`.
  - `ask`: give the human its `csl` item and wait.
  - `off`: when `citekey_source` is `proposed`, list the key under
    `corpus-unpinned`.

Never move items out of staging, delete Zotero items, or replace a pinned key
(`pin_citekey` `replace`). Moving items out of staging is the human's review step.

### 4. Draft

Start from [template.md](template.md). Rules:

- **First person.** Don't write "I", "me", "my" or "myself" outside quotations,
  and don't use "we" or "our" for your own inference. To show that an inference
  isn't in a source, say so directly: "None of these authors makes this
  comparison." If the person's own first-person sentence is already there, leave
  it as it is.
- **Quotes.** Put `<!-- quote <id> -->` (the quote-mcp id) on the line
  before each block quote. Use `cite_quote`'s `quote` text unchanged, whole
  or as a run of it (or runs joined by "…"), wrapped across `>` lines;
  a `\n\n` in it is a paragraph break (`>` on an empty line). End the block
  with the citation. Run-in quotes (inside a sentence) must also be saved
  quotes, with the marker just before the paragraph, and may likewise quote
  a run of the saved text.
- **Citations.** `[@key, <locator>]`, with `cite_quote`'s `locator_text` as the
  locator (its `pandoc` field has the whole citation): `p. 44` or `pp. 44–45` for
  a printed page; `chap. 7`, `sec. 7.2`, `{sec. Introduction}` (braced for
  Pandoc), or `para. 12` for a source with no printed pages; and `[@key]` alone
  when it has no locator. Never a `file_page` or location number. When the book is a collection ("Complete Works"), name the
  work in the prose or the footnote, since the citation names only the book.
- **Footnotes.** One for each quote, for the reader: the work, chapter or
  page, edition, and anything an editor should know (such as "EPUB: cited by
  chapter", or "web page: cited by section"). Keep quote and book ids out of footnotes; the marker carries them.
- **Front matter.** `title`, `bibliography: references.bib` (or
  `[references.bib, readings.json]` when the piece cites readings),
  `link-citations: true`, and `corpus-project: <project>`. Add
  `corpus-unpinned: [keys]` only when some keys aren't pinned.
- **Bibliography.** With `bib=generate`, write `references.bib` from each
  book's `cite_passage` `bibtex` (call it again after pinning so the entry
  carries the pinned key), or from the selected Zotero edition's BibTeX when
  citing that edition, one entry per book. With a path, follow the `bib` switch
  rules above for adding or reporting missing entries. An excerpt's book goes
  in `references.bib` like any other book, from its Zotero BibTeX. Other
  readings go in `readings.json` beside the draft whatever `bib` says: a JSON
  list of each reading's `csl` item, one per reading, which Pandoc reads as it
  reads a `.bib` file.
- **Outline** (`draft=outline`): the same front matter, headings, markers,
  quotes, and citations, with bullet notes in place of prose.

Then run Verify and Format, and hand over:

- where both files are, with the formatted copy named first as the one to read
- its quotes: work, chapter, section, or page, and citekey
- what was filed to Zotero staging, and anything there that needs review
- any unpinned keys
- how to edit, in plain words: "Edit `<slug>.md`. The bracketed codes such as
  `[@key, chap. 2]` link each quote to its book, so leave them in, and don't
  change the words inside quoted passages. Everything else is yours. When
  you're done, ask me to check and format the draft."

**Checkpoint: the human edits the draft.** They may cut, move, or reword
anything except quoted text. To shorten a quote, quote a run of the saved
passage, or runs joined by "…", and keep the marker. Don't save the shorter
run as a new quote: the saved passage keeps the context the run needs.

### 5. Verify

Run it after drafting, when asked, or with `verify=<path>`:

1. For each `<!-- quote <id> -->` marker, quote-mcp's `cite_quote` and
   collect `{ "<id>": quote }` into a JSON file in a scratch directory.
   Report any of its `warnings` that say the quote no longer matches the
   book. A `<!-- corpus:quote <id> -->` marker is from a draft written while
   quotes were saved in corpus-mcp, and its id is corpus-mcp's: find the
   same quote in quote-mcp (`search_quotes` with `tag: project:<project>`
   and a few of its words), tell the human, and change the marker to
   `<!-- quote <new id> -->`.
2. Run `node <skill dir>/check-draft.mjs <draft.md> --quotes <file.json>`. It
   compares each marked quote with the saved prose (ignoring line
   wrapping), finds block quotes without markers, checks every citekey
   against the bibliography and `corpus-unpinned`, and builds with
   `pandoc --citeproc` to collect its warnings. It prints JSON and exits 1
   when something is wrong. A quote that uses part of its saved passage is
   marked `excerpt: true`; that is not a problem, but check that the cut
   doesn't change the meaning.
3. Report problems in plain words, not the JSON: "Quote 2 no longer matches
   the book: the draft says '…most honourable…' where the book says '…most
   respectable…'", "The citation `[@nobody2020]` doesn't match any book in
   the bibliography". Don't fix quoted text yourself: say where a quote
   differs from its source and let the human decide.

### 6. Format

After every draft, and on `render=<path>`, write the formatted copy in each
`render` format beside the source, in the draft's folder (skip this with
`render=none`). Set `lang` to the piece's language (`en` unless it's written
in another):

- `html` (the default): `pandoc <slug>.md --citeproc -s -M lang=en -o <slug>.formatted.html`.
  One self-contained page, readable in any browser and by screen readers:
  it declares its language, and its footnotes and reference list are
  marked up as such.
- `md`: `{ echo "# <title>"; echo; pandoc <slug>.md --citeproc -M link-citations=false -t gfm-raw_html; } > <slug>.formatted.md`.
  Plain Markdown that GitHub and other Markdown viewers show with
  citations, footnotes, and references in place.
- `docx`: `pandoc <slug>.md --citeproc -M lang=en -o <slug>.formatted.docx`, for Word.
- `epub`: `pandoc <slug>.md --citeproc -M lang=en -o <slug>.formatted.epub`, for e-readers.

Add `--csl <style.csl>` when the human names a citation style; otherwise
Pandoc uses Chicago author-date, which leaves "p." out of page citations.

**Without Pandoc** (claude.ai, or a machine without it): write the formatted
copy yourself, as HTML (or Markdown when that's the only format asked for),
replacing each citation with author, year, and locator in parentheses, and
adding a References list from each book's CSL item. Say that it hasn't been
checked against a citation style. Docx and EPUB need Pandoc.

The formatted copy is made from the source and replaced every time, so edits
to it are lost. If the human edited it, carry those edits into the source
before formatting again.

**Checkpoint: the human publishes** the formatted copy, or asks for another
format or citation style. The agent doesn't publish.

## Chapters

With `form=chapter`, the phases change like this:

1. **Brief**, as above, plus the book, the chapter's place in it, and the
   shared bibliography.
2. **Outline before gathering.** Write the section headings, a line on what
   each section argues, and what kind of passage it needs. Run a quick
   `search_corpus` for each section and mark any section the corpus can't
   support well. **Checkpoint: the human approves the outline:** reorders,
   cuts, adds, or merges sections.
3. **Gather and Secure section by section.** Offer `candidates` passages per
   section, grouped under its heading; the human can choose for all sections
   at once. Save and cite as in Secure, tagging each quote with both project
   labels.
4. **Draft section by section** into the one source file, saving after each
   section so a long draft survives an interruption.
   - **Checkpoint after the first section:** show it and ask whether the voice,
     length, and density of quotation are right before writing the rest.
   - One `#` title, sections as `##`. Footnote labels unique across the
     chapter (`[^s2-hanh]`).
   - Quote a passage once. To come back to it, cite it again
     (`[@key, chap. 4]`) or paraphrase; don't repeat the block quote.
   - Add `corpus-book: <book>` to the front matter.
5. **Verify and Format** as above, with EPUB as well as HTML by default.

A chapter file stands on its own: its own front matter, the shared
bibliography, and its own footnotes. Putting chapters together into a book
(cross-references, one bibliography and EPUB for the whole book, front
matter) is a job for a separate book tool, which can take these files as they
are.

## Cleaning up

A piece's quotes are quote-mcp's `search_quotes` with
`tag: project:<project>`. quote-mcp's tools can't delete quotes: when the human
wants a piece's quotes gone, list them (id, book, and first words) for the
human to remove.
