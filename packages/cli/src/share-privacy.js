/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
// Public findings identify locations and checks. They must never quote private inputs.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { SECRET_PATTERNS } from '@repokeel/core';
import { runGit } from '@repokeel/lifecycle';
import { asText, readRegular, visitSnapshots, workingFile } from './share-snapshots.js';

const LOCAL_PATH = /(?:\/Users|\/home)\/[^\s/\\`"'<>]+|[A-Za-z]:[\\/]Users[\\/][^\s\\/`"'<>]+/i;
const PRIVATE_STATE = /(?:^|\/)\.repokeel\/(?:preview|preview-history|backup|briefs|\.preview-[^/]+)(?:\/|$)/i;
const PRIVATE_PIPELINE_FILE = /(?:^|\/)\.(?:(?:dlt|streamlit)\/secrets\.toml|meltano\/meltano\.db(?:-journal|-wal|-shm)?)$/i;
const PRIVATE_FILE = /(^|\/)(\.env(\.[\w-]+)?|id_rsa|id_ed25519|.*\.pem|.*\.p12|.*\.key|credentials\.json|\.npmrc|\.netrc)$/i;
// Claude Security documents timestamped result folders, including diagnostics and patches.
// Match components, not generic report/patch names or mentions in file contents.
const SCAN_DIRECTORY = /^CLAUDE-SECURITY-(?:\d{8}(?:[-_T]?\d{6})?|\d{4}-\d{2}-\d{2}(?:[T_-]\d{2}[-_:]?\d{2}[-_:]?\d{2})?)(?:\.\d+)?Z?$/i;
const CLOUDFLARE_SCAN_DIRECTORY = /(?:^|\/)security-audit-skill\/[^/]+\/run-\d+\//i;
const COMMON_COMPONENT = /^(?:docs?|reports?|fixtures?|tests?|examples?|artifacts?|results?|patches?|diagnostics?)$/i;
function rawSecurityArtifact(rel) {
  return /\.sarif(?:\.json)?(?:\.gz)?$/i.test(rel) ||
    CLOUDFLARE_SCAN_DIRECTORY.test(rel) ||
    rel.split('/').slice(0, -1).some(part => SCAN_DIRECTORY.test(part));
}

function concealArtifactPath(rel, redactions) {
  redactions.add(rel);
  for (const part of rel.split('/')) {
    if (part.length >= 3 && !COMMON_COMPONENT.test(part) && !/^\d+$/.test(part)) redactions.add(part);
  }
}
// A signature identifies the coverage class. It does not validate or decode the media.
function binaryFormat(rel, bytes) {
  if (!bytes) return null;
  const head = bytes.subarray(0, 12).toString('latin1');
  const hex = bytes.subarray(0, 8).toString('hex');
  const ext = path.extname(rel).toLowerCase();
  if (ext === '.png' && hex === '89504e470d0a1a0a') return 'PNG';
  if (['.jpg', '.jpeg'].includes(ext) && hex.startsWith('ffd8ff')) return 'JPEG';
  if (ext === '.gif' && /^GIF8[79]a/.test(head)) return 'GIF';
  if (ext === '.webp' && head.startsWith('RIFF') && head.endsWith('WEBP')) return 'WebP';
  if (ext === '.ico' && hex.startsWith('00000100')) return 'ICO';
  if (ext === '.pdf' && head.startsWith('%PDF-')) return 'PDF';
  if (ext === '.zip' && /^(504b0304|504b0506|504b0708)/.test(hex)) return 'ZIP';
  if (['.gz', '.tgz'].includes(ext) && hex.startsWith('1f8b')) return 'gzip';
  if (['.woff', '.woff2'].includes(ext) && /^(wOFF|wOF2)/.test(head)) return 'WOFF';
  return null;
}

const LFS_HEADER = /^version (?:https:\/\/(?:git-lfs|hawser)\.github\.com\/spec\/v1|http:\/\/git-media\.io\/v\/2)\r?\n/;

// Recognize damaged pointers too. Only a plain, complete pointer can prove a match.
function uncheckedLfs(text, bytes) {
  const trimmed = text.trimStart();
  const header = LFS_HEADER.exec(trimmed);
  if (!header) return false;
  const fields = trimmed.slice(header[0].length);
  if (!/^\s*(?:(?:oid|size)\b|ext-)/.test(fields)) return false;
  if (!bytes || trimmed.length !== text.length) return true;
  const match = /^oid sha256:([a-f0-9]{64})\r?\nsize (\d+)(?:\r?\n)?$/.exec(fields);
  return !match || match[2] !== String(bytes.length) || match[1] !== createHash('sha256').update(bytes).digest('hex');
}

// A validator can quote a bare password elsewhere after a credential assignment identifies it.
function credentialMatch(text, redactions) {
  let found = false;
  for (const { pattern, additionalValues } of SECRET_PATTERNS) {
    const first = pattern.exec(text);
    if (!first) continue;
    found = true;
    if (first.groups?.value) {
      for (const match of text.matchAll(new RegExp(pattern, pattern.flags + 'g'))) {
        redactions.add(match.groups.value);
        if (additionalValues) {
          for (const value of additionalValues(match)) redactions.add(value);
        }
      }
    }
  }
  return found;
}

function finding(id, severity, title, message, fixHint, evidencePath = '.', line) {
  return { id, layer: 'lifecycle', severity, title, message, fixHint, evidencePath, line };
}

export function loadPrivateTerms(root, parsed, optionBase = root) {
  const sources = new Map();
  const arg = parsed.options?.['private-terms'];
  const invalid = Boolean(parsed.flags?.['private-terms'] || (arg != null && !arg.trim()));
  if (arg?.trim()) sources.set(path.resolve(optionBase, arg), true);
  for (const flag of ['--git-common-dir', '--git-dir']) {
    const dir = runGit(['rev-parse', flag], root);
    if (dir) {
      const file = path.resolve(root, dir, 'info', 'repokeel-private-terms');
      if (!sources.has(file)) sources.set(file, false);
    }
  }
  const home = process.env.HOME || process.env.USERPROFILE;
  const config = process.env.XDG_CONFIG_HOME || (home && path.join(home, '.config'));
  if (config) {
    const file = path.resolve(config, 'repokeel', 'private-terms.txt');
    if (!sources.has(file)) sources.set(file, false);
  }
  return readPrivateTerms(root, sources, invalid);
}

export function childPrivateTerms(dir) {
  const file = path.join(dir, 'info', 'repokeel-private-terms');
  return readPrivateTerms(dir, [[file, false]], false);
}

function readPrivateTerms(root, sources, invalid) {
  const terms = new Set();
  const used = [];
  for (const [file, required] of sources) {
    try {
      const rel = path.relative(root, file).split(path.sep).join('/');
      const inside = rel && !path.isAbsolute(rel) && rel.split('/')[0] !== '..';
      const data = inside ? workingFile(root, rel) : readRegular(file);
      if (data.missing && !required) continue;
      const text = data.link ? null : asText(data.bytes);
      if (text == null) { invalid = true; continue; }
      used.push(fs.realpathSync(file));
      for (const line of text.split(/\r?\n/)) {
        const term = line.replace(/\s+#.*$/, '').trim();
        if (term.length >= 3 && !term.startsWith('#')) terms.add(term);
      }
    } catch (err) {
      if (required || err.code !== 'ENOENT') invalid = true;
    }
  }
  return { terms: [...terms], used, invalid };
}

export function listError() {
  return finding('SHARE_PRIVATE_TERMS_UNREADABLE', 'error', 'Private terms could not be checked',
    'A configured list is missing, unreadable, oversized or invalid.', 'Provide a readable UTF-8 text file of at most 1 MiB.');
}

export function inventoryError() {
  return finding('SHARE_INVENTORY_UNAVAILABLE', 'error', 'Git inventory could not be checked',
    'The repository snapshot scan was incomplete.', 'Check Git access and the index, then rerun this check.');
}

export function privacyFindings(root, snapshots, { terms, used }, redactions, child) {
  if (!snapshots) return [finding('SHARE_NO_GIT', 'error', 'No Git inventory', 'Git could not identify the repository work tree.',
    'Run this check inside an initialized Git work tree.')];
  const lowered = terms.map(t => t.toLowerCase());
  const hasTerm = value => { const lower = value.toLowerCase(); return lowered.some(t => lower.includes(t)); };
  const canonicalRoot = fs.realpathSync(root);
  const privateFiles = new Set(used.map(f => path.relative(canonicalRoot, f).split(path.sep).join('/')));
  const groups = new Map();
  const rawPaths = new Set();
  const rawSources = new Set();
  // visitSnapshots visits a path's working file before its distinct stored versions.
  let working;
  function hit(id, rel, source, line, detail) {
    const inventoryItem = ['SHARE_BINARY_CONTENT', 'SHARE_SCAN_INCOMPLETE', 'SHARE_CONTENT_UNREADABLE'].includes(id);
    const key = inventoryItem ? [id, rel, detail].join('\0') : id;
    const group = groups.get(key) || { id, count: 0, rel, source, line, detail };
    group.count++;
    groups.set(key, group);
  }
  try {
    visitSnapshots(root, snapshots, (rel, source, file) => {
      const qualified = child ? child.prefix + '/' + rel : rel;
      if (rawSecurityArtifact(qualified)) {
        concealArtifactPath(qualified, redactions);
        // Content scans deduplicate identical blobs. Source membership comes from the inventory.
        const stored = snapshots.get(rel).snapshots;
        if (stored.length || file.present) rawPaths.add(rel);
        for (const snapshot of stored) rawSources.add(snapshot.source);
        if (source === 'working tree' && file.present) rawSources.add(source);
      }
      if (privateFiles.has(rel)) { hit('SHARE_PRIVATE_TERMS_TRACKED', rel, source); return; }
      if (PRIVATE_STATE.test(qualified) || PRIVATE_PIPELINE_FILE.test(qualified) ||
        (PRIVATE_FILE.test(qualified) && !/\.env\.example$/i.test(rel))) hit('SHARE_PRIVATE_FILE', rel, source);
      const privateName = hasTerm(qualified);
      if (privateName) hit('SHARE_PRIVATE_TERM', rel, source);
      if (credentialMatch(qualified, redactions)) hit('SHARE_SECRET', rel, source);
      if (LOCAL_PATH.test(qualified)) hit('SHARE_LOCAL_PATH', rel, source);
      if (file.gitlink) return;
      const format = !file.link && binaryFormat(rel, file.bytes);
      if (format) hit('SHARE_BINARY_CONTENT', rel, source, undefined, format);
      let text = format ? file.bytes.toString('utf8') : asText(file.bytes);
      const raw = format || text == null;
      if (text == null) {
        const skipped = file.skipped || 'binary or non-UTF-8';
        const reviewable = ['oversized', 'submodule', 'binary or non-UTF-8'].includes(skipped);
        hit(reviewable ? 'SHARE_SCAN_INCOMPLETE' : 'SHARE_CONTENT_UNREADABLE', rel, source, undefined, skipped);
        if (!file.bytes) return;
        text = file.bytes.toString('utf8');
      }
      if (!file.link && uncheckedLfs(text, working?.rel === rel ? working.bytes : undefined)) {
        hit('SHARE_SCAN_INCOMPLETE', rel, source, undefined, 'Git LFS');
      } else if (!file.link && source === 'working tree') {
        working = { rel, bytes: file.bytes };
      }
      if (file.link && (path.isAbsolute(text) || path.win32.isAbsolute(text) ||
        path.relative(root, path.resolve(root, path.dirname(rel), text)).split(path.sep)[0] === '..')) hit('SHARE_EXTERNAL_SYMLINK', rel, source);
      let sawTerm = privateName;
      let sawPath = false;
      const env = /(^|\/)\.env(\.local)?$/i.test(rel);
      if (env) hit('SHARE_SECRET', rel, source, 1);
      const lines = text.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNumber = raw ? undefined : i + 1;
        if (!sawTerm && hasTerm(line)) { hit('SHARE_PRIVATE_TERM', rel, source, lineNumber); sawTerm = true; }
        if (!sawPath && LOCAL_PATH.test(line)) { hit('SHARE_LOCAL_PATH', rel, source, lineNumber); sawPath = true; }
        if (credentialMatch(line, redactions) && !env) hit('SHARE_SECRET', rel, source, lineNumber);
      }
    }, child);
  } catch {
    return [inventoryError()];
  }
  const findings = [...groups.values()].map(g => {
    const { id } = g;
    const where = `First in ${g.source}${g.detail ? ' (' + g.detail + ')' : ''}.`;
    switch (id) {
      case 'SHARE_PRIVATE_TERM': return finding(id, 'error', 'Private term in repository data', `${g.count} file(s) or versions matched the private list. ${where}`, 'Replace the term in the named file or its path.', g.rel, g.line);
      case 'SHARE_SECRET': return finding(id, 'error', 'Possible credential in repository data', `${g.count} match(es). ${where}`, 'Remove the credential and rotate it if exposed.', g.rel, g.line);
      case 'SHARE_LOCAL_PATH': return finding(id, 'error', 'Machine-specific path in repository data', where, 'Replace the home path with a repository-relative path.', g.rel, g.line);
      case 'SHARE_PRIVATE_FILE': return finding(id, 'error', 'Private file selected by Git', where, 'Remove the private file from the public snapshot.', g.rel);
      case 'SHARE_PRIVATE_TERMS_TRACKED': return finding(id, 'error', 'Private-terms list selected by Git', where, 'Move the list into the Git common directory or private user configuration.', g.rel);
      case 'SHARE_EXTERNAL_SYMLINK': return finding(id, 'error', 'Symlink points outside the portable tree', where, 'Use a repository-relative link to an included file.', g.rel);
      case 'SHARE_CONTENT_UNREADABLE': return finding(id, 'error', 'Repository content could not be read', where, 'Check the file and permissions, then rerun this check.', g.rel);
      case 'SHARE_BINARY_CONTENT': return {
        ...finding(id, 'info', 'Binary content received a raw text check', where,
          'Review rendered content, embedded objects and compressed metadata separately.', g.rel),
        format: g.detail, versions: g.count
      };
      case 'SHARE_SCAN_INCOMPLETE':
        if (g.detail === 'Git LFS') return finding(id, 'warning', 'Git LFS content needs separate review',
          `Unverified payloads for ${g.count} pointer version(s). ${where}`,
          'Check the Git LFS pointer and review its payload separately, or rerun with the matching file in the working tree.', g.rel);
        return finding(id, 'warning', 'Some content needs separate review', `${g.count} file version(s) skipped. ${where}`, 'Inspect skipped material separately before sharing.', g.rel);
    }
  });
  if (rawPaths.size) findings.push(finding('SHARE_RAW_SECURITY_REPORT', 'warning', 'Raw security scan artifacts selected by Git',
    `${rawPaths.size} path(s). Sources: ${[...rawSources].join(', ')}. Names and report text are omitted.`,
    'Review and sanitize reports, diagnostics and patches before sharing. Intentionally shared synthetic fixtures also need review. This check does not modify or exclude files.'));
  return findings;
}

// Other validators can include a repository-supplied URL, filename or excerpt in any text field.
export function publicFindings(findings, terms) {
  const lower = terms.map(t => t.toLowerCase());
  return findings.map(f => {
    if (typeof f.evidencePath === 'string' && rawSecurityArtifact(f.evidencePath)) {
      return { id: f.id, layer: f.layer, severity: f.severity, title: 'Check matched a raw security artifact',
        message: 'Details are private.', fixHint: 'Inspect the original artifact privately.', evidencePath: '.' };
    }
    return Object.fromEntries(Object.entries(f).map(([key, value]) => {
      if (typeof value !== 'string' || ['id', 'layer', 'severity'].includes(key)) return [key, value];
      const normalized = value.toLowerCase();
      const unsafe = LOCAL_PATH.test(value) || SECRET_PATTERNS.some(r => r.pattern.test(value)) ||
        lower.some(t => normalized.includes(t)) || /[\u0000-\u001f\u007f]/.test(value);
      return [key, unsafe ? '[redacted]' : value];
    }));
  });
}
