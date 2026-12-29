---
name: portal-article
description: Write a standalone article or essay from the owner's own library through the Authoring Portal MCP servers (holdings, corpus, papers, readings, quote, terminology, zotero, iasp). Finds a topic the library can support, mixes passages checked against e-books, indexed paper PDFs, and saved articles with quotes already transcribed from paper books, files uncatalogued books and articles to Zotero staging, marks the piece up with IASP blocks, and renders it to HTML, Markdown, Ghost, PDF, and EPUB. Use this whenever the session has the portal's tools (names ending in find_work, search_corpus, search_papers, search_readings, add_quote, cite_quote, render_document) and the person asks for an article, essay, blog post, or demonstration piece drawn from their books, papers, quotes, or reading notes, even if they name no topic and never say "skill". For a review of one book, use book-review. For a piece that only needs Corpus and Quote tools and local Pandoc, cited-article is enough.
---

# Portal article

You are writing an essay that a stranger could read with pleasure, built from one person's
library. Eight MCP servers hold that library. The reader of the essay should never need to know
they exist; the person who asked should be able to trace every quoted word back to its work.

Those two aims pull against each other, and the skill is mostly about keeping both. An essay
that lists its servers is a test report. An essay whose quotes can't be traced is a liability.
So the essay carries its provenance quietly (comment markers, footnotes, one disclosure note)
and your handover message carries the tool story.

## The tools

Tool names carry a prefix that depends on how the portal is configured, and prefixes have
changed between sessions. Find tools by the end of the name. If a name below isn't there,
search your tool list for the last word before giving up.

| Server | It answers | Tools you will use |
|---|---|---|
| holdings | What does the owner have, and in what form? | `find_work`, `get_work` |
| corpus | What do the e-books say? | `search_corpus`, `read_book`, `cite_passage`, `pin_citekey`, `list_shelves`, `list_books` |
| papers | What do the indexed papers' PDFs say? | `search_papers`, `read_paper`, `get_paper_outline`, `cite_passage`, `render_page` |
| readings | What do the owner's articles, web pages, and scanned chapters say? | `search_readings`, `read_reading`, `get_reading_outline`, `cite_passage`, `pin_citekey` |
| quote | What has been quoted, and is it verified? | `search_quotes`, `get_concept`, `list_concepts`, `add_quote`, `cite_quote` |
| terminology | How do the concepts relate? | `search_terms`, `get_term` |
| zotero | Is the work catalogued? | `zotero_search_items`, `zotero_add_item`, `zotero_get_item_metadata` |
| iasp | What is each block doing, is every quote intact, and how does it render? | `get_authoring_guide`, `validate_markdown`, `render_document` |

The suite's ops server checks that each service still lists these tools, from the
repository's `tools-used.json`. If you change which tools this skill calls, change that file
too.

Three kinds of holding matter (see [library.md](library.md) for full key and page details),
because they decide how far a quote can be trusted:

- **Full text** (`holdings.text`): a Calibre e-book (`holdings.text.book_id`), a Zotero paper
  whose PDF is indexed by `papers-mcp` (the `service === "papers-mcp"` entry in
  `holdings.text`, or in `holdings.text.also` when both copies exist), or readings in
  `readings-mcp` (`holdings.text.readings`, a list: articles, web pages, documents, or
  scanned excerpts of a shelf book that cover only their `excerpt_range`). `add_quote`
  checks your words against the file and saves them as `verified`. These are the sources you
  can check yourself.
- **Paper book** with quotes the owner typed in earlier. These are `transcribed`: accurate
  as far as the owner's typing goes, with a real printed page. You cannot recheck them.
- **Catalogue record only** (Zotero, no text, no quotes). Citable, not quotable.

Some calls return far more than you can read. `status` on corpus or holdings and
`list_concepts` with no filter each return tens of thousands of characters. Pass a `query`,
a `shelf`, or a `limit`, or read the saved result with a script and pull out only what you need.

## 1. Find a topic the library can carry

Skip this if the person named a topic. If they left it open, don't pick from your own
interests: pick where the library is deep in more than one place.

1. `list_shelves` shows what subjects the e-books cover.
2. `list_concepts` (filtered, or sorted by quote count from the saved result) shows what the
   owner has been collecting quotes about. A concept with ten or more quotes is a theme they
   care about.
3. Take two or three promising concepts and run `search_corpus` for each. You want a concept
   that has transcribed quotes in the store *and* hits on at least two different shelves.
   The good essays come from books that don't usually sit together.
