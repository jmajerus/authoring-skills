---
name: piece-outline
description: Build a read-only, section-by-section claim-and-evidence outline for a piece the person will write themselves, grounded in their library through the Authoring Portal MCP servers (holdings, corpus, papers, quote, terminology). Turns a topic, working thesis, or research brief into an argument arc with target section lengths, verified/transcribed/read passages from books and indexed papers placed by job, an opposing or qualifying beat, and what the writer still needs to supply—without drafting prose, saving quotes, or filing books. Use whenever the session has the portal's tools (find_work, search_corpus, search_papers, read_paper, search_quotes, get_concept) and the person asks to outline, plan, structure, or map out an essay, article, review, chapter, or talk from their books or papers before writing it themselves. For an inventory first, use source-survey; for a Pandoc outline with saved quotes, cited-article with draft=outline; for an agent-drafted essay, portal-article.
---

# Piece outline

A writer wants to write a piece in their own voice, grounded in their own library. Before
drafting prose, they need a plan that settles the argument's arc and places real passages
where each beat needs support—without committing anything to the quote store or Zotero yet,
and without an AI drafting their sentences for them.

Read [library.md](library.md) first: the tools, the three kinds of holding, keys, the two page
numbers, and how to report a passage.

Nothing is saved, filed, or drafted as prose.

## Switches

Read switches from the arguments as `name=value`; anything else is the brief.

| Switch | Default | Values |
|---|---|---|
| `form` | `essay` | `essay`: 900–1,500 words, 3–5 sections. `review`: single-book review plan (1,200–2,000 words). `chapter`: book chapter, 3,000–8,000 words, 5–8 sections. `talk`: spoken arc, fewer and shorter quotations |
| `length` | from `form` | target word count for setting rough section budgets |
| `out` | reply only | a path or folder to save `<slug>.outline.md` (save a file only when asked, or when the project keeps an `outlines/` or `notes/` folder) |

## 1. Settle the brief

Read what the person gave you: a topic, a working thesis, rough notes, or an earlier brief from
`source-survey`, `concept-dossier`, or `counter-reading`.

Ask at most one short question, and only if the request is genuinely ambiguous between two
different pieces (or, for `form=chapter`, if you need to know what comes before and after in
the book). If the writer gave a topic with no thesis yet, state a provisional working thesis in
the outline and mark it as provisional so they can steer or replace it.

## 2. Gather and read in context

If the writer already handed over a `source-survey`, `concept-dossier`, or `counter-reading`
brief, build from it rather than repeating its searches—but still `read_book` around any
e-book passage you plan to place that has not been read in context.

Otherwise gather from the library:

1. **The owner's map.** `list_concepts` with the topic, then `get_concept` (and `get_term` or
   `get_graph` with `depth: 1` on terminology-mcp) on the best match. Read its `broader`,
   `narrower`, `related`, and `opposite` links: an unexpected link often supplies the piece's
   turn or its main tension.
2. **Saved quotes.** `search_quotes` by `concept` and by short query phrasings (and `get_quote`
   when needed for full text, grade, and flags). Prefer grade A; note any `ocr_suspect` or
   `no_locator` flag.
3. **E-book and paper text.** `list_shelves` to see which disciplines the library covers, then
   `search_corpus` and `search_papers` with several phrasings (`limit: 20`). For the strongest
   hits across two or more shelves or indexed papers (or across the target book for
   `form=review`, using `get_book_outline` first), `read_book` or `read_paper` a page either
   side so you know where sentences begin and end and whether the author is advancing a view or
   arguing against it. Never place a passage from a snippet.
4. **One opposing check.** Unless the writer already ran `counter-reading`, run at least one
   search through an `opposite` concept or a shelf away from the claim's home and read the best
   candidate in context. An honest outline plans where the argument bends or stops.
5. **Holdings check.** For every work you plan to place in the outline, call `find_work` with
   its key (and `get_work` on `ambiguous_edition`) so you know its exact holding kind and any
   `cannot_cite` flag.

Keep the call budget in proportion (~25–35 calls when starting cold; fewer when building from
an earlier brief). If you leave a shelf or phrasing unread, list it plainly at the end.

## 3. Design the arc

Plan the argument from the evidence you actually read—not from a textbook template filled in
afterward.

- **One job per section.** Every section advances the thesis by one step: sets up the problem,
  defines a distinction, builds the core case, brings in a second discipline, faces an
  objection or limit, or draws the consequence.
- **No prose.** Write bullets and one-line claims, never draft paragraphs. The writer will
  supply the voice and sentences.
- **Place evidence deliberately.** One to three passages per section is usually right; do not
  pad a section with quotes that say the same thing. For each placed passage, decide whether it
  wants a block quote (the author's own phrasing carries the weight), a short run-in quote, or
  a cited paraphrase.
- **Name what the library does not supply.** Where a section needs the writer's own example,
  experience, bridge, or judgment, write that explicitly as a writer's task rather than
  faking library support.
- **Plan the counter-beat.** Put the strongest qualification or objection where it actually
  tests the thesis (as a turn inside the argument or a dedicated scope section). If the library
  held no real opposition, say so plainly and point to `counter-reading`.

## 4. The outline

Present the outline in this order (and save `<slug>.outline.md` only when `out` is set or
asked):

1. **Working title & thesis**: one sentence stating what the piece argues (labelled
   *provisional* if the writer left the thesis open), the question or tension that opens it,
   the intended reader, and the target length.
2. **Concept map** (2–4 lines, omitted if no concept matches): the owner's concept and the
   related or opposite links this outline leans on.
3. **Section plan**: for each `## Section heading`:
   - **Job & budget**: what this section does in the arc, and its rough word count.
   - **Claims**: 2–4 concise bullets for the steps of reasoning (no drafted prose).
   - **Evidence**: each placed passage reported with all four items from
     [library.md](library.md#reporting-a-passage) (work by author and title, printed page or
     chapter, standing—`verified`, `transcribed`, or `read, not saved`—and quote id or book id
     and `file_page`), verbatim excerpted words (marking any cut with "…") or a plain
     paraphrase without quotation marks, its suggested form (block quote / run-in / paraphrase),
     and one line on what job it does here.
   - **Writer to supply**: any example, transition, or judgment the writer needs to add in
     their own voice.
   - **Optional IASP beat** (only when one clearly fits, e.g. `.epigraph`, `.note .context`,
     `.note .scope`): a single line noting where a callout might sit later.
4. **Bench** (optional, up to 4 items): strong passages read and deliberately left out so the
   outline stays focused, each with its work, place, standing, and id in case the writer swaps
   one in.
5. **Readiness & thin spots**:
   - sections where library support is thin (and whether `reading-gaps` or `counter-reading`
     would help before drafting)
   - placed works with `cannot_cite` (`not_in_zotero`, `no_citekey`, `ambiguous_edition`) so
     the writer knows what will need filing when the draft is wired
   - anything skipped or left unread
6. **Next**: confirm nothing was saved to the quote store or Zotero. When the writer drafts
   the piece from this outline, the rest of the loop is `structure-pass` (if the shape shifts),
   `revision-pass` or `copyedit`, `draft-check`, and `portal-prepare`.
