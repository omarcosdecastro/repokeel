/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
// Read repository data without following symbolic links in the working tree.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { runGit } from '@repokeel/lifecycle';

export const MAX_BYTES = 1024 * 1024;

export function readRegular(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return { skipped: 'non-regular' };
    if (st.size > MAX_BYTES) return { skipped: 'oversized' };
    const buffer = Buffer.alloc(st.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const read = fs.readSync(fd, buffer, offset, buffer.length - offset);
      if (!read) break;
      offset += read;
    }
    if (offset !== st.size) return { skipped: 'changed during read' };
    return { bytes: buffer.subarray(0, offset) };
  } finally {
    fs.closeSync(fd);
  }
}

function verifiedPath(root, rel) {
  const parts = rel.split('/');
  if (path.isAbsolute(rel) || parts.some(p => !p || p === '.' || p === '..')) return null;
  let parent = root;
  for (const part of parts.slice(0, -1)) {
    parent = path.join(parent, part);
    if (!fs.lstatSync(parent).isDirectory()) return null;
  }
  return path.join(root, rel);
}

export function workingStat(root, rel) {
  try {
    const file = verifiedPath(root, rel);
    return file && fs.lstatSync(file);
  } catch { return null; }
}

export function localEntryExists(root, rel) {
  try {
    const normalized = path.relative(root, path.resolve(root, rel)).split(path.sep).join('/');
    if (!normalized) return true;
    const file = verifiedPath(root, normalized);
    return Boolean(file && !fs.lstatSync(file).isSymbolicLink());
  } catch { return false; }
}

export function workingFile(root, rel) {
  let present = false;
  try {
    const file = verifiedPath(root, rel);
    if (!file) return { skipped: 'invalid path or non-directory parent' };
    const stat = fs.lstatSync(file);
    present = true;
    if (stat.isSymbolicLink()) return { present, bytes: fs.readlinkSync(file, { encoding: 'buffer' }), link: true };
    if (stat.isDirectory()) return { present, skipped: 'directory' };
    return { present, ...readRegular(file) };
  } catch (error) {
    return error.code === 'ENOENT' ? { missing: true } : { present, skipped: 'unreadable' };
  }
}

export function asText(bytes) {
  if (!bytes || bytes.includes(0)) return null;
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { return null; }
}

export function workingText(root, rel) {
  const file = workingFile(root, rel);
  return file.link ? null : asText(file.bytes);
}

