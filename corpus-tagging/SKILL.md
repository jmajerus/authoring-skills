---
name: corpus-tagging
description: Classify untagged or overly broadly tagged Calibre e-books against the owner's subject vocabulary through the Authoring Portal MCP servers (corpus, terminology), requiring authoring-ext beside authoring. Pulls batches from tagging_worklist or broad/retired tags from vocabulary_report, inspects the allowed tree (get_tag_vocabulary, list_tags) and each book's outline or opening pages (get_book_outline, read_book), checks reference vocabularies (search_terms) before any add_provisional_term, and submits approved propose_tags proposals (queued for human review) after one checkpoint. Use whenever the session has authoring-ext's corpus tagging tools and the person asks to tag untagged books, work through the tagging worklist, narrow broad Calibre tags, or fix book subject tags after a taxonomy change. For auditing concept definitions, use concept-audit.
---

# Corpus tagging

Calibre books enter the library with whatever messy tags publishers or imports gave them—or no
subject tags at all. `corpus-mcp` maintains a three-level controlled subject vocabulary
(`get_tag_vocabulary`) and queues agent proposals (`propose_tags`) on its `/review` page for
the owner to approve before anything is written to Calibre. You inspect a bounded batch of
books, read their outlines or opening pages whenever a title is ambiguous, pick 1–3 specific
vocabulary tags per book, and submit only the proposals the owner approves.

Read [library.md](library.md) first: the tools, book ids, and reading passages. This skill
**requires the `authoring-ext` portal connected beside `authoring`** for `tagging_worklist`,
`get_tag_vocabulary`, `list_tags`, `vocabulary_report`, `propose_tags`, and
`add_provisional_term`, alongside `get_book_outline`, `read_book`, `list_shelves`, and
`search_terms` from `authoring`. If `authoring-ext` is not connected, say so plainly and stop.
Tool names carry a prefix that changes between sessions; find a tool by the end of its name.

## Rules

- **Never** invent a tag outside `get_tag_vocabulary`. `propose_tags` accepts only vocabulary
  tags (as dotted slugs or title paths), 1 to 3 per book, most specific first.
- **Never** guess a book's subject from a vague or metaphorical title alone: when the worklist's
  description and chapter titles do not make the subject unmistakable, call `get_book_outline`
  and `read_book` (opening pages, contents, or introduction) before proposing tags.
- **Prefer existing terms.** Propose a new term (`add_provisional_term`) only when a book's
  central subject fits no existing term even reasonably—and only after finding a reference
  vocabulary match via `search_terms` (e.g. `scheme: "loc-classification"` or
  `excludeScheme: "cc-subjects"`). Remember the vocabulary is **three levels deep**, so
  `parent` must be a domain or a category, never a leaf. If no reference term fits even
  broadly, leave the gap for the owner in terminology-mcp's editor.
- Submit no `propose_tags` or `add_provisional_term` calls until the owner approves the batch
  at the checkpoint.

## Switches

Read switches from the arguments as `name=value`; anything else is the request.

| Switch | Default | Values |
|---|---|---|
| `mode` | `propose` | `propose`: inspect and ask once before calling `propose_tags` (and any `add_provisional_term`). `report`: strictly read-only tag suggestions |
| `limit` | `10` | maximum books to classify in one pass (`tagging_worklist` accepts 1–25) |
| `shelf` | none | limit `tagging_worklist` to one Calibre-Web shelf |
| `include_tagged` | `false` | `true`: also include books that already carry a vocabulary tag (useful when narrowing broad tags) |

## 1. Load the vocabulary and the batch (read-only)

1. Call `get_tag_vocabulary` (optionally scoped with `under` if working on one branch, plus
   `list_tags` when checking current usage across the library).
2. Choose the batch source:
   - **Untagged books** (default): call `tagging_worklist` with `limit`, optional `shelf`, and
     optional `include_tagged`. (Call `list_shelves` first if the owner named a fuzzy shelf
     name or wants to pick a shelf.)
   - **Taxonomy cleanup / broad tags** (when asked to audit or narrow existing Calibre tags):
     call `vocabulary_report` to list retired terms still in use, unmapped term-shaped tags,
     and books tagged only at a broad term with narrower children below it. Pick one bounded
     cluster (up to `limit` books) to narrow.

## 2. Inspect each book and pick 1–3 tags (read-only)

For each book in the batch:

1. Read its title, authors, description, chapter titles, shelves, and existing tags from the
   worklist.
2. Whenever the subject is still unclear—or you are choosing between two neighbouring leaf
   terms—call `get_book_outline` and, if needed, `read_book` (`file_page: 1`, `end_file_page: 8`
   or the introduction) to verify what the book actually argues.
3. Pick **1–3 vocabulary tags**, most specific first, and write a crisp one- or two-sentence
   `rationale` grounded in the book's actual contents (never generic filler).
4. **If a genuine vocabulary gap appears** (a book's primary subject has no fitting term even at
   the right category):
   - Double-check `get_tag_vocabulary` under neighbouring domains/categories first.
   - Call `search_terms` on `terminology-mcp` with `scheme: "loc-classification"` (or
     `excludeScheme: "cc-subjects"`) to find a reference term for `source`, noting whether
     `match` should be `closeMatch` or `broadMatch` (when the reference class is wider).
   - Plan `add_provisional_term` (`parent`, `label`, `scope_note`, optional `alt_labels`,
     `source`, `match`, `request_id`). If no reference term fits even broadly, note the gap for
     the owner instead of proposing a term.

## 3. One checkpoint

If `mode=report`, or if nothing calls for a proposal, deliver the recommendations and stop.

Otherwise ask once, in a message complete in itself:

1. **Batch summary**: books inspected (and shelf or `vocabulary_report` focus), how many needed
   `get_book_outline` / `read_book` verification, and whether any provisional terms are
   proposed.
2. **Proposed provisional terms** (`add_provisional_term`, only when warranted): numbered list
   showing `parent`, `label`, `scope_note`, `source`, and `match`.
3. **Proposed book tags** (`propose_tags`): numbered list showing `book_id`, title/author,
   current tags (if any), proposed 1–3 vocabulary tags (most specific first), and the 1–2
   sentence `rationale`.
4. **Manual items**: any retired/unmapped tags from `vocabulary_report` that need owner action,
   or subject gaps with no reference-vocabulary match.
5. **How to answer** ("all", "all except 3", "change #4 to …", "tags only, no new terms",
   "report only") and **that nothing has been submitted yet** (and that `propose_tags` queues
   proposals for human approval on `/review`, without writing directly to Calibre).

## 4. Submit approved proposals

- **Provisional terms first** (when approved): call `add_provisional_term` with a stable
  `request_id` (e.g. `"corpus-tag-<slug>"`). If terminology-mcp refuses one (duplicate, missing
  source, too deep), report the reason and do not pass the uncreated tag to `propose_tags`.
- **Book tag proposals**: call `propose_tags` with `book_id`, `tags` (exact vocabulary ids or
  title paths, 1–3, most specific first), and `rationale` for each approved book.

## 5. Hand over

- Provisional terms created (id, parent, status) and any refusals
- `propose_tags` proposals queued for review on `/review` (count and book ids)
- Remaining untagged books or `vocabulary_report` clusters for the next pass
