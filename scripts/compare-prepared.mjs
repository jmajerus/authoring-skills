#!/usr/bin/env node
// Compares a prepared IASP draft with the writer's original, for the portal-prepare skill.
// Preparing a draft may wire provenance and structure around the writer's words; this checks
// that the writer's prose, headings, quotations, code, links, spans, numbers, existing citations,
// original footnotes, comments, .draft notes, and existing front matter survived untouched.
//
// Usage: node compare-prepared.mjs <original.md> <prepared.md>
//
// Pandoc, when it is installed, reads both drafts with iasp-mcp's reader options, so the check
// sees what a reader of the rendered piece will. Without Pandoc, or with
// COMPARE_PREPARED_PARSER=fallback, a line scanner stands in. The report's `parser` says which
// one ran.
//
// Allowed additions in the prepared copy (reported under `added_wiring` and `replaced_citations`):
// - YAML front matter keys (existing keys other than version, link-citations, corpus-project,
//   ai-disclosure, provenance, and a removed bibliography must stay as they were)
// - an outer ::: {.article} ... ::: wrapper and a trailing ## References heading
// - newly added IASP blocks (.note, .epigraph, .sidebar, .aside, .definition, .example, .interlude);
//   any block that was already in the original is checked in place, not set aside
// - <!-- quote <id> ... --> comment markers
// - Pandoc citations ([@key, ...]), and replacing an informal parenthetical "(...)" or a block
//   quote's trailing attribution line ("— ...", "(...)") at the exact spot an added citation lands
// - newly added footnote references and definitions
// - shifting a comma or full stop across a closing quotation mark when an added citation follows
//
// Prints JSON. Exits 0 when every preserved element matches; 1 when prose, quotations, headings,
// links, code, spans, original footnotes, existing citations, comments, .draft notes, or existing
// front matter changed, moved, or disappeared; 2 on a usage error or when Pandoc fails or is a
// version this script does not know.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const READER = "markdown+citations+fancy_lists+fenced_divs+header_attributes+link_attributes+smart";
const KNOWN_API = "1.23";

const IASP_BLOCK_ROLES = new Set([
  "note", "epigraph", "sidebar", "aside", "definition", "example", "interlude",
]);
const MUTABLE_FM_KEYS = new Set([
  "version", "link-citations", "corpus-project", "ai-disclosure", "provenance",
]);

const CITE_SLOT = "\u0003";
const QUOTE_SLOT = "\u0004";
const MARK = "\u0002";
const HIDE = "\u0001";

const QUOTE_MARKER_RE = /^<!--\s*(?:corpus:)?quote\s+\d+(?:(?!-->)[\s\S])*-->$/;
const FN_DEF = /^\s{0,3}\[\^[^\]]+\]:/;
const LINK_DEF = /^\s{0,3}\[(?![\^@])([^\[\]]+)\]:\s*(?:<[^>]*>|\S+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?(?:\s*\{[^}]*\})?\s*$/;
const LINK_TITLE = /^\s+(?:"[^"]*"|'[^']*'|\([^)]*\))\s*$/;
const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;
const BARE_URL = /<https?:\/\/[^>\s]+>|https?:\/\/[^\s)>\]]+/g;
const STYLES = new Set(["Emph", "Strong", "Strikeout", "Superscript", "Subscript"]);

