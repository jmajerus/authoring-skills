---
name: structure-pass
description: Critique the macro structure of a draft before line editing: builds a reverse outline from the prose itself, checks where the thesis arrives, diagnoses section order, pacing, repetition, missing steps, and whether the piece is trying to be two essays. Read-only: it never edits the draft, rewrites sentences, or touches quotations, citations, or IASP markup. Works on any Markdown draft with no MCP server required. Use whenever the person asks for a structural edit, developmental edit, reverse outline, or big-picture critique of an article, essay, chapter, review, or post, asks why a draft doesn't flow, where the argument drags, or whether to reorder, cut, or split sections. For sentence-level editing and argument queries on a settled structure, use revision-pass; for proofreading or tightening alone, copyedit.
---

# Structure pass

A writer has a draft whose shape may not yet carry its argument. Line-editing sentences before
the structure holds wastes effort—and `copyedit` and `revision-pass` deliberately lock
paragraph order so they cannot fix macro problems. Your job comes before them: show what the
draft is actually doing section by section, find where the shape breaks or drags, and give the
writer concrete structural moves to make themselves.

You change nothing. You do not edit the file, write a revised copy, or rewrite sentences.

## Rules

- Never alter the draft or create a rewritten copy of it.
- Do not line-edit prose, fix grammar, or comment on word choice unless a wording problem hides
  the thesis itself. Leave sentence work to `revision-pass` and `copyedit`.
- Judge every section by what its paragraphs actually say, not by what its heading promises.
- Ground every finding in exact paragraph numbers (`P1`, `P4–P7`) and real word counts, never
  vague impressions ("the middle drags a bit").
- Do not invent facts, sources, or new arguments for the piece. Where a step is missing, say
  what the reader needs established there and leave the substance to the writer.

## Switches

Read switches from the arguments as `name=value`; anything else is the request.

| Switch | Default | Values |
|---|---|---|
| `focus` | from the request (next table) | `all`, or any comma-separated subset of `outline`, `thesis`, `order`, `balance`, `gaps`, `split` |
| `effort` | `medium` | `low`: structural breaks that will lose a reader (severity 1). `medium`: also what weakens shape or pacing (1 and 2). `high`: also finer structural polish (1–3) |
| `out` | reply only | a path or folder to save `<name>.structure-report.md` (otherwise save a file only when asked) |

| The person asks to | Focus |
|---|---|
| reverse-outline this, map the sections | `outline` |
| check flow, order, or transitions | `outline,thesis,order` |
| cut length, check pacing, or see if it should be split | `outline,balance,split` |
| structural edit, developmental edit, big-picture critique, or names no kind | `all` |

## Severity

Rate every structural finding before deciding whether to show it:

| Severity | Means | For example |
|---|---|---|
| 1 | Breaks the piece for a reader | no clear thesis, or the real thesis arrives only at the end; a section depends on a premise not introduced until later; two competing theses fighting for the same piece; a major claim contradicted by another section |
| 2 | Weakens shape or pacing | long throat-clearing opening (`P1–P4` before the question appears); a whole section repeating an earlier one; lopsided setup (40% setup, 10% payoff); stacked quotations with no argument carrying them; an obvious objection left unanswered |
| 3 | Structural polish | a digression that could move to an `.aside` or footnote; a heading that doesn't match its section; a closing paragraph that trails off past the real ending |

`low` shows severity 1, `medium` shows 1 and 2, `high` shows all three. When unsure between
two severities, take the higher. Count what you held back by severity in the report so the
writer can ask for it ("show the severity 3s").

## Tools

This skill needs no MCP server. It uses the shared paragraph-numbering script from the
revision skills, which needs Node 18 or later (Pandoc recommended; without it a fallback
scanner runs).

## 1. Read and map

Read the whole draft (a path, or save pasted text to a temporary file if using the script).
Run:

    node <skill dir>/compare-revision.mjs --paragraphs <draft.md>

