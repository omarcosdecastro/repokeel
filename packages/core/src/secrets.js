/**
 * @fileoverview RepoKeel Secret & Credential Leak Scanner
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';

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
  { type: 'Hardcoded Secret Assignment', pattern: /(?:api_key|apikey|secret|password|auth_token)\s*[:=]\s*["'](?<value>[A-Za-z0-9_\-+=]{16,})["']/i }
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

    // Flag unignored active .env files
    if (entry.isFile() && (entry.name === '.env' || entry.name === '.env.local')) {
      findings.push({
        file: relPath,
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
                file: relPath,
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