const norm = (s) => s.replace(/[\u0001\u0002]/g, " ").replace(/\s+/g, " ").trim();
const tidy = (s) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[‐‑‒–—―]/g, "-");
const normQuote = (s) => norm(tidy(s).replace(/["]/g, "").replace(/[*_]/g, ""));
const normProse = (s) => norm(tidy(s)).replace(/\s+([.,;:!?])/g, "$1");
const label = (s) => norm(s).toLowerCase();
const cut = (s, n = 160) => (s == null ? null : s.length > n ? `${s.slice(0, n)}…` : s);

function usage(message) {
  if (message) console.error(message);
  console.error("Usage: node compare-prepared.mjs <original.md> <prepared.md>");
  process.exit(2);
}

function fail(message) {
  console.error(`${message}\nTo check without Pandoc, less strictly, set COMPARE_PREPARED_PARSER=fallback.`);
  process.exit(2);
}

process.on("uncaughtException", (e) => fail(`compare-prepared failed: ${e.stack ?? e}`));

function read(file) {
  if (!fs.existsSync(file)) usage(`No such file: ${file}`);
  return fs.readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
}

function splitFrontMatter(src) {
  const m = /^---\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*\n?/.exec(src);
  if (!m) return { fm: null, body: src };
  return { fm: m[1], body: "\n".repeat(m[0].split("\n").length - 1) + src.slice(m[0].length) };
}

function parseFrontMatterKeys(fm) {
  const map = new Map();
  if (fm == null) return map;
  let current = null;
  let lines = [];
  const flush = () => {
    if (current != null) map.set(current, lines.join("\n").trim());
  };
  for (const line of fm.split("\n")) {
    const m = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(line);
    if (m) {
      flush();
      current = m[1];
      lines = [m[2].trim()];
    } else if (current != null) {
      lines.push(line);
    }
  }
  flush();
  return map;
}

function normYamlScalar(v) {
  const s = v.trim();
  if (!s.includes("\n")) {
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1).trim();
    }
  }
  return s;
}

function compareFrontMatter(origFm, prepFm, origMeta, prepMeta) {
  const a = parseFrontMatterKeys(origFm);
  const b = parseFrontMatterKeys(prepFm);
  const original_keys_changed = [];
  const original_keys_removed = [];
  const keys_added = [];
  let bibliography_removed = false;

  for (const [k, v] of a) {
    if (MUTABLE_FM_KEYS.has(k)) continue;
    if (!b.has(k)) {
      if (k === "bibliography") bibliography_removed = true;
      else original_keys_removed.push(k);
    } else if (normYamlScalar(v) !== normYamlScalar(b.get(k))) {
      original_keys_changed.push({ key: k, original: cut(v), prepared: cut(b.get(k)) });
    }
  }
  for (const k of b.keys()) {
    if (!a.has(k)) keys_added.push(k);
  }
  const body_meta_same = origMeta === prepMeta;
  return {
    ok: !original_keys_changed.length && !original_keys_removed.length && body_meta_same,
    original_keys_changed,
    original_keys_removed,
    keys_added,
    ...(bibliography_removed ? { bibliography_removed: true } : {}),
    ...(!body_meta_same ? { body_meta_changed: true } : {}),
  };
}

// ---- Pandoc AST parser ----

function findPandoc() {
  if (process.env.COMPARE_PREPARED_PARSER === "fallback") return null;
  const run = spawnSync("pandoc", ["--version"], { encoding: "utf8" });
  if (run.error?.code === "ENOENT") return null;
  const version = /^pandoc\S*\s+(\S+)/.exec(run.stdout ?? "")?.[1];
  if (run.error || run.status !== 0 || !version) {
    fail(`pandoc is installed but did not run: ${run.error?.message ?? run.stderr}`);
  }
  return version;
}

function pandocAst(body, reader) {
  const run = spawnSync("pandoc", ["-f", reader, "-t", "json"], {
    input: body, encoding: "utf8", maxBuffer: 1 << 30,
  });
  if (run.error || run.status !== 0) {
    fail(`pandoc could not read the draft: ${run.error?.message ?? run.stderr}`);
  }
  const ast = JSON.parse(run.stdout);
  const api = (ast["pandoc-api-version"] ?? []).join(".");
  if (!`${api}.`.startsWith(`${KNOWN_API}.`)) {
    fail(`this Pandoc's AST is version ${api || "unknown"}; this script knows ${KNOWN_API}`);
  }
  return ast;
}

const unknown = (node) => fail(`Pandoc gave a node this script doesn't know: ${node?.t}`);
const classesOf = ([, classes]) => classes.flatMap((c) => c.split(".")).filter(Boolean);
const hasRole = (attr, role) => classesOf(attr).includes(role);
const isDraft = (node) => node?.t === "Div" && hasRole(node.c[0], "draft");
const isArticle = (node) => node?.t === "Div" && hasRole(node.c[0], "article");
const isIaspBlock = (node) => node?.t === "Div" && !isDraft(node) && !isArticle(node)
  && classesOf(node.c[0]).some((c) => IASP_BLOCK_ROLES.has(c));

const cellsOf = (table) => [table[3][1], ...table[4].flatMap((b) => [b[2], b[3]]), table[5][1]]
  .flatMap((rows) => rows.flatMap((row) => row[1].map((cell) => cell[4])));

function inlinesIn(node) {
  if (Array.isArray(node)) return node.flatMap(inlinesIn);
  if (node?.t === "Str" || node?.t === "Space" || node?.t === "SoftBreak" || node?.t === "LineBreak") return [node];
  if (node?.t === "Para" || node?.t === "Plain") return [...node.c.flatMap(inlinesIn), { t: "Space" }];
  return node && typeof node === "object" ? Object.values(node).flatMap(inlinesIn) : [];
}

function parseWithPandoc(body) {
  const ast = pandocAst(body, READER);

  const attrStr = ([id, classes, pairs]) => {
    const parts = [id && `#${id}`, ...classes.map((c) => `.${c}`), ...pairs.map(([k, v]) => `${k}="${v}"`)].filter(Boolean);
    return parts.length ? `{${parts.join(" ")}}` : "";
  };
  const target = ([url, title]) => (title ? `${url} "${title}"` : url);

  const citeList = (list) => list.map((c) => {
    const [before, after] = [plainText(c.citationPrefix), plainText(c.citationSuffix)];
    const id = `${c.citationMode.t === "SuppressAuthor" ? "-" : ""}@${c.citationId}`;
    return c.citationMode.t === "AuthorInText" ? `${id}${after ? ` [${after}]` : ""}` : `${before} ${id}${after}`.trim();
  }).join("; ");
  const citeText = (c) => norm(c[0][0]?.citationMode.t === "AuthorInText" ? citeList(c[0]) : `[${citeList(c[0])}]`);

  function plainText(inlines, collectNotes = null) {
    return inlines.map((x) => {
      switch (x.t) {
        case "Str": return tidy(x.c);
        case "Space": case "SoftBreak": case "LineBreak": return " ";
        case "Emph": case "Strong": return plainText(x.c, collectNotes);
        case "Strikeout": return `~~${plainText(x.c, collectNotes)}~~`;
        case "Superscript": return `^${plainText(x.c, collectNotes)}^`;
        case "Subscript": return `~${plainText(x.c, collectNotes)}~`;
        case "SmallCaps": return `[${plainText(x.c, collectNotes)}]{.smallcaps}`;
        case "Underline": return `[${plainText(x.c, collectNotes)}]{.underline}`;
        case "Quoted": return x.c[0].t === "SingleQuote" ? `'${plainText(x.c[1], collectNotes)}'` : `"${plainText(x.c[1], collectNotes)}"`;
        case "Cite": return citeText(x.c);
        case "Code": return `\`${x.c[1]}\`${attrStr(x.c[0])}`;
        case "Math": return x.c[0].t === "DisplayMath" ? `$$${x.c[1]}$$` : `$${x.c[1]}$`;
        case "RawInline": return x.c[1];
        case "Link": return `[${plainText(x.c[1], collectNotes)}](${target(x.c[2])})${attrStr(x.c[0])}`;
        case "Image": return `![${plainText(x.c[1], collectNotes)}](${target(x.c[2])})${attrStr(x.c[0])}`;
        case "Note": if (collectNotes) collectNotes.push(blocksPlain(x.c)); return "[^]";
        case "Span": return `[${plainText(x.c[1], collectNotes)}]${attrStr(x.c[0]) || "{}"}`;
        default: return unknown(x);
      }
    }).join("");
  }

  function blocksPlain(blocks) {
    return blocks.map((b) => {
      switch (b.t) {
        case "Plain": case "Para": return plainText(b.c);
        case "LineBlock": return b.c.map((l) => plainText(l)).join(" | ");
        case "CodeBlock": return `\`\`\`${attrStr(b.c[0])} ${b.c[1]}\`\`\``;
        case "RawBlock": return b.c[1];
        case "BlockQuote": return `> ${blocksPlain(b.c)}`;
        case "BulletList": return b.c.map((i) => `- ${blocksPlain(i)}`).join(" ");
        case "OrderedList": return b.c[1].map((i, k) => `${b.c[0][0] + k}. ${blocksPlain(i)}`).join(" ");
        case "DefinitionList": return b.c.map(([term, defs]) => `${plainText(term)}: ${defs.map(blocksPlain).join(" : ")}`).join(" ");
        case "Header": return `${"#".repeat(b.c[0])} ${plainText(b.c[2])} ${attrStr(b.c[1])}`;
        case "HorizontalRule": return "---";
        case "Table": return `${cellsOf(b.c).map(blocksPlain).join(" | ")} ${blocksPlain(b.c[1][1])}`;
        case "Figure": return `${blocksPlain(b.c[2])} ${blocksPlain(b.c[1][1])}`;
        case "Div": return `::: ${attrStr(b.c[0])} ${blocksPlain(b.c[1])} :::`;
        default: return unknown(b);
      }
    }).join(" / ");
  }

  // Extract a block quote's quoted text, stripping Pandoc citations and footnote refs.
  function blockQuoteData(blocks) {
    const cites = [];
    const footnotes = [];
    const links = [];
    const code = [];
    const spans = [];
    const comments = [];
    const quoteMarkers = [];

    function bqInlines(inlines) {
      return inlines.map((x) => {
        switch (x.t) {
          case "Str": return tidy(x.c);
          case "Space": case "SoftBreak": case "LineBreak": return " ";
          case "Emph": case "Strong": case "Strikeout": case "Superscript": case "Subscript":
          case "SmallCaps": case "Underline":
            return bqInlines(x.c);
          case "Quoted":
            return x.c[0].t === "SingleQuote" ? `'${bqInlines(x.c[1])}'` : `"${bqInlines(x.c[1])}"`;
          case "Cite":
            cites.push(citeText(x.c));
            return "";
          case "Note":
            footnotes.push(norm(blocksPlain(x.c)));
            return "";
          case "Code":
            code.push(`\`${x.c[1]}\`${attrStr(x.c[0])}`);
            return x.c[1];
          case "Math":
            code.push(x.c[0].t === "DisplayMath" ? `$$${x.c[1]}$$` : `$${x.c[1]}$`);
            return x.c[1];
          case "Link":
            links.push(norm(plainText([x])));
            return bqInlines(x.c[1]);
          case "Image":
            links.push(norm(plainText([x])));
            return bqInlines(x.c[1]);
          case "Span":
            spans.push(norm(plainText([x])));
            return bqInlines(x.c[1]);
          case "RawInline":
            if (QUOTE_MARKER_RE.test(x.c[1].trim())) quoteMarkers.push(x.c[1].trim());
            else comments.push(x.c[1].trim());
            return "";
          default: return unknown(x);
        }
      }).join("");
    }

    const paraTexts = [];
    function bqBlocks(bs) {
      for (const b of bs) {
        if (b.t === "Para" || b.t === "Plain") {
          const t = norm(bqInlines(b.c));
          if (t) paraTexts.push(t);
        } else if (b.t === "LineBlock") {
          const t = b.c.map((l) => norm(bqInlines(l))).filter(Boolean).join(" | ");
          if (t) paraTexts.push(t);
        } else if (b.t === "BlockQuote") {
          bqBlocks(b.c);
        } else if (b.t === "RawBlock") {
          if (QUOTE_MARKER_RE.test(b.c[1].trim())) quoteMarkers.push(b.c[1].trim());
          else comments.push(b.c[1].trim());
        } else {
          const t = norm(blocksPlain([b]));
          if (t) paraTexts.push(t);
        }
      }
    }
    bqBlocks(blocks);
    return {
      paras: paraTexts,
      text: normQuote(paraTexts.join(" ")),
      cites,
      footnotes,
      links,
      code,
      spans,
      comments,
      quoteMarkers,
    };
  }

  // Extract a prose paragraph's canonical stream (with CITE_SLOT and QUOTE_SLOT placeholders)
  // plus its quoted runs, citations, footnotes, links, code, spans, and comments.
  function paragraphData(groups) {
    const quoted = [];
    const cites = [];
    const footnotes = [];
    const links = [];
    const code = [];
    const spans = [];
    const comments = [];
    const quoteMarkers = [];

    function walkInlines(inlines, insideQuote = false) {
      let out = "";
      for (const x of inlines) {
        switch (x.t) {
          case "Str": out += tidy(x.c); break;
          case "Space": case "SoftBreak": case "LineBreak": out += " "; break;
          case "Emph": out += `*${walkInlines(x.c, insideQuote)}*`; break;
          case "Strong": out += `**${walkInlines(x.c, insideQuote)}**`; break;
          case "Strikeout": out += `~~${walkInlines(x.c, insideQuote)}~~`; break;
          case "Superscript": out += `^${walkInlines(x.c, insideQuote)}^`; break;
          case "Subscript": out += `~${walkInlines(x.c, insideQuote)}~`; break;
          case "SmallCaps":
            spans.push(norm(plainText([x])));
            out += `[${walkInlines(x.c, insideQuote)}]{.smallcaps}`;
            break;
          case "Underline":
            spans.push(norm(plainText([x])));
            out += `[${walkInlines(x.c, insideQuote)}]{.underline}`;
            break;
          case "Quoted": {
            const inner = walkInlines(x.c[1], true);
            const isSingle = x.c[0].t === "SingleQuote";
            if (!insideQuote) {
              // Strip citation slots from the stored quote text for quote comparison.
              const rawQ = inner.replaceAll(CITE_SLOT, " ");
              quoted.push({
                kind: isSingle ? "single" : "double",
                raw: norm(rawQ),
                norm: normQuote(rawQ),
              });
              // Preserve any trailing punctuation inside the quote for American/British shift checks.
              const trail = /([.,])$/.exec(norm(rawQ))?.[1] ?? "";
              out += `${QUOTE_SLOT}${trail ? trail : ""}`;
            } else {
              out += isSingle ? `'${inner}'` : `"${inner}"`;
            }
            break;
          }
          case "Cite":
            cites.push(citeText(x.c));
            out += ` ${CITE_SLOT} `;
            break;
          case "Note":
            footnotes.push(norm(blocksPlain(x.c)));
            break;
          case "Code":
            code.push(norm(`\`${x.c[1]}\`${attrStr(x.c[0])}`));
            out += `\`${x.c[1]}\`${attrStr(x.c[0])}`;
            break;
          case "Math": {
            const m = x.c[0].t === "DisplayMath" ? `$$${x.c[1]}$$` : `$${x.c[1]}$`;
            code.push(norm(m));
            out += m;
            break;
          }
          case "Link":
            links.push(norm(plainText([x])));
            out += norm(plainText([x]));
            break;
          case "Image":
            links.push(norm(plainText([x])));
            out += norm(plainText([x]));
            break;
          case "Span":
            spans.push(norm(plainText([x])));
            out += norm(plainText([x]));
            break;
          case "RawInline":
            if (QUOTE_MARKER_RE.test(x.c[1].trim())) quoteMarkers.push(x.c[1].trim());
            else { comments.push(x.c[1].trim()); out += x.c[1].trim(); }
            break;
          default: unknown(x);
        }
      }
      return out;
    }

    const joined = groups.map((g) => walkInlines(g)).join(" | ");
    // Catch bare URLs in plain text too.
    for (const m of joined.matchAll(BARE_URL)) {
      if (!links.some((l) => l.includes(m[0]))) links.push(m[0]);
    }

    const readable = norm(groups.map((g) => plainText(g)).join(" "));
    const words = (readable.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
    return {
      stream: normProse(joined),
      readable,
      starts: readable.split(" ").slice(0, 8).join(" "),
      words,
      quoted,
      cites,
      footnotes,
      links,
      code,
      spans,
      comments,
      quoteMarkers,
      line: null,
    };
  }

  const itemsOf = (b) => (b.t === "OrderedList" ? b.c[1] : b.c);
  const isList = (b) => b.t === "BulletList" || b.t === "OrderedList";
  const isTight = (b) => itemsOf(b).every((item) => item.every((x) => x.t === "Plain" || (isList(x) && isTight(x))));
  const groupsOf = (b) => itemsOf(b).flatMap((item) => item.flatMap((x) => (x.t === "Plain" ? [x.c] : groupsOf(x))));

  // Walk blocks into a tree of units so Divs can be matched before flattening.
  function collectUnits(blocks) {
    const units = [];
    for (const b of blocks) {
      switch (b.t) {
        case "Para": case "Plain":
          units.push({ kind: "paragraph", data: paragraphData([b.c]) });
          break;
        case "LineBlock":
          units.push({ kind: "paragraph", data: paragraphData(b.c) });
          break;
        case "BulletList": case "OrderedList":
          if (isTight(b)) units.push({ kind: "paragraph", data: paragraphData(groupsOf(b)) });
          else for (const item of itemsOf(b)) units.push(...collectUnits(item));
          break;
        case "DefinitionList":
          for (const [term, defs] of b.c) {
            units.push({ kind: "paragraph", data: paragraphData([term]) });
            for (const d of defs) units.push(...collectUnits(d));
          }
          break;
        case "Table": {
          const inside = [...cellsOf(b.c), b.c[1][1]].flat();
          const plains = inside.filter((x) => x.t === "Plain" || x.t === "Para").map((x) => x.c);
          if (plains.length) units.push({ kind: "paragraph", data: paragraphData(plains) });
          units.push(...collectUnits(inside.filter((x) => x.t !== "Plain" && x.t !== "Para")));
          break;
        }
        case "Figure":
          units.push({ kind: "figure", link: `caption: ${norm(blocksPlain(b.c[1][1]))}`, children: collectUnits(b.c[2]) });
          break;
        case "BlockQuote":
          units.push({ kind: "block_quote", data: blockQuoteData(b.c) });
          break;
        case "Header":
          units.push({ kind: "heading", level: b.c[0], text: norm(plainText(b.c[2])), full: norm(blocksPlain([b])) });
          break;
        case "HorizontalRule":
          units.push({ kind: "heading", level: 0, text: "---", full: "---" });
          break;
        case "CodeBlock":
          units.push({ kind: "code", text: blocksPlain([b]) });
          break;
        case "RawBlock": {
          const raw = b.c[1].trim();
          if (QUOTE_MARKER_RE.test(raw)) units.push({ kind: "quote_marker", text: raw });
          else units.push({ kind: "comment", text: raw });
          break;
        }
        case "Div": {
          if (isDraft(b)) break;
          const classes = classesOf(b.c[0]);
          const iasp = isIaspBlock(b);
          const text = norm(blocksPlain(b.c[1]));
          units.push({
            kind: "div",
            classes: classes.map((c) => `.${c}`),
            attr: attrStr(b.c[0]),
            iasp,
            epigraph: classes.includes("epigraph"),
            words: (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length,
            starts: text.split(" ").slice(0, 8).join(" "),
            children: collectUnits(b.c[1]),
          });
          break;
        }
        default: unknown(b);
      }
    }
    return units;
  }

  // Unwrap a single outer ::: {.article} wrapper if present, keeping its attributes to verify
  // that an original wrapper is never silently removed or altered.
  let topBlocks = ast.blocks;
  let articleWrapper = null;
  const nonComment = topBlocks.filter((b) => b.t !== "RawBlock");
  if (nonComment.length === 1 && isArticle(nonComment[0])) {
    articleWrapper = attrStr(nonComment[0].c[0]);
    topBlocks = topBlocks.flatMap((b) => (isArticle(b) ? b.c[1] : [b]));
  }

  const units = collectUnits(topBlocks);

  // Collect .draft blocks with smart typography off so they match to the letter.
  const exact = (x) => JSON.stringify(x, (k, v) => (k === "citationNoteNum" || k === "citationHash" ? undefined : v));
  const draftBlocks = [];
  const findDrafts = (x) => {
    if (isDraft(x)) draftBlocks.push({ key: exact(x), text: norm(plainText(inlinesIn(x))) });
    else if (x && typeof x === "object") Object.values(x).forEach(findDrafts);
  };
  if (/draft/.test(body)) findDrafts(pandocAst(body, READER.replace("+smart", "-smart")).blocks);

  return { articleWrapper, units, draftBlocks, meta: exact(ast.meta) };
}

// ---- Fallback line scanner (when Pandoc is not installed) ----

function fenceClasses(line) {
  const attrs = line.replace(/^\s*:{3,}\s*/, "").replace(/\s*:*\s*$/, "").trim();
  if (attrs.startsWith("{")) return [...attrs.matchAll(/(?:^|[\s{])\.([\w-]+)/g)].map((m) => m[1]);
  return attrs.split(/[\s.]+/).filter(Boolean);
}

function startsBlock(line) {
  return /^\s{0,3}(?:`{3,}|~{3,}|:{3,}|#{1,6}(?:\s|$)|([-*_])(?:\s*\1){2,}\s*$|(?:[-*+]|\d+[.)])\s)/.test(line)
    || FN_DEF.test(line) || /^(?: {4}|\t)/.test(line);
}

function parseWithFallback(body) {
  const rawComments = [];
  const masked = body.replace(/<!--[\s\S]*?-->/g, (m) => {
    rawComments.push(m);
    const nl = m.split("\n").length - 1;
    return (QUOTE_MARKER_RE.test(m.trim()) ? MARK : HIDE) + "\n".repeat(nl);
  });
  const lines = masked.split("\n");

  // First collect reference link definitions and footnote definitions.
  const linkIds = new Set();
  const footnoteDefs = new Map();
  const defLine = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (FN_DEF.test(line)) {
      const m = /^\s{0,3}\[\^([^\]]+)\]:\s*(.*)$/.exec(line);
      const id = m[1];
      const buf = [m[2]];
      defLine.add(i);
      let sawBlank = false;
      while (i + 1 < lines.length) {
        const next = lines[i + 1];
        if (next.trim() === "") { sawBlank = true; buf.push(""); defLine.add(++i); continue; }
        const indented = /^(?: {4}|\t)/.test(next);
        if (!FN_DEF.test(next) && (indented || !sawBlank)) {
          buf.push(next.trim()); sawBlank = false; defLine.add(++i); continue;
        }
        break;
      }
      footnoteDefs.set(id, norm(buf.join(" ")));
      continue;
    }
    const ld = LINK_DEF.exec(line);
    if (ld) {
      linkIds.add(label(ld[1]));
    }
  }

  let commentIdx = 0;
  const draftBlocks = [];

  function parseInlineText(str, isBlockQuote = false) {
    const quoted = [];
    const cites = [];
    const footnotes = [];
    const links = [];
    const code = [];
    const spans = [];
    const comments = [];
    const quoteMarkers = [];

    let s = tidy(str).replace(/[\u0001\u0002]/g, " ");
    // Code spans first so nothing inside them is misread.
    const placeholders = [];
    const stash = (val) => { const idx = placeholders.length; placeholders.push(val); return `\u0005${idx}\u0006`; };

    s = s.replace(/(`+)[^`]*?\1(?!`)/g, (m) => { code.push(norm(m)); return stash(m); });
    s = s.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g, (m) => { code.push(norm(m)); return stash(m); });
    s = s.replace(/!?\[(?:[^\[\]]|\[[^\[\]]*\])*\]\((?:[^()]|\([^()]*\))*\)/g, (m) => { links.push(norm(m)); return stash(norm(m)); });
    s = s.replace(/!?\[((?:[^\[\]]|\[[^\[\]]*\])*)\](?:\[([^\[\]]*)\])?/g, (m, words, id) => {
      if (!linkIds.has(label(id || words))) return m;
      links.push(norm(m));
      return stash(norm(m));
    });
    s = s.replace(/\[[^\[\]]*\]\{[^}]*\}/g, (m) => { spans.push(norm(m)); return stash(norm(m)); });
    s = s.replace(/\[\^([^\]\s]+)\]/g, (_, id) => {
      footnotes.push(footnoteDefs.get(id) ?? `[^${id}]`);
      return "";
    });
    s = s.replace(/\^\[([^\]]*)\]/g, (_, content) => {
      footnotes.push(norm(content));
      return "";
    });
    s = s.replace(/\[[^\[\]]*@[^\[\]]*\]/g, (m) => {
      cites.push(norm(m));
      return isBlockQuote ? "" : ` ${CITE_SLOT} `;
    });
    s = s.replace(/(^|[\s(;])@([\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*)/gu, (_, pre, key) => {
      cites.push(`@${key.replace(/[.:]+$/, "")}`);
      return isBlockQuote ? pre : `${pre} ${CITE_SLOT} `;
    });
    for (const m of s.matchAll(BARE_URL)) {
      if (!links.some((l) => l.includes(m[0]))) links.push(m[0]);
    }

    if (!isBlockQuote) {
      const qRe = /"([^"]*)"|(?<![\p{L}\p{N}'’])'(?!\d\ds?\b|(?:tis|twas|em|til|cause|n)\b)(?=[^\s'])(?:[^']|'(?=\p{L}))*(?<=\S)'(?![\p{L}\p{N}])/giu;
      s = s.replace(qRe, (m, dbl) => {
        const isSingle = dbl == null;
        const inner = isSingle ? m.slice(1, -1) : dbl;
        const rawQ = inner.replaceAll(CITE_SLOT, " ");
        quoted.push({ kind: isSingle ? "single" : "double", raw: norm(rawQ), norm: normQuote(rawQ) });
        const trail = /([.,])$/.exec(norm(rawQ))?.[1] ?? "";
        return `${QUOTE_SLOT}${trail}`;
      });
    }

    // Normalize underscore emphasis to asterisk emphasis to align with Pandoc.
    s = s.replace(/\u0005(\d+)\u0006/g, (_, idx) => placeholders[Number(idx)]);
    const readable = norm(tidy(str).replace(/[\u0001\u0002]/g, " "));
    return {
      stream: normProse(s),
      readable,
      starts: readable.split(" ").slice(0, 8).join(" "),
      words: (readable.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length,
      quoted,
      cites,
      footnotes,
      links,
      code,
      spans,
      comments,
      quoteMarkers,
    };
  }

  function scanRange(start, end) {
    const units = [];
    let code = null;
    let draft = null;
    let bq = null;
    let para = null;
    const divStack = [];

    const targetList = () => (divStack.length ? divStack[divStack.length - 1].children : units);
    const endPara = () => {
      if (!para) return;
      const joined = para.lines.map((l) => l.replace(LIST_MARKER, "")).join(" ");
      const data = parseInlineText(joined, false);
      data.line = para.start;
      data.comments.push(...(para.inlineComments ?? []));
      data.quoteMarkers.push(...(para.inlineMarkers ?? []));
      targetList().push({ kind: "paragraph", data });
      para = null;
    };
    const endBq = () => {
      if (!bq) return;
      const paraGroups = [[]];
      for (const l of bq) {
        if (l.trim() === "") paraGroups.push([]);
        else paraGroups[paraGroups.length - 1].push(l);
      }
      const paras = [];
      const cites = [];
      const footnotes = [];
      const links = [];
      const codeItems = [];
      const spans = [];
      const comments = [];
      const quoteMarkers = [];
      for (const g of paraGroups) {
        if (!g.length) continue;
        const d = parseInlineText(g.join(" "), true);
        if (d.stream) paras.push(d.stream);
        cites.push(...d.cites);
        footnotes.push(...d.footnotes);
        links.push(...d.links);
        codeItems.push(...d.code);
        spans.push(...d.spans);
        comments.push(...d.comments);
        quoteMarkers.push(...d.quoteMarkers);
      }
      targetList().push({
        kind: "block_quote",
        data: {
          paras,
          text: normQuote(paras.join(" ")),
          cites,
          footnotes,
          links,
          code: codeItems,
          spans,
          comments,
          quoteMarkers,
        },
      });
      bq = null;
    };

    for (let i = start; i < end; i++) {
      const line = lines[i];
      const blank = line.trim() === "";
      const firstC = commentIdx;
      commentIdx += (line.match(/[\u0001\u0002]/g) ?? []).length;
      const asWritten = () => { let k = firstC; return line.replace(/[\u0001\u0002]/g, () => rawComments[k++]); };

      if (defLine.has(i)) { endPara(); endBq(); continue; }

      if (code) {
        code.lines.push(asWritten());
        if (new RegExp(`^\\s{0,3}${code.fence[0] === "`" ? "`" : "~"}{${code.fence.length},}\\s*$`).test(line)) {
          targetList().push({ kind: "code", text: code.lines.join("\n") });
          code = null;
        }
        continue;
      }
      if (draft) {
        draft.lines.push(asWritten());
        if (/^\s{0,3}:{3,}/.test(line)) {
          draft.depth += /^\s{0,3}:{3,}\s*$/.test(line) ? -1 : 1;
          if (draft.depth === 0) { draftBlocks.push({ key: draft.lines.join("\n"), text: norm(draft.lines.slice(1, -1).join(" ")) }); draft = null; }
        }
        continue;
      }
      if (bq && !/^\s{0,3}>/.test(line)) {
        if (!blank && !startsBlock(line) && line.replace(/[\u0001\u0002\s]/g, "") !== "") {
          bq.push(line);
          continue;
        }
        endBq();
      }
      if (blank) { endPara(); continue; }

      if (!para && /^(?: {4}|\t)/.test(line)) {
        const block = [asWritten()];
        while (i + 1 < end && (/^(?: {4}|\t)/.test(lines[i + 1])
          || (lines[i + 1].trim() === "" && /^(?: {4}|\t)/.test(lines[i + 2] ?? "")))) {
          i++;
          const before = commentIdx;
          commentIdx += (lines[i].match(/[\u0001\u0002]/g) ?? []).length;
          let k = before;
          block.push(lines[i].replace(/[\u0001\u0002]/g, () => rawComments[k++]));
        }
        targetList().push({ kind: "code", text: block.join("\n") });
        continue;
      }

      const codeOpen = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (codeOpen) { endPara(); code = { fence: codeOpen[1], lines: [asWritten()] }; continue; }

      if (/^\s{0,3}:{3,}/.test(line)) {
        endPara();
        if (/^\s{0,3}:{3,}\s*$/.test(line)) {
          const done = divStack.pop();
          if (done) {
            const text = norm(done.children.map((u) => u.data?.readable ?? u.data?.text ?? u.text ?? "").join(" "));
            done.words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
            done.starts = text.split(" ").slice(0, 8).join(" ");
            targetList().push(done);
          }
          continue;
        }
        const classes = fenceClasses(line);
        if (classes.includes("draft")) { draft = { depth: 1, lines: [asWritten()] }; continue; }
        divStack.push({
          kind: "div",
          classes: classes.map((c) => `.${c}`),
          attr: norm(line.replace(/^\s*:{3,}\s*/, "").replace(/\s*:*\s*$/, "")),
          article: classes.includes("article"),
          iasp: !classes.includes("article") && classes.some((c) => IASP_BLOCK_ROLES.has(c)),
          epigraph: classes.includes("epigraph"),
          children: [],
        });
        continue;
      }

      const h = /^\s{0,3}(#{1,6})(?:\s+(.*?))?\s*$/.exec(line);
      if (h) {
        endPara();
        const headingText = norm((h[2] ?? "").replace(/\s*\{[^}]*\}\s*$/, ""));
        targetList().push({ kind: "heading", level: h[1].length, text: headingText, full: norm(line) });
        continue;
      }
      const underline = /^\s{0,3}(=+|-{2,})\s*$/.exec(line);
      if (underline && para && !LIST_MARKER.test(para.lines[0]) && !/^\s*\|/.test(para.lines[0])) {
        const headingText = norm(para.lines.join(" "));
        targetList().push({ kind: "heading", level: underline[1][0] === "=" ? 1 : 2, text: headingText, full: `${headingText} ${underline[1][0].repeat(3)}` });
        para = null;
        continue;
      }
      if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
        endPara();
        targetList().push({ kind: "heading", level: 0, text: "---", full: "---" });
        continue;
      }
      if (/^\s{0,3}>/.test(line)) {
        endPara();
        (bq ??= []).push(line.replace(/^\s{0,3}>\s?/, ""));
        continue;
      }
      if (!para && LINK_DEF.test(line)) {
        const title = LINK_TITLE.test(lines[i + 1] ?? "") ? lines[++i] : "";
        targetList().push({ kind: "link_def", text: norm(`${line} ${title}`) });
        continue;
      }

      // Emit comments on comment-only lines.
      const bare = line.replace(/[\u0001\u0002\s]/g, "");
      if (bare === "") {
        endPara();
        for (let k = firstC; k < commentIdx; k++) {
          const c = rawComments[k].trim();
          if (QUOTE_MARKER_RE.test(c)) targetList().push({ kind: "quote_marker", text: c });
          else targetList().push({ kind: "comment", text: c });
        }
        continue;
      }

      // Inline comments inside a paragraph line stay attached to that paragraph.
      para ??= { start: i + 1, lines: [], inlineComments: [], inlineMarkers: [] };
      for (let k = firstC; k < commentIdx; k++) {
        const c = rawComments[k].trim();
        if (QUOTE_MARKER_RE.test(c)) para.inlineMarkers.push(c);
        else para.inlineComments.push(c);
      }
      para.lines.push(line);
    }
    endPara();
    endBq();
    while (divStack.length) {
      const done = divStack.pop();
      targetList().push(done);
    }
    return units;
  }

  let units = scanRange(0, lines.length);
  let articleWrapper = null;
  const nonComment = units.filter((u) => u.kind !== "comment" && u.kind !== "quote_marker");
  if (nonComment.length === 1 && nonComment[0].kind === "div" && nonComment[0].article) {
    articleWrapper = nonComment[0].attr;
    units = units.flatMap((u) => (u.kind === "div" && u.article ? u.children : [u]));
  }
  return { articleWrapper, units, draftBlocks, meta: "" };
}

