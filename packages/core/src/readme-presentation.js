/**
 * Observable README presentation signals. These heuristics do not predict adoption.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { isEscaped, maskInlineCode, rawHtmlLines, scanFences } from './markdown-gfm.js';
import { firstScreenHasSentence } from './readme-quality.js';
import { LOCALIZED_HEADINGS } from '@repokeel/content';

const canonicalTitles = Object.values(LOCALIZED_HEADINGS);
const matchesCanonical = (title, key) => canonicalTitles.some(headings => title.toLowerCase().includes(headings[key].toLowerCase()));

function prefixCounts(markers) {
  const counts = [0];
  for (const marker of markers) counts.push(counts.at(-1) + Number(marker));
  return counts;
}

function readStructure(content) {
  // Metadata is not an opening description. Keep line positions for fence ranges.
  const markdown = content.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/,
    block => block.replace(/[^\r\n]/g, ''));
  const scanned = scanFences(markdown);
  const html = rawHtmlLines(scanned.visibleLines);
  const lines = scanned.visibleLines.map((line) => /^(?: {4}|\t)/.test(line) ? '' : maskInlineCode(line));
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
  // Markdown inside raw HTML blocks is literal text on GitHub, not a link or heading.
  const readerLines = lines.map((line, i) => html[i] ? line.replace(/<[^>]*>/g, '') : line);
  const bodyMarkers = readerLines.map(line => !/^\s*[#<]/.test(line) && /\p{L}/u.test(line));
  for (const heading of headings) {
    for (let i = heading.line; i < heading.body; i++) bodyMarkers[i] = false;
  }
  const shellMarkers = lines.map(() => false);
  for (const fence of scanned.fences) {
    if (!fence.endLine) continue;
    const body = scanned.lines.slice(fence.line, fence.endLine - 1);
    bodyMarkers[fence.line - 1] = body.some(line => Boolean(line.trim()));
    shellMarkers[fence.line - 1] = /^(?:bash|sh|shell|zsh)(?:\s|$)/i.test(fence.info) &&
      !/^\s*>/.test(scanned.lines[fence.line - 1]) && body.some(line => line.trim() && !/^\s*#/.test(line));
  }
  return {
    headings, readerLines, linkLines: lines.map((line, i) => html[i] ? '' : line),
    bodyCounts: prefixCounts(bodyMarkers), shellCounts: prefixCounts(shellMarkers)
  };
}

function hasNextStep(lines, brokenLinks) {
  const text = lines.join('\n');
  const broken = new Set(brokenLinks);
  for (const match of text.matchAll(/(?<!!)\[([^\[\]]+)\]\(\s*([^\s)]+)\s*\)/g)) {
    if (isEscaped(text, match.index)) continue;
    const [, label, target] = match;
    if (!matchesCanonical(label, 'documentation') && !matchesCanonical(label, 'contributing') &&
      !/\b(?:contribut(?:e|ing|ion|or)s?|documentation|docs|guides?|examples?|discussions?|issues?)\b/i.test(label)) continue;
    if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(target) && !/^https?:\/\//i.test(target)) continue;
    if (target === '#' || broken.has(target)) continue;
    return true;
  }
  // Optional bookmarking is an action, while ordinary words such as "start" are not.
  return /\b(?:star|bookmark)\s+(?:this|the|our)\s+(?:repository|repo|project)\b/i.test(text);
}

/** Legacy key names and weights remain stable for JSON consumers. */
export function evaluateReadmePresentation(evidence) {
  const content = evidence.readmeContent || '';
  const { headings, readerLines, linkLines, bodyCounts, shellCounts } = readStructure(content);
  const criteria = {};
  const firstTitle = headings.find(heading => heading.level === 1);
  const openingEnd = firstTitle
    ? headings.find(heading => heading.line > firstTitle.line)?.line ?? readerLines.length
    : headings[0]?.line ?? readerLines.length;
  const opening = readerLines.slice(0, Math.min(openingEnd, 40));
  for (const heading of headings) {
    for (let i = heading.line; i < heading.body && i < opening.length; i++) opening[i] = '';
  }
  const singleTitle = headings.filter(heading => heading.level === 1).length === 1;
  const hasOpening = firstScreenHasSentence(opening);
  const aboveFoldScore = (singleTitle ? 8 : 0) + (hasOpening ? 17 : 0);
  criteria.aboveTheFold = {
    score: aboveFoldScore, maxScore: 25, passed: aboveFoldScore === 25,
    hint: 'Use one H1 and a visible opening description. A hero or blockquote is optional.'
  };

  const sections = headings.filter(heading => heading.level >= 2);
  const quickStarts = sections.filter(heading => matchesCanonical(heading.title, 'quickStart') || /\bgetting\s*started\b/i.test(heading.title));
  const hasShellExample = quickStarts.some(section => shellCounts[section.end] > shellCounts[section.body]);
  const qsScore = (quickStarts.length ? 15 : 0) + (hasShellExample ? 10 : 0);
  criteria.quickStart = {
    score: qsScore, maxScore: 25, passed: qsScore === 25,
    hint: 'Put a nonempty shell example inside a Quick Start section; commands are not executed by this check.'
  };

  const hasBody = section => bodyCounts[section.end] > bodyCounts[section.body];
  const hasArchitecture = sections.some(section => (matchesCanonical(section.title, 'architecture') || /\b(?:how it works|design overview)\b/i.test(section.title)) && hasBody(section));
  const hasStatus = sections.some(section => (matchesCanonical(section.title, 'status') || /\b(?:status|limitations|supported|support|compatibility)\b/i.test(section.title)) && hasBody(section));
  const credibilityScore = (hasArchitecture ? 10 : 0) + (hasStatus ? 10 : 0);
  criteria.credibility = {
    score: credibilityScore, maxScore: 20, passed: credibilityScore === 20,
    hint: 'Explain architecture and status or limitations in sections with content; presence does not verify claims.'
  };

  const nextStep = hasNextStep(linkLines, evidence.brokenRelativeLinks || []);
  criteria.starEngagement = {
    score: nextStep ? 15 : 5, maxScore: 15, passed: nextStep,
    hint: 'Offer a labeled documentation, example, or contribution link. An explicit bookmark invitation is optional.'
  };

  const hasOutline = sections.filter(hasBody).length >= 2;
  const visible = readerLines.join('\n');
  const noPlaceholders = Boolean(visible.trim()) && !/\b(?:TODO|TBD|Coming soon|Lorem ipsum)\b/i.test(visible);
  const scanScore = (hasOutline ? 8 : 0) + (noPlaceholders ? 7 : 0);
  criteria.scannability = {
    score: scanScore, maxScore: 15, passed: scanScore === 15,
    hint: 'Use sections with content and resolve visible placeholders. No word-count target applies.'
  };
  return { score: Object.values(criteria).reduce((sum, item) => sum + item.score, 0), criteria };
}
