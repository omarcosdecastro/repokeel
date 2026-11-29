/**
 * GitHub Markup Registry, README Precedence Resolver & HTML Pipeline Sanitizer
 * Adapted from github/markup (MIT, commit 8ea04e1)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

export const SUPPORTED_MARKUPS = Object.freeze({
  markdown: {
    name: 'Markdown',
    extensions: ['.md', '.markdown', '.mdown', '.mkdn'],
    defaultParser: 'commonmarker'
  },
  asciidoc: {
    name: 'AsciiDoc',
    extensions: ['.asciidoc', '.adoc', '.asc'],
    defaultParser: 'asciidoctor'
  },
  restructuredtext: {
    name: 'reStructuredText',
    extensions: ['.rst', '.rest', '.rest.txt', '.rst.txt'],
    defaultParser: 'restructuredtext'
  },
  org: {
    name: 'Org-mode',
    extensions: ['.org'],
    defaultParser: 'org-ruby'
  },
  textile: {
    name: 'Textile',
    extensions: ['.textile'],
    defaultParser: 'redcloth'
  },
  rdoc: {
    name: 'RDoc',
    extensions: ['.rdoc'],
    defaultParser: 'rdoc'
  },
  mediawiki: {
    name: 'MediaWiki',
    extensions: ['.mediawiki', '.wiki'],
    defaultParser: 'wikicloth'
  },
  creole: {
    name: 'Creole',
    extensions: ['.creole'],
    defaultParser: 'creole'
  },
  pod: {
    name: 'Pod',
    extensions: ['.pod'],
    defaultParser: 'pod'
  },
  pod6: {
    name: 'Pod 6',
    extensions: ['.pod6'],
    defaultParser: 'pod6'
  }
});

/**
 * GitHub's exact canonical README resolution precedence order.
 * When multiple README files exist, GitHub renders the first matching filename in this list.
 */
export const README_PRECEDENCE = Object.freeze([
  'README.md',
  'README.markdown',
  'README.mdown',
  'README.mkdn',
  'README.rst',
  'README.rest',
  'README.adoc',
  'README.asciidoc',
  'README.asc',
  'README.org',
  'README.textile',
  'README.rdoc',
  'README.wiki',
  'README.mediawiki',
  'README.creole',
  'README.pod',
  'README.pod6',
  'README.txt',
  'README'
]);

/**
 * Detect markup format for a given filename based on extension.
 * @param {string} filename 
 * @returns {{ format: string, name: string, parser: string, extension: string } | null}
 */
export function detectMarkupFormat(filename) {
  if (!filename || typeof filename !== 'string') return null;
  const lower = filename.toLowerCase();

  for (const [formatKey, info] of Object.entries(SUPPORTED_MARKUPS)) {
    for (const ext of info.extensions) {
      if (lower.endsWith(ext)) {
        return {
          format: formatKey,
          name: info.name,
          parser: info.defaultParser,
          extension: ext
        };
      }
    }
  }

  return null;
}

/**
 * Resolves the canonical README from a list of repository files according to GitHub precedence.
 * Flags any shadowed/competing README files that could cause confusion.
 * 
 * @param {string[]} files List of file paths or file names in repository
 * @returns {{ canonical: string | null, format: string | null, shadowed: string[], hasCollision: boolean }}
 */
