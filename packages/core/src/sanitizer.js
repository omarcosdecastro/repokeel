/**
 * @fileoverview RepoKeel Agent Input Sanitization & Secret Redaction Primitive
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Strips HTML comments (`<!-- ... -->`) from content.
 * @param {string} content 
 * @returns {string}
 */
export function stripHtmlComments(content) {
  if (typeof content !== 'string') return '';
  return content.replace(/<!--[\s\S]*?-->/g, '');
}

/**
 * Strips zero-width characters, invisible spaces, soft hyphens,
 * and bidirectional control characters used in prompt injection attacks.
 * @param {string} content 
 * @returns {string}
 */
export function stripInvisibleCharacters(content) {
  if (typeof content !== 'string') return '';
  let result = content;
  // Zero-width space, non-joiner, joiner, zero-width no-break space
  result = result.replace(/[\u200B\u200C\u200D\uFEFF]/g, '');
  // ASCII control characters (excluding newline \n, carriage return \r, tab \t)
  result = result.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '');
  // Soft hyphen
  result = result.replace(/\u00AD/g, '');
  // Bidirectional directional markers and isolate overrides
  result = result.replace(/[\u202A-\u202E\u2066-\u2069]/g, '');
  return result;
}

/**
 * Strips markdown image alt text (`![alt text](url)` -> `![](url)`)
 * and reference image alt text (`![alt text][ref]` -> `![][ref]`).
 * @param {string} content 
 * @returns {string}
 */
export function stripMarkdownImageAltText(content) {
  if (typeof content !== 'string') return '';
  let result = content;
  // Inline images: ![alt](url) -> ![](url)
  result = result.replace(/!\[[^\]]*\]\(/g, '![](');
  // Reference images: ![alt][ref] -> ![][ref]
  result = result.replace(/!\[[^\]]*\](\[[^\]]*\])/g, '![]$1');
  return result;
}

/**
 * Strips titles from markdown links (`[text](url "title")` -> `[text](url)`).
 * @param {string} content 
 * @returns {string}
 */
export function stripMarkdownLinkTitles(content) {
  if (typeof content !== 'string') return '';
  let result = content;
  result = result.replace(/(\[[^\]]*\]\([^)]+)\s+"[^"]*"/g, '$1');
  result = result.replace(/(\[[^\]]*\]\([^)]+)\s+'[^']*'/g, '$1');
  return result;
}

/**
 * Strips hidden and non-rendered HTML attributes (alt, title, aria-label, data-*, placeholder).
 * Matches single-, double-quoted, and unquoted attributes safely without mangling text.
 * @param {string} content 
 * @returns {string}
 */
export function stripHiddenAttributes(content) {
  if (typeof content !== 'string') return '';
  let result = content;
  result = result.replace(/\salt\s*=\s*"[^"]*"/gi, '');
  result = result.replace(/\salt\s*=\s*'[^']*'/gi, '');
  result = result.replace(/\salt\s*=\s*[^\s>]+/gi, '');

  result = result.replace(/\stitle\s*=\s*"[^"]*"/gi, '');
  result = result.replace(/\stitle\s*=\s*'[^']*'/gi, '');
  result = result.replace(/\stitle\s*=\s*[^\s>]+/gi, '');

  result = result.replace(/\saria-label\s*=\s*"[^"]*"/gi, '');
  result = result.replace(/\saria-label\s*=\s*'[^']*'/gi, '');
  result = result.replace(/\saria-label\s*=\s*[^\s>]+/gi, '');

  result = result.replace(/\sdata-[a-zA-Z0-9-]+\s*=\s*"[^"]*"/gi, '');
  result = result.replace(/\sdata-[a-zA-Z0-9-]+\s*=\s*'[^']*'/gi, '');
  result = result.replace(/\sdata-[a-zA-Z0-9-]+\s*=\s*[^\s>]+/gi, '');

  result = result.replace(/\splaceholder\s*=\s*"[^"]*"/gi, '');
  result = result.replace(/\splaceholder\s*=\s*'[^']*'/gi, '');
  result = result.replace(/\splaceholder\s*=\s*[^\s>]+/gi, '');
  return result;
}

/**
 * Normalizes decimal and hexadecimal HTML numeric entities to ASCII characters.
 * Defuses entity obfuscation where attackers spell out injection prompts using entities.
 * @param {string} content 
 * @returns {string}
 */
export function normalizeHtmlEntities(content) {
  if (typeof content !== 'string') return '';
  let result = content;
  result = result.replace(/&#(\d+);/g, (_, dec) => {
    const num = parseInt(dec, 10);
    if (num >= 32 && num <= 126) {
      return String.fromCharCode(num);
    }
    return '';
  });
  result = result.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
    const num = parseInt(hex, 16);
    if (num >= 32 && num <= 126) {
      return String.fromCharCode(num);
    }
    return '';
  });
  return result;
}

/**
 * Redacts GitHub personal access tokens, OAuth tokens, installation tokens,
 * and fine-grained PATs from text.
 * @param {string} content 
 * @returns {string}
 */
