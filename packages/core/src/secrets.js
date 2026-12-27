/**
 * @fileoverview RepoKeel Secret & Credential Leak Scanner
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';

// Capture the whole literal for redaction. A delimiter prevents taking the
// literal prefix of a template, variable reference or oversized value.
const literal = /(?!(?:process\.)?env\.|your[-_]|replace[-_]|signoz_ingestion_key\b|placeholder\b)(?<value>(?:[a-z0-9._~+/-]|%2[bf]){16,4096}(?:=|%3d){0,2})(?=$|[\s,"';}])/i;
const authorization = /authorization[ \t]{0,16}=[ \t]{0,16}(?:basic|bearer)(?:%20|[ \t]{1,16})/i;
const exporter = /\bOTEL_EXPORTER_OTLP_(?:(?:TRACES|METRICS|LOGS)_)?HEADERS["']?[ \t]{0,16}[:=][ \t]{0,16}(?:["'][ \t]{0,16})?/i;
// Each preceding pair must consume exactly one comma. Bound both the pair
// count and length so a malformed line cannot trigger an unbounded rescan.
const previous = /(?<previous>(?:[\w.-]{1,128}[ \t]{0,16}=[^,"'\r\n;#]{0,2048},[ \t]{0,32}){0,32})/;
const otlpAuthorization = {
  type: 'OTLP Authorization Header',
  pattern: new RegExp(exporter.source + previous.source + authorization.source + literal.source, 'i'),
  // The main match captures the last literal. Earlier entries may contain
  // different credentials that another validator could quote out of context.
  *additionalValues(match) {
    const earlier = new RegExp('(?:^|,)[ \\t]{0,32}' + authorization.source + literal.source, 'gi');
    for (const header of match.groups.previous.matchAll(earlier)) yield header.groups.value;
  }
};

/**
 * High-confidence regex patterns for sensitive credentials.
 */
export const SECRET_PATTERNS = [
  { type: 'AWS Access Key ID', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { type: 'GitHub Personal Access Token', pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{36,}\b/ },
  { type: 'Fine-grained GitHub Personal Access Token', pattern: /\bgithub_pat_[A-Za-z0-9_]{82}\b/ },
  { type: 'OpenAI API Key', pattern: /\bsk-[A-Za-z0-9_-]{32,}\b/ },
  { type: 'Anthropic API Key', pattern: /\bsk-ant-[A-Za-z0-9_-]{32,}\b/ },
  { type: 'Private Key Block', pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  { type: 'Slack Token', pattern: /\bxox[baprs]-[0-9]{10,}-[A-Za-z0-9]+\b/ },
  { type: 'Hardcoded Secret Assignment', pattern: /(?:api_key|apikey|secret|password|auth_token)\s*[:=]\s*["'](?<value>[A-Za-z0-9_\-+=]{16,})["']/i },
  { type: 'Grafana Service Account Token', pattern: /\b(?<value>glsa_[a-zA-Z0-9]{32}_[a-fA-F0-9]{8})\b/ },
  { type: 'SigNoz Ingestion Key', pattern: new RegExp(/(?<![\w-])signoz-ingestion-key["']?[ \t]{0,16}[:=][ \t]{0,16}(?:["'][ \t]{0,16})?/.source + literal.source, 'i') },
  otlpAuthorization
];

const IGNORED_DIRS = new Set(['.git', 'node_modules', '.pnpm-store', 'dist', 'build', 'fixtures', '.repokeel']);

/**
 * Scans a directory recursively for sensitive credentials.
 * @param {string} dir 
 * @param {string} [baseDir]
 * @returns {Promise<Array<{ file: string, type: string, line: number }>>}
 */
export async function scanForSecrets(dir, baseDir = dir) {
  const findings = [];
  let entries;

  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return findings;
  }

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;

    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(baseDir, fullPath);
    const file = SECRET_PATTERNS.some(({ pattern }) => pattern.test(relPath)) ? '[redacted]' : relPath;

    // Flag unignored active .env files
    if (entry.isFile() && (entry.name === '.env' || entry.name === '.env.local')) {
      findings.push({
        file,
        type: 'Exposed Environment File (.env)',
        line: 1
      });
      continue;
    }

    if (entry.isDirectory()) {
      const sub = await scanForSecrets(fullPath, baseDir);
      findings.push(...sub);
    } else if (entry.isFile()) {
      // Only scan text/source files under 1MB
      if (/\.(png|jpg|jpeg|gif|ico|pdf|zip|tar|gz|woff|woff2|ttf|eot)$/i.test(entry.name)) continue;

      try {
        const stats = await fs.stat(fullPath);
        if (stats.size > 1024 * 1024) continue; // Skip huge files

        const content = await fs.readFile(fullPath, 'utf8');
        const lines = content.split('\n');

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          for (const rule of SECRET_PATTERNS) {
            if (rule.pattern.test(line)) {
              findings.push({
                file,
                type: rule.type,
                line: i + 1
              });
              break; // One detection per line is sufficient
            }
          }
        }
      } catch {}
    }
  }

  return findings;
}