// ---- Matching Divs & Flattening ----

function flattenUnits(units, addedIaspBlocks = null, matchedDivs = null, origBlockQuotes = null) {
  const out = {
    paragraphs: [],
    blockQuotes: [],
    headings: [],
    code: [],
    links: [],
    spans: [],
    footnotes: [],
    citations: [],
    comments: [],
    quoteMarkers: [],
  };

  function walk(list) {
    for (const u of list) {
      const at = out.paragraphs.length;
      if (u.kind === "paragraph") {
        const p = u.data;
        out.paragraphs.push(p);
        const pAt = out.paragraphs.length;
        for (const l of p.links) out.links.push({ text: l, at: pAt });
        for (const c of p.code) out.code.push({ text: c, at: pAt });
        for (const s of p.spans) out.spans.push({ text: s, at: pAt });
        for (const f of p.footnotes) out.footnotes.push({ text: f, at: pAt });
        for (const c of p.cites) out.citations.push({ text: c, at: pAt });
        for (const c of p.comments) out.comments.push({ text: c, at: pAt });
        for (const m of p.quoteMarkers) out.quoteMarkers.push({ text: m, at: pAt });
      } else if (u.kind === "block_quote") {
        const bq = u.data;
        out.blockQuotes.push({ ...bq, at });
        for (const l of bq.links) out.links.push({ text: l, at });
        for (const c of bq.code) out.code.push({ text: c, at });
        for (const s of bq.spans) out.spans.push({ text: s, at });
        for (const f of bq.footnotes) out.footnotes.push({ text: f, at });
        for (const c of bq.cites) out.citations.push({ text: c, at });
        for (const c of bq.comments) out.comments.push({ text: c, at });
        for (const m of bq.quoteMarkers) out.quoteMarkers.push({ text: m, at });
      } else if (u.kind === "heading") {
        out.headings.push({ level: u.level, text: u.text, full: u.full, at });
      } else if (u.kind === "code") {
        out.code.push({ text: u.text, at });
      } else if (u.kind === "link_def") {
        out.links.push({ text: u.text, at });
      } else if (u.kind === "figure") {
        out.links.push({ text: u.link, at });
        walk(u.children);
      } else if (u.kind === "comment") {
        out.comments.push({ text: u.text, at });
      } else if (u.kind === "quote_marker") {
        out.quoteMarkers.push({ text: u.text, at });
      } else if (u.kind === "div") {
        const isExisting = matchedDivs && matchedDivs.has(u);
        if (!isExisting && addedIaspBlocks && u.iasp) {
          // If an added .epigraph wraps a block quote that was already in the original, keep that
          // block quote in the main stream so its words are still compared, and record the wrapper.
          if (u.epigraph && origBlockQuotes) {
            const innerBqs = u.children.filter((c) => c.kind === "block_quote");
            const wrapsExisting = innerBqs.length > 0
              && u.children.every((c) => c.kind === "block_quote" || c.kind === "quote_marker")
              && innerBqs.some((c) => origBlockQuotes.has(c.data.text));
            if (wrapsExisting) {
              addedIaspBlocks.push({ classes: u.classes, wraps_existing_quote: true, starts: u.starts });
              walk(u.children);
              continue;
            }
          }
          addedIaspBlocks.push({ classes: u.classes, words: u.words, starts: u.starts });
          continue;
        }
        walk(u.children);
      }
    }
  }
  walk(units);
  return out;
}

