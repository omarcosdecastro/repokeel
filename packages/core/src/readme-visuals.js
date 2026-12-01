/**
 * @fileoverview Source evidence for README image, link, diagram and table checks.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { visibleHtmlText } from './markdown-html-text.js';
import fs from 'node:fs';
import path from 'node:path';
import { isEscaped } from './markdown-gfm.js';

const MARKDOWN_IMAGE = /!\[((?:\\[^\r\n]|[^\[\]\\\r\n])*)\]\(\s*(?:<([^<>\r\n]+)>|((?:\\[^\r\n]|[^\s()<>\\]|\([^()\r\n]*\))+))\s*(?:"[^"\r\n]*"|'[^'\r\n]*'|\([^()\r\n]*\))?\s*\)/g;
const REFERENCE_IMAGE = /!\[([^\[\]\r\n]*)\](?:\[([^\[\]\r\n]*)\])?(?![\[(])/g;
const REFERENCE = /^ {0,3}\[([^\[\]\r\n]+)\]:[ \t]*(?:<([^<>\r\n]+)>|([^\s<>]+))/;
const HTML_TAG = /<\/?(?:a|img)\b(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
const ATTRIBUTE = /[^\s=/<>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g;
const BADGE = /shields\.io|(?:^|[\/_-])badges?(?:[\/_?.-]|$)|\/actions\/workflows\/[^?#]*\.svg|codecov/i;
const GENERIC_ALT = /^(?:image|img|screenshot|hero|logo|picture|icon|badge|imagem|ícone|selo)$/i;

function htmlAttributes(tag) {
  const attributes = new Map();
  const raw = tag.slice(tag.search(/\s|>/), -1);
  for (const [entry] of raw.matchAll(ATTRIBUTE)) {
    const [name, ...parts] = entry.split('=');
    const key = name.trim().toLowerCase();
    if (!attributes.has(key)) attributes.set(key, parts.join('=').trim().replace(/^["']|["']$/g, ''));
  }
  return attributes;
}

function referenceKey(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function hasLabel(text) {
  const label = String(text ?? '').replace(/&(?:nbsp|ensp|emsp|thinsp|zwnj|zwj|ZeroWidthSpace);|&#(?:0*32|0*160|x0*20|x0*a0);/gi, '').replace(/[\p{White_Space}\p{Cf}]/gu, ' ').trim();
  return Boolean(label && !GENERIC_ALT.test(label));
}

/** Common Markdown images and HTML images, including photos, icons and badges in links. */
export function scanImages(lines, rawHtml) {
  const images = [];
  const imageLinks = [];
  const references = new Map();
  lines.forEach((line, index) => {
    if (rawHtml[index]) return;
    const ref = REFERENCE.exec(line);
    if (!ref) return;
    const key = referenceKey(ref[1]);
    if (!references.has(key)) references.set(key, ref[2] ?? ref[3]);
  });

  lines.forEach((line, index) => {
    if (rawHtml[index]) return;
    function add(image, src) {
      if (!src || isEscaped(line, image.index)) return;
      const alt = image[1].trim().replace(/\\([\[\]\\])/g, '$1');
      const item = { alt, src, line: index + 1, badge: BADGE.test(src) };
      images.push(item);

      let start = image.index - 1;
      while (line[start] === ' ' || line[start] === '\t') start--;
      if (line[start] !== '[' || isEscaped(line, start)) return;
      const after = line.slice(image.index + image[0].length).trimStart();
      const ref = /^\]\[([^\[\]]+)\]/.exec(after);
      if (/^\]\([^)]*\)/.test(after) || (ref && references.has(referenceKey(ref[1])))) {
        item.onlyLinkLabel = true;
        imageLinks.push({ line: item.line, labelled: hasLabel(alt) });
      }
    }
    for (const image of line.matchAll(MARKDOWN_IMAGE)) add(image, image[2] ?? image[3]);
    for (const image of line.matchAll(REFERENCE_IMAGE)) add(image, references.get(referenceKey(image[2] || image[1])));
  });

  // Join lines so an HTML image or link can wrap. Newlines keep evidence positions stable.
  const text = lines.join('\n');
  let cursor = 0;
  let line = 1;
  let anchor = null;
  for (const match of text.matchAll(HTML_TAG)) {
    const tag = match[0];
    const index = match.index;
    while (cursor < index) {
      if (text[cursor] === '\n') line++;
      cursor++;
    }
    if (/^<a\b/i.test(tag)) {
      const attributes = htmlAttributes(tag);
      anchor = attributes.has('href') ? { images: [], line, start: index + tag.length, label: attributes.get('aria-label') } : null;
    } else if (/^<img\b/i.test(tag)) {
      const attributes = htmlAttributes(tag);
      const src = attributes.get('src') || '';
      const alt = attributes.get('alt') ?? null;
      const decorative = attributes.get('aria-hidden')?.toLowerCase() === 'true' || attributes.get('role')?.toLowerCase() === 'presentation';
      const item = { alt, src, line, badge: BADGE.test(src), decorative };
      images.push(item);
      if (anchor) anchor.images.push({ item, start: index, end: index + tag.length });
    } else if (anchor) {
      if (anchor.images.length) {
        const parts = [];
        for (const image of anchor.images) {
          parts.push(text.slice(anchor.start, image.start));
          anchor.start = image.end;
        }
        parts.push(text.slice(anchor.start, index));
        const visibleLabel = visibleHtmlText(parts.join('')).trim();
        if (!hasLabel(visibleLabel) && !hasLabel(anchor.label)) {
          for (const { item } of anchor.images) item.onlyLinkLabel = true;
          imageLinks.push({ line: anchor.line, labelled: anchor.images.some(({ item }) => !item.decorative && hasLabel(item.alt)) });
        }
      }
      anchor = null;
    }
  }
  return { images: images.sort((a, b) => a.line - b.line), imageLinks: imageLinks.sort((a, b) => a.line - b.line) };
}

