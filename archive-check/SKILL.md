---
name: archive-check
description: Compare a new draft, outline, or pitch against the writer's own prior pieces and saved project citations through the Authoring Portal MCP servers (quote, terminology, holdings). Spots reused quotations across project tags, repeated arguments or examples, silent contradictions or shifts in position from earlier pieces, and natural places to link back to prior work. Strictly read-only: never edits any draft or changes the library. Use this whenever the session has the portal's tools (names ending in search_quotes, get_quote, find_work, get_concept) and the person asks whether they have already used a quote, already written about a point, repeated themselves, contradicted an earlier post or chapter, or how a new draft fits beside their past pieces. For verifying a draft's quotations against books, use draft-check; for macro structure inside one draft, structure-pass.
---

# Archive check

Writers with a body of essays, blog posts, or book chapters inevitably circle back to the same
books, passages, and questions. Before publishing a new piece, the writer wants to know four
things: which quotations they have already used before, where they are repeating an argument or
example they already made, where the new draft quietly shifts or contradicts an earlier piece, and
where a brief callback would strengthen the work.

Read [library.md](library.md) first: the tools, keys, and how to report a passage.

Strictly read-only. You never edit the new draft, any prior piece, or the library.

## 1. Read the new draft and locate the archive

Read the new draft, outline, or pitch (file path or pasted text) and extract:
- every `<!-- quote <id> -->` (or legacy `<!-- corpus:quote <id> -->`) marker and every quoted
  passage (block quote or attributed run-in)
- every citation (`[@key, ...]`, footnote, or informal title/author reference)
- the main thesis, key distinctions, and worked examples
- the draft's `corpus-project:` slug (if present), so you do not flag the new piece against itself

Then establish what prior work is available to compare against:
- **Local archive files:** any directory or list of prior pieces the writer names (or an existing
  sibling folder such as `drafts/`, `posts/`, `chapters/`, or `docs/` if they point to a project
  workspace). Read the prior pieces in full when there are fewer than ~15; for larger archives,
  search them by the new draft's authors, citekeys, and key terms first, then read the matching
  pieces in full.
- **Quote store history (`quote-mcp`):** even when no local archive files are given, every piece
  written or wired through the portal tags its quotes with `project:<slug>`. Always check the
  quote store, and if no local archive folder was provided, say plainly in the report that overlap
  beyond shared saved quotes could not be checked (and offer to check a folder if they point to
  one).

## 2. Check for reused quotations and shared sources

1. **Marked quotes (`<!-- quote <id> -->`):** call `get_quote` on each id and inspect its `tags`.
   Any `project:<other-slug>` tag besides the new draft's own slug means an earlier piece already
   cited that exact quote.
2. **Legacy markers and unmarked quotes:** for a legacy `<!-- corpus:quote <id> -->` marker or an
   unmarked quote, call `search_quotes` with `query` set to a four-to-six-word run in double
   quotes (adding `author` or `work` when named). For every hit, check its `tags` for `project:*`
   entries, and compare against any local archive files that quote the same author or work.
3. **Shared books and citekeys:** normalize informal citations against citekeys with `find_work`
   where needed so an earlier piece citing *Title* (p. 44) and a new draft citing `[@key, p. 44]`
   are recognized as the same source. Note when the same book supplies the backbone of two pieces.
4. **Prior project quotes:** for the two to four prior `project:<slug>` tags that overlap most
   heavily with the new draft, call `search_quotes` with `tag: "project:<slug>"` to see the full
   set of passages that earlier piece relied on.

## 3. Check concepts, repeated arguments, and shifts in position

- For the new draft's two or three central concepts, call `list_concepts`, `get_concept`, and
  `get_graph` (with `around` set to each matching concept's `scheme:slug` key and `depth: 1`) to
  identify the concept neighbourhood (especially `opposite` and `related` concepts).
- Then call `search_quotes` with `concept` set to each central concept's `scheme:slug` key — and
  for the most relevant `opposite` and `related` concepts returned by `get_graph` — and inspect the
  returned quotes' `project:*` tags. This surfaces earlier pieces that treated the same idea or
  argued its opposite even when they reused none of the same quotations. Pull those prior pieces
  into the comparison (reading matching local files, or listing their `project:<slug>` quotes via
  `search_quotes` with `tag: "project:<slug>"`).
- Compare the new draft's claims, distinctions, and examples side by side with the overlapping
  prior pieces you read in step 1. Classify each real overlap into one of three kinds:
  - **Repetition:** the new draft makes substantially the same point with the same framing or
    example (say whether cutting, condensing, or linking back is cleaner).
  - **Fresh use of a shared source:** the same quote or book appears, but serves a genuinely new
    argument (reassure the writer — a reused quote is not automatically a problem).
  - **Shift or contradiction:** the new draft narrows, revises, or opposes a claim stated in an
    earlier piece. Quote both passages verbatim with their file/heading or line so the writer can
    decide whether to acknowledge the evolution or reconcile the two.

Never infer a contradiction from a quote's tags or a search snippet alone; read both passages in
context first.

## 4. Report

The report is your reply. Save it as a file only when asked, and say where.

1. **Snapshot**: what was checked — the new draft, how many local archive files were read or
   searched, how many `project:*` tags appeared in `quote-mcp`, and a one-sentence verdict on
   whether the draft treads fresh ground or heavily overlaps an earlier piece.
2. **Reused quotations** (table): quote id (or opening words), work and printed page/chapter,
   where it sits in the new draft, which prior piece(s) / `project:<slug>` already used it, and
   whether the new use repeats the old point or takes a fresh angle.
3. **Overlapping claims and examples**: each repeated argument, distinction, or worked case, with
   locations in both the new draft and the prior piece.
4. **Shifts and contradictions**: each tension between the new draft and an earlier piece, quoting
   both sides verbatim with exact locations. If there are none, say so plainly.
5. **Callback and cross-link opportunities**: two to four specific spots where a one-sentence nod
   or link to an earlier piece would save re-explanation or deepen the thread across the archive.
6. **Scope**: which local paths and `project:*` tags were checked, and anything that could not be
   inspected (for example, published posts not present in the local folder).
