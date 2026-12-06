/**
 * @fileoverview RepoKeel Core Plan Applier
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import path from 'node:path';
import { STAGE_FILE_MATRIX } from '@repokeel/governance';
import { isProjectLicenseName } from './project-license.js';
import { PQC_PROFILES } from './pqc-profiles.js';
import { PQC_PLAN_PATH } from './pqc-lifecycle.js';
import { readCheckedBytes } from './readme-file.js';
import { safePath } from './codemap-path.js';

// The matrix also identifies governance paths in plans saved by earlier versions.
const governancePaths = new Set([...Object.values(STAGE_FILE_MATRIX).flat(), PQC_PLAN_PATH].map(name => name.toLowerCase()));

const starterPaths = new Set(Object.values(PQC_PROFILES).map(profile => profile.file));

async function statIfPresent(file) {
  try {
    return await fs.lstat(file);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

// Create and inspect one component at a time so an existing directory symlink is never followed.
async function ensureDirectory(base, dir) {
  let current = base;
  for (const part of path.relative(base, dir).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      await fs.mkdir(current);
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
    if (!(await fs.lstat(current)).isDirectory()) throw new Error(`Expected a directory, not a link or file: ${current}`);
  }
}

function checkPlan(root, files) {
  const paths = new Set();
  for (const file of files) {
    const target = safePath(root, file.relativePath);
    if (!target || target === root) throw new Error(`Refusing to write outside ${root}: ${file.relativePath}`);
    const relative = path.relative(root, target);
    const parts = relative.split(path.sep);
    if ((relative !== file.relativePath && parts.join('/') !== file.relativePath) || parts[0].toLowerCase() === '.repokeel') {
      throw new Error(`Invalid or reserved plan path: ${file.relativePath}`);
    }
    if (paths.has(target)) throw new Error(`Duplicate plan path: ${file.relativePath}`);
    if (typeof file.content !== 'string') throw new Error(`Expected text content for ${file.relativePath}`);
    paths.add(target);
  }
}

async function publishPreview(files, state) {
  const preview = path.join(state, 'preview');
  const previous = await statIfPresent(preview);
  if (previous && !previous.isDirectory()) throw new Error(`Expected a preview directory: ${preview}`);
  const stage = await fs.mkdtemp(path.join(state, '.preview-'));
  let archivedPreview;
  try {
    for (const file of files) {
      const target = path.join(stage, file.relativePath);
      await ensureDirectory(stage, path.dirname(target));
      await fs.writeFile(target, file.content, { flag: 'wx' });
    }
    if (previous) {
      const history = path.join(state, 'preview-history');
      await ensureDirectory(state, history);
      const archive = await fs.mkdtemp(path.join(history, 'snapshot-'));
      archivedPreview = path.join(archive, 'preview');
      await fs.rename(preview, archivedPreview);
    }
    try {
      await fs.rename(stage, preview);
    } catch (err) {
      if (archivedPreview) {
        try {
          if (await statIfPresent(preview)) throw new Error('destination is occupied');
          await fs.rename(archivedPreview, preview);
        } catch (restoreError) {
          throw new Error(`Preview publication failed (${err.message}). Previous preview at ${archivedPreview}: ${restoreError.message}`);
        }
      }
      throw err;
    }
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
  return {
    mode: 'preview', filesWritten: files.map(file => path.join(preview, file.relativePath)), skipped: [], backups: [],
    ...(archivedPreview && { archivedPreview })
  };
}

async function readOriginal(target, guardedRoot) {
  const stat = await statIfPresent(target);
  if (!stat) return null;
  if (!stat.isFile()) throw new Error(`Refusing to replace a link or non-regular file: ${target}`);
  if (guardedRoot) {
    // Keep a replaced or concurrently growing input bounded during both precondition checks.
    const bytes = readCheckedBytes(guardedRoot, target, 128 * 1024, true);
    return { bytes, mode: stat.mode & 0o777, ino: stat.ino, dev: stat.dev };
  }
  const handle = await fs.open(target, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    if (!opened.isFile()) throw new Error(`Expected a regular file: ${target}`);
    return { bytes: await handle.readFile(), mode: opened.mode & 0o777, ino: opened.ino, dev: opened.dev };
  } finally {
    await handle.close();
  }
}

async function writeProject(files, root, state) {
  const filesWritten = [];
  const skipped = [];
  const backups = [];
  let backupBase;
  for (const file of files) {
    if (file.action === 'noop') {
      skipped.push(file.relativePath);
      continue;
    }
    const target = path.join(root, file.relativePath);
    const parent = path.dirname(target);
    await ensureDirectory(root, parent);
    const license = isProjectLicenseName(file.relativePath);
    const keepExisting = license || governancePaths.has(file.relativePath.toLowerCase()) ||
      (starterPaths.has(file.relativePath.toLowerCase()) && file.expectedSha256 === undefined);
    if (license && (await fs.readdir(root, { withFileTypes: true })).some(
      entry => (entry.isFile() || entry.isSymbolicLink()) && isProjectLicenseName(entry.name)
    )) {
      skipped.push(file.relativePath);
      continue;
    }
    // For governance, publish only by exclusive link. Never read or replace an existing target.
    const guardedRoot = file.expectedSha256 === undefined ? undefined : root;
    const original = keepExisting ? null : await readOriginal(target, guardedRoot);
    if (file.expectedSha256 !== undefined && (!original ||
        createHash('sha256').update(original.bytes).digest('hex') !== file.expectedSha256)) {
      throw new Error('Reviewed file changed. Preview the migration again.');
    }
    const bytes = Buffer.from(file.content);
    if (!original || !original.bytes.equals(bytes)) {
      if (original) {
        if (!backupBase) {
          const backupsDir = path.join(state, 'backup');
          await ensureDirectory(root, backupsDir);
          const stamp = new Date().toISOString().replace(/[:.]/g, '-');
          backupBase = await fs.mkdtemp(path.join(backupsDir, stamp + '-'));
        }
        const copy = path.join(backupBase, file.relativePath);
        await ensureDirectory(root, path.dirname(copy));
        await fs.writeFile(copy, original.bytes, { flag: 'wx', mode: 0o600 });
        backups.push(copy);
      }
      const stage = await fs.mkdtemp(path.join(parent, '.repokeel-write-'));
      try {
        const ready = path.join(stage, 'ready');
        await fs.writeFile(ready, bytes, { mode: original?.mode });
        if (original) {
          await fs.chmod(ready, original.mode);
          const current = await readOriginal(target, guardedRoot);
          if (!current || current.ino !== original.ino || current.dev !== original.dev || !current.bytes.equals(original.bytes)) {
            throw new Error(`Original changed during apply: ${target}`);
          }
          await fs.rename(ready, target);
        } else {
          try {
            await fs.link(ready, target);
          } catch (err) {
            if (!keepExisting || err.code !== 'EEXIST') throw err;
            skipped.push(file.relativePath);
            continue;
          }
        }
      } finally {
        await fs.rm(stage, { recursive: true, force: true });
      }
    }
    filesWritten.push(target);
  }
  return { mode: 'write', filesWritten, skipped, backups };
}

/**
 * Applies a plan in preview or write mode. A new preview archives the previous tree in preview-history.
 * Write mode publishes each file separately and keeps changed originals under .repokeel/backup.
 * @param {import('./types.js').PlanResult} plan
 * @param {{rootDir: string, preview?: boolean, write?: boolean}} options
 */
export async function applyPlan(plan, options) {
  if (!options.preview && !options.write) {
    throw new Error('Safety check: You must explicitly pass --preview (to stage in .repokeel/preview) or --write (to apply directly).');
  }
  const root = path.resolve(options.rootDir);
  if (!(await fs.lstat(root)).isDirectory()) throw new Error(`Expected a project directory: ${root}`);
  checkPlan(root, plan.files);
  const state = path.join(root, '.repokeel');
  await ensureDirectory(root, state);
  const lock = path.join(state, 'apply.lock');
  try {
    await fs.mkdir(lock);
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    throw new Error(`Apply lock exists at ${lock}. Retry after the active apply finishes. If it was interrupted, inspect the lock and preview-history before removing the lock.`);
  }
  try {
    return options.preview ? await publishPreview(plan.files, state) : await writeProject(plan.files, root, state);
  } finally {
    await fs.rmdir(lock);
  }
}
