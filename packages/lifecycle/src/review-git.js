/**
 * Read two committed snapshots without loading the checkout's Git configuration.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const MAX_FILES = 256;
const MAX_BLOB = 256 * 1024;
const MAX_TOTAL = 4 * 1024 * 1024;
const MAX_TREE_OUTPUT = 4 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const fail = reason => { throw new ReviewGap(reason); };
export class ReviewGap extends Error {}

function text(bytes) {
  try { return decoder.decode(bytes); } catch { fail('unsupported_encoding'); }
}

function objectStore(root) {
  const git = path.join(root, '.git');
  const objects = path.join(git, 'objects');
  if (!fs.lstatSync(git).isDirectory() || !fs.lstatSync(objects).isDirectory()) fail('unsupported_store');
  // Git follows alternates and pack/loose-object links itself. Check before exposing this store.
  const pending = [objects];
  let count = 0;
  while (pending.length) {
    const current = pending.pop();
    const dir = fs.opendirSync(current);
    try {
      for (let e; (e = dir.readSync());) {
        if (++count > 200000) fail('store_limit');
        const file = path.join(current, e.name);
        if (current === path.join(objects, 'info') && ['alternates', 'http-alternates'].includes(e.name)) fail('unsupported_store');
        if (e.isDirectory()) pending.push(file);
        else if (!e.isFile()) fail('unsupported_store');
      }
    } finally { dir.closeSync(); }
  }
  return objects;
}

function snapshot(commit, git, budget) {
  if (git(['cat-file', '-t', commit]).toString() !== 'commit\n') fail('expected_commit');
  const tree = git(['ls-tree', '-r', '-z', commit], { maxBuffer: MAX_TREE_OUTPUT });
  const files = [];
  let offset = 0;
  while (offset < tree.length) {
    const end = tree.indexOf(0, offset);
    const tab = tree.indexOf(9, offset);
    if (end < 0 || tab < offset || tab >= end) fail('invalid_tree');
    const [mode, type, oid] = tree.toString('ascii', offset, tab).split(' ');
    const rawName = tree.subarray(tab + 1, end);
    offset = end + 1;
    const name = rawName.toString('latin1');
    const workflow = /^\.github\/workflows\/[^/]+\.ya?ml$/.test(name);
    if (!workflow && !/(^|\/)action\.ya?ml$/.test(name)) continue;
    if (type !== 'blob' || !['100644','100755'].includes(mode)) fail('unsupported_entry');
    if (files.length >= MAX_FILES) fail('file_limit');
    files.push({ name, workflow, oid });
  }
  if (!files.length) return files;
  const input = files.map(f => f.oid + '\n').join('');
  const headers = git(['cat-file', '--batch-check'], { input }).toString('ascii').trimEnd().split('\n');
  const sizes = files.map(({ oid }, i) => {
    const [id, type, length] = headers[i]?.split(' ') ?? [];
    if (id !== oid || type !== 'blob' || !/^\d+$/.test(length)) fail('missing_object');
    const size = Number(length);
    if (size > MAX_BLOB) fail('blob_limit');
    budget.bytes += size;
    if (budget.bytes > MAX_TOTAL) fail('byte_limit');
    return size;
  });
  const raw = git(['cat-file', '--batch'], { input, maxBuffer: MAX_TOTAL + 65536 });
  offset = 0;
  files.forEach((file, i) => {
    const header = Buffer.from(headers[i] + '\n');
    if (!raw.subarray(offset, offset + header.length).equals(header)) fail('invalid_object');
    offset += header.length;
    const bytes = raw.subarray(offset, offset + sizes[i]);
    offset += sizes[i];
    if (bytes.length !== sizes[i] || raw[offset++] !== 10) fail('invalid_object');
    if (bytes.includes(0)) fail('unsupported_encoding');
    file.source = text(bytes);
  });
  if (offset !== raw.length) fail('invalid_object');
  return files;
}

export function readSnapshots(root, base, head) {
  const objects = objectStore(path.resolve(root));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-review-'));
  try {
    fs.mkdirSync(path.join(tmp, 'refs'));
    fs.mkdirSync(path.join(tmp, 'objects'));
    fs.writeFileSync(path.join(tmp, 'HEAD'), 'ref: refs/heads/unused\n');
    if (base.length === 64) fs.writeFileSync(path.join(tmp, 'config'),
      '[core]\nrepositoryFormatVersion = 1\n[extensions]\nobjectFormat = sha256\n');
    const env = {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
      GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull,
      GIT_OBJECT_DIRECTORY: objects, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C'
    };
    function git(args, options = {}) {
      const result = spawnSync('git', ['--git-dir', tmp, '-c', 'core.hooksPath=' + os.devNull,
        '-c', 'core.commitGraph=false', '-c', 'core.multiPackIndex=false', ...args],
      { cwd: tmp, env, timeout: 10000, maxBuffer: 65536, ...options });
      if (result.error?.code === 'ENOBUFS') fail('output_limit');
      if (result.error || result.status !== 0) fail('git_unavailable');
      return result.stdout;
    }
    const budget = { bytes: 0 };
    return [snapshot(base, git, budget), snapshot(head, git, budget)];
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
