/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runGit } from '@repokeel/lifecycle';
import { inventory, workingFile, workingStat, workingText } from './share-snapshots.js';

function matchesHead(dir, oid) {
  const head = workingText(dir, 'HEAD')?.trimEnd();
  if (head === oid) return true;
  if (!head?.startsWith('ref: refs/heads/')) return false;
  const ref = head.slice(5);
  if (!/^refs\/heads\/[\w./-]+$/.test(ref) || ref.includes('..') ||
      ref.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock')) || ref.endsWith('.')) return false;
  const loose = workingFile(dir, ref);
  if (!loose.missing) return !loose.link && loose.bytes?.toString().trimEnd() === oid;
  return workingText(dir, 'packed-refs')?.split(/\r?\n/).includes(oid + ' ' + ref);
}

// Git follows object alternates and symlinks. Admit only a self-contained store.
function localObjects(dir, budget, depth = 0) {
  if (depth > 4) return false;
  const entries = fs.opendirSync(dir);
  try {
    for (let entry; (entry = entries.readSync());) {
      if (--budget.entries < 0 || /^alternates$/i.test(entry.name)) return false;
      if (entry.isFile()) continue;
      if (!entry.isDirectory() || !localObjects(path.join(dir, entry.name), budget, depth + 1)) return false;
    }
    return true;
  } finally {
    entries.closeSync();
  }
}

function inspect(root, rel, oid, budget, visit) {
  if (rel.includes('\\') || rel.includes(':') || !workingStat(root, rel)?.isDirectory()) return false;
  const checkout = path.join(root, rel);
  const parent = runGit(['rev-parse', '--absolute-git-dir'], root);
  const dir = path.join(parent, 'modules', rel);
  const pointer = workingText(checkout, '.git')?.replace(/\r?\n$/, '');
  // A normalized path can hide traversal through a different symlink or a missing directory.
  const pointers = [dir, path.relative(checkout, dir)].map(p => 'gitdir: ' + p.split(path.sep).join('/'));
  if (!pointers.includes(pointer) ||
      !workingStat(parent, 'modules/' + rel)?.isDirectory() || !matchesHead(dir, oid) ||
      !workingFile(dir, 'commondir').missing || !workingStat(dir, 'index')?.isFile() || !workingStat(dir, 'objects')?.isDirectory()) return false;
  const objects = path.join(dir, 'objects');
  if (!localObjects(objects, budget)) return false;

  // Isolate Git from child config, hooks, excludes, alternate refs and inherited Git overrides.
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-share-'));
  try {
    const format = oid.length === 64 ? 'sha256' : 'sha1';
    fs.mkdirSync(path.join(scratch, 'refs'));
    fs.writeFileSync(path.join(scratch, 'HEAD'), oid + '\n');
    if (format === 'sha256') fs.writeFileSync(path.join(scratch, 'config'),
      '[core]\nrepositoryFormatVersion = 1\n[extensions]\nobjectFormat = sha256\n');
    const env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))),
      GIT_DIR: scratch, GIT_WORK_TREE: checkout, GIT_INDEX_FILE: path.join(dir, 'index'),
      GIT_OBJECT_DIRECTORY: objects, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1',
      GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0'
    };
    const child = { env, format, head: oid, dir, prefix: rel };
    const files = inventory(checkout, child);
    if ((budget.files -= files.size) < 0) return false;
    // Check object availability even if the working bytes have the exact same digest.
    const ids = new Map([[oid, 'commit']]);
    for (const item of files.values()) {
      for (const s of item.snapshots) if (s.mode !== '160000') ids.set(s.oid, 'blob');
    }
    const result = spawnSync('git', ['cat-file', '--batch-check=%(objectname) %(objecttype)'], {
      env, cwd: checkout, encoding: 'utf8', timeout: 15000, input: [...ids.keys()].join('\n') + '\n'
    });
    if (result.status !== 0 || result.stderr || result.stdout !== [...ids].map(([id, type]) => id + ' ' + type + '\n').join('')) return false;
    visit(checkout, files, child);
    return true;
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

export function inspectSubmodules(root, snapshots, visit) {
  const budget = { modules: 16, files: 6000, entries: 100000 };
  for (const [rel, item] of snapshots) {
    const [index, head] = item.snapshots;
    if (index?.mode !== '160000' || head?.mode !== '160000' || index.source !== 'index' ||
        head.source !== 'HEAD' || index.oid !== head.oid || item.snapshots.length !== 2 || --budget.modules < 0) continue;
    try {
      item.inspected = inspect(root, rel, head.oid, budget, visit);
    } catch {
      // Leave the gitlink unreviewed. The normal privacy visitor emits the coverage warning.
    }
  }
}