4. Call `get_concept` on the winner. Read its `opposite`, `broader`, and `related` links.
   These are the owner's own map of the idea, and an unexpected link is often the essay's
   argument. (In the first piece written this way, the store recorded the opposite of *blame*
   as *inner security*, and that became the thesis.)

Before settling, check `docs/` or the working folder for earlier pieces so you don't repeat
a topic.

Name a concept as `scheme:slug` (`human-work:blame`) on every server: `get_concept` on the
quote server and `get_term` and `get_graph` on the terminology server all take it, and each
term in an answer carries the `key` to reuse.

## 2. Gather

Run `search_corpus`, `search_papers`, and `search_readings` with several phrasings, then
`read_book`, `read_paper`, or `read_reading` a page or two (or a few paragraphs) either side of
each good hit so you know where sentences begin and end and what the author was arguing (check
`get_paper_outline` or `get_reading_outline` before quoting a printed page number). Search
results are snippets; never quote from a snippet.

For paper books, `search_quotes` by `concept` returns the transcribed quotes with their
grade and flags. Prefer grade A. A flag of `ocr_suspect` or `no_locator` is worth mentioning
when you offer the quote.

## 3. One question

Ask the person once, and make the question complete in itself, because they may see only the
question and not your earlier messages. State the working title and thesis in a clause, then
list each candidate passage with book, place, its first words, and whether it is new (to be
checked against the e-book) or already in the store. Offer a recommended set first, a
smaller set, and a way to change topic. Say that nothing has been saved yet.

This is the one decision that is theirs: quotes saved to the store and books filed to Zotero
are additions to their records. Everything after it you can carry through without asking.

**Citations are not collected passages.** The quotes you save are saved because the essay
cites them. They are citations, evidence for points in one piece, not additions to the
owner's collection of passages worth keeping. That choice is the owner's, so propose none of
them for the collection, not even a shortlist: a shortlist is a filter, and you would still
be choosing what is interesting. (quote-harvest is the exception: there the owner asked for
proposals.)

## 4. Secure the quotes

For each new passage, `add_quote` with `work` = the book id (`main:42`) for a Calibre e-book,
the work's Zotero key (`zotero:<library>/<key>`) / citekey for an indexed paper, or
the entry's `reading` key for a reading, the exact text, `file_page` = the `file_page` `read_book`,
`read_paper`, or `read_reading` showed, `tags` =
`project:<slug>` plus concept labels, a `comment` saying what the passage does in the author's
argument and in the piece, and `request_id` = `<slug>-<n>` so a retry doesn't save it twice. A
result other than `verified` means the words were not checked; if nothing is saved, the error
lists the closest passages, and you quote again from those.

Two numbers describe where a passage is, and they are never interchangeable. `file_page` is
the position in the book's file, the number `read_book` and `search_corpus` work in.
`page_label` is the number printed on the page, the one a reader can look up, and the only
one that goes in a citation. An e-book without printed pages has no `page_label` and is cited
by chapter; a web page or other reading without pages, by section, or by paragraph
(`para. 12`) when it has no sections. A `page-mismatch` error means the two you gave disagree with where the words
were found; it shows both, so correct yours and try again.

