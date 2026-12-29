---
name: review-essay
description: Write a comparative review essay putting two to four books from the owner's library into dialogue through the Authoring Portal MCP servers (holdings, corpus, quote, terminology, zotero, iasp). Plans a shared reading budget across the books, locates the chapters where their arguments collide, saves the words the essay quotes as citations (verified against e-books or transcribed from paper books), files the books to Zotero staging, marks the essay up with IASP blocks, and renders it to Ghost, HTML, Markdown, PDF, and EPUB. Use this whenever the session has the portal's tools (names ending in find_work, read_book, add_quote, render_document) and the person asks for a comparative review, multi-book review essay, or essay putting two or more specific books in conversation. For a review of a single book, use book-review; for a topic essay drawing briefly from many books, portal-article; for a read-only single-book summary, book-brief.
---

# Review essay

You are writing a comparative review essay in the tradition of long-form review essays: two to four
books read together because setting them beside one another reveals something none of them shows
alone. A review essay is **not** three mini book reviews stapled end to end; it is organized around
the shared question, tension, or blind spot the books expose in each other.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, and the two page
numbers. This skill also uses `get_book_outline`, `propose_quote_fix`, `cite_passage`,
`pin_citekey`, the zotero tools, and iasp's `get_authoring_guide`, `validate_markdown`, and
`render_document`. Tool names carry a prefix that changes between sessions; find a tool by the end
of its name.

[portal-article](../portal-article/SKILL.md) and [book-review](../book-review/SKILL.md) are this
skill's models, and several steps below defer to them. Read those steps when you reach them; what
follows says only where a multi-book review essay differs.

**Citations are not collected passages.** As in [book-review](../book-review/SKILL.md), every quote
you save is saved as a citation for this essay, not as an addition to the owner's collection.
Propose none of them for the collection, not even a shortlist; say plainly in the handover that the
saved quotes are citations and give their project tag.

## 1. Confirm the book set and shared question

A review essay works best with **two to four books** (two or three is usually sharpest).

- **When the person names the books:** `find_work` on each. Check `holdings.text` and
  `holdings.quotes`. At least one book should have `holdings.text`; if a reviewed book has only
  `holdings.quotes` (a paper book with saved transcribed quotes), say so clearly and confirm
  whether to keep it in the reviewed set or treat it as a secondary comparison. A book with neither
  text nor quotes cannot be reviewed.
- **When the person names one book and a question (or a topic for a review essay):** use
  `search_corpus`, `search_quotes`, and `list_concepts` followed by `get_concept` / `get_graph`
  (with `around` set to each matching concept's `scheme:slug` key and `depth: 1`, especially for
  `opposite` and `related` concepts) to propose two to four held books whose arguments genuinely
  collide or complement one another. Confirm the set before reading deeply.

## 2. Plan a shared reading budget across the books

Reading three books whole would exhaust any context window. Plan the reading across the *whole set*
before calling `read_book` on long sections (roughly 15–25 `read_book` calls total):

1. Call `get_book_outline` on each e-book (or read printed contents pages for outline-less PDFs)
   and check each book for any printed-vs-`page_label` offset now, as in
   [book-review](../book-review/SKILL.md) step 1.
2. Run `search_corpus` with `book_id` set on each book for the shared question's key terms and
   rivals (`advanced: true`), so you see exactly which chapters in each book engage the same
   ground — and which books omit a side the others foreground.
3. Decide up front for **each** book:
   - what you will read in full (typically the introduction, conclusion, and the one or two
     chapters that carry its answer to the shared question)
   - what you will sample (chapter openings/closings or targeted hits)
   - what you will skip, and why

Write this per-book plan down. Every reviewed book's reading depth goes into the essay's
`{.note .scope}`.

## 3. Read in passes and find the live collision

Read the planned sections across the books, recording `file_page`, `page_label`, exact candidate
passages, factual or framing slips, and any claims drawn from general knowledge (as in
[book-review](../book-review/SKILL.md) step 2).

Before moving on, test whether you have a real comparative argument by naming two or three concrete
**points of collision**:
- Where do two books diagnose the same problem with incompatible causes or units of analysis?
- Where does one book's evidence undercut or complicate another's prescription?
- What shared assumption do *all* the books leave unexamined?

