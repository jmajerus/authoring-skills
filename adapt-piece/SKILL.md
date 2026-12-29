---
name: adapt-piece
description: Adapt a finished, library-cited piece into another format — such as a shorter essay or Ghost post, newsletter summary, talk outline, social thread, or discussion handout — through the Authoring Portal MCP servers (quote, iasp). Writes the adaptation to a new file without overwriting the source, preserves every carried-over quotation verbatim against its saved quote record, guards against dropping qualifiers or inflating claims when cutting, and validates and renders IASP targets with validate_markdown and render_document. Use this whenever the session has the portal's tools (names ending in get_quote, cite_quote, validate_markdown, render_document) and the person asks to shorten, condense, repurpose, or adapt an existing essay, review, or chapter into a newsletter, talk notes, thread, brief, handout, or shorter post. For revising a draft in place without changing its form, use revision-pass or copyedit; for wiring an unlinked draft, portal-prepare.
---

# Adapt piece

The person has a finished piece whose quotations and citations are already grounded in their
library, and wants a derivative version in another shape — a shorter column, a newsletter intro,
talk notes, a social thread, or a reading-group handout — without losing the accuracy or careful
qualifiers that made the original trustworthy.

Read [library.md](library.md) first: quote ids, verification standing, and verbatim quoting rules.
This skill also uses `get_quote`, `cite_quote`, `search_quotes`, and iasp's `get_authoring_guide`,
`validate_markdown`, and `render_document`. Tool names carry a prefix that changes between
sessions; find a tool by the end of its name.

**Read-only on the library, non-destructive on the source.** You never overwrite the original
piece, never save new quotes, and never touch Zotero. Every quotation in the adaptation comes from
passages already grounded in the source piece, preserving each quote's saved standing (`verified`
from an e-book or `transcribed` from a paper book). If the person asks to pull in brand-new books
or quotes, say so and hand off to [portal-article](../portal-article/SKILL.md) or
[portal-prepare](../portal-prepare/SKILL.md).

## 1. Read the source piece and confirm the target form

Read the entire source piece first — including its front matter, every `<!-- quote <id> -->` (or
legacy `<!-- corpus:quote <id> -->`) marker, every citation, its footnotes, and any
`{.note .scope}` or `{.note .disclosure}` block.

Identify the target form from the person's request (ask once only if the target format or rough
length is genuinely unclear):

- **Abridged essay / short Ghost post** (IASP Markdown, typically 500–900 words): one central arc,
  two to four of the strongest quotes, full IASP markup, validated and optionally rendered.
- **Newsletter intro or summary** (250–500 words): hook, core thesis, one or two short pull-quotes,
  clear pointer to the full piece.
- **Talk outline / speaking notes**: timed or numbered beats, spoken transitions, short read-aloud
  quotations with clean author/title/page cues (no Pandoc syntax to stumble over aloud).
- **Social thread** (4–8 numbered posts): one self-contained claim per post, exact short quotes
  with author and title, no clickbait inflation, closing link/pointer to the full piece.
- **Executive brief or discussion handout**: thesis, three to five key takeaways, three to five
  open discussion questions, and the source list.

## 2. Lock the source's quotes and qualifiers

Before drafting a single line of the adaptation:

1. **Inventory and verify carried-over quotes.** Select only the quotations the shorter form truly
   needs, and resolve **every** carried-over quotation against `quote-mcp` before drafting (never
   rely on the source file's copy alone in case it was edited after validation):
   - For every `<!-- quote <id> -->` marker, call `get_quote` or `cite_quote` to confirm the exact
     saved text, verification standing (`verified` vs. `transcribed`), and locator.
   - For a legacy `<!-- corpus:quote <id> -->` marker (whose id is a corpus-mcp id, not a quote-mcp
     id) or an unmarked quotation, call `search_quotes` with a four-to-six-word run from the
     passage (plus `author` or `work` if named) to find its saved `quote-mcp` record and standing;
     in an IASP adaptation, update a resolved legacy marker to `<!-- quote <id> -->`.
   - If a carried-over quotation differs from its saved record or cannot be matched in `quote-mcp`,
     flag it in the handover (or ask before carrying it over) rather than silently repeating
     unverified wording.
2. **Verbatim rule.** Every quoted word in the adaptation must match its saved `quote-mcp` text
   (or the flagged source text only when the person explicitly approves an unmatched quote)
   character for character. You may shorten a quote to an unbroken run or runs joined by "…",
   provided the cut does not alter the author's meaning. Never paraphrase inside quotation marks,
   and never invent a fresh quote.
3. **List the original's qualifiers and scope limits.** Read the source's `{.note .scope}` and key
   hedges ("in these three cases", "argues against X, not Y"). Cutting a 2,500-word essay down to
   500 words makes it dangerously easy to turn a qualified argument into a sweeping slogan. Keep
   this list beside you as a hard constraint during step 3.

## 3. Draft the adaptation

Write the adapted piece to fit the target form cleanly — **do not** leave raw IASP fences,
`<!-- quote <id> -->` / `<!-- corpus:quote <id> -->` markers, or `[@citekey]` syntax inside
non-IASP outputs:

- **For an IASP target (abridged essay / short post):**
  - Call `get_authoring_guide` (`overview`, `wrappers`, `note-variants`) if needed to keep block
    usage within one block per ~300 words.
  - Keep `::: {.article}`, `<!-- quote <id> -->` markers on their own lines above each quoted
    block or paragraph, `[@key, ...]` citations, footnotes for carried-over sources, an updated
    `{.note .scope}`, and a `{.note .disclosure}` noting that this piece was adapted from the
    source piece (and preserving the verified/transcribed breakdown).
  - Leave `bibliography` out of front matter so `render_document` builds `## References` from the
    retained citekeys.
- **For a non-IASP target (newsletter, talk notes, thread, handout):**
  - Remove IASP fences, HTML quote markers, and Pandoc citation brackets; replace citations with
    clean human-readable attribution (`Author, *Title*, p. 44`, or spoken attribution for talk
    notes).
  - Keep any source's `transcribed` caveat visible if the adaptation leans heavily on an
    unverified paper-book quote.
  - Include a brief one-line note when helpful stating which full piece this is adapted from.

**First person.** Don't write the piece in the first person: no "I", "me" or "my". Leave
quotations and the person's own sentences as they are, and add nothing in the person's voice.
"We" may mean people in general. State an inference directly, with its evidence: "None of these
authors makes this comparison." Carry the person's own first-person sentences over word for
word, or leave them out.

Write the adaptation to a **new sibling file** (for example `<slug>-short.md`,
`<slug>-newsletter.md`, `<slug>-talk.md`, `<slug>-thread.md`, or `<slug>-handout.md`) unless the
person asked for it directly in chat. Never overwrite the source file.

## 4. Audit against the source, validate, and render

1. **Self-audit every carried-over quote and claim:**
   - Check every quotation word for word against the source piece and its saved `quote-mcp` text.
   - Check every main claim against your step-2 qualifier list: flag or tighten any sentence where
     cutting dropped a load-bearing caveat or overstated the source's verdict.
2. **IASP validation and rendering (IASP targets only):**
   - Call `validate_markdown` with the adapted file's text in `markdown` and confirm every
     `quotes.checks` entry passes (with only expected `excerpt` warnings where a saved quote was
     shortened cleanly).
   - If the person asked for rendered output (or the target is a short Ghost/HTML/PDF/EPUB post),
     call `render_document` with the requested `formats` (for example `["ghost", "md", "html"]`),
     an `output_dir`, and a distinct `output_basename` so the original piece's renders are never
     overwritten.

## 5. Hand over

Report concisely:
- where the new file was written (and that the original source file was untouched)
- target format and word count (or post/beat count) compared with the source piece
- which quotes were carried over (with quote ids, standing, and any excerpt cuts marked with "…")
- any qualifiers or scope limits preserved — or any nuance the shorter format could not fit
- validation and render results (for IASP targets), or confirmation of manual quote verification
  (for non-IASP targets)
