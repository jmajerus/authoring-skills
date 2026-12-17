# authoring-skills

The skills an agent follows to research, write, revise, and curate from the library through the Authoring MCP portal's servers
(holdings, corpus, papers, readings, quote, terminology, zotero, iasp). They lived in holdings-mcp and corpus-mcp until 2026-11-14.

## Researching the library

Explores your shelves before or while you write. All but `quote-harvest` are strictly read-only.

| Skill | The writer asks | It hands back |
|---|---|---|
| [source-survey](source-survey/SKILL.md) | What do I have on this topic? | Works by what can be done with them, the strongest passages, and thin spots |
| [book-brief](book-brief/SKILL.md) | Give me a brief or chapter map of this book | Thesis, chapter-by-chapter map with reading scope, key passages, already-saved quotes, and neighbouring works in the library |
| [paper-brief](paper-brief/SKILL.md) | Give me a brief of this paper (or compare 2–3 papers) | Question, thesis, method, section map with reading scope, visually checked tables/figures (`render_page`), key findings and limitations, saved quotes, and neighbouring papers and books |
| [author-dossier](author-dossier/SKILL.md) | What do I have by and about this thinker? | Chronological inventory of works by and about them, recurring concepts, shifts across works, interlocutors, and coverage gaps |
| [concept-dossier](concept-dossier/SKILL.md) | Trace this idea through my books | The concept's neighbours and opposites, what the authors say it is, and where they differ |
| [counter-reading](counter-reading/SKILL.md) | Who in my library argues against this? | The case against a claim, read in context, or a plain statement that the library holds none |
| [reading-gaps](reading-gaps/SKILL.md) | What am I missing on this topic? | Works held but not citable, never quoted, or without text, and works the owner's books cite that are not held |
| [reading-path](reading-path/SKILL.md) | What order should I read my books on this topic? | A staged reading plan (orientation, core arguments, counter-readings, going further) naming specific chapters and any missing steps |
| [quote-harvest](quote-harvest/SKILL.md) | Collect the passages worth keeping from this book | Candidate passages, saved as verified quotes once approved |

## Writing your own draft

Supports a piece you write yourself: outlining from the library, checking quotes and prior pieces, wiring the finished draft for the portal without altering your prose, and saving finished essays to Ghost.

| Skill | The writer asks | It hands back |
|---|---|---|
| [piece-outline](piece-outline/SKILL.md) | Outline a piece I'll write myself from my books | A section-by-section claim-and-evidence arc with placed passages, an opposing beat, and what the writer still needs to supply; no drafted prose |
| [draft-check](draft-check/SKILL.md) | Are the quotes and citations in my draft right? | Each quotation compared with the saved quote or the e-book, and each citation's work and page |
| [archive-check](archive-check/SKILL.md) | Have I already used this quote, made this point, or contradicted an earlier piece? | Reused quotations across project tags, repeated claims or examples, shifts from earlier pieces, and callback opportunities; read-only |
| [portal-prepare](portal-prepare/SKILL.md) | Wire my finished draft for the portal without editing my prose | Verified quotes, quote markers, citekeys, Zotero staging, IASP markup, and iasp-mcp renders checked against the original prose |
| [ghost-publish](ghost-publish/SKILL.md) | Save this finished essay to Ghost as a draft, check its post, or re-render it | AI disclosure checked/updated (`ai_disclosure`), validated IASP saved as a Ghost draft (`publish_to_ghost`), post status (`get_ghost_post`), or dry-run then applied `rerender_ghost_post` (requires `authoring-ext`) |

## Revising prose

For a draft that already exists, the writer's own or one an agent drafted. None needs the library.
`structure-pass` only reads and critiques the macro shape; `copyedit` and `revision-pass` propose every sentence
edit, apply only the ones the writer approves to a copy, and never touch quotations, citations, numbers, headings, or
IASP markup.

| Skill | The writer asks | It hands back |
|---|---|---|
| [structure-pass](structure-pass/SKILL.md) | Does this draft's structure hold? | A reverse outline from the prose itself, thesis arrival, section balance, repetition, missing beats, and concrete move/split options |
| [revision-pass](revision-pass/SKILL.md) | Revise this, or tell me what's weak | Questions about the argument and claims first, then clarity, euphemism, concision, and fluency edits one kind at a time, rated by severity, with an effort setting and a section-by-section mode for long drafts; a log and, if wanted, an AI-disclosure statement |
| [copyedit](copyedit/SKILL.md) | Proofread this, or tighten it | Grammar, spelling, and filler fixed; anything that would touch meaning listed as a note, not edited |