export function resolveCanonicalReadme(files) {
  if (!Array.isArray(files) || files.length === 0) {
    return { canonical: null, format: null, shadowed: [], hasCollision: false };
  }

  // Normalize to base names and find all files that start with README
  const readmeMatches = [];
  for (const file of files) {
    const base = file.split(/[\\/]/).pop();
    if (/^README(\..+)?$/i.test(base)) {
      readmeMatches.push({ path: file, base });
    }
  }

  if (readmeMatches.length === 0) {
    return { canonical: null, format: null, shadowed: [], hasCollision: false };
  }

  // Sort according to GitHub precedence
  readmeMatches.sort((a, b) => {
    let indexA = README_PRECEDENCE.findIndex(p => p.toLowerCase() === a.base.toLowerCase());
    let indexB = README_PRECEDENCE.findIndex(p => p.toLowerCase() === b.base.toLowerCase());
    if (indexA === -1) indexA = 999;
    if (indexB === -1) indexB = 999;
    return indexA - indexB;
  });

  const canonicalItem = readmeMatches[0];
  const shadowedItems = readmeMatches.slice(1).map(item => item.path);
  const detected = detectMarkupFormat(canonicalItem.base);

  return {
    canonical: canonicalItem.path,
    format: detected ? detected.format : 'plaintext',
    shadowed: shadowedItems,
    hasCollision: shadowedItems.length > 0
  };
}

/**
 * Validates markup content against GitHub HTML pipeline security invariants.
 * Aggressively flags inline scripts, style tags, inline style attributes, and unsafe URI protocols.
 * 
 * @param {string} content Raw markup text
 * @param {string} [filename=''] Optional filename for reporting
 * @returns {{ valid: boolean, violations: Array<{ code: string, message: string, match: string }> }}
 */
export function lintMarkupSecurity(content, filename = '') {
  if (!content || typeof content !== 'string') {
    return { valid: true, violations: [] };
  }

  const violations = [];

  // Check 1: Script tag injection (<script> or <script ...>)
  const scriptRegex = /<\s*script\b[^>]*>([\s\S]*?)<\s*\/\s*script\s*>/gi;
  let match;
  while ((match = scriptRegex.exec(content)) !== null) {
    violations.push({
      code: 'MARKUP_SCRIPT_TAG_INJECTION',
      message: 'Raw <script> tags are forbidden by GitHub HTML pipeline sanitizer.',
      match: match[0].slice(0, 80)
    });
  }

  // Check 2: Style tag injection (<style> or <style ...>)
  const styleRegex = /<\s*style\b[^>]*>([\s\S]*?)<\s*\/\s*style\s*>/gi;
  while ((match = styleRegex.exec(content)) !== null) {
    violations.push({
      code: 'MARKUP_STYLE_TAG_INJECTION',
      message: 'Raw <style> tags are forbidden by GitHub HTML pipeline sanitizer.',
      match: match[0].slice(0, 80)
    });
  }

  // Check 3: Inline style attribute (style="...")
  const inlineStyleRegex = /\bstyle\s*=\s*(["'])[\s\S]*?\1/gi;
  while ((match = inlineStyleRegex.exec(content)) !== null) {
    violations.push({
      code: 'MARKUP_INLINE_STYLE_INJECTION',
      message: 'Inline style attributes are stripped by GitHub HTML pipeline sanitizer.',
      match: match[0].slice(0, 80)
    });
  }

  // Check 4: Unsafe protocol URI (javascript:, vbscript:, data:text/html)
  const unsafeUriRegex = /\b(href|src)\s*=\s*(["'])\s*(javascript:|vbscript:|data:text\/html)[^"']*\2/gi;
  while ((match = unsafeUriRegex.exec(content)) !== null) {
    violations.push({
      code: 'MARKUP_UNSAFE_PROTOCOL_URI',
      message: 'Executable or dangerous URI schemes (javascript/data) are blocked by GitHub HTML pipeline.',
      match: match[0].slice(0, 80)
    });
  }

  // Check 5: Dangerous frame/object/embed tags
  const embedRegex = /<\s*(iframe|frame|object|embed|applet)\b[^>]*>/gi;
  while ((match = embedRegex.exec(content)) !== null) {
    violations.push({
      code: 'MARKUP_DANGEROUS_EMBED_TAG',
      message: 'Embedded frame and object tags are forbidden by GitHub HTML pipeline.',
      match: match[0].slice(0, 80)
    });
  }

  return {
    valid: violations.length === 0,
    violations
  };
}