It numbers every paragraph of prose `P1, P2…` with its starting line and word count, matching
the exact paragraph numbers `revision-pass` and `copyedit` use later. Without a shell, number
every paragraph of prose by hand (skipping headings, block quotes, footnotes, code, and fence
lines) and estimate word counts per section.

Group the numbered paragraphs under their `#` / `##` headings and add up the words per section
and the share of total prose words. Note where block quotes and IASP notes sit relative to
each section.

## 2. Build the reverse outline

Work through the draft in order and record what each unit **actually does**:

- Up to about 3,000 words: one line per paragraph (or tight cluster of two paragraphs doing
  one job).
- Over 3,000 words (a long essay or book chapter): one line per `##` section, plus paragraph
  clusters inside any section longer than ~600 words.

For each unit, state:
1. **What it says** (its real claim or topic, in a clause—ignoring the heading if the prose
   diverges).
2. **What job it does** (opens, frames the question, defines a term, states thesis, gives
   evidence, gives an example, qualifies, answers an objection, digresses, repeats `P…`,
   turns the argument, concludes).

Identify the draft's **working thesis**: quote the exact sentence and its `P` number if one
exists, or state plainly that the thesis is implied rather than stated (and say what you take
it to be so the writer can correct you).

## 3. Diagnose the structure

Run the checks included in `focus`:

- **Thesis (`thesis`).** Does the reader know early what question is at stake and what the
  piece is arguing? If the real opening or thesis sits buried in `P6` or the final section,
  name that paragraph. Check whether the title and subtitle (if any) promise the piece the
  draft actually wrote.
- **Order (`order`).** Does every section earn the next? Look for:
  - premises or terms used before they are introduced
  - ideas split across two distant places that belong together
  - sections that could be swapped without changing anything (a sign of a list masquerading as
    an argument)
  - headings that mislabel what follows
- **Balance (`balance`).** Look at the word-count table. Flag:
  - openings that spend too much of the piece warming up
  - turns, conclusions, or qualifications compressed into a rush at the end
  - sections made mostly of block quotes with thin prose between them, or long runs of
    assertion with no grounding
  - paragraphs or sections that repeat an earlier beat (`P12` makes the same point as `P4`)
- **Gaps (`gaps`).** Look for missing structural beats: a leap between evidence and
  conclusion, a key term left undefined where it first carries weight, or an obvious
  counterargument the reader will raise before finishing. (Do not invent the missing content;
  name the job the missing beat needs to do. If the session has the Authoring Portal, point to
  `counter-reading` to test the thesis against the writer's library.)
- **Split & scope (`split`).** Ask whether one piece is carrying two distinct arguments, or
  whether a digression belongs in a separate piece or an IASP `.aside` / `.sidebar`. If the
  draft wants to be split, name both pieces and list which paragraphs belong to each.

Do not pad findings. If the structure already holds, say so plainly and keep the report short.

## 4. Report

The report is your reply (write `<name>.structure-report.md` only when `out` is set or the
writer asks for a file).

1. **Verdict** (2–3 sentences): the thesis as the draft actually makes it, whether the current
   shape carries it, and the single structural move that would improve the piece most.
2. **Reverse outline**: a compact table with section/paragraph range, word count (and share of
   draft), what it says, and its job.
3. **Findings** (`S1, S2…`), ordered by severity (`1`, then `2`, then `3` within `effort`):
   each with severity, kind (`thesis`, `order`, `balance`, `gaps`, `split`), exact paragraph
   range, what is happening, why it costs the reader, and concrete move options (promote, move,
   merge, cut, split, add a beat). State how many lower-severity findings were held back.
4. **Proposed shape** (only when reordering, cutting, or splitting is recommended): a brief
   before → after sequence of sections/paragraphs so the writer can judge the new arc at a
   glance.
5. **Next**: make any structural moves in the draft first. Once the shape is settled:
   - `revision-pass` for argument questions and sentence-level clarity, concision, and fluency
     (or `copyedit` for proofreading/tightening alone)
   - `counter-reading` if an objection needs grounding from the owner's library
   - `draft-check` to verify quotations and citations, and `portal-prepare` to wire and render
     the finished draft through the Authoring Portal
