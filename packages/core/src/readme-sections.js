/**
 * Heading titles and section boundaries shared by README lint and presentation.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { githubSlug, isEscaped, maskInlineCode, rawHtmlLines, scanFences } from './markdown-gfm.js';
import { htmlTokens, visibleHtmlText } from './markdown-html-text.js';

export const QUICK_START = /^(?:quick\s*start|getting started|início rápido|démarrage rapide|inicio rápido|schnellstart|快速开始|クイックスタート|빠른 시작)$/iu;

export function readOutline(markdown) {
  const { visibleLines } = scanFences(markdown);
  const lines = guidanceLines(visibleLines.map(line => {
    const masked = maskInlineCode(line);
    // A title consisting solely of inline code still creates an ATX or Setext heading.
    if (masked !== line && /^ {0,3}(?:#{1,6}[ \t]+)?`/.test(line) && /^#*$/.test(masked.trim())) {
      return masked.trim() + ' …';
    }
    return masked;
  }));
  return { lines, headings: readSections(lines, rawHtmlLines(visibleLines)) };
}

export function readSections(lines, html) {
  const headings = [];
  lines.forEach((line, i) => {
    const atx = !html[i] && /^ {0,3}(#{1,6})\s+(\S.*?)\s*#*\s*$/.exec(line);
    const tag = /^ {0,3}<h([1-6])(?:\s[^>]*)?>(.*?)<\/h\1>\s*$/i.exec(line);
    const setext = !html[i] && i > 0 && /^ {0,3}(=+|-+)\s*$/.exec(line) &&
      lines[i - 1].trim() && !/^(?:\s*[#>|<]|\s*[-*+]\s)/.test(lines[i - 1]);
    if (atx) headings.push({ line: i, body: i + 1, level: atx[1].length, title: atx[2] });
    else if (tag) headings.push({ line: i, body: i + 1, level: Number(tag[1]), title: tag[2] });
    else if (setext) headings.push({ line: i - 1, body: i + 1, level: line.trim()[0] === '=' ? 1 : 2, title: lines[i - 1] });
  });
  const openSections = [];
  for (const heading of headings) {
    while (openSections.length && openSections.at(-1).level >= heading.level) openSections.pop().end = heading.line;
    heading.end = lines.length;
    openSections.push(heading);
  }
  return headings;
}

// Recognize an existing start, never infer that an unfamiliar title means one is missing.
export function isStartSection({ title }) {
  const name = visibleHtmlText(title).replace(/^[^\p{L}]+/u, '').split(/[(:（：|–—]/, 1)[0];
  return QUICK_START.test(name.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim());
}

export function guidanceLines(lines) {
  // Retain source offsets while dropping indented examples, front matter and HTML code.
  const clean = lines.map(line => /^(?: {4}|\t)/.test(line) ? '' : line);
  if (/^\uFEFF?---$/.test(clean[0])) {
    const end = clean.findIndex((line, i) => i && /^(?:---|\.\.\.)\s*$/.test(line));
    if (end > 0) clean.fill('', 0, end + 1);
  }
  if (!clean.some(line => /<(?:pre|code)\b/i.test(line))) return clean;
  const source = clean.join('\n');
  const parts = [];
  let open;
  let cursor = 0;
  for (const tag of htmlTokens(source)) {
    if (!open && !tag.closing && (tag.name === 'pre' || tag.name === 'code')) {
      parts.push(source.slice(cursor, tag.start));
      open = tag.name;
      cursor = tag.start;
    } else if (open && tag.closing && tag.name === open) {
      parts.push(source.slice(cursor, tag.end).replace(/[^\n]+/g, ' '));
      cursor = tag.end;
      open = null;
    }
  }
  return (parts.join('') + (open ? '' : source.slice(cursor))).split('\n');
}

export function openingLinks(lines, html, sections) {
  const opening = lines.slice(0, Math.min(40, sections[1]?.line ?? lines.length));
  const anchors = new Set();
  function add(target) {
    if (!target.startsWith('#') || target.length === 1) return;
    try { anchors.add(decodeURIComponent(target.slice(1)).toLowerCase()); } catch { /* malformed fragment */ }
  }
  const text = opening.map((line, i) => html[i] ? '' : line).join('\n');
  for (const link of text.matchAll(/(?<!!)\[[^\[\]]+\]\(\s*<?(#[^>\s)]+)>?\s*\)/g)) {
    if (!isEscaped(text, link.index)) add(link[1]);
  }
  const source = opening.join('\n');
  for (const tag of htmlTokens(source)) {
    if (tag.name !== 'a' || tag.closing) continue;
    const href = /\shref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(source.slice(tag.start, tag.end));
    if (href) add(href[1] ?? href[2] ?? href[3]);
  }
  return section => anchors.has(githubSlug(section.title));
}
