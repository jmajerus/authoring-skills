---
name: concept-audit
description: Run a read-only health check on a scheme, named concept set, or concept neighbourhood in the owner's thesaurus through the Authoring Portal MCP servers (terminology, quote, corpus). Inspects concept definitions, graph links, and sampled quotes to surface definitions that drifted from actual quote usage, asymmetric or missing links between co-occurring concepts, empty or overloaded concepts, near-duplicates, ungrouped orphans, and recurring non-concept tags worth promoting. Strictly read-only: changes nothing and proposes no writes. Use whenever the session has the portal's tools (names ending in list_concepts, get_concept, get_graph, list_sets, search_quotes) and the person asks to audit, review, prune, tidy, or check the health of their concepts, tags, taxonomy, or thesaurus. For tracing one idea through the books for writing, use concept-dossier.
---

# Concept audit

The owner's thesaurus grows over years of reading: dictionary definitions chosen early drift
away from how collected quotes actually use a word, two ideas that keep appearing on the same
passages remain unlinked, one concept quietly splits into two senses, and free-text tags pile
up outside the scheme. While `concept-dossier` traces *one* idea to write from it, you inspect
the **map itself** across a scheme, set, or cluster and hand back concrete maintenance
findings.

Read [library.md](library.md) first: the tools, keys (`scheme:slug`), and reporting passages.

Strictly read-only. Nothing is saved, and you propose no tool writes to terminology-mcp or
quote-mcp.

## Switches

Read switches from the arguments as `name=value`; anything else is the scope.

| Switch | Default | Values |
|---|---|---|
| `depth` | `1` | `1` or `2` hops when starting from a seed concept (`get_graph`) |
| `sample` | `8` | quotes to read per concept when checking definition fit and co-occurring tags |
| `out` | reply only | a path or folder to save `<slug>.concept-audit.md` (otherwise save a file only when asked) |

## 1. Bound the scope

Never pull the entire thesaurus raw into context (`list_concepts` with no filter can return
tens of thousands of characters). Establish one coherent scope of roughly 10 to 40 concepts:

- **A named set.** Call `list_sets` to find the set and its member concepts.
- **A seed concept's neighbourhood.** `list_concepts` with a `query` (or `search_terms` on
  terminology-mcp) to resolve `scheme:slug`, then `get_graph` with `around` set to that key
  and `depth` from the switch.
- **A scheme or theme.** `list_concepts` with a `query` or scheme prefix (or read a saved
  unfiltered result with a script to list the scheme's keys and quote counts, keeping the top
  and edge concepts for this pass).

If the owner named no scope, call `list_sets` first and offer the existing sets (or ask which
scheme or seed concept to audit).

## 2. Read the map and sample the quotes

1. For each concept in scope, gather its metadata (`get_concept` and, where needed for
   thesaurus detail, `get_term` / `get_graph`): label, alternative labels, definition,
   `broader`, `narrower`, `related`, `opposite`, `quotes`, and `quotes_with_narrower`.
2. For concepts with quotes, call `search_quotes` with `concept` and `limit` = `sample`
   (calling `get_quote` only when a row omits full text or tags). Focus reading time on:
   - the most-quoted concepts (highest leverage, most prone to drift or splitting)
   - concepts whose recorded definition looks narrow, archaic, or mismatched with their label
   - pairs whose labels or definitions look close
3. Keep track of every co-occurring tag on the sampled quotes—both other `scheme:slug`
   concepts and free-text tags that do not correspond to any concept.
4. Optional spot-check: when a concept has zero saved quotes, one quick `search_corpus`
   (`limit: 5`) tells you whether the e-books actually treat the idea (worth keeping and
   harvesting) or whether the concept is empty across the whole library.

Keep the call budget sensible (~25–40 calls). If the scope holds more concepts than one pass
can sample, audit the cluster cleanly and list what was left unsampled.

## 3. Diagnose six kinds of map drift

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
5. **Recurring non-concept tags.** Free-text tags that recur across quotes in this cluster
   without a concept of their own (themes ready to promote, or variants/typos of an existing
   concept label).
6. **Ungrouped or isolated concepts.** Concepts in the scope that have no graph links at all,
   or sit beside a named set (`list_sets`) whose other members they link to heavily.

Skip any category with nothing real to report. Do not invent problems to fill a checklist.

## 4. Report

The report is your reply (save `<slug>.concept-audit.md` only when `out` is set or asked):

1. **Health summary** (one short paragraph): scope audited, how many concepts and quotes were
   sampled, and the two or three highest-value cleanups.
2. **Cluster overview** (compact table): `scheme:slug`, quote count, links count, and a
   one-word flag (`ok`, `drift`, `empty`, `overloaded`, `overlap`, `isolated`).
3. **Findings**, grouped by the categories above that have real items—each backed by keys,
   counts, and quote ids (reported with work and locator per
   [library.md](library.md#reporting-a-passage) whenever a quote's wording is cited).
4. **Prioritized action list**: concise suggestions for the owner to make in their terminology
   or quote tools (definitions to revise, links to add, pairs to merge/split, tags to promote),
   clearly labelled as suggestions—nothing has been changed.
5. **Unsampled & next**: concepts or sets left out of this pass, and natural follow-ups (such
   as `quote-audit` to tidy a concept's quotes or `concept-dossier` to trace one idea deeply
   before writing).