copyedit is the one to give a smaller model: its rules are mechanical where revision-pass's need judgment.

## Agent-drafted pieces

The agent drafts or adapts a finished piece from the library, with verified quotes and citations.

| Skill | For |
|---|---|
| [portal-article](portal-article/SKILL.md) | A standalone essay through all eight servers, rendered by iasp-mcp to HTML, Markdown, Ghost, PDF, and EPUB |
| [book-review](book-review/SKILL.md) | A review of one book, read in planned passes and compared with others in the library, rendered by iasp-mcp like portal-article |
| [review-essay](review-essay/SKILL.md) | A comparative review essay putting two to four books in dialogue around a shared question, rendered by iasp-mcp like portal-article |
| [cited-article](cited-article/SKILL.md) | An article or chapter that needs only the corpus, readings, and quote servers, built with local Pandoc |
| [adapt-piece](adapt-piece/SKILL.md) | A finished, cited piece adapted into a shorter post, newsletter summary, talk outline, social thread, or handout without dropping qualifiers or altering carried-over quotes |

## Curating the library

For keeping the quote store, Zotero staging, paper intake, Calibre book tags, and concept thesaurus in shape.
`quote-audit`, `staging-triage`, and `concept-audit` work best with `authoring-ext` connected beside `authoring`
(and fall back cleanly to the base portal when it isn't); `paper-intake` and `corpus-tagging` require
`authoring-ext`. `concept-audit` is read-only by default (with opt-in `propose_term` behind a checkpoint);
every writing skill inspects first, asks once, and never deletes Zotero items, replaces pinned citekeys, or
deletes quotes / promotes staged books without explicit approval.

| Skill | The owner asks | It hands back |
|---|---|---|
| [quote-audit](quote-audit/SKILL.md) | Audit the saved quotes for this book, concept, project, or worklist queue | Transcribed/flagged quotes checked against e-book text, fragments to extend, PDF page offsets (`pin_page_labels`), duplicates (`delete_quote` for approved agent-saved copies), and tag debt (`update_quote`); applies approved writes behind one checkpoint |
| [staging-triage](staging-triage/SKILL.md) | Triage Zotero staging, or make this shelf citable | Exact `Corpus MCP/Staging` enumeration (`zotero_search_collections` + `zotero_get_collection_items`), metadata verified against each e-book's title and copyright pages, linkage fixes, `pin_citekey` updates, and opt-in promotion out of staging (`zotero_set_item_collections`) after approval |
| [paper-intake](paper-intake/SKILL.md) | Add a paper, check paper intake/uploads, or move papers from Calibre | Resolved DOIs/arXiv/PMIDs, open-access PDF lookups, `upload-paper` and Calibre paper batches prepared by `papers-mcp`, approved Zotero filings executed in order, and `papers-mcp` refreshed (requires `authoring-ext`) |
| [corpus-tagging](corpus-tagging/SKILL.md) | Tag untagged e-books or narrow broad Calibre subject tags | Books from `tagging_worklist` or `vocabulary_report` verified against outlines/opening pages, 1–3 specific tags from `get_tag_vocabulary`, and approved `propose_tags` (plus reference-backed `add_provisional_term`) queued for `/review` (requires `authoring-ext`) |
| [concept-audit](concept-audit/SKILL.md) | Review the health of this concept set or scheme | Drifted definitions, asymmetric or missing links, empty or overloaded concepts, overlaps, retired terms (`validate_term`), unresolved quote tags (`worklist`), and Calibre tag alignment (`vocabulary_report`); read-only by default, with opt-in `propose_term` |

[shared/library.md](shared/library.md) is what every research, curation, and writing skill here has in common: the tools, the three kinds of holding,
keys, page numbers, and how much of a passage to save. Each skill folder reaches it through a `library.md` symlink.

## Smaller models

[LITE-MODELS.md](LITE-MODELS.md) records how the skills behave on smaller models, one section per model tested.
[LITE-MODELS-PLAN.md](LITE-MODELS-PLAN.md) is the plan for local models that have not been tested yet.

## Checks

[scripts/check-draft.mjs](scripts/check-draft.mjs) checks a cited-article draft, through a symlink in that
skill's folder. [scripts/compare-revision.mjs](scripts/compare-revision.mjs), linked from copyedit, revision-pass, and structure-pass
(which uses its `--paragraphs` map), compares a
revised draft with its original: it fails when anything locked changed or a paragraph moved, and lists the names, negations, hedges,
quantifiers, and connectives that were added or removed. [scripts/compare-prepared.mjs](scripts/compare-prepared.mjs), linked from
portal-prepare, checks the reverse: when wiring a human-written draft for the portal, it fails if the writer's prose, quotations,
headings, links, code, original footnotes, existing citations, comments, `.draft` notes, or existing front matter changed, and audits
every added IASP block and replaced informal citation. Both comparison scripts read drafts with Pandoc, using
iasp-mcp's reader options; where Pandoc isn't installed, a simpler and less strict scanner stands in,
and the report says so. portal-article needs no script: iasp-mcp compares every marked quote with the quote store and builds
the bibliography when it validates and renders.

[examples/](examples/) holds finished pieces by skill, each with its quotes' saved text: one from cited-article,
and two portal-article essays with their iasp-mcp renders. `node --test` runs the checker over each example and over excerpts of a saved passage, runs compare-revision over
the fixtures in [tests/fixtures/revision](tests/fixtures/revision) and compare-prepared over [tests/fixtures/prepare](tests/fixtures/prepare) with each parser, and checks that every skill folder has a
well-formed `SKILL.md` whose links resolve.

[tools-used.json](tools-used.json) lists the MCP tools the skills name, by service, in two sections. The suite's
ops server (authoring-ops-mcp) reads it and reports when a service stops listing one. When a skill starts or stops
calling a tool, change the list in the same commit; `node --test` checks that every tool listed is named in a skill,
and that no tool is in both sections. Which portal exposes each tool (`authoring` vs. `authoring-ext`) belongs to
authoring-ops-mcp's suite config, not this file.

- `used`: tools the skills call. Ops checks that each service lists them and that some portal exposes them, and
  derives any extra portal a skill needs (such as `authoring-ext`) from its suite config.
- `mentioned`: tools the skills' text names but no skill calls (one a skill tells the owner to use, such as
  `request_open_book`, or warns against calling unfiltered, such as `status`). Ops watches them for renames, with no
  portal requirement.