// Match non-article Divs already present in the original against Divs in the prepared copy,
// so existing Divs stay in the prose check and only newly added IASP Divs are set aside.
function matchExistingDivs(origUnits, prepUnits) {
  const collect = (list) => list.flatMap((u) => (u.kind === "div" ? [u, ...collect(u.children)] : u.children ? collect(u.children) : []));
  const origDivs = collect(origUnits);
  const prepDivs = collect(prepUnits);
  const matched = new Set();
  const missing = [];
  const used = new Set();
  for (const od of origDivs) {
    const key = od.classes.join(" ");
    let idx = prepDivs.findIndex((pd, k) => !used.has(k) && pd.classes.join(" ") === key && pd.starts === od.starts);
    if (idx === -1) idx = prepDivs.findIndex((pd, k) => !used.has(k) && pd.classes.join(" ") === key);
    if (idx !== -1) { used.add(idx); matched.add(prepDivs[idx]); }
    else missing.push({ classes: od.classes, starts: od.starts });
  }
  return { matched, missing };
}

// ---- Prose & Citation-slot matching ----

function matchProseWithSlots(origStream, prepStream, prepCites) {
  // Original citations are checked separately by `existing_citations`; strip their slots here so
  // partially cited drafts compare cleanly.
  const origClean = normProse(origStream.replaceAll(CITE_SLOT, " "));
  // Fast path: identical when citation slots are removed.
  const prepClean = normProse(prepStream.replaceAll(CITE_SLOT, " "));
  if (origClean === prepClean) return { ok: true, replaced: [] };

  // Check American vs British quotation punctuation shift right before an added citation:
  // Original: `… "words."`  Prepared: `… "words" [@key].`
  const shiftPunct = (s) => s.replace(new RegExp(`${QUOTE_SLOT}\\s*${CITE_SLOT}\\s*([.,])`, "g"), `${QUOTE_SLOT}$1 ${CITE_SLOT}`);
  const prepShifted = normProse(shiftPunct(prepStream));

  for (const candidate of [prepStream, prepShifted]) {
    const parts = candidate.split(CITE_SLOT).map((p) => normProse(p));
    if (parts.length === 1) {
      if (origClean === parts[0]) return { ok: true, replaced: [] };
      continue;
    }
    // Walk `parts` in order across `origClean`, checking that every gap between parts is either
    // empty or a single informal parenthetical citation `(...)` (<= 120 chars).
    const res = alignParts(origClean, parts, prepCites);
    if (res.ok) return res;
  }
  return { ok: false, replaced: [] };
}

