/**
 * @fileoverview README quality: accessibility, plain language and visual rhythm.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Deterministic checks a reader feels in the first screen: images a screen reader cannot read,
 * vague link text, walls of text, long sentences, badge walls, wide tables and GitHub formatting.
 * Readability measurements describe the input. They do not grade the writing.
 */

import { ALERT_TYPES, lintGfm, maskInlineCode, projectTextLines, rawHtmlLines, scanFences } from './markdown-gfm.js';
import { guidanceLines, isStartSection, openingLinks, readSections } from './readme-sections.js';
import { missingPackageScripts } from './readme-scripts.js';
import { hasLabel, localImageSize, scanImages, scanTables } from './readme-visuals.js';

const VAGUE_LINK = /^(?:here|click here|this|link|this link|read more|more|aqui|clique aqui|este link|leia mais|saiba mais)$/i;
const LIMITS = { paragraphWords: 120, avgSentenceWords: 25, badges: 8, tableColumns: 6, longReadmeWords: 400, imageBytes: 2 * 1024 * 1024 };
const WORD_SEGMENTER = new Intl.Segmenter(undefined, { granularity: 'word' });

/** Removes fenced code, inline code and HTML comments so prose checks see prose only. */
export function stripCode(md) {
  return scanFences(md).visibleLines.map(maskInlineCode).join('\n');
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
  return runningProse(stripCode(md));
}

