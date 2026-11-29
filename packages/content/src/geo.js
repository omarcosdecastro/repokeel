/**
 * @fileoverview RepoKeel Generative Engine Optimization (GEO) & SEO Engine
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * @typedef {Object} GeoMetadata
 * @property {string} name
 * @property {string} description
 * @property {string} [homepage]
 * @property {string} [repository]
 * @property {string} [license]
 * @property {string[]} [keywords]
 * @property {string[]} [keyCapabilities]
 * @property {string[]} [quickStartCommands]
 * @property {Array<{ path: string, title: string, description: string }>} [coreFiles]
 */

/**
 * Generates an llms.txt file that follows https://llmstxt.org: an H1, a blockquote summary,
 * free detail blocks (H3 and below only), then H2 sections that hold only link lists.
 * It writes only what the caller passes: no default capabilities, commands or prose.
 * @param {GeoMetadata & {optionalFiles?: Array<{path: string, title: string, description?: string}>}} meta
 * @returns {string}
 */
export function generateLlmsTxt(meta) {
  const lines = [`# ${meta.name}`, ''];
  if (meta.description) lines.push(`> ${meta.description}`, '');
  if (meta.keywords && meta.keywords.length > 0) lines.push(`Keywords: ${meta.keywords.join(', ')}`, '');
  if (meta.keyCapabilities && meta.keyCapabilities.length > 0) {
    lines.push('### What it does', '');
    for (const cap of meta.keyCapabilities) lines.push(`- ${cap}`);
    lines.push('');
  }
  if (meta.quickStartCommands && meta.quickStartCommands.length > 0) {
    lines.push('### Quick start', '', '```bash', ...meta.quickStartCommands, '```', '');
  }
  const list = (title, files) => {
    if (!files || files.length === 0) return;
    lines.push(`## ${title}`, '');
    for (const f of files) lines.push(`- [${f.title}](${f.path})${f.description ? `: ${f.description}` : ''}`);
    lines.push('');
  };
  list('Docs', meta.coreFiles);
  list('Optional', meta.optionalFiles);
  return lines.join('\n');
}

const BOM = String.fromCharCode(0xfeff);

/**
 * Checks an llms.txt against the llmstxt.org structure.
 * @param {string} text
 * @param {{exists?: (relPath: string) => boolean, file?: string}} [opts]
 * @returns {object[]} findings
 */