function alignParts(orig, parts, cites) {
  const replaced = [];
  let pos = 0;

  // Part 0 must match at the start of orig (possibly empty if paragraph opened with a citation).
  if (parts[0]) {
    if (!orig.startsWith(parts[0])) return { ok: false, replaced: [] };
    pos = parts[0].length;
  }

  for (let i = 1; i < parts.length; i++) {
    const next = parts[i];
    if (i === parts.length - 1) {
      // Final part must match at the end of orig.
      let endIdx;
      if (!next) endIdx = orig.length;
      else {
        if (!orig.endsWith(next)) return { ok: false, replaced: [] };
        endIdx = orig.length - next.length;
      }
      if (endIdx < pos) return { ok: false, replaced: [] };
      const gap = orig.slice(pos, endIdx).trim();
      if (!gapAllowed(gap)) return { ok: false, replaced: [] };
      if (gap) replaced.push({ removed: gap, added: cites[i - 1] ?? "" });
      pos = orig.length;
    } else {
      const candidates = [];
      let searchFrom = pos;
      while (searchFrom <= orig.length) {
        const idx = next ? orig.indexOf(next, searchFrom) : searchFrom;
        if (idx === -1) break;
        const gap = orig.slice(pos, idx).trim();
        if (gapAllowed(gap)) candidates.push({ idx, gap });
        if (!next) break;
        searchFrom = idx + 1;
      }
      if (!candidates.length) return { ok: false, replaced: [] };
      // Prefer an empty gap when available; otherwise the shortest parenthetical gap.
      const best = candidates.find((c) => c.gap === "") ?? candidates[0];
      if (best.gap) replaced.push({ removed: best.gap, added: cites[i - 1] ?? "" });
      pos = best.idx + next.length;
    }
  }
  return { ok: true, replaced };
}

