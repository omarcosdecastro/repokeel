/**
 * @fileoverview Infers a starter codemap from local declarations
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import { safePath } from './codemap-path.js';

const MAX_MODULES = 12;
const MAX_SOURCE_BYTES = 256 * 1024;
const PACKAGE_NAME = /^(?:@[a-z\d_-][a-z\d._-]*\/)?[a-z\d_-][a-z\d._-]*$/i;
const WORKSPACE_RANGE = /^workspace:(?:[*^~]|[~^]?\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)$/;

function readText(repoDir, relative) {
  const rootManifest = relative === 'package.json';
  const file = rootManifest ? path.join(repoDir, 'package.json') : safePath(repoDir, relative);
  if (!file) return null;
  let fd;
  try {
    const stat = rootManifest ? fs.lstatSync(file) : fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_SOURCE_BYTES) return null;
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | (rootManifest ? fs.constants.O_NOFOLLOW : 0));
    if (!fs.fstatSync(fd).isFile()) return null;
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, null);
      if (count === 0) break;
      offset += count;
    }
    if (offset > stat.size) return null;
    return bytes.toString('utf8', 0, offset);
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function memberEvidence(text, key, value) {
  const quoted = part => JSON.stringify(part).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${quoted(key)}\\s{0,24}:\\s{0,24}${quoted(value)}`).exec(text)?.[0];
}

function manifestRecord(repoDir, directory) {
  const file = path.posix.join(directory, 'package.json');
  const text = readText(repoDir, file);
  if (!text) return null;
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    return null;
  }
  const name = manifest?.name;
  if (typeof name !== 'string' || name.length > 214 || !PACKAGE_NAME.test(name)) return null;
  const symbol = memberEvidence(text, 'name', name);
  return symbol ? { directory, file, text, manifest, name, symbol } : null;
}

/** Never publish the local checkout name as a repository label. */
export function codemapRepositoryName(repoDir) {
  return manifestRecord(repoDir, '.')?.name ?? 'Repository';
}

function regularFile(repoDir, relative) {
  const file = safePath(repoDir, relative);
  if (!file) return false;
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function manifestEntrypoints(record, repoDir) {
  const { directory, manifest } = record;
  const bin = typeof manifest.bin === 'string' ? [manifest.bin] : Object.values(manifest.bin || {});
  const exports = manifest.exports;
  const candidates = [manifest.main, typeof exports === 'string' ? exports : exports?.['.'], ...bin];
  const paths = new Set();
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate || candidate !== candidate.trim()) continue;
    if (candidate.split('/').includes('..') || candidate.includes('\\') || candidate.includes('\0')) continue;
    if (path.isAbsolute(candidate) || /^[a-z]:/i.test(candidate)) continue;
    const relative = path.posix.join(directory, candidate);
    if (regularFile(repoDir, relative)) paths.add(relative);
  }
  return [...paths].sort();
}

function workspaceRecords(evidence, repoDir) {
  if (!evidence?.isMonorepo || !Array.isArray(evidence.workspacePackages)) return [];
  const directories = new Set();
  for (const name of evidence.workspacePackages) {
    if (typeof name !== 'string' || !name || !name.split('/').every(part => /^[a-z\d_-][a-z\d._-]*$/i.test(part))) continue;
    directories.add(name.includes('/') ? name : `packages/${name}`);
  }
  const records = [];
  for (const directory of [...directories].sort()) {
    const record = manifestRecord(repoDir, directory);
    if (record) records.push(record);
    if (records.length === MAX_MODULES) break;
  }
  return records;
}

function workspaceEdges(records) {
  const packages = new Map();
  for (const record of records) {
    packages.set(record.name, packages.has(record.name) ? null : record);
  }
  const edges = [];
  for (const record of records) {
    const dependencies = record.manifest.dependencies;
    if (!dependencies || typeof dependencies !== 'object' || Array.isArray(dependencies)) continue;
    for (const [name, version] of Object.entries(dependencies).sort(([left], [right]) => left.localeCompare(right))) {
      const target = packages.get(name);
      if (!target || target === record || typeof version !== 'string' || !WORKSPACE_RANGE.test(version)) continue;
      const symbol = memberEvidence(record.text, name, version);
      if (symbol) edges.push({ from: record.id, to: target.id, type: 'depends_on', evidence: [{ path: record.file, symbol }] });
    }
  }
  return edges;
}

function sourceNode(repoDir) {
  for (const file of ['src/index.js', 'src/main.js', 'index.js', 'lib/index.js']) {
    const text = readText(repoDir, file);
    if (!text) continue;
    // A leading declaration can be recognized without attempting to parse the whole module.
    const code = text.replace(/^(?:\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|#![^\r\n]*)*/, '');
    const declaration = /^export\s+(?:(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var)\s+([a-zA-Z_$][\w$]*)|\*(?:\s+as\s+[a-zA-Z_$][\w$]*)?\s+from\s+(['"])([^'"\\\r\n]+)\2)/.exec(code);
    if (!declaration) continue;
    return {
      id: 'core', label: path.posix.basename(file), kind: 'module', boundary: 'project', path: file,
      role: 'Exporting JavaScript module', entrypoints: [file], tests: [], constraints: [],
      evidence: [{ path: file, symbol: declaration[0] }], aliases: []
    };
  }
  return null;
}

/** Infers declarations and direct workspace dependencies from bounded local evidence. */
export function inferCodemap(evidence, repoDir) {
  const workspace = workspaceRecords(evidence, repoDir);
  const boundary = workspace.length ? { id: 'packages', label: 'Workspace packages' } : { id: 'project', label: 'Project' };
  const singlePackage = workspace.length ? null : manifestRecord(repoDir, '.');
  const records = singlePackage ? [singlePackage] : workspace;
  const ids = new Set(Object.getOwnPropertyNames(Object.prototype));
  const nodes = records.map(record => {
    const base = workspace.length ? path.posix.basename(record.directory) : 'core';
    let id = base;
    for (let suffix = 2; ids.has(id); suffix++) id = `${base}-${suffix}`;
    ids.add(id);
    record.id = id;
    const { description } = record.manifest;
    return {
      id, label: record.name, kind: 'module', boundary: boundary.id, path: record.file,
      role: typeof description === 'string' && description.trim() && description.length <= 300 ? description : 'Package declaration',
      entrypoints: manifestEntrypoints(record, repoDir), tests: [], constraints: [],
      evidence: [{ path: record.file, symbol: record.symbol }], aliases: []
    };
  });
  if (nodes.length === 0) {
    const node = sourceNode(repoDir);
    if (node) nodes.push(node);
  }
  return {
    generated_at: new Date().toISOString(), generated_from_commit: '', scope: nodes.map(node => node.path),
    boundaries: nodes.length ? [boundary] : [], nodes, edges: workspaceEdges(records), flows: [], mismatches: []
  };
}
