/**
 * @fileoverview Bounded local file reads for repository evidence.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import path from 'node:path';

const MAX_README_BYTES = 1024 * 1024;
const BIGINT = { bigint: true };

function within(root, file) {
  return file === root || file.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
}

function sameVersion(a, b) {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size &&
    a.ctimeNs === b.ctimeNs && a.mtimeNs === b.mtimeNs;
}

/** With internalOnly, the caller selects the checkout and its contents cannot redirect the read outside it. */
export function readCheckedBytes(rootDir, name, limit, internalOnly) {
  const root = path.resolve(rootDir);
  const requested = path.resolve(root, name);
  const realRoot = internalOnly ? fs.realpathSync(root) : null;
  if (internalOnly && !within(root, requested) && !within(realRoot, requested)) {
    throw new Error('path is outside the checkout');
  }
  function resolveFile() {
    if (!internalOnly) return fs.realpathSync(requested);
    const parent = fs.realpathSync(path.dirname(requested));
    if (!within(realRoot, parent)) throw new Error('path is outside the checkout');
    return path.join(parent, path.basename(requested));
  }
  const file = resolveFile();
  const before = fs.lstatSync(file, BIGINT);
  if (!before.isFile()) throw new Error('expected a regular file');
  if (before.size > BigInt(limit)) throw new Error(`file exceeds ${limit} bytes`);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW);
  try {
    const start = fs.fstatSync(fd, BIGINT);
    if (!start.isFile() || !sameVersion(before, start)) throw new Error('file changed before reading');
    const size = Number(start.size);
    const bytes = Buffer.alloc(size + 1);
    let used = 0;
    while (used < bytes.length) {
      const count = fs.readSync(fd, bytes, used, bytes.length - used, used);
      if (!count) break;
      used += count;
    }
    if (used !== size || !sameVersion(start, fs.fstatSync(fd, BIGINT)) ||
        !sameVersion(start, fs.lstatSync(resolveFile(), BIGINT))) throw new Error('file changed while reading');
    return bytes.subarray(0, used);
  } finally {
    fs.closeSync(fd);
  }
}

export function readCheckedText(rootDir, name, limit, internalOnly) {
  return readCheckedBytes(rootDir, name, limit, internalOnly).toString('utf8');
}

export function readReadmeText(rootDir, name, internalOnly) {
  return readCheckedText(rootDir, name, MAX_README_BYTES, internalOnly);
}

export function readRootPackage(rootDir) {
  try {
    const bytes = readCheckedBytes(rootDir, 'package.json', 256 * 1024, true);
    const pkg = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return pkg && typeof pkg === 'object' && !Array.isArray(pkg) ? pkg : null;
  } catch {
    return null;
  }
}