// Recognizable informal citation / attribution forms, so ordinary prose parentheticals such as
// "(which matters greatly)" or "(which launched in 1999)" are never silently dropped when a
// Pandoc citation is inserted.
const CITE_LOCATOR_TOKEN = /\b(?:pp?\.|chap(?:ter)?\.?|ch\.|sec\.|vol\.|no\.|loc\.|pt\.|part|fn\.|n\.|ll?\.|§)\s*(?:\d|[IVXLCDM]+\b|["“'])/iu;
const CITE_STARTER = /^(?:(?:see(?:\s+also)?|cf\.?|e\.g\.?,?|compare|ibid\.?|op\.\s*cit\.?|loc\.\s*cit\.?|pp?\.|chap(?:ter)?\.?|ch\.|sec\.|vol\.|no\.|loc\.|pt\.|part|fn\.|n\.|ll?\.|§)\b|[\p{Lu}*_"'“‘\d])/iu;
const CITE_YEAR = /^(?:(?:see(?:\s+also)?|cf\.?|e\.g\.?,?|compare)\s+)?(?:(?:\*[^*\n]+\*|_[^_\n]+_|\p{Lu}[\p{L}'’.-]+(?:(?:\s*[,;&/-]\s*|\s+)(?:and|&|van|von|de|del|la|le|da|di|et\s+al\.?|of|the|in|on|for|to|a|an|\p{Lu}[\p{L}'’.-]+))*)\s*,?\s*)?(?:1[4-9]\d{2}|20\d{2})[a-z]?(?:\s*[,:;]\s*[^()]{1,40})?$/u;
const CITE_LATIN = /^(?:(?:see(?:\s+also)?|cf\.?)\s+)?(?:(?:ibid\.?|op\.\s*cit\.?|loc\.\s*cit\.?)(?:\s*[,:;]\s*[^()]{1,40})?|\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+)*\s+et\s+al\.?(?:\s*[,:;]\s*[^()]{1,40})?)$/iu;
const CITE_ITALIC_TITLE = /^(?:(?:see(?:\s+also)?|cf\.?)\s+)?(?:\p{Lu}[\p{L}'’.,\s&-]{0,40},\s*)?(?:\*[^*\n]+\*|_[^_\n]+_)(?:\s*[,:;]\s*[^()]{1,50})?$/u;
const CITE_AUTHOR_PAGE = /^(?:(?:see|cf\.?|compare|also)\s+)?\p{Lu}[\p{L}'’.-]+(?:[\s,&-]+(?:and|van|von|de|del|la|le|da|di|\p{Lu}[\p{L}'’.-]+)){0,5},?\s+\d+(?:[-–]\d+)?$/u;
const CITE_AUTHOR_ONLY = /^(?:(?:see|cf\.?|compare)\s+)?\p{Lu}[\p{L}'’.-]+(?:(?:\s*[,;&]\s*|\s+)(?:and|&|van|von|de|del|la|le|da|di|et\s+al\.?|\p{Lu}[\p{L}'’.-]+)){0,5}$/u;
const CITE_AUTHOR_TITLE = /^\p{Lu}[\p{L}'’.-]+(?:\s+(?:and|&|van|von|de|del|la|le|da|di|\p{Lu}[\p{L}'’.-]+)){0,4},\s*\p{Lu}[^.?!]*$/u;

