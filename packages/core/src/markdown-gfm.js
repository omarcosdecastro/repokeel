/**
 * @fileoverview GitHub-Flavored Markdown structure checks: heading slugs as GitHub builds them,
 * code fences without a language, alerts GitHub will not render, broken in-page anchors and
 * README front matter.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

export const ALERT_TYPES = new Set(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']);
// GitHub docs: "limit them to one or two per article" and "avoid placing alerts consecutively".
export const MAX_ALERTS = 2;

const FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
// CommonMark HTML block type 6 openers that GitHub READMEs use; the block ends at the next blank line.
const HTML_BLOCK_OPEN = /^ {0,3}<\/?(div|p|center|table|tr|td|th|section|details|summary|h[1-6]|ul|ol|li|nav|header|footer|picture)(\s|\/?>|$)/i;
const MD_SYNTAX = /\*\*[^*\s][^*]*\*\*|!?\[[^\[\]]+\]\([^)\s]+\)/;

export function isEscaped(text, index) {
  let cursor = index - 1;
  while (text[cursor] === '\\') cursor--;
  return (index - cursor) % 2 === 0;
}

/** Blanks single-line code spans without changing column positions. */
export function maskInlineCode(line) {
  const ticks = [...line.matchAll(/`+/g)];
  if (!ticks.length) return line;
  const nextByWidth = new Map();
  const closesAt = new Map();
  for (const tick of ticks.reverse()) {
    const width = tick[0].length;
    closesAt.set(tick.index, nextByWidth.get(width));
    nextByWidth.set(width, tick.index);
  }
  let cursor = 0;
  const pieces = [];
  for (const tick of ticks.reverse()) {
    if (tick.index < cursor || isEscaped(line, tick.index)) continue;
    const close = closesAt.get(tick.index);
    if (close === undefined) continue;
    const end = close + tick[0].length;
    pieces.push(line.slice(cursor, tick.index), ' '.repeat(end - tick.index));
    cursor = end;
  }
  return cursor ? pieces.join('') + line.slice(cursor) : line;
}

export function rawHtmlLines(lines) {
  let inHtml = false;
  return lines.map((line) => {
    if (!line.trim()) inHtml = false;
    else if (HTML_BLOCK_OPEN.test(line)) inHtml = true;
    return inHtml;
  });
}

function stripQuotes(line) {
  let depth = 0;
  let prefix;
  while ((prefix = /^ {0,3}>[ \t]?/.exec(line))) {
    depth++;
    line = line.slice(prefix[0].length);
  }
  return { line, depth };
}

/**
 * Splits markdown into lines and marks which lines sit inside a fenced code block.
 * @param {string} md
 * @param {(line: string) => void} [onTopLevelLine] Receives original lines outside fences, quotes and HTML blocks.
 * @returns {{lines: string[], visibleLines: string[], inCode: boolean[], fences: Array<{line: number, info: string, endLine?: number}>}}
 */
export function scanFences(md, onTopLevelLine, containerLine = stripQuotes) {
  const lines = String(md || '').split(/\r\n?|\n/);
  const visibleLines = [];
  const inCode = new Array(lines.length).fill(false);
  const fences = [];
  let open = null;
  let inComment = false;
  let inHtml = false;
  const containers = {};
  lines.forEach((line, i) => {
    const quoted = containerLine(line, containers, Boolean(open));
    const m = FENCE.exec(quoted.line);
    visibleLines.push('');
    if (open && (quoted.depth < open.depth || (quoted.line.trim() && quoted.indent < open.indent))) open = null;
    if (open) {
      inCode[i] = true;
      if (m && quoted.depth === open.depth && m[2][0] === open.char && m[2].length >= open.len && !m[3].trim()) {
        open.fence.endLine = i + 1;
        open = null;
      }
      return;
    }
    if (!inComment && !inHtml && m && !(m[2][0] === '`' && m[3].includes('`'))) {
      const fence = { line: i + 1, info: m[3].trim() };
      open = { char: m[2][0], len: m[2].length, depth: quoted.depth, indent: quoted.indent, fence };
      inCode[i] = true;
      fences.push(fence);
      return;
    }

    if (!inComment && !inHtml && !quoted.depth) onTopLevelLine?.(line);

    // HTML comments can include entire examples, including fence delimiters.
    let cursor = 0;
    const segments = [];
    const markers = line.includes('<!--') && !inComment ? maskInlineCode(line) : line;
    for (const marker of markers.matchAll(/<!--|-->/g)) {
      if (!inComment && marker[0] === '<!--' && !isEscaped(line, marker.index)) {
        segments.push(line.slice(cursor, marker.index));
        inComment = true;
      } else if (inComment && marker[0] === '-->') {
        cursor = marker.index + marker[0].length;
        inComment = false;
      }
    }
    if (!inComment) segments.push(line.slice(cursor));
    visibleLines[i] = segments.join(' ');
    if (!visibleLines[i].trim()) inHtml = false;
    else if (HTML_BLOCK_OPEN.test(visibleLines[i])) inHtml = true;
  });
  return { lines, visibleLines, inCode, fences };
}

/**
 * Turns heading text into the anchor GitHub generates (github-slugger rules): rendered text,
 * lower case, Unicode letters, digits, marks, underscores and hyphens kept, each space a hyphen.
 * @param {string} text
 * @returns {string}
 */
export function githubSlug(text) {
  const rendered = String(text)
    .replace(/!\[([^\[\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\[\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*~]/g, '')
    .replace(/(^|\s)_+|_+(?=\s|$)/g, '$1')
    .trim();
  return rendered.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
}

/**
 * Every anchor a GitHub page will have: ATX headings outside code (repeats get -1, -2) plus
 * explicit <a name|id> anchors.
 * @param {string} md
 * @returns {Set<string>}
 */
export function headingSlugs(md) {
  const { visibleLines } = scanFences(md);
  const slugs = new Set();
  const seen = new Map();
  visibleLines.forEach((line) => {
    const h = /^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (!h) return;
    const base = githubSlug(h[1]);
    if (!base) return;
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    slugs.add(n ? `${base}-${n}` : base);
  });
  for (const m of visibleLines.join('\n').matchAll(/<a\s+(?:name|id)=["']([^"']+)["']/gi)) slugs.add(m[1].toLowerCase());
  return slugs;
}

function finding(id, severity, title, message, fixHint, evidencePath) {
  return { id, layer: 'content', severity, title, message, fixHint, evidencePath, autoFixable: false };
}

/**
 * @param {string} md
 * @param {{file?: string, readme?: boolean}} [opts]
 * @returns {object[]} findings
 */
export function lintGfm(md, opts = {}) {
  const file = opts.file || 'README.md';
  const readme = opts.readme ?? /(^|\/)readme[^/]*\.md$/i.test(file);
  const raw = String(md || '');
  const { visibleLines: lines, fences } = scanFences(raw);
  const findings = [];

  // 1. Code fences without a language lose highlighting and tell readers nothing about the shell.
  const bare = fences.filter((f) => !f.info);
  if (bare.length) {
    findings.push(finding('MD_CODE_NO_LANG', 'info', 'Code block without a language',
      `${bare.length} code block(s) have no language tag (first at line ${bare[0].line}).`,
      'Name the language after the opening fence: ```bash, ```json, ```yaml, or ```text for plain output.', file));
  }

  // 2. Alerts: GitHub renders them only as top-level blockquotes, one or two per page, not back to back.
  const alerts = [];
  lines.forEach((line, i) => {
    const m = /^(\s*)((?:>\s*)+)\[!([A-Za-z]+)\]/.exec(line);
    if (m) alerts.push({ line: i + 1, nested: m[1].length > 0 || (m[2].match(/>/g) || []).length > 1, type: m[3] });
  });
  const valid = alerts.filter((a) => ALERT_TYPES.has(a.type));
  const nested = valid.filter((a) => a.nested);
  if (nested.length) {
    findings.push(finding('MD_ALERT_NESTED', 'warning', 'Alert GitHub will not render',
      `The alert at line ${nested[0].line} sits inside a list or another quote; GitHub shows it as plain text.`,
      'Move the alert to the top level: the line must start with "> [!TYPE]".', file));
  }
  if (valid.length > MAX_ALERTS) {
    findings.push(finding('MD_ALERT_OVERUSE', 'info', 'Too many alerts',
      `${valid.length} alerts on one page. When everything is highlighted, nothing is.`,
      `Keep ${MAX_ALERTS} or fewer alerts for facts that block success; turn the rest into plain sentences.`, file));
  }
  for (let k = 1; k < valid.length; k++) {
    const between = lines.slice(valid[k - 1].line, valid[k].line - 1);
    const end = between.findIndex((l) => !/^\s*>/.test(l));
    const gap = end === -1 ? [] : between.slice(end);
    if (gap.every((l) => !l.trim())) {
      findings.push(finding('MD_ALERT_CONSECUTIVE', 'info', 'Alerts back to back',
        `Alerts at lines ${valid[k - 1].line} and ${valid[k].line} have no text between them.`,
        'Merge them into one alert or put the explanation between them.', file));
      break;
    }
  }

  // 3. In-page links to anchors that do not exist.
  const slugs = headingSlugs(raw);
  const broken = [];
  lines.forEach((line, i) => {
    for (const m of line.replace(/`[^`]*`/g, '').matchAll(/\]\(#([^)\s]+)\)|href=["']#([^"']+)["']/g)) {
      let anchor = m[1] || m[2];
      try { anchor = decodeURIComponent(anchor); } catch { /* keep raw */ }
      if (!slugs.has(anchor.toLowerCase())) broken.push(`#${anchor} (line ${i + 1})`);
    }
  });
  if (broken.length) {
    findings.push(finding('MD_ANCHOR_BROKEN', 'warning', 'Table of contents link to a missing heading',
      `${broken.length} in-page link(s) point nowhere: ${broken.slice(0, 3).join(', ')}.`,
      'Copy the anchor from the heading\'s link icon on GitHub, or rename the link to match the heading.', file));
  }

  // 4. Markdown inside an HTML block: CommonMark keeps the block raw until a blank line, so
  // `<div align="center">` followed directly by `**bold**` or `[link](x)` shows the asterisks and brackets.
  const literal = [];
  const html = rawHtmlLines(lines);
  lines.forEach((line, i) => {
    if (html[i] && MD_SYNTAX.test(line.replace(/<[^>]*>/g, ''))) literal.push(i + 1);
  });
  if (literal.length) {
    findings.push(finding('MD_HTML_BLOCK_MARKDOWN', 'warning', 'Markdown GitHub will show as plain text',
      `Line ${literal[0]}${literal.length > 1 ? ` (and ${literal.length - 1} more)` : ''} has Markdown inside an HTML block, so GitHub prints the ** and [](...) characters.`,
      'Write the inner part in HTML (<b>, <a href="...">), or leave a blank line after the opening tag and before the closing one.', file));
  }

  // 5. Front matter in a README: GitHub shows it as a metadata table above the title.
  if (readme && /^\uFEFF?---\r?\n[\s\S]*?\r?\n---\s*(\r?\n|$)/.test(raw)) {
    findings.push(finding('MD_README_FRONTMATTER', 'warning', 'Front matter at the top of the README',
      'The README starts with a YAML block. GitHub renders it as a table, so the first thing a visitor sees is metadata.',
      'Move the metadata to package.json, CITATION.cff or a docs page; start the README with the title and one sentence.', file));
  }
  return findings;
}