function tableCells(line) {
  const row = line.trim();
  const cells = [];
  let start = 0;
  let trailingPipe = false;
  for (const pipe of row.matchAll(/\|/g)) {
    if (isEscaped(row, pipe.index)) continue;
    if (pipe.index > 0) cells.push(row.slice(start, pipe.index).trim());
    start = pipe.index + 1;
    trailingPipe = start === row.length;
  }
  if (!start) return [];
  if (!trailingPipe) cells.push(row.slice(start).trim());
  return cells;
}

/** Find top-level GFM table headers whose delimiter rows match their columns. */
export function scanTables(lines, rawHtml) {
  const tables = [];
  for (let i = 1; i < lines.length; i++) {
    if (rawHtml[i] || rawHtml[i - 1] || !/^ {0,3}[|:-][\t |:-]*$/.test(lines[i])) continue;
    const header = lines[i - 1];
    if (/^(?: {4}|\t| {0,3}(?:[#>]|[-+*] |\d+[.)] |<))/.test(header)) continue;
    const delimiter = tableCells(lines[i]);
    if (!delimiter.length || !delimiter.every((cell) => /^:?-+:?$/.test(cell))) continue;
    if (tableCells(header).length === delimiter.length) tables.push({ line: i, columns: delimiter.length });
  }
  return tables;
}

function insideDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return Boolean(relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

/** Inspect only local regular files whose lexical and canonical paths stay inside the target. */
export function localImageSize(rootDir, file, src) {
  if (!src || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(src)) return null;
  try {
    const root = path.resolve(rootDir);
    const local = decodeURIComponent(src.split(/[?#]/, 1)[0]);
    if (!local || /[\\\0]/.test(local) || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(local)) return null;
    const candidate = local.startsWith('/')
      ? path.resolve(root, '.' + local)
      : path.resolve(root, path.dirname(file), local);
    if (!insideDirectory(root, candidate)) return null;
    const realRoot = fs.realpathSync(root);
    const resolved = fs.realpathSync(candidate);
    if (!insideDirectory(realRoot, resolved)) return null;
    const stats = fs.statSync(resolved);
    return stats.isFile() ? { size: stats.size, file: path.relative(root, candidate) } : null;
  } catch {
    return null;
  }
}