function looksLikeCitation(inner) {
  const s = inner.trim();
  if (!s || s.length > 120) return false;
  if (CITE_LOCATOR_TOKEN.test(s) && CITE_STARTER.test(s)) return true;
  if (CITE_YEAR.test(s) || CITE_LATIN.test(s) || CITE_ITALIC_TITLE.test(s)) return true;
  if (CITE_AUTHOR_PAGE.test(s) || CITE_AUTHOR_ONLY.test(s)) return true;
  return false;
}

function gapAllowed(gap) {
  if (!gap) return true;
  if (gap.length > 120) return false;
  const m = /^\(([^()]+)\)$/.exec(gap);
  return m ? looksLikeCitation(m[1]) : false;
}

// Match an original block quote against a prepared block quote. Allows removing a trailing
// informal attribution line ("— Author, p. 44" or "(Author, p. 44)") when a Pandoc citation was added.
function matchBlockQuote(origBq, prepBq) {
  if (origBq.text === prepBq.text) return { ok: true, replaced: null };
  const addedCites = prepBq.cites.slice(origBq.cites.length);
  if (!addedCites.length) return { ok: false, replaced: null };

  // Case 1: Original had an extra trailing paragraph that was an attribution line.
  if (origBq.paras.length === prepBq.paras.length + 1) {
    const head = normQuote(origBq.paras.slice(0, -1).join(" "));
    const tail = origBq.paras[origBq.paras.length - 1].trim();
    if (head === prepBq.text && isTrailingAttribution(tail)) {
      return { ok: true, replaced: { removed: tail, added: addedCites.join("; ") } };
    }
  }
  // Case 2: Attribution was at the end of the same paragraph (single-line block quote).
  if (origBq.text.startsWith(prepBq.text)) {
    const tail = origBq.text.slice(prepBq.text.length).trim();
    if (isTrailingAttribution(tail)) {
      return { ok: true, replaced: { removed: tail, added: addedCites.join("; ") } };
    }
  }
  return { ok: false, replaced: null };
}

function isTrailingAttribution(s) {
  if (!s || s.length > 120) return false;
  const paren = /^\(([^()]+)\)$/.exec(s);
  if (paren) return looksLikeCitation(paren[1]);
  const dash = /^[-–—]{1,2}\s*(.+)$/.exec(s);
  if (!dash) return false;
  const body = dash[1].trim();
  return looksLikeCitation(body) || CITE_AUTHOR_TITLE.test(body);
}

// ---- Sequence comparison helpers ----

// Strict equality with LCS diff (for headings, links, code, spans, original comments).
function diffExact(as, bs, placed = true) {
  const key = (x) => (placed ? `${x.at} ${x.text}` : x.text);
  const a = as.map(key);
  const b = bs.map(key);
  const entry = (list, k) => ({ item: k + 1, near: list[k].at ? `P${list[k].at}` : "start", text: cut(list[k].text) });
  if (a.length === b.length && a.every((x, i) => x === b[i])) return null;
  const n = a.length;
  const m = b.length;
  if ((n + 1) * (m + 1) > 20_000_000) {
    const at = [];
    for (let k = 0; k < Math.max(n, m) && at.length < 20; k++) if (a[k] !== b[k]) at.push(k);
    return {
      removed: at.filter((k) => k < n).map((k) => entry(as, k)),
      added: at.filter((k) => k < m).map((k) => entry(bs, k)),
    };
  }
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const removed = [];
  const added = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { i++; j++; }
    else if (j < m && (i === n || lcs[i][j + 1] >= lcs[i + 1][j])) { added.push(entry(bs, j)); j++; }
    else { removed.push(entry(as, i)); i++; }
  }
  return { removed: removed.slice(0, 20), added: added.slice(0, 20) };
}

// Subsequence preservation: every item in `as` must appear in `bs` in order (and at the same
// paragraph when `placed` is true). Extra items in `bs` are allowed and counted as `added`.
function checkSubsequence(as, bs, placed = true) {
  const key = (x) => (placed ? `${x.at} ${x.text}` : x.text);
  const missing = [];
  let j = 0;
  for (let i = 0; i < as.length; i++) {
    const want = key(as[i]);
    let found = -1;
    for (let k = j; k < bs.length; k++) {
      if (key(bs[k]) === want) { found = k; break; }
    }
    if (found !== -1) j = found + 1;
    else missing.push({ item: i + 1, near: as[i].at ? `P${as[i].at}` : "start", text: cut(as[i].text) });
  }
  return {
    same: missing.length === 0,
    original: as.length,
    prepared: bs.length,
    added: Math.max(0, bs.length - (as.length - missing.length)),
    ...(missing.length ? { missing: missing.slice(0, 20) } : {}),
  };
}

// Find approximate source line numbers for Pandoc paragraphs (same approach as compare-revision.mjs).
function findLines(paragraphs, body) {
  let letters = "";
  const lineOf = [];
  body.split("\n").forEach((line, i) => {
    for (const ch of line.toLowerCase().match(/[\p{L}\p{N}]/gu) ?? []) {
      letters += ch;
      for (let k = 0; k < ch.length; k++) lineOf.push(i + 1);
    }
  });
  let from = 0;
  for (const p of paragraphs) {
    if (p.line != null) continue;
    const opening = (p.starts.toLowerCase().match(/[\p{L}\p{N}]/gu) ?? []).slice(0, 40).join("");
    if (!opening) continue;
    const first = letters.indexOf(opening, from);
    if (first === -1) continue;
    p.line = lineOf[first];
    from = first + opening.length;
  }
}

// ---- Main ----

const args = process.argv.slice(2);
const [origFile, prepFile] = args;
if (!origFile || !prepFile || args.length > 2) usage();
if (path.resolve(origFile) === path.resolve(prepFile)) {
  usage("Give the original and the prepared copy as two different files.");
}

const pandoc = findPandoc();
const parse = pandoc ? parseWithPandoc : parseWithFallback;

const orig = splitFrontMatter(read(origFile));
const prep = splitFrontMatter(read(prepFile));

const parsedA = parse(orig.body);
const parsedB = parse(prep.body);

const origFlat = flattenUnits(parsedA.units);
const origBqSet = new Set(origFlat.blockQuotes.map((b) => b.text));
const { matched: matchedDivs, missing: missingDivs } = matchExistingDivs(parsedA.units, parsedB.units);
const addedIaspBlocks = [];
const prepFlat = flattenUnits(parsedB.units, addedIaspBlocks, matchedDivs, origBqSet);

