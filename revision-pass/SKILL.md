---
name: revision-pass
description: Revise the prose of a draft one kind of edit at a time (clarity, euphemism, concision, fluency) and raise questions about its argument and claims instead of changing them. Rates each finding by severity, with an effort setting for how much to show; works a long draft section by section. Proposes each edit labelled by kind, applies only the ones the writer approves, to a copy, and never touches quotations, citations, numbers, headings, or IASP markup; a script checks that afterwards. Ends with a log and, if wanted, an exact AI-disclosure statement. Use this whenever the person asks to revise, edit, line-edit, or polish the prose of an article, essay, chapter, review, or post, or to find what's weak in its argument. For proofreading or tightening alone, use copyedit; for checking quotes and citations against the library, draft-check.
---

# Revision pass

A writer has a draft and wants the prose better without losing what it says or how it sounds.
You go through it one kind of edit at a time, in a fixed order, and propose each change labelled
with its kind, so the writer can take or refuse a whole kind at once. A change that would alter
what the draft claims is not an edit: it is a question for the writer. You propose; the writer
decides.

The method follows a study of iterative revision (Liu and Litman, "Modeling Iterative Text
Revisions Through Chain of Revisions," AACL 2026). Revising one intention at a time did a little
better there than a single holistic rewrite, in most of its tests. The study also recorded how
the method goes wrong: a later step undoes an earlier one, a step meant to change meaning
invents content, a step does another step's kind of edit, a fluency step edits too much. Most of
the rules below exist because of one of those.

This skill depends on judgment at three points: the questions (step 2), the severity of each
finding, and the content check (step 4). If you are not confident you can make those calls
reliably, do the job with copyedit instead, and tell the person that is what you did and why.

## Rules

- Never change the original file. Approved edits go into a copy.
- Never edit a locked span (below). The check script holds you to this.
- Add nothing: no facts, examples, claims, sources, or transitions that assert a relation. If the
  draft needs something added, ask.
- There is no style pass. The voice is the writer's. An edit whose only reason is that you would
  put it differently is not an edit.
- Paragraphs stay as they are: none added, cut, merged, split, or moved. Within a paragraph,
  concision may split or join sentences; nothing moves.
- When you can't tell whether an edit changes what a sentence claims, it does: make it a question.

## Switches

Read switches from the arguments as `name=value`; anything else is the request.

| Switch | Default | Values |
|---|---|---|
| `passes` | from the request (next table) | any of `questions`, `clarity`, `euphemism`, `concision`, `fluency` |
| `review` | `together` up to about 3,000 words, `section` above | `together`: one review after all passes. `section`: one review per `##` section, after all passes have run on it. `each`: a review after each pass, applied before the next |
| `effort` | `medium` | `low`: only what would be wrong or misleading in print. `medium`: also what weakens the piece. `high`: also polish. See [Effort](#effort) |
| `questions` | `report` | `report`: questions in your message. `draft-notes`: also as `.draft` notes in the revised copy (step 6) |
| `out` | beside the original | a folder for the revised copy, proposals, and log |

| The person asks to | Passes |
|---|---|
| proofread, copyedit, fix the grammar | fluency, at `effort=low` unless they say otherwise |
| tighten, trim, cut, shorten, get it under N words | concision, fluency |
| polish, clean up, line-edit | clarity, euphemism, concision, fluency |
| revise, edit, improve, or names no kind | questions, then all four |
| check the argument, find what's weak | questions only; offer counter-reading for what the library says against it |

The first two rows are copyedit's job when only that is wanted; handle them here when the person
asked for this skill or is already in a revision.

If they point at part of the draft (a section, a paragraph), work only there.

## Effort

Give every finding, question or edit, a severity before deciding whether to show it:

| Severity | Means | For example |
|---|---|---|
| 1 | Wrong or misleading as printed | two figures that disagree; a claim the draft's own sources or another passage contradicts; a sentence a reader will misread; a grammatical error or misspelling |
| 2 | Weakens the piece | an overclaim; a vague or tangled sentence; a euphemism; wordiness a reader would notice |
| 3 | Polish | a small cut; a smoother join; a reference that has drifted ("the entry above") |

`low` shows severity 1, `medium` shows 1 and 2, `high` shows all three. Effort changes what you
show, never what you check: the content check and the check script run at every effort. When
unsure between two severities, take the higher, so a real problem is never filtered out. At
`low`, skip the euphemism pass unless it was asked for; nothing it finds is severity 1. If
nothing reaches the threshold, say so and stop: no review is needed. In the handover, count
what you held back by severity, so the writer can ask for it ("show the severity 2s").

## Locked

Never change these, not even to fix a typo:

- words inside quotation marks, block quotes, epigraphs, and a paragraph after a
  `<!-- quote <id> -->` marker that has no quotation marks to show where the quote is
- citations (`[@key, p. 44]`, `@key`), footnote references, and footnote text
- the title and headings
- front matter, HTML comments (quote markers among them), IASP fence lines and their
  attributes, and inline spans with attributes such as `[…]{.draft}`
- links, their text included, URLs, and code
- numbers and dates, as written: "2,828" stays "2,828"
- `.note .disclosure` blocks, and any `.draft` note the writer left
- the spelling and form of names (naming whom a pronoun refers to is a clarity edit, below)

A misspelling inside a quotation is the source's or a transcription error. Either way it is not
yours to fix: mention it in the handover and point to draft-check, which settles quotations.

## Tools

The work needs no MCP server. From the Authoring Portal it uses one tool, iasp's
`validate_markdown`, when the draft has IASP blocks or quote markers. Tool names carry a prefix
that changes with the portal's configuration: find the tool by the end of its name. The check
script needs Node 18 or later. Pandoc is recommended: with it, the script reads the drafts the way
the renderer does and checks strictly; without it, a simpler scanner stands in and can miss things.
The report's `parser` says which ran, and so should the handover. The repository's `tools-used.json` lists what each skill calls;
change it if this skill's calls change.

## 1. Read and number

Read the whole draft, from a path or pasted text. Save pasted text to a file first, since the
check compares files. Then run:

    node <skill dir>/compare-revision.mjs --paragraphs <draft.md>

It numbers the paragraphs of prose P1, P2… in the order the check will compare them, and marks
the ones that are locked. Run it where you will run the check, so both use the same parser. Use
its numbers, and number sentences within a paragraph yourself:
P4.S2. Without a shell, number by hand the same way: every paragraph of prose, including those
inside notes. A run of lines with no blank line between them is one paragraph, so a tight list
or a table counts as one. Headings, block quotes, footnotes, code, and fence lines are not
numbered.

Note the draft's own conventions before editing: spelling, serial comma, quotation marks, how
numbers are written. Edits follow the draft's conventions, never yours. Where the draft is
inconsistent, fluency follows the majority and says so.

**Long drafts.** Over about 3,000 words, `review` defaults to `section`. The questions pass
still reads the whole draft at once, because an argument runs across sections; the edit passes
then go one `##` section at a time, all four passes on a section before its review. A section
with nothing to show gets no stop of its own: fold it into the next review and say it had no
edits. Aim for reviews of about 10 to 25 items, joining short sections to get there. For a book,
work one chapter file at a time, and keep one log per chapter. With `review=together` on a long
draft, write every proposal to `<name>.revision-proposals.md` and ask once.

## 2. Questions

Skip this step unless `questions` is among the passes. It changes nothing. Read
[references/passes.md](references/passes.md), section Questions, for the four kinds (argument,
calibration, meaning, fact) and how to write each one up. Read for what a careful editor would
query, not for everything that could be better.

**Checkpoint: the writer answers.** They may rewrite, take a suggestion, or skip. A rewritten
draft becomes the new original: number it again. A suggestion they take becomes an edit of the
question's kind (argument, calibration, meaning, or fact) with `from_question` set, and is applied
and logged like any other.

## 3. Edit passes

Run the passes in this order. Each reads the working copy as the passes before it left it; every
edit stays a proposal until the writer approves it.

| Order | Kind | Changes | Never |
|---|---|---|---|
| 1 | Clarity | a vague or abstract phrase for the plain one; a tangled sentence untangled; a pronoun with one possible referent named | what the sentence claims; a new example or fact |
| 2 | Euphemism | a phrase that softens or hides what happened, for the plain name of the same thing | a stronger or loaded word; a change of scope |
| 3 | Concision | repetition, filler, throat-clearing, empty intensifiers; a long sentence split | a hedge, qualifier, attribution, example, or step of the argument |
| 4 | Fluency | grammar, agreement, punctuation, spelling, a broken idiom | anything beyond the smallest fix |

Questions come first so the writer can rewrite before anything is polished. Clarity comes before
concision so the cuts are made on the clear version. Fluency comes last because every earlier
pass can leave an error behind. The kinds and their rules follow the owner's standards: plain
naming, short sentences, no overclaiming. Change this table to change them.

Before each pass, read its rules in [references/passes.md](references/passes.md), section Edit
passes. They hold the cases that go wrong most: a connective that adds a claim, a pronoun with
two readings, a cut hedge, a euphemism traded for a loaded word. Read the Between passes rule
there too.

## 4. Check each edit for changed content

Before the writer sees anything, read each edit's before and after on their own, without the
reason you gave. Ask whether a reader would take anything different from them:

- a fact, figure, date, name, or quotation
- who did or said what
- how sure the sentence is: a hedge, modal, or quantifier added, dropped, or swapped (may and will,
  some and most, suggests and shows)
- a negation
- a relation between ideas: because, so, but, although, if
- what or whom the claim covers
- the stance a word carries, when the replacement is heavier or lighter than the original

If anything changed, the edit becomes a question, with its after-text as the suggested wording,
or is dropped. If you can hand this check to a separate agent that sees only the before-and-after
pairs, do: the pass that proposed an edit is inclined to approve it.

Edits that came from a question the writer answered skip this check. They change a claim by
design, and the writer chose them.

## 5. Review

**Checkpoint: the writer decides.** Send one message, complete in itself, since the writer may see
only it:

1. A count: edits by kind, questions, and words before and after.
2. Edits the content check turned into questions, first: "These began as edits but would change
   what a sentence claims."
3. The edits, numbered 1, 2, 3… across all kinds, grouped by kind in pass order and in draft
   order within a kind. For each: number, place, the change, and the reason in a few words, with
   "after N" where it builds on edit N.
   Show a short change inline: "The committee ~~made the decision to~~ **decided to** delay."
   Show a longer one as before and after.
4. How to answer: "all", "all except 4 and 9", "clarity and fluency only", "show 12 in context".
5. That nothing has been changed yet.

Over about 40 edits, write the full list to `<name>.revision-proposals.md` beside the draft, and
put the counts and the first kind in the message.

## 6. Apply and check

1. Write the approved edits into `<name>.revised.md`, beside the original or in `out`; if you
   cannot write there, use the working folder and say where. If an approved edit was "after" a
   refused one, don't apply it: propose it again against the restored sentence.
2. With `questions=draft-notes`, put each open question in the copy as a stage note after its
   paragraph:

       ::: {.note .draft}
       Q3 (calibration): …
       :::

   The iasp renderer shows these in a build with `stage: "draft"` and leaves them out of a final
   build. Plain Pandoc, as in cited-article's Format step, prints them, so use this only for drafts
   that go through the iasp renderer.
3. Run `node <skill dir>/compare-revision.mjs <original> <revised>`. It exits 1 when anything
   locked changed or moved to another paragraph, a paragraph was added, cut, moved, or replaced
   (`paragraphs`), or a `.draft` note the writer left is gone or altered. It exits 2 when it could
   not check, and says why.
   `locked.<kind>.removed` and `.added` show exactly what changed. Each is your error: restore the
   original there and run the check again. `watched` lists, per paragraph, the small words that
   carry how sure a claim is or how it connects (not, may, all, only, because, but…) that were
   added or removed. Each must belong to an approved edit that passed step 4 or came from a
   question. If one doesn't, restore it. `names` lists capitalized words that changed, a guess at
   names: each must be a clarity edit that named whom a pronoun means, an approved cut of a
   repetition, or an answered question, or else not be a name. Restore any other. An answered question may bring in a new number (a date
   or figure the writer supplied): the check reports it under `numbers`, and it is not an error.
   Name it in the handover, and likewise a paragraph under `replaced` that the writer asked to have
   rewritten. Digits after a letter (W3C, MP3) belong to a name and are not
   checked as numbers.
4. If the draft has IASP blocks or quote markers and the session has the portal, call
   `validate_markdown` with the original's text and then the copy's, in `markdown`; the server
   usually cannot open your files. The two results should agree: the same blocks, and every
   marked quote with the verdict it had before. A quote that already differed is draft-check's
   business: report it, don't fix it.
5. Without a shell, compare by hand: list every quotation, citation, footnote, number, and
   heading in both versions, side by side. Say in the handover that the check was done by hand.


## 7. Log and disclosure

Write `<name>.revision-log.json` beside the copy, then offer a disclosure statement. The log's
fields and the rules for the statement (what it must say, where it goes in IASP front matter,
and why not to add Claude to `provenance.contributors`) are in
[references/log-and-disclosure.md](references/log-and-disclosure.md). Write a statement only if
the writer wants one, and never one that says less than the log shows.

## 8. Hand over

Start with where the revised copy is, and that the original is untouched. Then, briefly:

- edits applied, refused, and turned into questions, by kind; words before and after
- each `watched` change, with the edit it belongs to
- the checks run and their results, with the parser the check script used (`pandoc`, or
  `fallback`, which is less strict), and any skipped, with the reason
- questions still open
- locked things that looked wrong, such as a typo inside a quote, with draft-check as the way to
  settle them
- the disclosure statement, if one was written
- what's next: when the writer is happy, replace the original with the copy, or ask you to. For a
  cited-article draft, run that skill's Verify and Format on the new source; for an IASP draft,
  render it again.

Don't overwrite, move, publish, or commit anything unless asked.
