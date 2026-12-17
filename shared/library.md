# The library and its tools

These skills all work on one person's library through the Authoring Portal's MCP servers.
This file is what they share. Read it once before the first tool call.

## Finding the tools

Tool names carry a prefix that depends on how the portal is configured (`corpus_search_corpus`,
`mcp__…__corpus_search_corpus`), and prefixes have changed between sessions. Find a tool by the
end of its name. If the portal's tools are not in the session at all, say so and stop: nothing
here can be done from memory.

| Server | It answers | Tools the research skills use |
|---|---|---|
| holdings | What does the owner have, and in what form? | `find_work`, `get_work` |
| corpus | What do the e-books say? Which free books could fill a gap? | `search_corpus`, `read_book`, `get_book_outline`, `render_page`, `list_shelves`, `list_books`, `find_open_books` |
| papers | What do the indexed papers' PDFs say? | `search_papers`, `read_paper`, `get_paper_outline`, `cite_passage`, `render_page` |
| readings | What do the owner's articles, web pages, documents, and scanned book chapters say? | `search_readings`, `get_reading_outline`, `read_reading`, `cite_passage`, `render_page` (PDFs only) |
| quote | What has been quoted, and is it verified? | `search_quotes`, `get_quote`, `get_concept`, `list_concepts`, `add_quote`, `cite_quote` |
| terminology | How do the concepts relate? | `search_terms`, `get_term`, `get_graph` |
| iasp | Do a draft's marked quotes match the saved ones? | `validate_markdown` |

## Three kinds of holding

`find_work` returns one row per work with its `holdings`. What a work has decides how far its
words can be trusted, so say which kind it is whenever you report a passage.

- **Text** (`holdings.text`): the work's words in a file one of three servers indexes, each
  read with that server's tools:
  - a Calibre e-book (`holdings.text.book_id`): `corpus-mcp`;
  - a Zotero paper whose PDF `papers-mcp` indexes (the entry with `service: "papers-mcp"` and
    a `paper` key: `holdings.text` itself, or `holdings.text.also` when the work also has a
    Calibre copy): `papers-mcp`;
  - readings (`holdings.text.readings`, always a list, each entry with `service:
    "readings-mcp"`, `reading`, `format`, and `coverage`): articles, web pages, essays,
    reports, and documents, and scanned chapters of shelf books, kept by `readings-mcp`. The
    list sits beside a book or paper entry when the work has one; when readings are its only
    text, `holdings.text` holds just the list.

  You can search a text, read it, and check a quote against it. A quote saved from any of them
  via `add_quote` is `verified`. A reading listed under `holdings.file.readings` has no text:
  it can be opened, not searched or quoted.
- **Quotes only** (`holdings.quotes`, no text): a paper book the owner typed passages from.
  These quotes are `transcribed`: as accurate as the typing, with a real printed page. You
  cannot recheck them. Prefer grade A, and mention a flag such as `ocr_suspect` or `no_locator`.
- **Neither**: a catalogue record. It can be cited, not quoted.

**An excerpt is not the book.** A reading with `coverage: "excerpt"` is a scan of part of a
paper book on the shelves, and holdings lists it under that book's work. `excerpt_range` says
which part (`chap. 4, pp. 82–115`), and only that part can be searched, read, or checked; a
book may have several. When a search finds nothing in an excerpt, say that the excerpt
(naming its range) has nothing on the topic, never that the book has nothing. The book's other
quotes, if it has `holdings.quotes`, are transcribed from the print copy.

`cannot_cite` on a work says what stands in the way of citing it: `not_in_zotero`, `no_citekey`,
or `ambiguous_edition`. Most Calibre e-books have text and still cannot be cited until they are
filed; indexed papers are already in Zotero, though an occasional one may still lack a citekey.
A reading need not be in Zotero to be read and quoted, and many are not.

Words you copy out of `read_book`, `read_paper`, or `read_reading` are **read, not saved**.
They are the work's words as the file has them, but nothing has checked your copy. Label them
that way until `add_quote` saves them as `verified`.

## Keys

- A book in the corpus is `main:42` (its book id) or its citekey.
- An indexed paper in `papers-mcp` is named by `holdings.text.paper` (its citekey, or its
  Zotero item key); pass that as `paper` to `papers-mcp` tools, and pass the work's Zotero key
  (`zotero:<library>/<key>`) or citekey as `work` to `add_quote`.
