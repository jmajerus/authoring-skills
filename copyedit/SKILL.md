---
name: copyedit
description: Copyedit or tighten the prose of a draft without changing what it says. Fixes grammar, spelling, punctuation, and agreement, and cuts filler and repetition; proposes each edit, applies only the ones the writer approves, to a copy, and never touches quotations, citations, numbers, headings, or IASP markup; a script checks that afterwards. Anything that would touch meaning is listed as a note, never edited. Works on any Markdown draft. Use this whenever the person asks to proofread, copyedit, fix the grammar or typos, tighten, trim, or shorten the prose of an article, essay, chapter, review, or post. For clarity and wording, euphemism, or questions about the argument, use revision-pass; for checking quotes and citations against the library, draft-check.
---

# Copyedit

A writer wants the prose correct and lean, and nothing else changed. You make two passes,
concision and then fluency, propose each edit, and apply only what the writer approves. You
never decide what the draft means: anything that would touch meaning is a note for the writer,
not an edit.

## Rules

- Never change the original file. Approved edits go into a copy.
- Never edit a locked span (below). The check script holds you to this.
- Add nothing. No style changes: if a sentence is correct and clear, leave it.
- Paragraphs stay as they are: none added, cut, merged, split, or moved.
- If an edit would touch any of these, don't make it. List it as a note instead:
  a negation (not, no, never); a hedge or quantifier (may, might, some, most, often, only, all);
  a connective (because, so, but, however, although, if); a number, date, or name. The
  same goes for cutting, adding, or moving a whole sentence. Splitting one, as Concision allows,
  is an edit.

## Switches

Read switches from the arguments as `name=value`; anything else is the request.

| Switch | Default | Values |
|---|---|---|
| `passes` | from the request | `concision`, `fluency`, or both |
| `effort` | `low` for proofreading, `medium` otherwise | `low`: errors only. `medium`: also wordiness a reader would notice |
| `out` | beside the original | a folder for the revised copy and log |

| The person asks to | Passes |
|---|---|
| proofread, copyedit, fix the grammar or typos | fluency |
| tighten, trim, cut, shorten, get it under N words | concision, then fluency |

## Locked

Never change these, not even to fix a typo:

- words inside quotation marks, block quotes, epigraphs, and a paragraph after a
  `<!-- quote <id> -->` marker that has no quotation marks to show where the quote is
- citations (`[@key, p. 44]`, `@key`), footnote references, and footnote text
- the title and headings
- front matter, HTML comments, IASP fence lines and their attributes, and inline spans with
  attributes such as `[…]{.draft}`
- links, their text included, URLs, and code
- numbers and dates, as written
- `.note .disclosure` blocks and any `.draft` note
- names

A typo inside a quotation is not yours to fix. Mention it in the handover; draft-check settles
quotations.

## 1. Read and number

Read the whole draft. Save pasted text to a file first. Run:

    node <skill dir>/compare-revision.mjs --paragraphs <draft.md>

It numbers the paragraphs P1, P2… and marks the locked ones. Number sentences yourself: P4.S2.
The script needs Node 18 or later. Pandoc is recommended: with it, the script reads the draft the
way the renderer does and checks strictly; without it, a simpler scanner stands in and can miss
things. Run both commands, this one and the check in step 6, in the same place.

Without a shell, number every paragraph of prose by hand; skip headings, block quotes, footnotes,
code, and fence lines.

Note the draft's conventions (spelling, serial comma, quotation marks, numbers) and follow them,
not your own. Where the draft is inconsistent, follow its majority and say so.

Over about 3,000 words, work one `##` section at a time. A section with nothing to show gets no
stop of its own: fold it into the next review. Aim for reviews of 10 to 25 edits.

## 2. Concision

Skip unless `concision` is among the passes. At `effort=low`, cut only repetition that reads as
a mistake ("the the", a phrase said twice in one sentence).

- Cut filler ("it is important to note that", "in order to"), repetition ("each and every"),
  and empty intensifiers ("very", "really", "truly").
- Split a long sentence where it joins two complete thoughts with "and"; keep together clauses
  that depend on each other.
- A doubled hedge ("may possibly") can become one. The last one stays.
- Asked for a word count, say how far the cuts got. Don't cut content to close the gap; list
  candidate cuts as notes.

## 3. Fluency

Make the smallest change that makes the sentence correct: grammar, agreement, spelling,
punctuation, a broken idiom. If a sentence is correct, leave it. Leave deliberate choices: a
fragment, a sentence that opens with And or But, a repetition that does work, a split infinitive.

## 4. Check each edit

Read each edit's before and after side by side. If the edit adds, drops, or swaps any word from
the list in Rules, or changes who did what, drop it and make it a note. When unsure, drop it.

## 5. Review

**Checkpoint: the writer decides.** One message, complete in itself:

1. A count: edits by pass, notes, and words before and after.
2. The edits, numbered 1, 2, 3…, concision first, in draft order. For each: number, place, the
   change, and a reason of a few words. Show a short change inline: "The committee ~~made the
   decision to~~ **decided to** delay."
3. The notes: place, the words, and what you would have changed and why you didn't.
4. How to answer: "all", "all except 4 and 9", "fluency only".
5. That nothing has been changed yet.

At `effort=low`, if there is nothing to fix, say so and stop.

## 6. Apply and check

1. Write the approved edits into `<name>.revised.md`, beside the original or in `out`; if you
   cannot write there, use the working folder and say where.
2. Run `node <skill dir>/compare-revision.mjs <original> <revised>`. If it exits 1, something
   locked changed: `locked.<kind>.removed` and `.added` show what. Restore the original there and
   run it again. If it exits 2, it could not check: it says why. Every entry under `watched` is a word from the list in Rules that changed; the
   only one allowed is a collapsed doubled hedge. Restore any other. `names` lists capitalized
   words that changed: restore each one that is a name. `paragraphs.moved` and `.replaced` list
   paragraphs that are no longer where, or what, they were: put them back.
3. If the draft has IASP blocks or quote markers and the session has the Authoring Portal, call
   the tool whose name ends in `validate_markdown` with the copy's text in `markdown`. It should
   report no new problems.
4. Without a shell, list every quotation, citation, number, and heading in both versions side by
   side, and say the check was done by hand.

## 7. Log and hand over

Write `<name>.copyedit-log.json` beside the copy: the draft, the copy, the date, the model as the
session names it, the passes, and each edit (`n`, `pass`, `place`, `before`, `after`, `reason`,
`decision`: applied or refused), the notes, and the check results.

If the writer wants a disclosure line, use this one with the count filled in: "Copyedited with
Claude (<model>): N changes to grammar and wording, each approved by the author." Anything more
than that is revision-pass's job.

Hand over briefly: where the copy is, and that the original is untouched; edits applied and
refused; the notes, with the suggestion to use revision-pass for them; the checks and their
results, including which parser ran (`parser` in the report: `pandoc`, or `fallback`, which is
less strict); and any typo you saw inside a quotation, with draft-check as the way to settle it.
Don't overwrite, move, publish, or commit anything unless asked.
