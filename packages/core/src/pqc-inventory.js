// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
/** Read-only inventory of explicit cryptographic configuration and selected API calls. */
import fs from 'node:fs';
import path from 'node:path';
import { readCheckedBytes } from './readme-file.js';
import { scanPqcPatterns } from './pqc-patterns.js';

const LIMIT = { entries: 6000, depth: 16, files: 512, fileBytes: 128 * 1024, bytes: 8 * 1024 * 1024, findings: 100 };
const EXCLUDED = new Set([
  'node_modules', 'vendor', 'third_party', 'third-party', 'dist', 'out', 'build', 'target',
  'coverage', '__pycache__', 'venv', 'docs', 'doc', 'documentation', 'testdata', '__tests__',
  '__fixtures__', '__mocks__', 'keys', 'certs', 'certificates',
]);
const NON_PRODUCTION = /(?:^|[._-])(?:tests?|specs?|fixtures?|mocks?|examples?|samples?|demos?|templates?|placeholders?|local|backups?|secrets?|private|credentials?|passwords?|keyrings?|keystores?|min)(?:[._-]|$)/i;

function languageFor(name) {
  if (name === 'Dockerfile' || name === 'Containerfile' || name === 'go.mod') return 'go-settings';
  if (/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(name)) return 'node';
  if (name.endsWith('.java')) return 'java';
  if (name.endsWith('.py')) return 'python';
  if (name.endsWith('.go')) return 'go';
  if (/^(?:ssh_config|sshd_config)$|\.(?:conf|cnf)$/i.test(name)) return 'config';
  if (/\.(?:rs|swift|cs|c|cc|cpp|cxx|h|hh|hpp|m|mm|kt|kts|rb|php|scala|dart|ex|exs|erl|fs|fsx|hs|lua|pl|pm|sh|bash|ps1)$/i.test(name)) return 'unsupported';
  return null;
}

/** Status describes working-tree signals only. coverage.partial applies independently of status. */
export function inspectPqc(rootDir) {
  const findings = [];
  const skipped = {
    symlink: 0, unreadable: 0, oversized: 0, nonText: 0, unresolved: 0, unsupportedSource: 0,
    entryLimit: 0, depthLimit: 0, fileLimit: 0, byteLimit: 0, findingLimit: 0,
  };
  const coverage = { partial: false, filesScanned: 0, bytesRead: 0, skipped };
  let entriesRead = 0, filesConsidered = 0, bytesReserved = 0;
  function skip(reason) {
    coverage.partial = true;
    skipped[reason]++;
  }

  function scanFile(root, relative, language) {
    if (filesConsidered >= LIMIT.files) return skip('fileLimit');
    filesConsidered++;
    const size = fs.lstatSync(path.join(root, relative)).size;
    if (size > LIMIT.fileBytes) return skip('oversized');
    if (size > LIMIT.bytes - bytesReserved) return skip('byteLimit');
    bytesReserved += size; // Charge failed and successful reads against the same budget.
    const data = readCheckedBytes(root, relative, size, true);
    coverage.bytesRead += data.length;
    if (data.includes(0)) return skip('nonText');
    let content;
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(data); }
    catch { return skip('nonText'); }
    if (content.startsWith('version https://git-lfs.github.com/spec/v1')) return skip('unresolved');
    coverage.filesScanned++;
    const emit = (line, kind, signal) => {
      if (findings.length === LIMIT.findings) {
        skip('findingLimit');
        return false;
      }
      findings.push({ path: relative, line, kind, ...signal });
      return true;
    };
    scanPqcPatterns(language, content, emit, () => skip('unresolved'));
  }

  function walk(root, relative, depth) {
    if (entriesRead >= LIMIT.entries) return skip('entryLimit');
    const dirPath = path.join(root, relative);
    if (fs.realpathSync(dirPath) !== dirPath) return skip('symlink');
    const dir = fs.opendirSync(dirPath);
    const entries = [];
    try {
      for (let entry; (entry = dir.readSync()) !== null;) {
        if (entriesRead >= LIMIT.entries) {
          skip('entryLimit');
          break;
        }
        entriesRead++;
        entries.push(entry);
      }
    } finally { dir.closeSync(); }
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const entry of entries) {
      if (skipped.findingLimit) return;
      const { name } = entry;
      if (name.startsWith('.') || EXCLUDED.has(name.toLowerCase()) || NON_PRODUCTION.test(name)) continue;
      if (/[\p{Cc}\p{Cf}\\]/u.test(name)) { skip('unreadable'); continue; }
      const child = relative ? relative + '/' + name : name;
      try {
        if (entry.isSymbolicLink()) skip('symlink');
        else if (entry.isDirectory()) {
          if (depth < LIMIT.depth) walk(root, child, depth + 1);
          else skip('depthLimit');
        } else {
          const language = languageFor(name);
          if (language === 'unsupported') skip('unsupportedSource');
          else if (language && entry.isFile()) scanFile(root, child, language);
          else if (language) skip('unreadable');
        }
      } catch { skip('unreadable'); }
    }
  }

  try {
    if (typeof rootDir !== 'string' || !rootDir.trim()) skip('unreadable');
    else if (fs.lstatSync(rootDir).isSymbolicLink()) skip('symlink');
    else walk(fs.realpathSync(rootDir), '', 0);
  } catch { skip('unreadable'); }

  let status = coverage.partial ? 'inconclusive' : 'no-signals';
  if (findings.length) {
    const review = findings.some(f => (f.classification === 'classical' && !f.fallback) || f.classification === 'legacy-draft' || f.classification === 'legacy-classical' || f.classification === 'disabled');
    status = review ? 'review-needed' : 'signals-found';
  }
  return { status, coverage, findings };
}