findLines(origFlat.paragraphs, orig.body);
findLines(prepFlat.paragraphs, prep.body);

// Allow a newly added trailing `## References` (or `# References`) heading.
let referencesHeadingAdded = false;
const prepHeadings = [...prepFlat.headings];
const lastPrepH = prepHeadings[prepHeadings.length - 1];
const lastOrigH = origFlat.headings[origFlat.headings.length - 1];
if (lastPrepH && /^references$/i.test(lastPrepH.text)
  && !(lastOrigH && /^references$/i.test(lastOrigH.text))) {
  prepHeadings.pop();
  referencesHeadingAdded = true;
}

// Compare prose paragraphs and inline quotations.
const sameParaCount = origFlat.paragraphs.length === prepFlat.paragraphs.length;
const proseChanged = [];
const quotesChanged = [];
const replacedCitations = [];

if (sameParaCount) {
  origFlat.paragraphs.forEach((p, i) => {
    const q = prepFlat.paragraphs[i];
    const pId = `P${i + 1}`;
    const res = matchProseWithSlots(p.stream, q.stream, q.cites);
    if (!res.ok) {
      proseChanged.push({
        paragraph: pId,
        line: p.line,
        original: cut(p.readable, 200),
        prepared: cut(q.readable, 200),
      });
    } else {
      for (const r of res.replaced) {
        replacedCitations.push({ paragraph: pId, line: p.line, ...r });
      }
    }

    // Compare inline quoted spans within the paragraph.
    if (p.quoted.length !== q.quoted.length) {
      quotesChanged.push({
        kind: "inline",
        paragraph: pId,
        line: p.line,
        original_count: p.quoted.length,
        prepared_count: q.quoted.length,
        original: p.quoted.map((x) => cut(x.raw, 120)),
        prepared: q.quoted.map((x) => cut(x.raw, 120)),
      });
    } else {
      p.quoted.forEach((oq, k) => {
        const pq = q.quoted[k];
        // Allow a trailing comma/period to move outside a closing quote when followed by a citation.
        const stripTrail = (s) => s.replace(/[.,]$/, "");
        const exact = oq.norm === pq.norm;
        const punctShift = q.cites.length > p.cites.length && stripTrail(oq.norm) === stripTrail(pq.norm);
        if (!exact && !punctShift) {
          quotesChanged.push({
            kind: "inline",
            paragraph: pId,
            line: p.line,
            original: cut(oq.raw, 160),
            prepared: cut(pq.raw, 160),
          });
        }
      });
    }
  });
}

// Compare block quotes.
const sameBqCount = origFlat.blockQuotes.length === prepFlat.blockQuotes.length;
if (sameBqCount) {
  origFlat.blockQuotes.forEach((ob, i) => {
    const pb = prepFlat.blockQuotes[i];
    const res = matchBlockQuote(ob, pb);
    if (!res.ok) {
      quotesChanged.push({
        kind: "block_quote",
        item: i + 1,
        near: ob.at ? `P${ob.at}` : "start",
        original: cut(ob.text, 200),
        prepared: cut(pb.text, 200),
      });
    } else if (res.replaced) {
      replacedCitations.push({ block_quote: i + 1, near: ob.at ? `P${ob.at}` : "start", ...res.replaced });
    }
  });
} else {
  quotesChanged.push({
    kind: "block_quote_count",
    original: origFlat.blockQuotes.length,
    prepared: prepFlat.blockQuotes.length,
  });
}

// Compare preserved structural elements.
const headingsDiff = diffExact(
  origFlat.headings.map((h) => ({ text: h.full, at: h.at })),
  prepHeadings.map((h) => ({ text: h.full, at: h.at })),
  sameParaCount,
);
const linksDiff = diffExact(origFlat.links, prepFlat.links, sameParaCount);
const codeDiff = diffExact(origFlat.code, prepFlat.code, sameParaCount);
const spansDiff = diffExact(origFlat.spans, prepFlat.spans, sameParaCount);
const commentsDiff = diffExact(origFlat.comments, prepFlat.comments, sameParaCount);

const footnotesCheck = checkSubsequence(origFlat.footnotes, prepFlat.footnotes, sameParaCount);
const existingCitationsCheck = checkSubsequence(origFlat.citations, prepFlat.citations, sameParaCount);
const quoteMarkersCheck = checkSubsequence(origFlat.quoteMarkers, prepFlat.quoteMarkers, sameParaCount);

// .draft blocks from original must survive verbatim.
const remDrafts = [...parsedB.draftBlocks];
const missingDrafts = [];
for (const d of parsedA.draftBlocks) {
  const idx = remDrafts.findIndex((x) => x.key === d.key);
  if (idx === -1) missingDrafts.push(cut(d.text));
  else remDrafts.splice(idx, 1);
}
const draftNotes = {
  same: missingDrafts.length === 0,
  original: parsedA.draftBlocks.length,
  added: remDrafts.length,
  ...(missingDrafts.length ? { missing: missingDrafts } : {}),
};

const frontMatter = compareFrontMatter(orig.fm, prep.fm, parsedA.meta, parsedB.meta);

const prose = {
  same: sameParaCount && proseChanged.length === 0 && missingDivs.length === 0,
  paragraphs: { original: origFlat.paragraphs.length, prepared: prepFlat.paragraphs.length, same_count: sameParaCount },
  changed: proseChanged.slice(0, 20),
  ...(missingDivs.length ? { missing_blocks: missingDivs } : {}),
};

const quotes = {
  same: sameBqCount && quotesChanged.length === 0,
  block_quotes: { original: origFlat.blockQuotes.length, prepared: prepFlat.blockQuotes.length },
  inline_quotes: {
    original: origFlat.paragraphs.reduce((n, p) => n + p.quoted.length, 0),
    prepared: prepFlat.paragraphs.reduce((n, p) => n + p.quoted.length, 0),
  },
  changed: quotesChanged.slice(0, 20),
};

const articleWrapperCheck = parsedA.articleWrapper == null
  ? { same: true, original: null, prepared: parsedB.articleWrapper }
  : {
      same: parsedB.articleWrapper === parsedA.articleWrapper,
      original: parsedA.articleWrapper,
      prepared: parsedB.articleWrapper,
    };

const preserved = {
  article_wrapper: articleWrapperCheck,
  headings: { same: !headingsDiff, original: origFlat.headings.length, prepared: prepHeadings.length, ...(headingsDiff ?? {}) },
  links: { same: !linksDiff, original: origFlat.links.length, prepared: prepFlat.links.length, ...(linksDiff ?? {}) },
  code: { same: !codeDiff, original: origFlat.code.length, prepared: prepFlat.code.length, ...(codeDiff ?? {}) },
  spans: { same: !spansDiff, original: origFlat.spans.length, prepared: prepFlat.spans.length, ...(spansDiff ?? {}) },
  footnotes: footnotesCheck,
  existing_citations: existingCitationsCheck,
  existing_quote_markers: quoteMarkersCheck,
  comments: { same: !commentsDiff, original: origFlat.comments.length, prepared: prepFlat.comments.length, ...(commentsDiff ?? {}) },
  draft_notes: draftNotes,
};

const addedWiring = {
  article_wrapper: parsedA.articleWrapper == null && parsedB.articleWrapper != null,
  references_heading: referencesHeadingAdded,
  quote_markers: quoteMarkersCheck.added,
  citations: existingCitationsCheck.added,
  footnotes: footnotesCheck.added,
  iasp_blocks: addedIaspBlocks,
};

const ok = prose.same
  && quotes.same
  && frontMatter.ok
  && Object.values(preserved).every((p) => p.same);

const report = {
  original: origFile,
  prepared: prepFile,
  ...(pandoc ? { parser: "pandoc", pandoc_version: pandoc }
    : { parser: "fallback", parser_note: "Pandoc was not used, so the drafts were read by a simpler scanner. This check is less strict." }),
  ok,
  prose,
  quotes,
  front_matter: frontMatter,
  preserved,
  replaced_citations: replacedCitations,
  added_wiring: addedWiring,
};

console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
