/**
 * @fileoverview RepoKeel Docs Synchronizer (Hub-and-Spoke Pattern)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * @typedef {Object} ExtractedSection
 * @property {string} title
 * @property {string} slug
 * @property {string} content
 * @property {number} wordCount
 */

/**
 * Analyzes sections in markdown and extracts bloated sections (> 250 words) into separate docs files.
 * @param {string} readmeContent 
 * @returns {{ hubContent: string, extracted: ExtractedSection[] }}
 */
export function extractBloatedSections(readmeContent) {
  const sections = readmeContent.split(/\n(?=##\s+)/);
  const extracted = [];
  const processedSections = [];
  const usedSlugs = new Set();

  for (const rawSection of sections) {
    const headingMatch = rawSection.match(/^##\s+([^\n]+)/);
    if (!headingMatch) {
      processedSections.push(rawSection);
      continue;
    }

    const title = headingMatch[1].trim();
    // Do not extract essential high-frequency hub sections
    if (/quick\s*start|why|contributing|license|status/i.test(title)) {
      processedSections.push(rawSection);
      continue;
    }

    const words = rawSection.trim().split(/\s+/).filter(Boolean);
    if (words.length > 250) {
      // Bound the filename even for headings made entirely of multi-byte characters.
      const letters = title.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');
      const base = Array.from(letters.replace(/^-|-$/g, '')).slice(0, 48).join('') || 'section';
      let slug = base;
      for (let n = 2; usedSlugs.has(slug); n++) slug = `${base}-${n}`;
      usedSlugs.add(slug);
      const docPath = `docs/${slug}.md`;

      extracted.push({
        title,
        slug,
        content: `# ${title}\n\n${rawSection.replace(/^##\s+[^\n]+\n+/, '')}`,
        wordCount: words.length
      });

      // Retain a concise hub summary with link
      const firstParagraph = rawSection
        .replace(/^##\s+[^\n]+\n+/, '')
        .split('\n\n')[0]
        .slice(0, 200);

      processedSections.push(`## ${title}\n\n${firstParagraph}...\n\nSee full details in [${title}](${docPath}).\n`);
    } else {
      processedSections.push(rawSection);
    }
  }

  return {
    hubContent: processedSections.join('\n'),
    extracted
  };
}

/**
 * Regex for file/folder name number prefix, adapted from Docusaurus numberPrefix.ts:
 * /^(?<numberPrefix>\d+(?:\.\d+)?)\s*[-_.]+\s*(?<suffix>[^-_.\s].*)$/
 */
export const NUMBER_PREFIX_REGEX = /^(?<numberPrefix>\d+(?:\.\d+)?)\s*[-_.]+\s*(?<suffix>[^-_.\s].*)$/;

/**
 * Parses a number prefix from a file or folder name.
 * Adapted from Docusaurus numberPrefix.ts.
 * @param {string} filename 
 * @returns {{ numberPrefix: number, suffix: string, filenameName: string } | undefined}
 */
export function parseNumberPrefix(filename) {
  if (!filename || typeof filename !== 'string') return undefined;
  const match = filename.match(NUMBER_PREFIX_REGEX);
  if (!match || !match.groups) return undefined;
  const prefixNum = parseFloat(match.groups.numberPrefix);
  const suffix = match.groups.suffix;
  const filenameName = suffix.replace(/\.(md|markdown)$/i, '');
  return {
    numberPrefix: prefixNum,
    suffix,
    filenameName
  };
}

/**
 * Strips number prefix from a file or folder name if present.
 * Adapted from Docusaurus numberPrefix.ts.
 * @param {string} filename 
 * @returns {string}
 */
export function stripNumberPrefix(filename) {
  const parsed = parseNumberPrefix(filename);
  return parsed ? parsed.suffix : filename;
}

/**
 * Formats frontmatter compatible with Docusaurus DocFrontMatterSchema.
 * @param {Object} options
 * @param {string} options.id
 * @param {string} options.title
 * @param {string} [options.description]
 * @param {string} [options.slug]
 * @param {number} [options.sidebar_position]
 * @param {string} [options.sidebar_label]
 * @param {string[]} [options.keywords]
 * @param {string[]} [options.tags]
 * @returns {string} YAML frontmatter block
 */
export function formatDocFrontmatter(options) {
  const lines = ['---'];
  if (options.id) lines.push(`id: ${options.id}`);
  if (options.title) lines.push(`title: "${options.title.replace(/"/g, '\\"')}"`);
  if (options.description) lines.push(`description: "${options.description.replace(/"/g, '\\"')}"`);
  if (options.slug) lines.push(`slug: ${options.slug}`);
  if (typeof options.sidebar_position === 'number') lines.push(`sidebar_position: ${options.sidebar_position}`);
  if (options.sidebar_label) lines.push(`sidebar_label: "${options.sidebar_label.replace(/"/g, '\\"')}"`);
  if (options.keywords && options.keywords.length > 0) {
    lines.push('keywords:');
    options.keywords.forEach(k => lines.push(`  - "${k}"`));
  }
  if (options.tags && options.tags.length > 0) {
    lines.push('tags:');
    options.tags.forEach(t => lines.push(`  - "${t}"`));
  }
  lines.push('---');
  return lines.join('\n');
}