function runningProse(text) {
  return text.split(/\n\s*\n/).map((block) => block.trim()).filter((block) => {
    if (!block) return false;
    const first = block.split('\n')[0];
    if (/^(#|\||[-*+] |\d+\. |>|<|!\[|\[!\[)/.test(first)) return false;
    return /\p{L}/u.test(block);
  }).map((block) => block.replace(/\[([^\[\]]*)\]\([^)]*\)/g, '$1').replace(/[*_~]/g, '').replace(/\s+/g, ' '));
}

/**
 * Readability of the README prose.
 * @param {string} md
 * @param {string} [lang='en']
 */
export function readability(md, lang = 'en') {
  return measureProse(stripCode(md), lang);
}

function proseWords(text) {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(text)) {
    const words = [];
    for (const part of WORD_SEGMENTER.segment(text)) {
      if (part.isWordLike) words.push(part.segment);
    }
    return words;
  }
  return text.match(/[\p{L}\p{N}'’-]+/gu) || [];
}

function measureProse(prose, lang) {
  let longest = 0;
  let sentences = 0;
  let words = 0;
  let syllables = 0;
  const english = /^en(?:-|$)/i.test(lang);
  for (const paragraph of runningProse(prose)) {
    const paragraphWords = proseWords(paragraph);
    if (!paragraphWords.length) continue;
    words += paragraphWords.length;
    longest = Math.max(longest, paragraphWords.length);
    sentences += Math.max(1, (paragraph.match(/[。！？]+|[.!?…]+(?=\s|$)/g) || []).length);
    if (english) syllables += paragraphWords.reduce((total, word) => total + countSyllables(word), 0);
  }
  // No words means no sentences; otherwise at least one, even without final punctuation.
  const avgSentenceWords = words ? +(words / sentences).toFixed(1) : 0;
  const out = { words, sentences, avgSentenceWords, longestParagraphWords: longest, fleschReadingEase: null };
  if (english && words >= 30) {
    out.fleschReadingEase = +(206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words)).toFixed(1);
  }
  return out;
}

/**
 * Find an opening paragraph with at least five words, including centered HTML descriptions.
 */
export function firstScreenHasSentence(lines) {
  return hasOpeningSentence(projectTextLines(lines, { omitHeadings: true }));
}

function hasOpeningSentence(projectedLines) {
  const screen = projectedLines.slice(0, 40).join('\n').replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  return screen.split(/\n\s*\n/).some((block) => {
    const text = block.replace(/^#{1,6}\s.*$/gm, '').replace(/^\s*>\s?/gm, '')
      .replace(/\[([^\[\]]*)\]\([^)]*\)/g, '$1').trim();
    if (!text || /^https?:\/\/\S+$/.test(text)) return false;
    if ((text.match(/·|\|/g) || []).length >= 2) return false;
    return proseWords(text).filter((word) => /\p{L}/u.test(word)).length >= 5;
  });
}

function finding(id, severity, title, message, fixHint, evidencePath = 'README.md') {
  return { id, layer: 'content', severity, title, message, fixHint, evidencePath, autoFixable: false };
}

function nearbyDiagramText(lines, projected, diagram) {
  for (const [start, step] of [[diagram.line - 2, -1], [diagram.endLine, 1]]) {
    for (let offset = 0; offset < 4; offset++) {
      const i = start + step * offset;
      if (/^(?:#|<h[1-6]\b|[|!])/i.test((lines[i] || '').trim())) break;
      const text = (projected[i] || '').trim();
      if (!text) continue;
      if (/\p{L}/u.test(text)) return true;
      break;
    }
  }
  return false;
}

// Keep optional editing advice outside audit findings, which carry score penalties.
function readingSuggestions(lines, html, file) {
  const clean = guidanceLines(lines);
  const headings = readSections(clean, html);
  const sections = headings.filter(h => h.level === 2);
  const start = headings.find(h => h.level >= 2 && isStartSection(h));
  if (!start && sections.length < 6) return [];

  const linked = openingLinks(clean, html, sections);
  const prose = projectTextLines(clean);
  for (const h of headings) prose.fill('', h.line, h.body);
  const count = (from, to) => runningProse(prose.slice(from, to).join('\n'))
    .reduce((total, paragraph) => total + proseWords(paragraph).length, 0);
  const suggestions = [];
  if (sections.length >= 6 && !sections.some(linked)) {
    const words = count(0);
    if (words > LIMITS.longReadmeWords) {
      suggestions.push(finding('README_SECTION_NAVIGATION', 'info', 'Offer shortcuts to key sections',
        `${sections.length} level-two sections and ${words} prose words, with no detected opening link to those sections.`,
        'Link to the most useful sections near the opening. Choose destinations such as Highlights, Quick Start or How it works when relevant.', file));
    }
  }
  if (!start) return suggestions;
  if (sections[2]?.line < start.line && !linked(start) && count(0, start.line) > 200) {
    suggestions.push(finding('README_QUICK_START_BURIED', 'info', 'Make the first example easier to find',
      `The start section on line ${start.line + 1} follows at least three sections and over 200 prose words.`,
      'Link directly to the start section near the title or move the first working example closer to the opening.', file));
  }
  const words = count(start.body, start.end);
  if (words > 250) {
    suggestions.push(finding('README_QUICK_START_LENGTH', 'info', 'Shorten the path to a first result',
      `The start section on line ${start.line + 1} contains ${words} prose words, including subsections.`,
      'Keep prerequisites, one working example and its expected result together. Link to setup alternatives and reference details.', file));
  }
  return suggestions;
}

/**
 * @param {string} md README markdown
 * @param {{rootDir?: string, lang?: string, file?: string}} [opts]
 * @returns {{findings: object[], metrics: object, suggestions: object[]}}
 */
export function lintReadme(md, opts = {}) {
  const file = opts.file || 'README.md';
  const findings = [];
  const raw = String(md || '');
  const scan = scanFences(raw);
  const { lines: sourceLines, visibleLines, fences } = scan;
  const lines = visibleLines.map(maskInlineCode);
  const prose = lines.join('\n');
  const html = rawHtmlLines(visibleLines);
  const { images, imageLinks } = scanImages(lines, html);
  const tables = scanTables(visibleLines, html);
  const diagrams = fences.filter(({ line, endLine, info }) => info === 'mermaid' && endLine > line + 1 &&
    sourceLines.slice(line, endLine - 1).some((body) => {
      const content = body.replace(/^\s*(?:>\s*)+/, '').trim();
      return content && !content.startsWith('%%');
    }));

  // An explicit empty alternative can correctly mark decorative or redundant content.
  const noAlt = images.filter((i) => !i.decorative && !i.onlyLinkLabel && (i.alt === null || (i.alt.trim() && !hasLabel(i.alt))));
  const atLines = (items) => items.slice(0, 3).map(({ line }) => line).join(', ');
  if (noAlt.length) {
    findings.push(finding('README_IMAGE_NO_ALT', 'warning', 'Images without useful alt text',
      `${noAlt.length} image(s) have a missing or generic alt label (lines ${atLines(noAlt)}).`,
      'Describe what an informative image contributes. Give a decorative or redundant image empty alt text.', file));
  }
  const unnamedLinks = imageLinks.filter((link) => !link.labelled);
  if (unnamedLinks.length) {
    findings.push(finding('README_ICON_LINK_LABEL', 'warning', 'Image-only link has no useful label',
      `${unnamedLinks.length} image-only link(s) have a missing or generic label (lines ${atLines(unnamedLinks)}).`,
      'Name the action or destination in visible link text or in the linked image’s alt text.', file));
  }

  // 2. Link text that means nothing out of context.
  const vague = [...prose.matchAll(/(?<!!)\[([^\[\]]+)\]\([^)]+\)/g)].map((m) => m[1].trim()).filter((t) => VAGUE_LINK.test(t));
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
  const badges = images.filter((image) => image.badge && image.line <= 30).length;
  if (badges > LIMITS.badges) {
    findings.push(finding('README_BADGE_WALL', 'info', 'Badge wall in the first screen',
      `${badges} badge images appear in the first 30 lines.`,
      'Keep the badges that help readers decide what to do next. Link each claim to evidence.', file));
  }

  // 6. Tables too wide for a phone screen.
  const wide = tables.find((table) => table.columns > LIMITS.tableColumns);
  if (wide) {
    findings.push(finding('README_TABLE_TOO_WIDE', 'info', 'Wide Markdown table',
      `The table at line ${wide.line} has ${wide.columns} columns. Check whether it fits a narrow view.`,
      'Keep only columns readers compare together. Split the comparison or use a list when rows stand alone.', file));
  }

  // 7. Plain language.
  const locale = opts.lang || /(?:^|\/)README\.([a-z]{2,3}(?:-[a-z\d]{2,8})*)\.md$/i.exec(file)?.[1] || 'en';
  const metrics = measureProse(prose, locale);
  if (metrics.longestParagraphWords > LIMITS.paragraphWords) {
    findings.push(finding('README_WALL_OF_TEXT', 'info', 'Wall of text',
      `The longest prose paragraph runs ${metrics.longestParagraphWords} words.`,
      'Split it, turn steps into a numbered list, or move detail to docs/.', file));
  }
  if (metrics.sentences >= 3 && metrics.avgSentenceWords > LIMITS.avgSentenceWords) {
    findings.push(finding('README_LONG_SENTENCES', 'info', 'Long sentences',
      `Recognized prose sentences average ${metrics.avgSentenceWords} words.`,
      'Look for independent ideas you can split. Keep qualifiers and conditions with the claims they limit.', file));
  }

  // 8. Diagram text equivalents and navigation through longer documents.
  const projected = projectTextLines(lines, { omitHeadings: true });
  const diagramsToReview = diagrams.filter((diagram) => !nearbyDiagramText(lines, projected, diagram));
  if (diagramsToReview.length) {
    findings.push(finding('README_DIAGRAM_TEXT_REVIEW', 'info', 'Check for a diagram text equivalent',
      `${diagramsToReview.length} Mermaid block(s) have no nearby prose detected (lines ${atLines(diagramsToReview)}).`,
      'Give the main flow, decisions or relationships in nearby prose or steps. Verify that readers can use the text alone.', file));
  }
  const visuals = images.filter((image) => !image.badge && !image.decorative).length + diagrams.length + tables.length;
  if (metrics.words > LIMITS.longReadmeWords && visuals < 1) {
    findings.push(finding('README_NO_VISUAL', 'info', 'Review navigation in a long README',
      `${metrics.words} words of prose with no detected image, Mermaid block or comparison table.`,
      'Check the section headings and quick start. Use a visual only if it explains something readers need.', file));
  }

  // 9. Heavy local images slow the first screen.
  if (opts.rootDir) {
    const checked = new Set();
    for (const img of images) {
      if (checked.has(img.src)) continue;
      checked.add(img.src);
      const local = localImageSize(opts.rootDir, file, img.src);
      if (local?.size > LIMITS.imageBytes) {
        findings.push(finding('README_HEAVY_IMAGE', 'warning', 'Heavy image',
          `The local image at line ${img.line} is ${(local.size / 1048576).toFixed(1)} MB.`,
          'Compress the image or link a short demo if motion is necessary.', local.file));
      }
    }
  }

  // 10. The first screen must say what this is in plain words.
  if (!hasOpeningSentence(projected)) {
    findings.push(finding('README_NO_FIRST_SENTENCE', 'warning', 'Review the opening description',
      'No likely plain description was detected in the first 40 source lines.',
      'Check that readers can find what the project does and who it is for near the title.', file));
  }

  // 11. GitHub-specific structure: code languages, alerts, anchors, front matter.
  findings.push(...lintGfm(raw, { file }));
  findings.push(...missingPackageScripts(scan, { rootDir: opts.rootDir, file }));

  metrics.images = images.length;
  metrics.badges = badges;
  metrics.visuals = visuals;
  return { findings, metrics, suggestions: readingSuggestions(lines, html, file) };
}
