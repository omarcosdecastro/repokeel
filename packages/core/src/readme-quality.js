/**
 * @fileoverview README quality: accessibility, plain language and visual rhythm.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Deterministic checks a reader feels in the first screen: images a screen reader cannot read,
 * vague link text, walls of text, long sentences, badge walls, tables too wide for a phone,
 * GitHub alert blocks with a type GitHub does not render, skipped heading levels, and a long
 * README with nothing to look at. Readability numbers are reported as measurements; only the
 * English Flesch score uses an English formula, and other languages get sentence length only.
 */

import fs from 'node:fs';
import path from 'node:path';
import { lintGfm } from './markdown-gfm.js';

const ALERT_TYPES = new Set(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']);
const VAGUE_LINK = /^(?:here|click here|this|link|this link|read more|more|aqui|clique aqui|este link|leia mais|saiba mais)$/i;
const LIMITS = { paragraphWords: 120, avgSentenceWords: 25, badges: 8, tableColumns: 6, longReadmeWords: 400, imageBytes: 2 * 1024 * 1024 };

/** Removes fenced code, inline code and HTML comments so prose checks see prose only. */
export function stripCode(md) {
  return String(md || '')
    .replace(/^(```|~~~)[\s\S]*?^\1\s*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/`[^`\n]*`/g, '');
}

function countSyllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** Paragraphs of running prose: no headings, tables, lists, quotes, HTML or badge-only lines. */
export function proseParagraphs(md) {
  return stripCode(md).split(/\n\s*\n/).map((block) => block.trim()).filter((block) => {
    if (!block) return false;
    const first = block.split('\n')[0];
    if (/^(#|\||[-*+] |\d+\. |>|<|!\[|\[!\[)/.test(first)) return false;
    return /[a-zA-ZÀ-ÿ]{3,}/.test(block);
  }).map((block) => block.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_~]/g, '').replace(/\s+/g, ' '));
}

/**
 * Readability of the README prose.
 * @param {string} md
 * @param {string} [lang='en']
 */
export function readability(md, lang = 'en') {
  const paras = proseParagraphs(md);
  const text = paras.join(' ');
  const words = text.match(/[\p{L}\p{N}'’-]+/gu) || [];
  // No words means no sentences; otherwise at least one, even without final punctuation.
  const sentences = words.length ? Math.max(1, (text.match(/[.!?…]+(?=\s|$)/g) || []).length) : 0;
  const avgSentenceWords = words.length ? +(words.length / sentences).toFixed(1) : 0;
  const longest = Math.max(0, ...paras.map((p) => (p.match(/[\p{L}\p{N}'’-]+/gu) || []).length));
  const out = { words: words.length, sentences, avgSentenceWords, longestParagraphWords: longest, fleschReadingEase: null };
  if (lang === 'en' && words.length >= 30) {
    const syll = words.reduce((n, w) => n + countSyllables(w), 0);
    out.fleschReadingEase = +(206.835 - 1.015 * (words.length / sentences) - 84.6 * (syll / words.length)).toFixed(1);
  }
  return out;
}

/**
 * True when the first 40 lines hold a block of at least six words that is not a heading, a bare
 * URL, an image or a navigation row. Centered HTML paragraphs count: many READMEs put the
 * description in <p align="center">.
 */
export function firstScreenHasSentence(lines) {
  const screen = lines.slice(0, 40).join('\n')
    .replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<\/?(?:p|div|br|strong|b|em|i|span|a|center|sub|sup|picture|source)\b[^>]*>/gi, ' ');
  return screen.split(/\n\s*\n/).some((block) => {
    const text = block.replace(/^#{1,6}\s.*$/gm, '').replace(/^\s*>\s?/gm, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
    if (!text || /^https?:\/\/\S+$/.test(text)) return false;
    if ((text.match(/·|\|/g) || []).length >= 2) return false;
    return (text.match(/\p{L}{2,}/gu) || []).length >= 5; // "Fast JSON parser for Node." counts
  });
}

function finding(id, severity, title, message, fixHint, evidencePath = 'README.md') {
  return { id, layer: 'content', severity, title, message, fixHint, evidencePath, autoFixable: false };
}

/**
 * @param {string} md README markdown
 * @param {{rootDir?: string, lang?: string, file?: string}} [opts]
 * @returns {{findings: object[], metrics: object}}
 */
export function lintReadme(md, opts = {}) {
  const file = opts.file || 'README.md';
  const findings = [];
  const raw = String(md || '');
  const prose = stripCode(raw);
  const lines = prose.split('\n');

  // 1. Images a screen reader cannot read.
  const mdImages = [...prose.matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)].map((m) => ({ alt: m[1].trim(), src: m[2] }));
  const htmlImages = [...prose.matchAll(/<img\b[^>]*>/gi)].map((m) => {
    const tag = m[0];
    const alt = /\balt\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag);
    const src = /\bsrc\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag);
    const decorative = /role\s*=\s*["']presentation["']|aria-hidden\s*=\s*["']true["']/i.test(tag);
    return { alt: alt ? (alt[2] ?? alt[3] ?? '').trim() : null, src: src ? (src[2] ?? src[3]) : '', decorative };
  });
  const images = [...mdImages, ...htmlImages];
  const badgeLike = (src) => /shields\.io|badge|\/actions\/workflows\/.*\.svg|codecov|img\.shields/i.test(src);
  const noAlt = images.filter((i) => !i.decorative && !badgeLike(i.src) && (!i.alt || /^(image|img|screenshot|hero|logo|picture|imagem)$/i.test(i.alt)));
  if (noAlt.length) {
    findings.push(finding('README_IMAGE_NO_ALT', 'warning', 'Images without useful alt text',
      `${noAlt.length} image(s) have empty or generic alt text: ${noAlt.slice(0, 3).map((i) => i.src).join(', ')}.`,
      'Describe what the image shows in one short phrase. Mark purely decorative images with alt="" role="presentation".', file));
  }

  // 2. Link text that means nothing out of context.
  const vague = [...prose.matchAll(/(?<!!)\[([^\]]+)\]\([^)]+\)/g)].map((m) => m[1].trim()).filter((t) => VAGUE_LINK.test(t));
  if (vague.length) {
    findings.push(finding('README_VAGUE_LINK_TEXT', 'info', 'Vague link text',
      `${vague.length} link(s) say only "${vague[0]}". Screen-reader users often list links out of context.`,
      'Name the destination in the link text: "the install guide", not "here".', file));
  }

  // 3. Skipped heading levels break the outline GitHub shows in its table of contents.
  let prev = 0;
  for (const line of lines) {
    const h = /^(#{1,6})\s+\S/.exec(line);
    if (!h) continue;
    const level = h[1].length;
    if (prev && level > prev + 1) {
      findings.push(finding('README_HEADING_SKIP', 'info', 'Heading level skipped',
        `"${line.trim().slice(0, 60)}" jumps from h${prev} to h${level}.`, 'Go down one level at a time so the outline stays a tree.', file));
      break;
    }
    prev = level;
  }

  // 4. Alert blocks with a type GitHub does not render.
  const alerts = [...prose.matchAll(/^>\s*\[!([A-Za-z]+)\]/gm)].map((m) => m[1]);
  const badAlerts = alerts.filter((t) => !ALERT_TYPES.has(t.toUpperCase()) || t !== t.toUpperCase());
  if (badAlerts.length) {
    findings.push(finding('README_ALERT_UNKNOWN', 'warning', 'Alert block GitHub will not render',
      `[!${badAlerts[0]}] is not a GitHub alert; it shows as plain quoted text.`,
      'Use one of [!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION], in capitals.', file));
  }

  // 5. Badge wall before the first sentence.
  const head = lines.slice(0, 30).join('\n');
  const badges = (head.match(/!\[[^\]]*\]\([^)]*(?:shields\.io|badge|\.svg\?)[^)]*\)|<img[^>]+(?:shields\.io|badge)[^>]*>/gi) || []).length;
  if (badges > LIMITS.badges) {
    findings.push(finding('README_BADGE_WALL', 'info', 'Badge wall in the first screen',
      `${badges} badges in the first 30 lines push the one-line description below the fold.`,
      `Keep the ${LIMITS.badges} that answer "is it alive, safe, installable?"; move the rest to docs/.`, file));
  }

  // 6. Tables too wide for a phone screen.
  const wide = lines.filter((l) => /^\s*\|.*\|\s*$/.test(l) && !/^\s*\|[\s:|-]+\|\s*$/.test(l)).find((l) => l.split('|').length - 2 > LIMITS.tableColumns);
  if (wide) {
    findings.push(finding('README_TABLE_TOO_WIDE', 'info', 'Table too wide for mobile',
      `A table has ${wide.split('|').length - 2} columns; GitHub's mobile view scrolls it sideways.`,
      `Keep tables at ${LIMITS.tableColumns} columns or fewer, or split them.`, file));
  }

  // 7. Plain language.
  const metrics = readability(raw, opts.lang || 'en');
  if (metrics.longestParagraphWords > LIMITS.paragraphWords) {
    findings.push(finding('README_WALL_OF_TEXT', 'info', 'Wall of text',
      `A paragraph runs ${metrics.longestParagraphWords} words. Readers scan; long blocks get skipped.`,
      'Split it, turn steps into a numbered list, or move detail to docs/.', file));
  }
  if (metrics.sentences >= 3 && metrics.avgSentenceWords > LIMITS.avgSentenceWords) {
    findings.push(finding('README_LONG_SENTENCES', 'info', 'Long sentences',
      `Sentences average ${metrics.avgSentenceWords} words (aim for 20 or fewer).`,
      'One idea per sentence; cut clauses that start with "which" or "that".', file));
  }

  // 8. A long README with nothing to look at.
  const visuals = images.filter((i) => !badgeLike(i.src)).length + (raw.match(/```mermaid/g) || []).length
    + lines.filter((l) => /^\s*\|.*\|\s*$/.test(l)).length / 3;
  if (metrics.words > LIMITS.longReadmeWords && visuals < 1) {
    findings.push(finding('README_NO_VISUAL', 'info', 'No visual anchor',
      `${metrics.words} words of prose and no screenshot, diagram or table.`,
      'Add one picture of the result (screenshot, GIF of the main flow, or a ```mermaid diagram GitHub renders natively).', file));
  }

  // 9. Heavy local images slow the first screen.
  if (opts.rootDir) {
    const root = path.resolve(opts.rootDir);
    for (const img of images) {
      if (!img.src || /^[a-z]+:/i.test(img.src) || img.src.startsWith('#')) continue;
      const abs = path.resolve(root, img.src.split(/[?#]/)[0]);
      if (!abs.startsWith(root + path.sep)) continue;
      let size = 0;
      try { size = fs.statSync(abs).size; } catch { continue; }
      if (size > LIMITS.imageBytes) {
        findings.push(finding('README_HEAVY_IMAGE', 'warning', 'Heavy image',
          `${img.src} is ${(size / 1048576).toFixed(1)} MB; it delays the first screen on mobile data.`,
          'Compress it, cut the GIF to the key 5-10 seconds, or link a video instead.', img.src));
      }
    }
  }

  // 10. The first screen must say what this is in plain words.
  if (!firstScreenHasSentence(lines)) {
    findings.push(finding('README_NO_FIRST_SENTENCE', 'warning', 'No plain description in the first screen',
      'The first screen has no sentence saying what the project does.',
      'Under the title, write one sentence: what it does, for whom, and why it is different.', file));
  }

  // 11. GitHub-specific structure: code languages, alerts, anchors, front matter.
  findings.push(...lintGfm(raw, { file }));

  metrics.images = images.length;
  metrics.badges = badges;
  metrics.visuals = Math.floor(visuals);
  return { findings, metrics };
}
