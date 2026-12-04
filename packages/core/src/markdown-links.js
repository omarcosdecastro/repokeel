/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * Offsets for inline Markdown links, images and reference images. Pair delimiters once
 * so an unfinished label or destination never causes repeated scans of the remaining text.
 */
import { markdownContainerLine } from '@repokeel/governance';
import { maskInlineCode, rawHtmlLines, scanFences } from './markdown-gfm.js';

export function markdownLinks(text) {
  const labels = [];
  const brackets = [];
  const parens = [];
  const targets = new Map();
  const ends = new Map();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '[') {
      const label = { start: i, image: text[i - 1] === '!' };
      labels.push(label);
      brackets.push(label);
    } else if (ch === ']' && brackets.length) {
      const label = brackets.pop();
      label.close = i;
      ends.set(label.start, i);
    } else if (ch === '(') {
      parens.push({ start: i });
      if (text[i - 1] === ']') {
        let open = i + 1;
        while (open < text.length && /\s/.test(text[open])) open++;
        if (text[open] === '<') {
          let end = open + 1;
          while (end < text.length && !/[<>\r\n]/.test(text[end])) end += text[end] === '\\' ? 2 : 1;
          if (text[end] === '>') i = end;
        }
      }
    } else if (ch === ')' && parens.length) {
      const target = parens.pop();
      target.end = i;
      targets.set(target.start, target);
    } else if ((ch === '"' || ch === "'") && /\s/.test(text[i - 1]) &&
               parens.length && text[parens.at(-1).start - 1] === ']') {
      // A quoted title can itself contain parentheses. Only skip a complete title.
      let end = i + 1;
      while (end < text.length && text[end] !== ch) end += text[end] === '\\' ? 2 : 1;
      if (end >= text.length) continue;
      let after = end + 1;
      while (after < text.length && /\s/.test(text[after])) after++;
      if (text[after] === ')') {
        let start = i;
        while (start > parens.at(-1).start + 1 && /\s/.test(text[start - 1])) start--;
        parens.at(-1).title = start;
        i = after - 1;
      }
    }
  }
  const links = [];
  for (const label of labels) {
    if (label.close === undefined) continue;
    const start = label.close + 1;
    const target = targets.get(start);
    if (target) links.push({ ...label, target, end: target.end + 1 });
    else if (label.image && ends.has(start)) links.push({ ...label, end: ends.get(start) + 1 });
  }
  return links;
}

export function destination(text, target) {
  const raw = text.slice(target.start + 1, target.title ?? target.end).trim();
  return raw.startsWith('<') && raw.endsWith('>') ? raw.slice(1, -1) : raw;
}

/** Yields explicit inline link destinations and their source lines outside code examples. */
export function* inlineMarkdownLinks(markdown) {
  const { visibleLines } = scanFences(markdown, undefined, markdownContainerLine);
  const html = rawHtmlLines(visibleLines);
  const containers = {};
  const lines = visibleLines.map((visible, i) => {
    const { line } = markdownContainerLine(visible, containers);
    return html[i] || /^(?: {4}|\t)/.test(line) ? '' : line;
  });
  for (let start = 0; start < lines.length;) {
    if (!lines[start].trim()) { start++; continue; }
    let end = start + 1;
    while (end < lines.length && lines[end].trim()) end++;
    const prose = maskInlineCode(lines.slice(start, end).join('\n'));
    let line = start + 1;
    let eol = prose.indexOf('\n');
    for (const link of markdownLinks(prose)) {
      if (!link.target || link.image) continue;
      const raw = prose.slice(link.target.start + 1, link.target.title ?? link.target.end).trim();
      const target = destination(prose, link.target);
      const angled = raw.startsWith('<') && raw.endsWith('>');
      if (!target || /[<>\r\n]/.test(target) || (!angled && /\s/.test(target))) continue;
      while (eol >= 0 && eol < link.start) {
        line++;
        eol = prose.indexOf('\n', eol + 1);
      }
      yield { target, line };
    }
    start = end;
  }
}
