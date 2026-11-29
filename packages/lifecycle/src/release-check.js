/**
 * @fileoverview RepoKeel release hygiene: does the changelog, tag and migration story match the version?
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * checkRelease() is pure (evidence in, findings out). collectReleaseEvidence() reads the disk and,
 * when the directory is a git repository, its tags. Nothing is written.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+][\w.+-]*)?$/;
const HEADING = /^#{1,3}\s+\[?v?(\d+\.\d+\.\d+(?:[-+][\w.+-]*)?)\]?/;

function readSmall(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
    return fs.readFileSync(file, 'utf-8');
  } catch {
    return null;
  }
}

/** Version entries of a changelog, newest first as written: [{version, body}]. */
export function parseChangelog(text) {
  const entries = [];
  let current = null;
  for (const line of String(text || '').split('\n')) {
    const m = HEADING.exec(line);
    if (m) {
      current = { version: m[1], body: '' };
      entries.push(current);
    } else if (current) {
      current.body += line + '\n';
    }
  }
  return entries;
}

function finding(id, severity, message, evidencePath, fixHint) {
  return { id, layer: 'lifecycle', severity, title: id.replace(/_/g, ' ').toLowerCase(), message, evidencePath, fixHint, autoFixable: false };
}

/**
 * @param {{manifests: {path: string, name?: string, version: string, private?: boolean, changelogPath?: string|null,
 *   changelog?: string|null}[], changesets?: string[], tags?: string[]|null, stage?: string}} evidence
 */
export function checkRelease(evidence) {
  const findings = [];
  const stage = evidence.stage || 'public';
  const strictStage = stage === 'community' || stage === 'governed';
  const pending = (evidence.changesets || []).length;
  const released = (evidence.manifests || []).filter((m) => m && !m.private && SEMVER.test(String(m.version || '')));
  if (released.length === 0) {
    findings.push(finding('RELEASE_NO_VERSION', 'info', 'No public package manifest declares a semantic version.', null,
      'Set "version" in package.json or [project] version in pyproject.toml.'));
    return findings;
  }
  if (pending > 0) {
    findings.push(finding('RELEASE_PENDING_CHANGESETS', 'info',
      `${pending} changeset file(s) are waiting for a version step.`, '.changeset', 'Run the version step before release.'));
  }
  for (const m of released) {
    const label = m.name ? `${m.name}@${m.version}` : m.version;
    if (m.changelog == null) {
      findings.push(finding('RELEASE_NO_CHANGELOG', strictStage ? 'error' : 'warning',
        `${label} has no CHANGELOG.md beside it or at the root.`, m.path, 'Add CHANGELOG.md with one heading per version.'));
      continue;
    }
    const entries = parseChangelog(m.changelog);
    const bare = String(m.version).replace(/^v/, '');
    const index = entries.findIndex((e) => e.version === bare);
    if (index === -1) {
      findings.push(finding('RELEASE_VERSION_NOT_IN_CHANGELOG', pending > 0 ? 'info' : 'error',
        `${label} has no "${bare}" heading in ${m.changelogPath}.`, m.changelogPath,
        pending > 0 ? 'Pending changesets will write it at the version step.' : `Add a "## ${bare}" entry with user-visible changes.`));
    } else {
      const entry = entries[index];
      const previous = entries.slice(index + 1).find((e) => SEMVER.test(e.version));
      const major = Number(SEMVER.exec(bare)[1]);
      const prevMajor = previous ? Number(SEMVER.exec(previous.version)[1]) : null;
      if (prevMajor !== null && major > prevMajor && !/breaking|migrat/i.test(entry.body)) {
        findings.push(finding('RELEASE_MAJOR_WITHOUT_MIGRATION_NOTES', 'warning',
          `${label} is a major bump from ${previous.version}, but its entry names no breaking change or migration.`,
          m.changelogPath, 'State what breaks and how to migrate.'));
      }
      if (!entry.body.trim()) {
        findings.push(finding('RELEASE_EMPTY_CHANGELOG_ENTRY', 'warning', `${label} has an empty changelog entry.`,
          m.changelogPath, 'List the user-visible changes.'));
      }
    }
    if (Array.isArray(evidence.tags) && evidence.tags.length > 0) {
      const wanted = [`v${bare}`, bare, m.name ? `${m.name}@${bare}` : null].filter(Boolean);
      if (!wanted.some((t) => evidence.tags.includes(t))) {
        findings.push(finding('RELEASE_TAG_MISSING', 'warning', `No git tag ${wanted.join(' or ')} for ${label}.`, null,
          'Tag the release commit after publishing, or bump the version only at release time.'));
      }
    }
  }
  return findings;
}

function manifestAt(dir, rootDir) {
  const pkgText = readSmall(path.join(dir, 'package.json'));
  let manifest = null;
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText);
      if (pkg && typeof pkg === 'object') manifest = { name: pkg.name, version: pkg.version, private: Boolean(pkg.private), path: path.relative(rootDir, path.join(dir, 'package.json')) || 'package.json' };
    } catch {
      manifest = null;
    }
  }
  if (!manifest) {
    const py = readSmall(path.join(dir, 'pyproject.toml'));
    const m = py && /^\[project\][\s\S]*?^version\s*=\s*["']([^"']+)["']/m.exec(py);
    if (m) manifest = { name: (/^name\s*=\s*["']([^"']+)["']/m.exec(py) || [])[1], version: m[1], private: false, path: path.relative(rootDir, path.join(dir, 'pyproject.toml')) || 'pyproject.toml' };
  }
  if (!manifest) return null;
  for (const base of [dir, rootDir]) {
    const text = readSmall(path.join(base, 'CHANGELOG.md'));
    if (text !== null) return { ...manifest, changelog: text, changelogPath: path.relative(rootDir, path.join(base, 'CHANGELOG.md')) || 'CHANGELOG.md' };
  }
  return { ...manifest, changelog: null, changelogPath: null };
}

/** Reads manifests (root + packages/* + apps/*), changesets and git tags. */
export function collectReleaseEvidence(rootDir, stage = 'public') {
  const dirs = [rootDir];
  for (const group of ['packages', 'apps']) {
    try {
      for (const name of fs.readdirSync(path.join(rootDir, group))) dirs.push(path.join(rootDir, group, name));
    } catch { /* no such group */ }
  }
  const manifests = dirs.map((d) => manifestAt(d, rootDir)).filter(Boolean);
  let changesets = [];
  try {
    changesets = fs.readdirSync(path.join(rootDir, '.changeset')).filter((f) => f.endsWith('.md') && f !== 'README.md');
  } catch { /* none */ }
  let tags = null;
  try {
    tags = execFileSync('git', ['-C', rootDir, 'tag', '--list'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: MAX_FILE_BYTES })
      .split('\n').map((t) => t.trim()).filter(Boolean);
  } catch { /* not a git repository */ }
  return { manifests, changesets, tags, stage };
}