Check `search_quotes` and `get_concept` for any existing saved quotes from these books (and at
most one or two brief outside comparison works if they sharpen the frame).

## 4. One question, or none

Ask once before saving quotes or filing books, in a question that stands on its own:
- the two to four reviewed books (and any secondary comparison work)
- the shared question and your working comparative thesis in two sentences
- the planned essay structure (the thematic sections, not a book-by-book list)
- the passages you will quote from each book (book, page, first words, new or already saved)
- that nothing has been saved or filed yet

When the person has already given broad permission ("use the full suite", "go ahead and save what
you need"), don't ask: save and file, and say in the handover that you did.

## 5. Secure the quotes, file, and pin the books

- **Quotes:** as [book-review](../book-review/SKILL.md) step 6 (complete thought per
  [library.md](library.md#how-much-to-save), `project:<slug>` + concept tags, `comment` explaining
  what the passage does in both the book and the essay, `propose_quote_fix` for any page-label
  offsets or edited-volume chapter authors, then `cite_quote` for every quote and `cite_passage`
  once per new book).
- **Zotero and pinning:** as [portal-article](../portal-article/SKILL.md) step 5 for *every*
  reviewed book and cited comparison work (check existing items first, file missing books to
  `Corpus MCP/Staging`, read back, `pin_citekey` until `matched`, and log every metadata oddity
  for the handover).

## 6. Write

Read [assets/template.md](assets/template.md) for the skeleton. Aim for 2,000–3,500 words unless
told otherwise. [portal-article](../portal-article/SKILL.md) step 6 governs quote markers,
citations, IASP blocks, byline, bibliography, and file paths. A review essay differs in shape:

1. **Multi-book bibliographic headnote** directly under the title and subtitle: one compact line
   per reviewed book (author, *title*, publisher, year, pages as the book gives them).
2. **The shared question**: open with the problem, phenomenon, or tension that brings these books
   onto the same desk, introducing each book's stake briefly without turning the opening into a
   catalogue.
3. **Thematic comparative sections (2–4 sections)**: organize by *claim, axis, or collision*,
   putting the books in direct dialogue inside each section rather than giving each book its own
   isolated summary chapter. Give every reviewed book a fair hearing in its own words before
   pressing where it breaks down.
4. **What the set reveals — and misses**: a synthesis / verdict section judging what you see by
   reading these books together, what each contributes, where each falls short, and who should
   read which one (and in what order).
5. **`{.note .scope}`**: one explicit line per reviewed book stating what was read in full, what
   was sampled, and what was skipped.
6. **`{.note .disclosure}`**: an AI drafted this review essay for the owner from their library,
   which quotations were verified against e-books vs. transcribed from paper copies, and any
   unconfirmed facts taken from general knowledge.

**First person.** Don't write "I", "me", "my" or "myself" outside quotations, and don't use
"we" or "our" for your own inference. To show that an inference isn't in a source, say so
directly: "None of these authors makes this comparison." If the person's own first-person
sentence is already there, leave it as it is.

**Footnotes and quote markers:** one footnote per source (edition, format read, brief scope), and
`<!-- quote <id> -->` on its own line above each quoted block or paragraph (following
[book-review](../book-review/SKILL.md) step 8 when one paragraph quotes two passages).

## 7. Check outside claims, validate, render, hand over

1. **List claims to check** as [book-review](../book-review/SKILL.md) step 9 (every historical,
   biographical, or external fact not sourced from the held books; verify via web search if
   available, or disclose plainly as unconfirmed).
2. **Validate and render** as [portal-article](../portal-article/SKILL.md) steps 7–9, putting
   `ghost` first in `formats` when for a blog, then `md`, `html`, `pdf`, `epub`.
3. **Handover**, after naming who the essay is written for:
   - links to read first, edit, and the other renders
   - per-book reading scope (read in full, sampled, skipped)
   - every quote used: book, printed and file page, citekey, verified or transcribed
   - **the citations saved**: ids and project tag, stated plainly as citations for this essay, with
     none proposed for the collection
   - any `propose_quote_fix` calls awaiting human approval (page offsets, chapter authors)
   - books filed to Zotero staging and any metadata oddities
   - errors or text damage (dropped ligatures) encountered in any book
   - external claims checked or left for the owner to confirm

Report plainly what passed and what did not, and name any check skipped if a server was unavailable.