export function lintLlmsTxt(text, opts = {}) {
  const file = opts.file || 'llms.txt';
  const f = (id, severity, title, message, fixHint) => ({ id, layer: 'content', severity, title, message, fixHint, evidencePath: file, autoFixable: false });
  let body = String(text || '');
  if (body.startsWith(BOM)) body = body.slice(1);
  const lines = body.split(/\r?\n/);
  const out = [];
  const first = lines.findIndex((l) => l.trim());
  if (first === -1 || !/^# \S/.test(lines[first])) {
    return [f('LLMS_NO_H1', 'error', 'llms.txt has no H1', 'The first line must be "# <project name>"; it is the only required part.', 'Start the file with "# Project name".')];
  }
  const next = lines.slice(first + 1).find((l) => l.trim());
  if (!next || !next.startsWith('>')) {
    out.push(f('LLMS_NO_SUMMARY', 'warning', 'No blockquote summary', 'The spec puts a "> one-paragraph summary" right after the H1.', 'Add "> What it is, for whom, in one or two sentences."'));
  }
  let section = null;
  let inCode = false;
  const misplaced = [];
  const links = [];
  lines.forEach((line, i) => {
    if (i <= first) return;
    const fence = /^(```|~~~)/.test(line);
    if (fence) inCode = !inCode;
    if (!inCode && !fence && /^# \S/.test(line)) misplaced.push(`second H1 at line ${i + 1}`);
    const h2 = /^## (.+)/.exec(line);
    if (h2 && !inCode) { section = h2[1].trim(); return; }
    if (!section || !line.trim()) return;
    if ((fence && inCode) || (!inCode && /^#{3,} /.test(line))) {
      misplaced.push(`${fence ? 'code block' : 'heading'} inside "## ${section}" (line ${i + 1})`);
    }
    const item = inCode ? null : /^\s*[-*+]\s+(.*)/.exec(line);
    if (item) {
      const link = /^\[[^\]]+\]\(([^)\s]+)\)/.exec(item[1]);
      if (!link) misplaced.push(`list item without a leading link in "## ${section}" (line ${i + 1})`);
      else links.push(link[1]);
    }
  });
  if (misplaced.length) {
    out.push(f('LLMS_SECTION_NOT_LINKS', 'warning', 'H2 section that is not a link list',
      `${misplaced.length} problem(s): ${misplaced.slice(0, 3).join('; ')}.`,
      'Under each H2 keep only a short summary and "- [Title](url): notes" items. Put commands and prose above the first H2, with H3 headings.'));
  }
  if (opts.exists) {
    const missing = links.filter((l) => !/^[a-z]+:/i.test(l) && !l.startsWith('#') && !opts.exists(l.split('#')[0]));
    if (missing.length) {
      out.push(f('LLMS_LINK_MISSING', 'warning', 'Link to a file that does not exist',
        `${missing.length} link(s) point to missing files: ${missing.slice(0, 3).join(', ')}.`, 'Fix the path or remove the item.'));
    }
  }
  return out;
}

/**
 * Generates an llms-full.txt file with deeper architectural context.
 * @param {GeoMetadata} meta 
 * @param {string} [extraDocumentation='']
 * @returns {string}
 */
export function generateLlmsFullTxt(meta, extraDocumentation = '') {
  const base = generateLlmsTxt(meta);
  const extra = extraDocumentation.trim() ? `\n\n## Extended Specification\n\n${extraDocumentation.trim()}\n` : '';
  return `${base}${extra}`;
}

/**
 * Generates JSON-LD structured data for SoftwareSourceCode (Schema.org).
 * Boosts traditional Google Search indexing and rich snippets.
 * @param {GeoMetadata} meta 
 * @returns {object}
 */
export function generateJsonLdSchema(meta) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareSourceCode',
    'name': meta.name,
    'description': meta.description,
    ...(meta.license ? { license: `https://spdx.org/licenses/${meta.license}.html` } : {}),
    'codeRepository': meta.repository || '',
    'keywords': meta.keywords || [],
    ...(meta.programmingLanguage ? { programmingLanguage: meta.programmingLanguage } : {}),
    ...(meta.runtimePlatform ? { runtimePlatform: meta.runtimePlatform } : {})
  };
}

/**
 * Recommends high-intent GitHub Topic tags based on project name, keywords, and description.
 * @param {string} name 
 * @param {string} description 
 * @param {string[]} [existingKeywords=[]] 
 * @returns {string[]}
 */
export function recommendGitHubTopics(name, description = '', existingKeywords = []) {
  const corpus = `${name} ${description} ${existingKeywords.join(' ')}`.toLowerCase();
  const candidates = [
    { tag: 'developer-tools', regex: /tool|dev|dx|engineering/ },
    { tag: 'repository-management', regex: /repo|repository|scaffold|governance/ },
    { tag: 'github-actions', regex: /ci|actions|workflow|pipeline/ },
    { tag: 'cli', regex: /cli|terminal|command/ },
    { tag: 'open-source', regex: /open[- ]source|oss|mit|license/ },
    { tag: 'ai-agents', regex: /agent|ai|llm|codex|claude/ },
    { tag: 'monorepo', regex: /monorepo|pnpm|workspaces/ },
    { tag: 'library', regex: /library|package|npm/ },
    { tag: 'governance', regex: /governance|compliance|security|policy/ }
  ];

  const matched = new Set();
  for (const c of candidates) {
    if (c.regex.test(corpus)) {
      matched.add(c.tag);
    }
  }

  // Ensure at least 3-5 high-value topics
  if (matched.size === 0) {
    matched.add('developer-tools');
    matched.add('open-source');
  }

  return Array.from(matched);
}
