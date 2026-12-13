---
name: concept-audit
description: Run a health check on a scheme, named concept set, or concept neighbourhood in the owner's thesaurus through the Authoring Portal MCP servers (terminology, quote, corpus), using authoring-ext beside authoring when attached. Inspects schemes (list_schemes), term validity (validate_term), collection membership (get_term_collections), unresolved quote tags (worklist), Calibre tag alignment (vocabulary_report), graph links, and sampled quotes to surface drifted definitions, asymmetric links, empty or overloaded concepts, overlaps, retired terms, and recurring free-text tags. Read-only by default (mode=report); with mode=propose and authoring-ext attached, proposes approved provisional concepts (propose_term) after one checkpoint. Use whenever the session has the portal's tools (list_concepts, get_concept, get_graph, list_sets, search_quotes) and the person asks to audit or check the health of their concepts, tags, or thesaurus. For tracing one idea to write, use concept-dossier.
---

# Concept audit

The owner's thesaurus grows over years of reading: dictionary definitions chosen early drift
away from how collected quotes actually use a word, two ideas that keep appearing on the same
passages remain unlinked, one concept quietly splits into two senses, retired terms linger on
books or quotes, and free-text tags pile up outside the scheme. While `concept-dossier` traces
*one* idea to write from it, you inspect the **map itself** across a scheme, set, or cluster
and hand back concrete maintenance findings—and, when asked (`mode=propose`), propose approved
new provisional concepts for recurring free-text tags.

Read [library.md](library.md) first: the tools, keys (`scheme:slug`), and reporting passages.
This skill works best with the `authoring-ext` portal connected beside `authoring` for
`list_schemes`, `validate_term`, `get_term_collections`, `worklist`, `vocabulary_report`, and
`propose_term`. If `authoring-ext` is not attached, run the read-only audit with the base
portal tools and note which checks (`unresolved_tags` queue, Calibre `vocabulary_report`, and
`propose_term`) were skipped.

## Rules

- Read-only by default (`mode=report`). Never call `propose_term` unless `mode=propose` was
  asked for and the owner explicitly approved the specific proposals at the checkpoint.
- `propose_term` creates **new provisional terms** for the owner to confirm, merge, or retire
  in terminology-mcp's editor; it cannot edit existing definitions, links, merges, or
  retirements—keep all of those as prioritized suggestions for the owner.
- When proposing a provisional concept from an unresolved quote tag, leave the quotes' own tags
  alone (do not rewrite or strip tags on quotes).

## Switches

Read switches from the arguments as `name=value`; anything else is the scope.

| Switch | Default | Values |
|---|---|---|
| `mode` | `report` | `report`: strictly read-only health audit. `propose`: audit, then ask once before calling `propose_term` for approved new provisional concepts (requires `authoring-ext`) |
| `depth` | `1` | `1` or `2` hops when starting from a seed concept (`get_graph`) |
| `sample` | `8` | quotes to read per concept when checking definition fit and co-occurring tags |
| `out` | reply only | a path or folder to save `<slug>.concept-audit.md` (otherwise save a file only when asked) |

## 1. Bound the scope

Never pull the entire thesaurus raw into context (`list_concepts` with no filter can return
tens of thousands of characters). Establish one coherent scope of roughly 10 to 40 concepts:

- When `list_schemes` is available (`authoring-ext`), call it first to see the schemes, their
  structure (tree, poly, or graph), and which schemes have optional `proposalSource` (such as
  `human-work`).
- **A named set.** Call `list_sets` to find the set and its member concepts.
- **A seed concept's neighbourhood.** `list_concepts` with a `query` (or `search_terms` on
  terminology-mcp) to resolve `scheme:slug`, then `get_graph` with `around` set to that key
  and `depth` from the switch.
- **A scheme or theme.** `list_concepts` with a `query` or scheme prefix (or read a saved
  unfiltered result with a script to list the scheme's keys and quote counts, keeping the top
  and edge concepts for this pass).
- **Unresolved quote tags or Calibre taxonomy** (when `authoring-ext` is attached): start from
  `worklist` (`queue: "unresolved_tags"`) for quote tags not yet in any concept scheme, or
  `vocabulary_report` on `corpus-mcp` for Calibre tag alignment against the subject vocabulary.

If the owner named no scope, call `list_sets` (and `list_schemes` when available) first and
offer the existing sets or schemes to audit.

## 2. Read the map and sample the quotes

1. For each concept in scope, gather its metadata (`get_concept` and, where needed for
   thesaurus detail, `get_term` / `get_graph`): label, alternative labels, definition,
   `broader`, `narrower`, `related`, `opposite`, `quotes`, and `quotes_with_narrower`.
2. When `authoring-ext` is attached:
   - Call `validate_term` on any suspect or legacy key (or when checking whether a term is
     `retired` and carries `replacedBy`).
   - Call `get_term_collections` on concepts that look ungrouped or isolated, to distinguish
     truly ungrouped terms from direct, inherited, or recipe set members.
   - When auditing quote concepts (e.g. `human-work`), call `worklist` with
     `queue: "unresolved_tags"` to see the authoritative store-wide list of non-concept tags
     and their quote counts.
   - When auditing subject/Calibre taxonomy, call `vocabulary_report` on `corpus-mcp` to spot
     retired Calibre terms still in use, term-shaped tags missing from the vocabulary, and
     books tagged only at broad terms that have narrower children.
