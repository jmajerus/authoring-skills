---
name: reading-path
description: Build an ordered, annotated reading plan on a topic or question from the owner's library through the Authoring Portal MCP servers (holdings, corpus, quote, terminology). Sequences held e-books, quoted paper books, and catalogue holdings from orientation through core arguments, counter-readings, and deeper primary texts, naming specific chapters from each e-book's outline and flagging any missing step with open-access candidates. Read-only. Use this whenever the session has the portal's tools (names ending in find_work, search_corpus, get_book_outline, get_concept) and the person asks what order to read their books in, for a syllabus, study guide, or reading plan on a subject, or where to start and go next on a topic from their own shelves. For an inventory of what is held, use source-survey; for what is missing from the library, reading-gaps.
---

# Reading path

The person wants to learn or think through a subject using the books they already own, and wants
a **sequence**, not a flat bibliography: what to read first to get oriented, which specific
chapters carry the core arguments, what to read against them so they do not absorb one frame
unchallenged, and what can wait for later.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, and how to report
a passage.

Nothing is saved, filed, or requested.

## 1. Clarify the goal and map the terrain

Take the topic or question and any constraints the person gave (depth, time available, familiarity,
e-books only vs. including physical books). Ask a question only if the topic could mean two quite
different fields.

Widen the topic to the library's own vocabulary:
- `list_concepts` with the topic as `query`.
- For each matching concept, call `get_concept` and `get_graph` (with `around` set to that
  concept's `scheme:slug` key and `depth: 1`) to capture broader framing concepts, narrower
  sub-questions, related angles, and **opposite** concepts (your best source of Stage 3
  counter-readings).
- `list_shelves` to see which disciplines in the library might hold different perspectives on the
  same question.

## 2. Gather candidate books across all holding forms

- `search_quotes` by `concept` (and key opposite/related concepts) and by `query`: shows which
  books the owner has already drawn on.
- `search_corpus` across three or four phrasings, `limit: 20` (and with `shelf` set on two or
  three relevant shelves when the topic crosses fields). Group hits by book; keep works that treat
  the topic across multiple sections rather than passing mentions.
- `find_work` with the topic's main words as `query`: catches physical or catalogue-only books
  whose titles address the subject even without e-book text or quotes (the owner can still pull a
  physical book off their shelf).

For every book you consider placing in the path, call `find_work` with `key` so you know its exact
holding form (`holdings.text`, `holdings.quotes`, or catalogue-only) and `cannot_cite` status.

## 3. Inspect outlines and entry points

A good reading path tells a reader *which chapters* to read, not just ten whole books. Keep the
total work around 25–35 tool calls:

- For the six to ten strongest e-book candidates, call `get_book_outline` to see each book's parts
  and chapters (and note its length and structure: survey, monograph, edited volume, or primary
  text).
- Call `read_book` briefly (preface/introduction or the opening of the most relevant chapter) on
  the top four to six e-books to judge **accessibility, angle, and density** — and to pull one
  signpost passage per book showing the reader what they will encounter there. Label passages
  copied from `read_book` as **read and not saved**.
- Do not guess what an unread catalogue-only book argues; place it honestly in Stage 4 (or note
  its title/holding only) unless saved quotes from it show its stance.

## 4. Sequence the path into four stages

Choose five to ten books total (fewer for a quick path) and arrange them so each stage prepares the
next:

1. **Stage 1 — Orientation (start here):** one or two clear, framing works or chapters that lay
   out the vocabulary, history, or stakes.
2. **Stage 2 — Core arguments (deepen):** two to four substantive works carrying the main
   frameworks or evidence on the question. Name specific chapters or sections whenever a targeted
   read beats reading cover to cover.
3. **Stage 3 — Counter-readings and complications:** one or two works from an `opposite` concept,
   a different shelf/discipline, or a skeptical interlocutor that challenge Stage 2's assumptions.
4. **Stage 4 — Going further (optional):** dense primary texts, edited collections, or physical
   catalogue-only holdings worth pulling down once the core map is in place.

## 5. Check for a missing step

If a stage has no held book (for instance, no accessible entry point or no counter-reading), or if
Stage 1–2 books repeatedly build on an unheld foundational text, run `find_open_books` with two or
three phrasings (`limit: 10`). Name up to three free open-access books whose catalogue description
directly fills that step, with each book's `book` id and catalogue. Say that the owner can request
one on corpus-mcp's Open books page or in a session with the authoring-ext portal (where
`request_open_book` is); do not request it yourself.

## 6. The reading path

The path is your reply. Save it as a file only when asked, or when the project keeps research
notes, and then say where.

1. **Overview**: one short paragraph — how many works are in the path, how many are immediately
   readable as e-books vs. print/quoted, and the intellectual arc from start to finish.
2. **The short version ("if you only have a weekend")**: the two or three highest-leverage
   chapters across the whole path, in order, so the reader has a fast on-ramp.
3. **The staged path (Stages 1–4)**: for each work:
   - author, title, year, and holding form (e-book, quoted paper book, or catalogue record)
   - **Why here**: one or two lines on what it sets up or challenges after the previous step
   - **What to read**: whole book, or exact named chapters/sections from `get_book_outline`
   - **Signpost passage** (where text or quotes are held): one short passage reported per
     [library.md](library.md#reporting-a-passage)
4. **Missing steps** (only when a real gap exists): what the path lacks, plus any open-access
   candidates found (with `book` id and catalogue).
5. **Scope and next steps**: note what was read vs. judged from outlines/quotes, and suggest
   natural next moves (`book-brief` on the first book, `concept-dossier` on a central concept,
   `reading-gaps` for a fuller gap audit, or `quote-harvest` as they read).

Stay inside what the library's files and quotes show; never invent chapter titles or claim a
catalogue-only book makes an argument you have not verified.