// Missing objects in a partial clone must produce a coverage finding without starting a fetch.
function gitEnv() {
  return { ...process.env, GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' };
}

// Git tree/index records have a fixed ASCII header and a NUL-terminated filename.
function list(root, args, env = gitEnv()) {
  const { stdout, stderr, status } = spawnSync('git', args, { cwd: root, env, maxBuffer: 16 * 1024 * 1024, timeout: 15000 });
  if (status !== 0 || stderr?.length) throw new Error('Git listing failed');
  return new TextDecoder('utf-8', { fatal: true }).decode(stdout).split('\0').filter(Boolean);
}

// Keep Git failures distinct from a directory outside a work tree.
export function workingPaths(root) {
  const { status, stdout, stderr } = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], {
    cwd: root, env: { ...gitEnv(), LC_ALL: 'C' }, encoding: 'utf8', timeout: 15000
  });
  if (status === 128 && /^fatal: not a git repository \(or any of the parent directories\): \.git(?:\r?\n|$)/.test(stderr)) return null;
  if (status !== 0 || stderr || stdout.trim() !== 'true') throw new Error('Git work tree could not be identified');
  return new Set(list(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--']));
}

export function inventory(root, child) {
  const files = new Map();
  function entry(rel) {
    if (!files.has(rel)) files.set(rel, { snapshots: [], working: false });
    return files.get(rel);
  }
  const listing = args => list(root, args, child?.env);
  const others = child ? ['ls-files', '--others', '-z'] : ['ls-files', '--others', '--exclude-standard', '-z'];
  for (const rel of listing(others)) entry(rel).working = true;
  for (const record of listing(['ls-files', '--stage', '-z'])) {
    const tab = record.indexOf('\t');
    const [mode, oid, stage] = record.slice(0, tab).split(' ');
    const item = entry(record.slice(tab + 1));
    item.working = true;
    item.snapshots.push({ source: stage === '0' ? 'index' : 'unmerged index', mode, oid });
  }
  // An empty branch has no HEAD tree. Any other failed tree listing is a coverage error.
  const head = child?.head ?? runGit(['rev-parse', '--verify', '-q', 'HEAD'], root);
  if (head) {
    for (const record of listing(['ls-tree', '-r', '-z', '--full-tree', head])) {
      const tab = record.indexOf('\t');
      const [mode, , oid] = record.slice(0, tab).split(' ');
      entry(record.slice(tab + 1)).snapshots.push({ source: 'HEAD', mode, oid });
    }
  } else {
    const ref = runGit(['symbolic-ref', '-q', 'HEAD'], root);
    if (!ref || spawnSync('git', ['show-ref', '--verify', '--quiet', ref], { cwd: root, timeout: 15000 }).status !== 1) {
      throw new Error('HEAD could not be verified');
    }
  }
  if (child) {
    if (files.size > 6000) throw new Error('Submodule inventory too large');
    let trustedIgnores = true;
    for (const [rel, item] of files) {
      if (rel.includes('\\') || rel.split('/').some(p => !p || p === '.' || p === '..' || /^\.git$/i.test(p)) ||
          item.snapshots.some(s => s.source === 'unmerged index')) throw new Error('Unsafe submodule inventory');
      if (!/(^|\/)\.gitignore$/i.test(rel)) continue;
      const pinned = item.snapshots.find(s => s.source === 'HEAD');
      const file = workingFile(root, rel);
      if (!file.bytes || file.link || pinned?.mode === '120000' || pinned?.oid !== blobId(child.format, file.bytes)) trustedIgnores = false;
    }
    // An editable exclusion must never hide new data. If rules drift, check every untracked file.
    if (trustedIgnores) {
      const selected = new Set(listing([...others, '--exclude-per-directory=.gitignore']));
      for (const [rel, item] of files) if (!item.snapshots.length && !selected.has(rel)) files.delete(rel);
    }
  }
  return files;
}

function blobId(format, bytes) {
  return createHash(format).update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
}

function blob(root, oid, env = gitEnv()) {
  const result = spawnSync('git', ['cat-file', 'blob', oid], {
    cwd: root, timeout: 15000, maxBuffer: MAX_BYTES + 1, env
  });
  if (result.error?.code === 'ENOBUFS' || result.stdout?.length > MAX_BYTES) return { skipped: 'oversized' };
  return result.status === 0 ? { bytes: result.stdout } : { skipped: 'unreadable Git object' };
}

// Identical versions of a path only need one text scan. Different Git blobs bypass checkout filters.
export function visitSnapshots(root, files, visit, child) {
  const format = child?.format ?? runGit(['rev-parse', '--show-object-format'], root);
  if (format !== 'sha1' && format !== 'sha256') throw new Error('Unknown Git object format');
  for (const [rel, item] of files) {
    const seen = new Set();
    if (item.working) {
      const file = workingFile(root, rel);
      // Git records a directory through its children, or through the submodule entry below.
      const replacedByDirectory = file.skipped === 'directory' && item.snapshots.length > 0;
      if (!file.missing && !replacedByDirectory) {
        if (file.bytes) {
          const oid = blobId(format, file.bytes);
          seen.add((file.link ? 'link:' : 'file:') + oid);
        }
        visit(rel, 'working tree', file);
      } else if (!item.snapshots.length) {
        visit(rel, 'working tree', { skipped: 'missing during scan' });
      }
    }
    for (const { source, mode, oid } of item.snapshots) {
      const link = mode === '120000';
      const key = (mode === '160000' ? 'gitlink:' : link ? 'link:' : 'file:') + oid;
      if (seen.has(key)) continue;
      seen.add(key);
      if (mode === '160000') visit(rel, source, item.inspected ? { gitlink: true } : { skipped: 'submodule' });
      else visit(rel, source, { ...blob(root, oid, child?.env), link });
    }
  }
}