- **Save the complete thought; quote what the essay needs.** The text you save is the passage
  the cited words belong to, as [library.md](library.md#how-much-to-save) describes, and it is
  often longer than what the essay quotes. The essay can quote a sentence or a phrase of it.
  Leave off a trailing reference such as "(Dahlgren and Alvares 2016)" and say so in the
  footnote.
- Tag with concept labels the store already has, so the quote joins the owner's existing
  themes. `add_quote` reports which tags it matched to concepts.

Then `cite_quote` for every quote, new and old, and keep its `quote`, `pandoc`, `citekey`,
`locator_text`, `position`, and `warnings`. For each new book call `cite_passage` once with
the same `file_page`; its `bibtex` is what you file. For each reading that is not in Zotero
and is not a scanned excerpt, call readings-mcp's `cite_passage` once with `reading` = its key
and the same `file_page`; its `csl` item is what you file, and its `citekey` is the one to
cite. A scanned excerpt (`coverage: "excerpt"`) is cited as its book, by the book's citekey
(`get_work` with the excerpt's `reading:<uuid>` returns the book), never as a reading.

## 5. File the books

A cited work needs a citekey that will not change. Indexed papers from `papers-mcp` are already
in Zotero (mention in the handover only if one still lacks a citekey). For each new Calibre
book where `book.zotero` is null:

1. Look first with `zotero_search_items` (title or author, short). When it finds nothing it
   retries looser searches (author only, full text, semantic) and returns their items, with a
   note at the top saying so. If that note is there, every item is a loose match: the book is
   not in Zotero.
2. File with `zotero_add_item`: `source` = the BibTeX from `cite_passage`, `source_type:
   "bibtex"`, `collections: ["Corpus MCP/Staging"]`, `create_missing_collections: true`,
   `tags: ["corpus-mcp"]`, adding `"corpus-mcp:needs-review"` when `cite_passage` warned
   about missing metadata. Several entries can go in one call.
3. Read each new item back (`zotero_get_item_metadata`, `format: "json"`) and confirm `extra`
   holds both `Citation Key: <key>` and `Calibre UUID: <uuid>`. The UUID line is how the other
   servers recognise the book.
4. `pin_citekey` for each book. This is the step that completes the filing: it has the other
   servers pick the new item up and answers with `zotero_state`. `matched` means every server
   now knows the book by its citekey. Anything else comes with a `zotero_note` saying why
   (most often the item lacks the `Calibre UUID:` line); fix that and call `pin_citekey`
   again with the same key to recheck.

File from the metadata as given, even when it looks wrong: a compound surname split in two,
a title carrying its marketing copy, a missing ISBN. The staging collection exists so the
owner can review these, and a quiet fix in your bibliography would hide the problem from
them. Describe each oddity in the handover instead. In the essay's prose and footnotes,
write the author's name and the book's title the way the book itself gives them.

**Readings.** A reading filed in Zotero needs nothing here. One that is not (holdings keys it
`reading:<uuid>`) is filed so the renderer can find its entry: look first with
`zotero_search_items` as for a book above, then file it as
[library.md](library.md#filing-a-reading) describes. A scanned excerpt is never filed: cite
it as its book.

Don't delete Zotero items, move them out of staging, or replace a pinned key.

## 6. Write

Read `assets/template.md` for the skeleton. Aim for 900–1,200 words unless told otherwise.

**The essay stands alone.** No server names, tool names, ids, or "this demonstrates" in the
title, the body, or a sidebar. If a sentence would puzzle a reader who has never heard of
the portal, it belongs in your handover message.

**Let the quotes carry the argument and keep your own claims modest.** Describe an author
only as far as your sources support. "In *The Anxious Organization*, Miller describes…" is
safe; "Miller, a consultant who studied…" is something you would have to know. When you do
add a fact from general knowledge, list it in the handover so the owner can check it.

**First person.** Don't write "I", "me", "my" or "myself" outside quotations, and don't use
"we" or "our" for your own inference. To show that an inference isn't in a source, say so
directly: "None of these authors makes this comparison." If the person's own first-person
sentence is already there, leave it as it is.

**Quotes**

- Put `<!-- quote <id> -->` on the line before every block quote, and before any paragraph
  that quotes inside a sentence. Concept tags may follow the id. When one paragraph quotes
  two saved quotes, put each marker on its own line before it. An iasp server older than
  this rule checks only the last marker against the paragraph and the others against
  nothing; if `validate_markdown` reports a quote with an empty passage, split the paragraph
  so each has its own marker.
- Use `cite_quote`'s `quote` text unchanged. You may quote a run of it, or runs joined by "…";
  never change a word.
- End a block quote with its citation on a final `>` line.

**Citations** are Pandoc's: `[@key, p. 145]` for a printed page, `[@key, chap. 7]` for an
e-book (which has no pages). When the chapter has a title and no number, `cite_quote` returns
a form like `{chap. Lettuce}`; write `[@key, "Lettuce"]` instead, which reads properly.

**Footnotes**, one per quote, are where the reader learns what kind of evidence this is: the
work, chapter or page, edition, and either "checked against the e-book" (or the paper, or
the saved article) or "transcribed from the print edition". This is the honest way to show verification without talking about tools.

**IASP blocks** name what a passage is doing. Call `get_authoring_guide` with topics
`overview`, `wrappers`, and `note-variants` once to see the vocabulary. Use a block only
where it does something a paragraph can't, about one for every 300 words. Four belong in
most essays with a thesis:

- `{.note .context concepts="scheme:slug …"}` to bring in the concept links from step 1, told
  as an observation about a thesaurus of ideas, not about a server.
- `{.note .usage}` for something the reader can do tomorrow.
- `{.note .scope}` for the honest limit of the argument. An essay with a thesis needs one.
- `{.note .disclosure}` at the end: an AI drafted this for the owner, from their library,
  and which quotes were machine-checked and which were not.

Those four are the usual set, not the whole vocabulary. Use any other block when the
passage is doing that job:

- `{.epigraph}` to open on a quote, before the first paragraph. Mark it like any other quote.
- `{.note .insight}` for the turn in the argument, the point the essay has been working
  toward.
- `{.definition}` for a term the argument depends on, defined once where it first matters.
- `{.example}` for a worked case set apart from the line of argument.
- `{.sidebar}` or `{.aside}` for a digression worth keeping but not worth breaking the
  argument for.
- `{.interlude}` for a change of register: a short scene, a story, or a pause between two
  halves of the argument.

The one-per-300-words limit still applies. A wider choice should give a better fit, not more
blocks.

Wrap the body in `::: {.article}`, give it one `# Title`, and end with `## References`
followed by the closing `:::`.

**Byline.** Leave `author` out of the front matter unless the person asked for their name
on it. The disclosure note says who did what.

**Bibliography.** Don't write one. The renderer looks up every citekey in the draft: works
filed in Zotero from the catalogue, and books not filed yet from their Calibre record. It
cannot look up a reading that is not filed, which is why step 5 files them. Leave
`bibliography` out of the front matter. Pass `bibtex_content` only for a source the library
doesn't hold at all; an entry you pass wins over the library's.

**Where.** Put files where the project already keeps such pieces (look for `docs/demo/` or
`drafts/`); otherwise a scratch folder, and say where. Don't commit unless asked.

## 7. Check

`validate_markdown` with the text in `markdown` (the iasp server usually runs on another
machine and cannot open your files, so not a `path`). Besides the block structure, it compares
every marked quote with the saved one and reports each in `quotes.checks`:

- `text: "differs"` shows the saved words and yours around the first difference. The draft
  is wrong, not the quote: restore the saved words. Curly or straight quotation marks, dash
  styles, and emphasis markers are not differences.
- `text: "excerpt"` is a warning: your words are a run of the saved quote, or runs joined by
  an ellipsis. That is allowed, and expected when the saved passage is longer than what the
  essay quotes. Check that what you left out doesn't change the meaning. When you joined runs
  with "…", say in the footnote that the passage is shortened.
- `citekey: "differs"` means the citation names a different work from the quote's.
- `locator: "differs"` is a warning. Keep yours only if it says the same place in words a
  reader will prefer, such as a chapter title for a chapter number.
- `unmarked_block_quotes` lists block quotes with no marker. Mark them or, if the words are
  your own, don't set them as a quotation.
- `unavailable` means the quotes could not be checked at all. Say so in the handover.

Fix your own prose freely, and validate again until nothing is left but warnings you can
explain.

## 8. Render

`render_document` with `markdown` = the full source, `formats: ["md", "ghost", "html", "pdf",
"epub"]`, an `output_dir` and `output_basename` of the slug, and `validate_epub: true`.

Each artifact in the reply has a `url`. Give the person those links; fetch the Markdown one
to read it through and to save copies beside the draft if the project keeps them. Two parts
of the reply are your last check:

- `provenance.checks` repeats the quote comparison on what was actually rendered.
- `bibliography` says where each citekey's entry came from (`zotero`, `corpus`, or `author`)
  and lists any that are `missing` or `ambiguous`. A missing key renders as a raw `[@…]`:
  fix the key or file the book. A key from `corpus` is a book the catalogue doesn't have yet. For a
  book or reading you filed in step 5 that should not happen once `zotero_state` was
  `matched`, so mention it in the handover.

Read the Markdown render through once. Look for a doubled title and reference-list entries
that will embarrass the owner.

## 9. Hand over

Start with one line saying who the essay is written for. Then, briefly:

- the link to read first, the source to edit, and the links to the PDF and EPUB
- each quote: source, place, citekey, and verified or transcribed
- the quotes saved for this piece, by id and project tag, said plainly as citations saved for
  the essay, with none of them proposed for the collection
- what was filed to Zotero staging and what needs review there
- decisions you made on their behalf (byline, citation form, file location)
- facts in the essay that came from your general knowledge, not their books
- how to edit: change anything except the words inside quotes and the bracketed citation
  codes, then ask for the draft to be checked and rendered again

Report plainly what passed and what did not. If the iasp or quote server was unavailable,
say which checks were skipped.
