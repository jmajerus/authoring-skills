# Log and disclosure

Read this at step 7 of [SKILL.md](../SKILL.md).

## The log

Write `<name>.revision-log.json` beside the copy:

```json
{
  "draft": "essay.md",
  "revised": "essay.revised.md",
  "date": "<today, YYYY-MM-DD>",
  "model": "<the model you are, as the session names it>",
  "passes": ["questions", "clarity", "euphemism", "concision", "fluency"],
  "questions": [
    {"n": 1, "kind": "calibration", "place": "P4.S2", "question": "…", "suggestion": "…",
     "outcome": "suggestion applied | writer revised | declined | open"}
  ],
  "edits": [
    {"n": 7, "kind": "concision", "place": "P4.S2", "before": "…", "after": "…", "reason": "…",
     "after_edit": null, "from_question": null, "decision": "applied | refused | dropped at check"}
  ],
  "checks": {"script": "ok", "watched": ["P5: 'because' removed by edit 12"], "iasp": "6 marked quotes match"}
}
```

## Disclosure

Offer a disclosure statement, and write one only if the writer wants it. It must say no less
than the log shows:

- the kinds of edit applied, and how many
- whether any claim changed: an applied suggestion from a question means one did ("one claim was
  narrowed at Claude's suggestion")
- that the writer approved each change
- the model, as the session names it

For example: "Line-edited with Claude (Opus 5.5) for clarity, concision, and grammar: 31 changes,
each approved by the author. Claude also raised questions about the argument; the answers are the
author's. Claude changed no quotation, citation, or claim." Leave out any clause the log does not
support.

In IASP front matter the statement goes in `ai-disclosure.statement`, with a `placement`:
`inline` prints it before the references, and the default, `none`, prints nothing. Don't add
Claude to `provenance.contributors` for a line edit unless the writer asks. The credit line made
from contributors reads as authorship ("By Claude…, with editorial direction by…"), though a
statement, when there is one, prints in its place. If the draft already discloses AI work, in
front matter or a `.note .disclosure` block, propose the clause to add rather than a second
statement. A change to that block is the one deliberate exception to the lock, made after the
check. For a draft headed somewhere else, give the statement as text for the writer to place.
