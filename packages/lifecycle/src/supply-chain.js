/**
 * @fileoverview Supply-chain check for a repository you are about to share: actions and remote
 * code pinned to an immutable commit, no pipe-to-shell installers, no unpinned npx in the docs,
 * no invisible characters in any text file, no pnpm version set in two places.
 * Read-only; it never runs what it finds.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import { scanHiddenUnicode } from './hidden-unicode.js';

export const SHA40 = /^[0-9a-f]{40}$/i;
export function actionPinKind(ref) {
  if (ref.startsWith('./')) return 'local';
  if (ref.startsWith('docker://')) return /@sha256:[0-9a-f]{64}$/.test(ref) ? 'pinned' : 'mutable-image';
  const at = ref.lastIndexOf('@');
  return at > 0 && SHA40.test(ref.slice(at + 1)) ? 'pinned' : 'mutable-action';
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'vendor', 'dist', 'build', '.repokeel', 'coverage', '.venv', 'venv', '__pycache__']);
const TEXT_EXT = /\.(md|markdown|mdx|sh|bash|zsh|psm?1|ya?ml|txt|mk)$/i;
const TEXT_NAMES = new Set(['Makefile', 'Dockerfile', 'Justfile', 'install', 'setup']);
const MAX_FILES = 3000;
const MAX_BYTES = 1024 * 1024;
// Invisible-character scan covers every text file, code included; binaries are skipped by extension and NUL bytes.
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|icns|pdf|zip|gz|tgz|bz2|xz|7z|woff2?|ttf|otf|eot|mp[34]|mov|wav|ogg|wasm|so|dylib|dll|exe|bin|jar|class|pyc|o|a|lockb|sqlite|db)$/i;

/**
 * Lists the non-binary files worth scanning, bounded in count.
 * @param {string} root
 * @returns {{files: string[], truncated: boolean}}
 */
export function listScanFiles(root) {
  const files = [];
  let truncated = false;
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (files.length >= MAX_FILES) { truncated = true; return; }
      const abs = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(abs);
      } else if (e.isFile() && !BINARY_EXT.test(e.name)) {
        files.push(abs);
      }
    }
  };
  walk(root);
  return { files, truncated };
}

function finding(id, severity, title, message, fixHint, evidencePath, line) {
  return { id, layer: 'lifecycle', severity, title, message, fixHint, evidencePath, line, autoFixable: false };
}

/**
 * Checks one file's text. Exported for tests.
 * @param {string} rel repository-relative path
 * @param {string} text
 * @returns {object[]}
 */
export function scanText(rel, text) {
  const out = [];
  const isWorkflow = /^\.github\/(workflows\/[^/]+|actions\/.+\/action)\.ya?ml$/i.test(rel) || /(^|\/)action\.ya?ml$/i.test(rel);
  const isDoc = /\.(md|markdown|mdx|txt)$/i.test(rel);
  let inFence = false;
  String(text).split(/\r?\n/).forEach((line, i) => {
    const n = i + 1;
    const fence = /^\s*(```|~~~)/.test(line);
    if (fence) inFence = !inFence;
    if (/^\s*#/.test(line) && !isDoc) return;
    if (isWorkflow) {
      const u = /^(?:-\s*)?uses:\s*["']?([^\s"'#]+)/.exec(line.trimStart());
      if (u) {
        const ref = u[1];
        const kind = actionPinKind(ref);
        if (kind === 'local' || (kind === 'pinned' && ref.startsWith('docker://'))) return;
        if (kind === 'mutable-image') {
          out.push(finding('SC_ACTION_UNPINNED', 'warning', 'Container action not pinned by digest',
            `${ref} can change under the same tag.`, 'Pin the image by digest: docker://image@sha256:<64 hex>.', rel, n));
          return;
        }
        if (kind === 'mutable-action') {
          const at = ref.lastIndexOf('@');
          const pin = at > 0 ? ref.slice(at + 1) : '';
          out.push(finding('SC_ACTION_UNPINNED', 'warning', 'Action not pinned to a commit SHA',
            `${ref} uses a movable ref (${pin || 'none'}). Whoever controls that repository can change what runs here.`,
            'Pin to the full 40-character commit SHA and keep the tag as a comment: uses: owner/repo@<sha> # v4.2.1.', rel, n));
        }
      }
    }
    if (/\b(curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^|\n]*\bhttps?:\/\/[^|\n]*\|\s*(sudo\s+)?((ba|z|k)?sh|iex|Invoke-Expression)\b/i.test(line)) {
      out.push(finding('SC_PIPE_TO_SHELL', 'warning', 'Download piped into a shell',
        'A script runs straight from the network, unseen and unpinned.',
        'Tell readers to download the script, read it, check a checksum, then run it; or use a package manager.', rel, n));
    }
    for (const m of line.matchAll(/https:\/\/raw\.githubusercontent\.com\/[^/\s]+\/[^/\s]+\/([^/\s)"'`]+)\//g)) {
      if (!SHA40.test(m[1]) && /\b(curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod|source|bash|sh|import|fetch|uses|script)\b|\.(sh|psm?1|py|js)\b/i.test(line)) {
        out.push(finding('SC_REMOTE_REF_MUTABLE', 'warning', 'Remote code fetched from a movable ref',
          `raw.githubusercontent.com/.../${m[1]}/ can change after you review it.`,
          'Replace the branch or tag with the full commit SHA you reviewed.', rel, n));
      }
    }
    if (isDoc) {
      // Only commands count: a line inside a code block or an inline code span, never prose.
      const code = inFence ? line : [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]).join(' ');
      for (const m of code.matchAll(/\bnpx\s+(?:-y\s+|--yes\s+)?((?:@[\w.-]+\/)?[\w.-]+)(@[\w.^~<>=*-]+)?/g)) {
        let end = m[1].length;
        while (end && m[1][end - 1] === '.') end--;
        const name = m[1].slice(0, end);
        if (name && (!m[2] || /@(latest|next|\*)$/.test(m[2]))) {
          out.push(finding('SC_NPX_UNPINNED', 'info', 'npx without a pinned version',
            `npx ${name} downloads whatever is newest, or a squatter's package if the name is unpublished.`,
            `Pin it (npx ${name}@<version>) or show the local command instead.`, rel, n));
        }
      }
    }
  });
  return out;
}

