---
name: paper-brief
description: Produce a structured read-only brief on one academic paper (or compare two to three papers) in the owner's library through the Authoring Portal MCP servers (holdings, papers, corpus, quote, terminology). Inspects the paper's outline, PDF text quality, and printed page labels, reads the paper in passes, renders PNG pages for tables, figures, equations, or folio checks when needed, gathers saved quotes and concepts, and places the paper beside related papers and books on the owner's shelves. Read-only. Use whenever the session has the portal's tools (names ending in find_work, get_paper_outline, read_paper, render_page, cite_passage) and the person asks for a brief, summary, method breakdown, notes, or comparison of papers they hold. For books, use book-brief; to harvest quotes into the quote store, quote-harvest; to add a missing paper or PDF, paper-intake.
---

# Paper brief

The person wants to understand, recall, or compare one to three academic papers (articles,
conference papers, preprints, reports, or theses) they hold — the research question, thesis,
method or evidence, key findings, limitations, tables/figures, saved quotes, and neighbouring
works in the library — without drafting a piece or changing their quote store or Zotero.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, the two page
numbers, and how to report a passage.

Nothing is saved, filed, or changed.

## 1. Locate the paper and check its PDF and metadata

Call `find_work` with the title, author, citekey, or key (follow with `get_work` when you need
full edition or linkage details). If the person gives only a partial title, venue, or phrase,
`search_papers` (with `author`, `venue`, `year_from`/`year_to`, or `item_type`) finds the
indexed paper directly.

Check `holdings.text` (and `holdings.text.also`, where `holdings-mcp` puts the paper entry when
a work also has a Calibre e-book):

- **Indexed paper** (an entry in `holdings.text` or `holdings.text.also` with
  `service === "papers-mcp"`). Take that entry's `paper` key and pass it as `paper` to
  `get_paper_outline`. Read three things before quoting any page number:
  1. `pdfs` — which PDF attachments exist, whether any could not be read, and which
     `attachment` key to pass when there are several.
  2. `page_labels` — where `page_label` comes from, any numbering inferred from folios with its
     suggested pin, and Zotero's page range. If labels look inferred or off, verify one page
     visually with `render_page` so every reported page is the real printed number, and note
     the suggested pin for `quote-audit` in the brief.
  3. `text_quality` — ligature drops or characters with no text. When text extraction is
     damaged on a key page, call `render_page` to read the image instead of guessing.
- **Quotes only (`holdings.quotes`, no indexed PDF).** Build the brief honestly from saved
  quotes (step 3) and Zotero metadata, saying up front that no PDF text was read.
- **Catalogue record only (neither indexed PDF nor quotes).** Report the bibliographic record
  and stop; point to `paper-intake` if a PDF or open-access copy needs to be fetched. Do not
  reconstruct a paper's methods or findings from general knowledge.

## 2. Read in passes and check visuals

Budget roughly 12–20 tool calls for one paper (20–30 for a 2–3 paper comparison):

- **Short papers (up to ~15 pages).** Read straight through with `read_paper` (`max_chars` up
  to `40000`, following the continuation `file_page`), watching page headers for `file_page`,
  `page_label`, and `section`.
- **Long papers, reports, or theses.** Plan passes from `get_paper_outline`:
  - **Read in full:** abstract, introduction, methods/data or theoretical setup, core findings,
    and discussion/limitations/conclusion (using `section` or page ranges in `read_paper`).
  - **Sample:** literature review, secondary analyses, or sections where `search_papers` with
    `paper` set shows the person's target terms clustering.
  - **Skip:** appendices, reference lists, or supplementary tables outside the question.
- **Tables, figures, equations, and damaged pages.** Whenever a result lives in a table, chart,
  diagram, or equation that extracted text garbles — or when `page_labels` needs visual
  verification — call `render_page` on that `file_page` (or `page_label`) and inspect the PNG.
  Never invent numbers from garbled table text.
- **Citations.** Call `cite_passage` on one or two key page ranges to confirm the real CSL
  metadata (venue, volume, issue, page range, DOI, citekey) and check for `warnings` (inferred
  or file-position labels).

Keep track of which sections were read in full, sampled, or taken from the outline alone. Never
describe an unread section's findings from its heading. Label every passage copied from
`read_paper` as **read and not saved**.

## 3. Check saved quotes and concepts

Call `search_quotes` with `work` set to the work's quote key (retrying with `quote:<id>` from
`keys.quote` if `holdings.quotes` is set and the first key returns none, per
[library.md](library.md#keys)). Note count, standing (`verified` vs. `transcribed`), flags
(`ocr_suspect`, `no_locator`, `anchor_lost`), and attached concepts. For the top one to three
concepts, call `get_concept` (and `get_term` or `get_graph` with `depth: 1` when its
neighbourhood clarifies where the paper sits in the owner's map).

## 4. Place the paper in the library

Run two quick library-wide checks across both papers and books:

1. **Related papers.** `search_papers` (without `paper`) for two or three distinctive terms
   from the paper, plus a search for the lead author's surname paired with a distinctive title
   word to find other indexed papers that cite or respond to it. Read a page either side with
   `read_paper` for the best two or three hits in *other* papers.
2. **Related books.** `search_corpus` for the same core terms or author surname, `limit: 15`,
   and `read_book` a page either side of the strongest one or two hits.

## 5. The brief

The brief is your reply. Save it as a file only when asked, or when the project keeps research
notes, and then say where.

1. **Snapshot**: authors, title, venue (journal, conference, institution, or preprint server),
   year, DOI, citekey (or `cannot_cite`), printed page range, holding form, `text_quality` and
   `page_labels` notes (including any offset worth fixing via `quote-audit`), and saved quote
   count.
2. **Question, thesis, and method**: three to five sentences stating the research question, the
   main claim, and the method, data, or analytical framework — grounded strictly in what was
   read.
3. **Section map**: a concise table or ordered list with printed page (`page_label`), what each
   section does, and its reading basis (*read*, *sampled*, or *outline only*).
4. **Key findings, limitations, and visuals**: the paper's substantive results, the caveats or
   limits the authors themselves state, and any tables, figures, or equations verified with
   `render_page`.
5. **Representative passages**: three to six verbatim passages capturing the paper's core
   claims or definitions, reported per [library.md](library.md#reporting-a-passage) (work,
   printed page, standing, and quote id or paper key + `file_page`).
6. **Already in the quote store**: count, top concepts, notable saved quotes, and any flags.
7. **Where it sits in the library**: two to four neighbouring papers or books that share its
   question, extend it, or push back, with one line each on the connection. (When comparing
   2–3 papers, add a short side-by-side table of question, method, core claim, and where they
   agree or clash.)
8. **Scope and next steps**: plainly state what was read in full, sampled, visually inspected,
   or skipped. Offer natural follow-ups: saving passages as verified quotes (`quote-harvest`),
   stress-testing a claim against the shelves (`counter-reading`), pinning bad PDF page labels
   (`quote-audit`), or fetching missing PDFs (`paper-intake`).

Keep your summary strictly within what the pages in front of you say, and label any background
context from general knowledge explicitly as general knowledge.