[workarounds.json](workarounds.json) lists each place where a skill routes around a tool: which service and tools,
what the tool does wrong (`problem`), what the skills do instead (`workaround`), the tool behaviour that would let
them drop it (`wanted`), what it costs (`cost`), the files that carry it (`in`), and the issue that asks for the fix
(`issue`). Ops shows it as tool debt, owned by each service's repository. A change that writes a workaround into a
skill adds or extends its entry in the same commit; a change that removes one deletes the entry. `node --test` checks
each entry's shape and cost kinds, that its tools are in tools-used.json under its service, and that each `in` file
exists and names one of its tools. [TOOL-DEBT.md](TOOL-DEBT.md) walks through a workaround's life, from spotting
one to filing its issue and retiring it once the tool is fixed.

- `cost`: one or more of `extra-call` (every run makes calls a correct tool would make unnecessary), `context` (the
  agent reads instructions or results it otherwise wouldn't), `judgment` (the agent decides something the tool could
  decide), `silent-miss` (an agent that skips the workaround gets a wrong or empty answer and nothing says so),
  `degraded` (even with the workaround, the result is worse than a fixed tool would give), and `manual` (the owner
  does something by hand).
- A workaround belongs here only when the tool is at fault. A step forced by which portal a tool sits in (such as
  staging-triage's fallback without `authoring-ext`) belongs to ops' suite config instead.

[skill-groups.json](skill-groups.json) puts the skills in named groups, in the order the ops server's skills page and
its `list_skills` show them. A new skill goes in a group in the same commit; `node --test` fails on a skill in no
group, in two, or a group naming a skill with no folder.

## Installing

See [INSTALLING.md](INSTALLING.md) for Claude Code, Codex, GitHub Copilot,
Kilo Code, Cline, and ZCode, including the MCP and local tool prerequisites.
The author's private Authoring MCP Portal exposes all eight servers through one
connection; access requires explicit authorization. You can deploy your own
portal subject to the applicable project licenses.

## License

This repository is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md),
matching the related server projects. The license does not grant access to the
author's hosted services or rights to third-party works quoted in the examples.

## Keeping in step with the servers

authoring-ops-mcp reads [tools-used.json](tools-used.json), from the release tag it serves, and on each poll compares
it with every service's tool listing. A tool a service no longer lists is a failing finding; a tool a `SKILL.md`
names that tools-used.json leaves out is reported as drift. When a skill starts or stops calling a tool, change
tools-used.json in the same piece of work.