/**
 * Finds pnpm/action-setup steps that set `with: version` while package.json `packageManager` already
 * pins pnpm. pnpm/action-setup v4 stops the job with "Multiple versions of pnpm specified" when they
 * differ, so the CI fails on its first run. Exported for tests.
 * @param {string} rel repository-relative workflow path
 * @param {string} text workflow text
 * @param {string} [packageManager] package.json `packageManager`
 * @returns {object[]}
 */
export function scanPnpmVersionConflict(rel, text, packageManager) {
  const pinned = /^pnpm@(\d[^+\s]*)/.exec(String(packageManager || ''));
  if (!pinned) return [];
  const out = [];
  const lines = String(text).split(/\r?\n/);
  lines.forEach((line, i) => {
    const step = /^(\s*)-\s*uses:\s*["']?pnpm\/action-setup@/.exec(line);
    if (!step) return;
    const stepIndent = step[1].length;
    let customFile = false;
    let versionLine = 0;
    let version = '';
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j];
      if (!next.trim() || /^\s*#/.test(next)) continue;
      const indent = next.length - next.trimStart().length;
      if (indent <= stepIndent) break;
      const v = /^\s*version:\s*["']?([^"'\s#]+)/.exec(next);
      if (v) { versionLine = j + 1; version = v[1]; }
      if (/^\s*package_json_file:/.test(next)) customFile = true;
    }
    if (!versionLine || customFile) return;
    const same = version === pinned[1];
    out.push(finding('SC_PNPM_VERSION_DUP', same ? 'warning' : 'error',
      'pnpm version set twice',
      `pnpm/action-setup has version: ${version} and package.json pins ${packageManager}.` +
        (same ? ' They match today and will drift apart.' : ' pnpm/action-setup v4 stops the job when they differ.'),
      'Delete the with: version input; the action reads packageManager from package.json.', rel, versionLine));
  });
  return out;
}

function readPackageManager(base, readText) {
  try {
    const pm = JSON.parse(readText ? readText('package.json') : fs.readFileSync(path.join(base, 'package.json'), 'utf8')).packageManager;
    return typeof pm === 'string' ? pm : undefined;
  } catch { return undefined; }
}

/**
 * @param {string} root
 * @param {{files?: string[], readText?: (rel: string) => string | null}} [opts] repository-relative files to scan, for example what git would push
 * @returns {{findings: object[], scanned: number, truncated: boolean}}
 */
export function scanSupplyChain(root, opts = {}) {
  const base = path.resolve(root);
  const { files, truncated } = opts.files
    ? {
      files: opts.files.filter((f) => !BINARY_EXT.test(f)).slice(0, MAX_FILES).map((f) => path.join(base, f)),
      truncated: opts.files.length > MAX_FILES
    }
    : listScanFiles(base);
  const findings = [];
  const packageManager = readPackageManager(base, opts.readText);
  for (const abs of files) {
    const rel = path.relative(base, abs).split(path.sep).join('/');
    let text;
    try {
      if (opts.readText) text = opts.readText(rel);
      else {
        if (fs.statSync(abs).size > MAX_BYTES) continue;
        text = fs.readFileSync(abs, 'utf8');
      }
    } catch { continue; }
    if (text == null || text.slice(0, 8192).includes('\0')) continue;
    if (TEXT_EXT.test(rel) || TEXT_NAMES.has(path.basename(rel))) findings.push(...scanText(rel, text));
    if (/^\.github\/workflows\/[^/]+\.ya?ml$/i.test(rel)) findings.push(...scanPnpmVersionConflict(rel, text, packageManager));
    findings.push(...scanHiddenUnicode(rel, text));
  }
  return { findings, scanned: files.length, truncated };
}