export function redactGitHubTokens(content) {
  if (typeof content !== 'string') return '';
  let result = content;
  // Classic personal access tokens (ghp_)
  result = result.replace(/ghp_[A-Za-z0-9]{36}\b/g, '[REDACTED_GITHUB_TOKEN]');
  // OAuth access tokens (gho_)
  result = result.replace(/gho_[A-Za-z0-9]{36}\b/g, '[REDACTED_GITHUB_TOKEN]');
  // User-to-server tokens (ghu_)
  result = result.replace(/ghu_[A-Za-z0-9]{36}\b/g, '[REDACTED_GITHUB_TOKEN]');
  // Server-to-server / installation tokens (ghs_)
  result = result.replace(/ghs_[A-Za-z0-9]{36}\b/g, '[REDACTED_GITHUB_TOKEN]');
  // Refresh tokens (ghr_)
  result = result.replace(/ghr_[A-Za-z0-9]{36}\b/g, '[REDACTED_GITHUB_TOKEN]');
  // Fine-grained personal access tokens (github_pat_)
  result = result.replace(/github_pat_[A-Za-z0-9_]{11,221}\b/g, '[REDACTED_GITHUB_TOKEN]');
  return result;
}

/**
 * Redacts well-known cloud credentials and sensitive secret formats
 * (GitHub tokens, Anthropic API keys, AWS key IDs, Slack tokens, and JWTs).
 * @param {string} content 
 * @returns {string}
 */
export function redactSecrets(content) {
  if (typeof content !== 'string') return '';
  let result = redactGitHubTokens(content);

  // Anthropic API keys: sk-ant-...
  result = result.replace(/sk-ant-[A-Za-z0-9_-]{20,}/g, '[REDACTED_ANTHROPIC_KEY]');

  // AWS access key IDs: AKIA / ASIA
  result = result.replace(
    /(?:\b|(?<=\\(?:[nrtbf"\\/]|u[0-9a-fA-F]{4}))|(?<=\[[0-9;]*m))(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
    '[REDACTED_AWS_KEY_ID]'
  );

  // Slack tokens: xox[abpsr]-...
  result = result.replace(/xox[abpsr]-[A-Za-z0-9-]{10,}/g, '[REDACTED_SLACK_TOKEN]');

  // JWTs: three base64url segments, first two starting with eyJ
  result = result.replace(
    /eyJ[A-Za-z0-9_-]{10,2000}\.eyJ[A-Za-z0-9_-]{10,4000}\.[A-Za-z0-9_-]{10,2000}\b/g,
    '[REDACTED_JWT]'
  );

  return result;
}

/**
 * Defense-in-depth sanitization pipeline for inputs supplied to AI agents.
 * Strips comments, invisible chars, alt text, link titles, hidden attributes,
 * normalizes entities, and redacts credentials.
 * @param {string} content 
 * @returns {string}
 */
export function sanitizeAgentInput(content) {
  if (typeof content !== 'string') return '';
  let result = stripHtmlComments(content);
  result = stripInvisibleCharacters(result);
  result = stripMarkdownImageAltText(result);
  result = stripMarkdownLinkTitles(result);
  result = stripHiddenAttributes(result);
  result = normalizeHtmlEntities(result);
  result = redactSecrets(result);
  return result;
}

/**
 * Sanitizes a single CSV/spreadsheet cell against CSV formula injection (CWE-1236).
 * Neutralizes leading formula triggers (=, +, @, \t, \r, and - not followed by digits).
 * @param {any} val
 * @returns {any}
 */
export function sanitizeCsvCell(val) {
  if (typeof val !== 'string' || !val) return val;
  const first = val[0];
  if (first === '=' || first === '+' || first === '@' || first === '\t' || first === '\r') {
    return `'${val}`;
  }
  if (first === '-' && val.length > 1 && !/^-[0-9.]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

/**
 * Scans CSV text for unescaped / unsanitized formula triggers (CWE-1236).
 * @param {string} csvText
 * @param {string} [filePath='data.csv']
 * @returns {Array<{ line: number, column: number, snippet: string, trigger: string }>}
 */
export function detectCsvFormulaInjection(csvText, filePath = 'data.csv') {
  if (typeof csvText !== 'string' || !csvText.trim()) return [];
  const findings = [];
  const lines = csvText.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine || rawLine.startsWith('#')) continue;

    // Simple CSV cell split respecting standard quotes
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let c = 0; c < rawLine.length; c++) {
      const ch = rawLine[c];
      if (ch === '"' && (c === 0 || rawLine[c - 1] !== '\\')) {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());

    for (let col = 0; col < cells.length; col++) {
      let cell = cells[col];
      if (cell.startsWith('"') && cell.endsWith('"')) {
        cell = cell.slice(1, -1);
      }
      if (!cell || cell.startsWith("'")) continue;

      const first = cell[0];
      let isFormula = false;
      if (first === '=' || first === '+' || first === '@') {
        isFormula = true;
      } else if (first === '-' && cell.length > 1 && !/^-[0-9.]/.test(cell)) {
        isFormula = true;
      }

      if (isFormula) {
        findings.push({
          line: i + 1,
          column: col + 1,
          snippet: cell.slice(0, 30),
          trigger: first
        });
      }
    }
  }

  return findings;
}

/**
 * Alias for sanitizeAgentInput matching upstream naming convention.
 */
export const sanitizeContent = sanitizeAgentInput;