- A reading is named by its entry's `reading` (`reading:<uuid>`). Pass it as `reading` to
  `readings-mcp` tools and as `work` to `add_quote`. A filed reading's Zotero key or citekey
  works too, but for an excerpt always pass the reading's own key: the parent book's key may
  stand for several excerpts. `search_readings` names each result's reading by its `reading`.
- A work in holdings has a `key`: `zotero:<library>/<item>`, `calibre:<uuid>`, `reading:<uuid>`
  (a reading not filed in Zotero, with `cannot_cite` holding `not_in_zotero`), or
  `quote:<id>`. Every holdings tool takes any key the work has; `get_work` with an excerpt's
  `reading:<uuid>` returns its book. A citekey that is only proposed (`citekey_source:
  "proposed"`, on a reading or a Calibre book not yet filed) is not one of them: holdings finds
  nothing by it until it is pinned. Look such a reading up by its `reading:<uuid>` or its
  title words.
- A work's saved quotes: if it has `holdings.quotes`, call `search_quotes` with `work` set to
  `holdings.quotes.work`. If it has no `holdings.quotes`, it has no saved quotes; say so, and
  skip the call.
- A concept is `scheme:slug` (`human-work:blame`) on every server.
- A quote's id is the `id` at the top of its result. Its work is named by `work.key`.

## Two page numbers

`file_page` is the position in the work's file, the number `search_corpus`, `read_book`,
`search_papers`, `read_paper`, `search_readings`, and `read_reading` work in. `page_label` is
the number printed on the page, the only one a reader can look up. They are never interchangeable, and a `file_page`
is never cited.