3. For concepts with quotes, call `search_quotes` with `concept` and `limit` = `sample`
   (calling `get_quote` only when a row omits full text or tags). Focus reading time on:
   - the most-quoted concepts (highest leverage, most prone to drift or splitting)
   - concepts whose recorded definition looks narrow, archaic, or mismatched with their label
   - pairs whose labels or definitions look close
4. Keep track of every co-occurring tag on the sampled quotes—both other `scheme:slug`
   concepts and free-text tags that do not correspond to any concept.
5. Optional spot-check: when a concept has zero saved quotes, one quick `search_corpus`
   (`limit: 5`) tells you whether the e-books actually treat the idea (worth keeping and
   harvesting) or whether the concept is empty across the whole library.

Keep the call budget sensible (~25–40 calls). If the scope holds more concepts than one pass
can sample, audit the cluster cleanly and list what was left unsampled.

## 3. Diagnose map drift

Report only what the data in front of you shows; every finding must name exact `scheme:slug`
keys, counts, and supporting quote ids:

1. **Definition drift.** A recorded definition says X, while the quotes filed under the
   concept actually use it to mean Y (or use a much broader/narrower sense). Cite two or three
   quote ids showing how the quotes use the word, and suggest a sharper definition in one
   sentence.
2. **Missing or asymmetric links.**
   - Asymmetric links: `A` lists `B` as `opposite` or `related`, while `B` does not list `A`.
   - Unlinked co-occurrence: two concepts in scope appear together on three or more sampled
     quotes with no `related`, `broader`/`narrower`, or `opposite` link between them.
   - Missing opposites: a strongly polar concept with many quotes and no `opposite` link when
     the opposite already exists in the scheme.
3. **Empty and overloaded concepts.**
   - Concepts (or named neighbours/opposites) with 0 quotes—distinguishing "empty in quote
     store, present in e-books" from "empty everywhere checked".
   - Overloaded concepts (many quotes pulling in two distinct directions) that might split into
     narrower children.
4. **Overlapping or near-duplicate concepts.** Two concepts whose labels, alternative labels,
   definitions, or quote sets overlap enough that a tagger wouldn't know which to pick. State
   whether they look like a merge candidate or a `broader`/`narrower` pair.
5. **Recurring non-concept tags.** Free-text tags (from `worklist` `unresolved_tags` and
   sampled quotes) that recur without a concept of their own: distinguish themes ready to
   propose as new concepts from typos/variants that belong in `quote-audit` (`update_quote`).
6. **Ungrouped, retired, or misaligned terms.**
   - Concepts in the scope with no graph links and no collection membership
     (`get_term_collections`), or sitting beside a named set (`list_sets`) whose other members
     they link to heavily.
   - Retired terms (`validate_term`) still referenced on quotes or in Calibre
     (`vocabulary_report`), along with their `replacedBy` target when set.
   - Subject-vocabulary drift reported by `vocabulary_report` (books tagged only at broad
     terms with narrower children, or term-shaped tags absent from the vocabulary).

Skip any category with nothing real to report. Do not invent problems to fill a checklist.

## 4. Report (and optional checkpoint for `mode=propose`)

The report is your reply (save `<slug>.concept-audit.md` only when `out` is set or asked):

1. **Health summary** (one short paragraph): scope audited, how many concepts and quotes were
   sampled, and the two or three highest-value cleanups.
2. **Cluster overview** (compact table): `scheme:slug`, quote count, links count, and a
   one-word flag (`ok`, `drift`, `empty`, `overloaded`, `overlap`, `isolated`, `retired`).
3. **Findings**, grouped by the categories above that have real items—each backed by keys,
   counts, and quote ids (reported with work and locator per
   [library.md](library.md#reporting-a-passage) whenever a quote's wording is cited).
4. **Prioritized action list**: concise suggestions for the owner to make in terminology-mcp's
   editor (definitions to revise, links to add, pairs to merge/split, retired tags to clean
   up), clearly labelled as suggestions.
5. **Unsampled & next**: concepts or sets left out of this pass, and natural follow-ups (such
   as `quote-audit` to clean up typo tags on quotes or `concept-dossier` to trace one idea
   deeply before writing).

If `mode=report`, or if `propose_term` is not available, or if no new provisional terms are
warranted, stop here.

If `mode=propose` and `propose_term` is available, append **one checkpoint** listing the
proposed new provisional terms:

- For each candidate: target `scheme`, `label`, `slug` (if requesting one), `broader` (when
  appropriate), `scopeNote`, and either:
  - for a scheme whose `proposalSource` is optional (confirmed by `list_schemes`, such as
    `human-work`): `evidence` (`{ quote: <id>, tag: "<tag>" }` plus short supporting quote
    context), or
  - for a scheme requiring a reference source: the reference hit found via `search_terms`
    (`excludeScheme` set to the target scheme, or `scheme: "loc-classification"`), passed as
    `source` with `match` (`closeMatch`, or `broadMatch` when the reference class is wider).
    If no reference entry fits even broadly, leave it in the owner's manual list instead of
    proposing it.
- State how to answer ("all", "all except 2", "report only") and **that nothing has been
  proposed yet**.

## 5. Apply approved proposals (`mode=propose` only)

For each approved candidate, call `propose_term` with a stable `requestId` (e.g.
`"concept-audit-<scheme>-<slug>"`), passing only the approved fields, and report back the
created provisional term id, slug, and status (or any duplicate/refusal message from
terminology-mcp). Leave the quotes' own tags unchanged for the owner to confirm in the editor.
