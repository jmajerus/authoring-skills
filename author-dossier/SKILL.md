---
name: author-dossier
description: Profile one author or thinker across all works by and about them in the owner's library through the Authoring Portal MCP servers (holdings, corpus, papers, quote, terminology). Inventories every held book, indexed paper, and secondary work that engages them, maps the concepts tied to their passages, traces recurring positions and shifts across works, and notes gaps in the library's coverage. Read-only. Use this whenever the session has the portal's tools (names ending in find_work, search_corpus, search_papers, search_quotes, get_concept) and the person asks what they hold by or about a thinker, how an author's argument develops across their books or papers, who in the library argues with them, or for an author profile or reading background on one writer. For one book in detail, use book-brief; for one paper, paper-brief; for one idea across authors, concept-dossier.
---

# Author dossier

The person wants to see one thinker through the lens of their own shelves: everything they hold
*by* the author, everything they hold *about* or arguing with the author, which concepts in their
thesaurus cluster around that writer, and where the author's views recur or shift across works.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, and how to report
a passage.

Nothing is saved, filed, or changed.

## 1. Inventory works *by* the author

Search in three places so paper books, uncatalogued e-books, and catalogue-only holdings all turn
up:

- `find_work` with `author` set to the author's surname (and a second call with full name or
  spelling variant if the surname is common or transliterated). For each hit, note its `holdings`
  (`text`, `quotes`, or catalogue-only), year, citekey, and `cannot_cite`.
- `list_books` with `query` set to the author's surname (or `search_corpus` with `author` set)
  to catch e-books whose Calibre author field differs from Zotero's, plus `search_papers` with
  `author` set to catch indexed papers.
- `search_quotes` with `author` set to the author's surname (which also matches chapter authors
  and attributions) to catch paper books and edited-volume chapters in the quote store.

Deduplicate into one chronological list of works *by* the author (including chapters in edited
volumes where visible), with holding form and saved quote count for each. If the library holds
nothing by the author, say so plainly and check step 2 — the shelves may still hold secondary
works about them.

## 2. Find works *about* or engaging the author

- `find_work` with `query` set to the author's full name (and surname alone if distinctive) to
  catch secondary works and biographies whose titles name the thinker — including catalogue-only
  books with neither e-book text nor quotes. Drop works *by* the author already listed in step 1
  and merge the rest into the inventory of works *about* them.
- `search_corpus` across the library (no `author` filter) for the author's full name, `limit: 20`.
  If the surname is distinctive, a second search pairing the surname with one or two of the
  author's main topics (`advanced: true` with `OR` / `NEAR`) catches books that use surname only.
  Group hits by book and drop works by the author themselves and passing footnote mentions.
- `search_quotes` with `query` set to the author's surname to find saved quotes by *other* writers
  that discuss, praise, or attack this thinker.

## 3. Map the owner's concepts around this author

Inspect the concepts and tags attached to every saved quote by or about the author.

- Call `list_concepts` with the author's surname or eponymous term (if any) to see whether the
  thesaurus has a concept or school named for them.
- Call `get_concept` on the three to five concepts most frequently attached to this author's quotes
  (and `get_graph` with `around` set to each concept's `scheme:slug` key and `depth: 1` on the top
  one or two when their `opposite` or `related` links reveal who else in the library occupies the
  same territory).

## 4. Read in context

Keep the dossier proportionate (~25–35 tool calls total). Choose three to five e-books or
indexed papers — prioritizing the author's own core held works plus the one or two secondary
works that engage them most substantively — and call `read_book` or `read_paper` around the
sharpest passages:

- clear statements of the author's central claims or definitions
- moments where a later work revises, narrows, or extends an earlier one
- passages where another writer in the library directly critiques or builds on this author

Never infer a shift or disagreement from search snippets alone; read a page either side first.
Label every passage taken from `read_book` or `read_paper` as **read and not saved**.

## 5. Check coverage gaps

Briefly note what the library's slice of this author lacks, from evidence inside the library itself:
- quoted paper books with no e-book text to verify against
- held e-books by the author that have never been quoted (`holdings.text`, no `holdings.quotes`)
- works by the author that *other* held books repeatedly cite but the library does not hold — run
  `find_open_books` with the author and title (or author name) to note any free open-access copies
  by `book` id and catalogue, without requesting them

## 6. The dossier

The dossier is your reply. Save it as a file only when asked, or when the project keeps research
notes, and then say where.

1. **Snapshot**: how many works *by* the author are held (by form: e-book, quoted paper,
   catalogue-only), how many quotes are saved, date span of held works, and how many other books
   in the library engage them.
2. **Works by the author**: a chronological table — year, title, holding form, citekey or
   `cannot_cite`, saved quote count, and one line on what the book covers (only when read or shown
   by its quotes; otherwise leave as *unread*).
3. **Recurring ideas and signature passages**: grouped by theme or concept (not merely book by
   book), showing how the author sits in the owner's concept map, with passages reported per
   [library.md](library.md#reporting-a-passage).
4. **Arc and tensions across works**: where the author's emphasis or view shifts over time, or
   where two held works pull in different directions. Omit this section — and say why — if the
   library holds only one work or a narrow slice.
5. **Interlocutors in the library**: works *about* or arguing with the author, grouped by whether
   they extend, qualify, or oppose the author's case, with passages read in context.
6. **Gaps in the library's holdings**: unquoted e-books, textless quoted paper books, repeatedly
   cited missing works, and any open-access copies found (with `book` id and catalogue).
7. **Scope and next steps**: state what was read vs. left unread, and point to useful follow-ups
   (`book-brief` on one title, `quote-harvest` on an unquoted e-book, `review-essay` pairing this
   author with an interlocutor, or `counter-reading`).

Keep strictly to what the library holds. Label any biographical date or context drawn from general
knowledge explicitly as general knowledge, never as something verified in the books.
