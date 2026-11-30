/**
 * @fileoverview Publish the codemap using staged files and a shared writer marker.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import path from 'node:path';

export const CODEMAP_DIR = 'docs/codemap';
export const CODEMAP_FILES = Object.freeze(['codemap.json', 'codemap.html', 'codemap.lock']);
const WRITER = '.repokeel-codemap-write';
const MAX_ARTIFACT_BYTES = 32 * 1024 * 1024;

export function codemapFolder(repoDir, create = false) {
  let dir = path.resolve(repoDir);
  for (const part of CODEMAP_DIR.split('/')) {
    dir = path.join(dir, part);
    if (create) fs.mkdirSync(dir, { recursive: true });
    const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) throw new Error(`Expected a directory, not a link or file: ${dir}`);
  }
  return dir;
}

export function assertCodemapIdle(dir) {
  if (fs.lstatSync(path.join(dir, WRITER), { throwIfNoEntry: false })) {
    throw new Error(`Codemap publication in progress or interrupted. Inspect ${path.join(dir, WRITER)} before retrying.`);
  }
}

export function readCodemapFile(dir, name) {
  if (!CODEMAP_FILES.includes(name)) throw new Error('Unknown codemap filename');
  const file = path.join(dir, name);
  if (!fs.lstatSync(file).isFile()) throw new Error(`Expected a regular codemap file: ${file}`);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_ARTIFACT_BYTES) {
      throw new Error(`Expected a regular codemap file of at most ${MAX_ARTIFACT_BYTES} bytes: ${file}`);
    }
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function stageFile(file, text, temporary, mode) {
  const fd = fs.openSync(file, 'wx', mode);
  temporary.add(file);
  try {
    fs.writeFileSync(fd, text);
  } finally {
    fs.closeSync(fd);
  }
}

// Build publishes the lock last. Draft inference uses the same exclusion protocol.
// Readers reject the marker, including one left behind by a crash or failed rollback.
export function publishCodemap(repoDir, { json, html, lock }, originalSource) {
  const draft = html === undefined && lock === undefined;
  const contents = draft ? [json] : [json, html, lock];
  if (contents.some(text => typeof text !== 'string' || Buffer.byteLength(text) > MAX_ARTIFACT_BYTES)) {
    throw new Error('Codemap publication has an invalid or oversized artifact');
  }
  const dir = codemapFolder(repoDir, draft);
  const stage = path.join(dir, WRITER);
  try {
    fs.mkdirSync(stage, { mode: 0o700 });
  } catch (err) {
    if (err.code === 'EEXIST') assertCodemapIdle(dir);
    throw err;
  }

  const prepared = [];
  const temporary = new Set();
  const published = [];
  let keepForRecovery = false;
  try {
    // Keep rollback copies out of the user's Git index after an interruption.
    stageFile(path.join(stage, '.gitignore'), '*\n', temporary);
    if (!draft && !readCodemapFile(dir, 'codemap.json').equals(originalSource)) {
      throw new Error('codemap.json changed during build. Re-run the build.');
    }
    for (const [index, text] of contents.entries()) {
      const name = CODEMAP_FILES[index];
      const dest = path.join(dir, name);
      const staged = path.join(stage, name);
      const stat = fs.lstatSync(dest, { throwIfNoEntry: false });
      if (stat && (!stat.isFile() || stat.size > MAX_ARTIFACT_BYTES)) {
        throw new Error(`Refusing to replace a non-regular or oversized codemap file: ${dest}`);
      }
      const backup = stat ? path.join(stage, name + '.previous') : undefined;
      if (backup) {
        fs.copyFileSync(dest, backup, fs.constants.COPYFILE_EXCL);
        temporary.add(backup);
      }
      stageFile(staged, text, temporary, stat?.mode);
      prepared.push({ staged, dest, backup });
    }
    for (const item of prepared) {
      fs.renameSync(item.staged, item.dest);
      published.push(item);
    }
  } catch (err) {
    try {
      for (const { dest, backup } of published.reverse()) {
        if (backup) fs.renameSync(backup, dest);
        else fs.unlinkSync(dest);
      }
    } catch (restoreError) {
      keepForRecovery = true;
      throw new Error(`${err.message}. Rollback failed: ${restoreError.message}. Inspect ${stage}.`);
    }
    throw err;
  } finally {
    if (!keepForRecovery) {
      for (const file of [...temporary].reverse()) fs.rmSync(file, { force: true });
      fs.rmdirSync(stage);
    }
  }
}