Some sources have no printed pages: an EPUB or MOBI (`page_kind: "location"`), and also a PDF
converted from one or printed from a web page. `label_source` (on `verify` answers, anchors, and the
outlines' `page_labels.source`) says where a source's page labels come from: `pinned` (checked with
`pin_page_labels`), `pdf` (the PDF's own labels), `inferred` (from its folios), `zotero_pages`, `file`
(only file positions: `page_label` is null until someone pins the numbering), or `unpaginated` (no
printed pages). A quote from a source without printed pages is cited by its place in the outline:
`chap. 7`, `sec. 7.2`, or `sec. Introduction`; with no outline either, by the work alone.

A reading in HTML, Markdown, EPUB, or DOCX never has printed pages (`label_source:
"unpaginated"`, `page_label` always null): its `file_page` counts blocks of text, not pages.
Cite it by its section; when its `section` is null, by paragraph (`para. 12`, from
`paragraph`). A PDF reading follows the PDF rules above. Whatever the source, when
`page_label` is null there is no page to cite, and `file_page` never stands in for one.

When `add_quote` saves from a work with text, pass `file_page` (where the check starts
looking) and leave out `page_label` unless you checked the printed number yourself with `render_page`;
the source's own printed page is used when it has one. A verified passage is always saved: when the
pages given don't fit, its `warnings` say what was used instead. Flags tell you what to check before
citing: `unverified_page` (a PDF whose numbering isn't pinned: check a page with `render_page`, then
`pin_page_labels` with `file_page` and `page_label`, or `unpaginated: true` if it prints no numbers),
`page_disagrees` (the page given disagrees with the source's numbering), and `unpaginated` (no pages
or outline: cite the work alone).

For PDFs (books, papers, and readings), `get_book_outline`, `get_paper_outline`, and
`get_reading_outline` report `page_labels` (where the labels come from, any inferred numbering,
and a suggested pin) and, on papers and readings, `text_quality` (dropped ligatures or
characters with no text). Use `render_page` to inspect a PNG of a PDF page whenever printed
page numbers look off or a figure, table, or equation is garbled in extracted text.
`get_reading_outline` also gives a reading's `format`, `coverage`, and `excerpt_range`.

## Searching

- `search_corpus` ANDs its words. Put a phrase in double quotes. With `advanced: true` the query
  goes to the search engine unchanged, so `OR`, `NOT`, and `NEAR(blame accountability, 12)` work.
  Narrow with `shelf`, `tag`, `author`, or `book_id`.
- `search_papers` searches every indexed paper's PDF text the same way: words ANDed, phrases in
  double quotes, `*` prefix matching, ligature-tolerant matching, and `advanced: true` for FTS5
  (`OR`, `NOT`, `NEAR()`). Narrow with `paper`, `author`, `venue`, `item_type`, `year_from`, or
  `year_to`.
- `search_readings` searches every reading's text the same way: words ANDed, phrases in double
  quotes, and `advanced: true` for FTS5. Each result is one passage (`snippet`, with the
  matched words in «»), named by its `reading`, with `file_page`, `section`, and `paragraph`.
  Narrow with `reading` (one reading), `author`, `venue`, `year_from`, `year_to`, `item_type`,
  `format`, or `coverage` (`excerpt` for the scanned chapters of shelf books); `zotero_key` set
  to a shelf book's item key finds its excerpts. With no `query`, it lists the readings the
  filters match.
- A result from any search is a snippet. Never report what an author says from a snippet:
  `read_book`, `read_paper`, or `read_reading` a page (or a few paragraphs) either side first,
  so you know where the sentences begin and end and whether the author is stating a view or
  arguing against it.
- A phrase search fails if one word differs. To find a passage whose wording you are unsure of,
  search for two or three short runs (four to six words) from different parts of it.
- Each `search_corpus` hit names its book's `shelves`. A result's `has_more` (on all three
  text searches) says whether more hits follow; to get them, search again with `offset` set to its `next_offset`. A false
  `has_more` means only that this query and its filters have no more hits. Before saying the
  library has nothing more on a topic, search other phrasings too.
- A common word alone ("blame") finds fiction, scripture, and software manuals. Pair it with a
  second word, or use `shelf`, before reading anything.
- `find_work` searches titles and creators, not subjects. A topic is found through
  `search_corpus` (what the books say), `search_quotes` (what was collected), and
  `list_concepts` (how the owner names it).

Some calls return far more than you can read: `list_concepts` with no filter, `status` on any
server, `get_book_outline` on a book with hundreds of sections. Pass a `query` or a `limit`, or
read the saved result with a script and pull out what you need.

## Free books the library lacks

`find_open_books` searches two catalogues of free books: the Open Textbook Library (college textbooks, most of
them introductory) and OAPEN (open-access academic books, most from university presses). It matches words in
titles, subjects and descriptions, so try two or three phrasings, and pass `language` (such as `"English"`) for
the languages the owner reads. Each result's `book` id (`oapen:58464`) is what the owner needs to get it.

- `library_book` set: the library already has it. That is not a gap; it is a book your searches missed.
- `request` set: it has already been asked for, and says where that stands.
- `match: "most_words"` is a weaker match than `"all_words"`.
- `catalogues` says when a catalogue could not be searched (OAPEN's is downloaded now and then); say so rather
  than reporting that it has nothing.

The description is the publisher's blurb. You have not read the book, so say what it is about only as the
catalogue describes it, and never quote it as the author's words.

## Reading and writing

Every tool in the table above only reads, except `add_quote`, which adds to the owner's quote
store. Getting a free book (`request_open_book`) is the owner's decision, and no research skill makes it. A research skill is read-only unless its own instructions name a write. Before any
write, ask once, in a question that is complete in itself (the person may see only the
question): what would be saved, where, and that nothing has been saved yet.

## Filing a reading

Only the skills that file books (the article skills) file readings, and only after their one
question. A reading's citekey (`citekey`, with `citekey_source`) works before it is filed, and
filing keeps the same key, so a piece never waits for it. A reading whose `cannot_cite` holds
`no_citekey` has none yet: only `file_reading` mints one, so without it, say so and do not
cite the reading.

- **A scanned excerpt** (`coverage: "excerpt"`) is part of a book, never a work of its own:
  never add it to Zotero. Cite it as its book, by the book's citekey and the printed page. If
  holdings shows it as a `reading:<uuid>` work, it is not yet linked to its book: find the
  book with `find_work`, and if it is in Zotero, `pin_citekey` with `reading`, `zotero_key` =
  the item key from the book's `zotero:<library>/<key>`, and `relation: "excerpt_of"`. Pass no
  `citekey`: the book's own key stays as it is. If the book is not in Zotero, say so in the
  handover and leave the excerpt unlinked.
- **With `file_reading` in the session** (the `authoring-ext` portal): call it with
  `readings: [<reading key>]` and run the calls it returns, in order, putting the key
  `zotero_add_item` returned wherever a call says `<the key zotero_add_item returned>`. Then
  `pin_citekey` as in the last step below.
- **Without it**, three calls:
  1. `zotero_add_item` with `source` = the `csl` item from readings-mcp's `cite_passage` as
     JSON, without its `id`; `source_type: "csl_json"`; `collections: ["Readings
     MCP/Staging"]`; `create_missing_collections: true`; and `attach_mode: "none"` (the file
     stays in readings-mcp).
  2. `zotero_update_item` on the new item: add a line `Reading-ID: reading:<uuid>` to `extra`,
     keeping what `extra` already holds, and set `fields: {citation_key: <the reading's
     citekey>}`. The renderer finds a work's entry by its Zotero citekey, and the `Reading-ID`
     line lets the link be rebuilt.
  3. `pin_citekey` with `reading`, `zotero_key` = the new item's key, and `citekey` = the
     reading's citekey. Its `zotero_state` says whether the filing is complete: `matched`
     means it is. Otherwise `zotero_note` says what is wrong (the item's citekey differs, it
     is not in the mirror yet, or its `extra` lacks the `Reading-ID` line); fix that and call
     `pin_citekey` again with the same arguments to recheck.

## How much to save

A saved quote outlives the piece it was saved for. It sits in the owner's collection, where a
search or a concept finds it later without the page around it. So save a passage that reads
correctly on its own, and quote from it whatever the piece needs: a sentence, a phrase, or runs
joined by "…". The checks (iasp-mcp's `validate_markdown`, and cited-article's
`check-draft.mjs`) report a quote that uses part of its saved passage as an excerpt, and
accept it.

Save the shortest unbroken run that the author would recognize as their view if it were read
alone. Often that is two to five sentences. It can be one sentence, and it can cross a
paragraph break. A whole paragraph is right only when the paragraph makes one point. Begin and
end on sentence boundaries: a sentence cut short can say the opposite of the whole one, as
"the source of all human suffering" does when the sentence goes on to call the same thing
"the source of all satisfaction". Read a page either side, then extend the run when:

- it points outside itself: "this statement", "such a view", a sentence that opens with "But",
  "Yet", or "Equally"
- the next sentence qualifies, limits, or answers it, or finishes the claim
- the author states the view in order to argue against it, or is quoting someone else (take in
  the words that say so)

Stop where the next sentence moves to another point. The sentences you add serve the reading of
the words you cite. A sentence added because it is also good is a choice of what to keep, and
that choice is the owner's: quote-harvest is where they make it.

Before saving, look for the passage in the store: `search_quotes` with `work` and a few of the
cited words. `add_quote` catches only an exact repeat, so a longer passage around a sentence
already saved becomes a second quote, and both stay in the collection.

- If a saved quote already contains the cited words and reads correctly on its own, use it and
  quote a run of it.
- If a saved quote is a fragment of the passage you would save, extend it in place: `add_quote`
  with `extends` = its id and the longer text. The longer text is checked against the book like
  any other, and the fragment's own words must be a run of it, on whole words. The quote keeps
  its id, tags, and history, and the answer carries `extended`. Only a verified quote an agent
  saved, which no person has edited or promoted, can be extended this way.
- If that answers `not-extendable` (a person saved, edited, or promoted the quote), save the
  passage on its own with `add_quote`, say in its `comment` which quote it extends ("extends
  #934"), cite the new quote rather than the fragment, and tell the owner in the handover that
  the fragment can go.

In the `comment`, say what the passage does in the author's argument as well as what it does in
the piece. Write it so it could stand beside the quote on a public page: the quote store can be
set to publish comments.

## Reporting a passage

Give each passage the same four things, so the person can find it and knows what it is worth:

- the work, by author and title as the book gives them
- the place: printed page (`p. 145`), or chapter, section, or paragraph for a source with no
  printed pages (`chap. 7`, `sec. Introduction`, `para. 12`; `cite_quote`'s `locator_text`, or
  for a reading's passage not saved, readings-mcp `cite_passage`'s),
  never a `file_page` alone
- its standing: verified, transcribed, or read and not saved
- the id to pick it up with: the quote id, or the book id / paper key / reading key and
  `file_page`

Words inside quotation marks are copied character for character from the tool's result. To
shorten, mark every cut with "…". If you want to put it your own way, drop the quotation
marks. A near-quote inside quotation marks is the one error the person cannot see.

Keep your own summary of an author apart from their words, and say only what the passage you
read supports. Before a sentence that names two authors as holding the same view, check that
each one's passage says it. A fact from your general knowledge is labelled as that.
