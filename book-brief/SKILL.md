---
name: book-brief
description: Produce a structured read-only dossier on one book (or one article, essay, or other reading) in the owner's library through the Authoring Portal MCP servers (holdings, corpus, readings, quote, terminology). Maps the book's thesis and chapters from its outline and planned reading passes, gathers the quotes already saved from it and the concepts they carry, and shows where the book sits beside other works on the owner's shelves. Read-only. Use this whenever the session has the portal's tools (names ending in find_work, get_book_outline, read_book, get_reading_outline, read_reading, search_quotes) and the person asks for a brief, summary, chapter map, notes, or refresher on a particular book they hold, without wanting a finished review essay or saved quotes. For a finished review essay, use book-review; for academic papers, paper-brief; to harvest quotes into the quote store, quote-harvest; to compare several books in an essay, review-essay.
---

# Book brief

The person wants to understand, recall, or mine one book they hold — its thesis, how its chapters
build, what they have already quoted from it, and which other books in their library speak to it —
without drafting a review or changing their quote store.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, the two page
numbers, and how to report a passage.

Nothing is saved, filed, or changed.

## 1. Locate the book and check what can be read

`find_work` with the title, author, or key; follow with `get_work` when you need full edition or
linkage details. Note its holding form and any `cannot_cite` flag:

- **E-book with text (`holdings.text`).** Call `get_book_outline`. If the file is a PDF with no
  outline, read the printed contents pages in the first dozen file pages and record each part and
  chapter with its starting file page. Compare one or two printed page numbers against `read_book`'s
  `page_label`: if they disagree by a constant offset, note it so every reported page is a printed
  page, not a raw `file_page`.
- **Paper book with a scanned excerpt** (an entry in `holdings.text.readings` with
  `coverage: "excerpt"`, usually beside `holdings.quotes`). Only the part `excerpt_range`
  names can be read: `get_reading_outline` and `read_reading` with the entry's `reading` key
  (a book may have several excerpts). Read the excerpt as below, and build the rest of the
  brief as for a quoted paper book. Say up front which part was read from the scan; a chapter
  outside it is never *read* or *sampled*.
- **Article, essay, or other reading** (an entry in `holdings.text.readings` with
  `coverage: "full"`, and no `book_id`). It is not a book: use only the reading tools,
  `get_reading_outline`, `read_reading`, and `search_readings` with `reading`, never
  `get_book_outline` or `read_book`. Read a short one in full. Its map in step 5 is by
  section, and its passages are placed by printed page only for a PDF with trusted labels,
  otherwise by section, or by paragraph (`para. 12`) when it has no sections.
- **Quoted paper book (`holdings.quotes`, no `holdings.text`).** You cannot read the book's full
  text. Build the brief honestly from its saved quotes (step 3) and catalogue metadata, and say up
  front that every claim rests on the owner's transcribed passages rather than a full reading.
- **Catalogue record only (neither text nor quotes).** Report the bibliographic record and stop.
  Optionally run `find_open_books` with the title and author to check whether an open-access copy
  exists, and give its `book` id if found. Do not reconstruct the book's chapters or argument from
  general knowledge.

## 2. Plan and read in passes (e-books and readings)

Do not try to read a whole book into the context window. Budget roughly 15–25 tool calls across the
whole brief and decide before reading:

- **Read in full:** the preface or introduction, the conclusion, and the one or two chapters that
  carry the central claim (or the chapters the person specifically asked about).
- **Sample:** the opening and closing pages of the remaining chapters, or the sections where
  `search_corpus` with `book_id` set (or `search_readings` with `reading`, for an excerpt)
  shows the book's key terms clustering.
- **Skip:** appendices, notes, or chapters outside the person's question.

Keep track of exactly which sections were read in full, sampled, or taken from the outline alone.
Never describe a chapter's argument from its title without labelling it *outline only*.

As you read, note:
- the central claim and the problem or rival view the book argues against
- key terms or distinctions the author introduces or redefines
- four to eight representative passages (`file_page`, `page_label`, exact opening and closing words)
  that capture the book's thinking

Words copied from `read_book` or `read_reading` are **read and not saved**; label them that
way.

## 3. Check what the owner has already quoted

If the work has `holdings.quotes`, call `search_quotes` with `work` set to `holdings.quotes.work`;
if it has none, the owner has quoted nothing from it, so say that and go on. Page through with
`offset` if there are more than one page, or read the total and sample when a book has dozens
of saved quotes.

Note:
- how many quotes are already saved, their verification standing (`verified` vs. `transcribed`), and
  any flags (`ocr_suspect`, `no_locator`)
- which concepts and tags the owner attached to this book's passages
- for the two or three most frequent concepts, call `get_concept` (and `get_term`, or `get_graph`
  with `around` set to that concept's `scheme:slug` key and `depth: 1`, when the concept's
  neighbourhood clarifies how the book sits in the owner's map)

## 4. Place the book in the library

Run two quick library-wide checks:

1. **Books on the same ideas.** `search_corpus` across the library (no `book_id`) for the book's
   two or three distinctive concepts or terms, `limit: 15`, keeping works other than this one that
   treat the idea substantively. `search_readings` with the same terms finds articles and
   essays on them.
2. **Books that cite or argue with this one.** `search_corpus` across the library for the author's
   surname paired with a distinctive word from the title (or the full name for a common surname),
   `limit: 15`. For the best two or three hits in *other* books, `read_book` a page either side to
   verify whether the citing book builds on it, qualifies it, or pushes back.

## 5. The brief

The brief is your reply. Save it as a file only when asked, or when the project keeps research
notes, and then say where.

1. **Snapshot**: author, title, publisher, year, pages (as the book gives them), holding form
   (with each excerpt's range), citekey or `cannot_cite` reason, and count of quotes already in
   the store.
2. **What the book argues**: three to five sentences stating its core thesis, its method or form,
   and what it pushes against — grounded strictly in what was read.
3. **Chapter and part map**: a concise table or ordered list with printed page (or chapter for an
   EPUB), what each part does, and its reading basis (*read*, *sampled*, or *outline only*).
4. **Key terms and representative passages**: the main distinctions the author uses, illustrated by
   four to eight passages reported the way [library.md](library.md#reporting-a-passage) describes
   (work, printed page or chapter, standing, and quote id or book id + `file_page`).
5. **Already in the quote store**: count, top concepts tagged on this book, notable saved quotes
   already present, and any flags worth attention.
6. **Where it sits in the library**: two to four held works that share its question, contrast with
   it, or cite it directly, with one line each on the connection.
7. **Scope and next steps**: plainly state what was read in full, what was sampled, and what was
   left unread. Offer the natural follow-ups: harvesting quotes (`quote-harvest`), writing a full
   review (`book-review`), putting it beside another book in a comparative essay (`review-essay`),
   or testing one of its claims (`counter-reading`).

Keep your summary within what the pages in front of you say, and label any fact from general
knowledge as such.
