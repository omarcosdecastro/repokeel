/**
 * @fileoverview RepoKeel Core Plan Applier
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Applies a plan safely, supporting --preview or --write.
 * @param {import('./types.js').PlanResult} plan 
 * @param {Object} options
 * @param {string} options.rootDir Target directory
 * @param {boolean} [options.preview=false] Write into .repokeel/preview
 * @param {boolean} [options.write=false] Write directly to project
 * @returns {Promise<{ mode: 'preview' | 'write', filesWritten: string[] }>}
 */
export async function applyPlan(plan, options) {
  if (!options.preview && !options.write) {
    throw new Error('Safety check: You must explicitly pass --preview (to stage in .repokeel/preview) or --write (to apply directly).');
  }

  const mode = options.preview ? 'preview' : 'write';
  const targetBase = options.preview 
    ? path.join(options.rootDir, '.repokeel', 'preview') 
    : path.resolve(options.rootDir);

  const filesWritten = [];
  const skipped = [];
  const backups = [];
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupBase = path.join(path.resolve(options.rootDir), '.repokeel', 'backup', stamp);
  const base = path.resolve(targetBase);

  for (const file of plan.files) {
    const destination = path.resolve(base, file.relativePath);
    // Defense in depth: a plan path must stay inside the target folder.
    if (!destination.startsWith(base + path.sep)) {
      throw new Error(`Refusing to write outside ${base}: ${file.relativePath}`);
    }
    // Write mode keeps files the plan marks noop (existing governance text).
    if (mode === 'write' && file.action === 'noop') {
      skipped.push(file.relativePath);
      continue;
    }
    // Write mode never loses the original: copy it to .repokeel/backup/<time>/ before replacing it.
    if (mode === 'write') {
      let original = null;
      try { original = await fs.readFile(destination); } catch { original = null; }
      if (original !== null && !original.equals(Buffer.from(file.content, 'utf8'))) {
        const copy = path.join(backupBase, file.relativePath);
        await fs.mkdir(path.dirname(copy), { recursive: true });
        await fs.writeFile(copy, original);
        backups.push(copy);
      }
    }
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, file.content, 'utf8');
    filesWritten.push(destination);
  }

  return {
    mode,
    filesWritten,
    skipped,
    backups
  };
}
