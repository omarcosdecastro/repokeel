/**
 * @fileoverview Repository path containment for evidence files
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * Returns a repository-relative path as an absolute path, including missing leaves.
 * Rejects escaping links and traversal in each existing path component.
 */
export function safePath(repoDir, rel) {
  if (typeof rel !== 'string' || !rel.trim() || rel.includes('\0')) return null;
  const trimmed = rel.trim();
  if (path.isAbsolute(trimmed) || path.win32.isAbsolute(trimmed) || /^[a-z]:/i.test(trimmed)) return null;
  if (trimmed.split(/[\\/]/).includes('..')) return null;

  const repo = path.resolve(repoDir);
  const full = path.resolve(repo, trimmed);
  const components = path.relative(repo, full).split(path.sep).filter(Boolean);
  let realRepo;
  try {
    realRepo = fs.realpathSync(repo);
  } catch (error) {
    return error.code === 'ENOENT' ? full : null;
  }

  let current = repo;
  for (const component of components) {
    current = path.join(current, component);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      return error.code === 'ENOENT' ? full : null;
    }
    if (stat.isSymbolicLink()) {
      try {
        const relative = path.relative(realRepo, fs.realpathSync(current));
        if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return null;
      } catch {
        return null;
      }
    }
  }
  return full;
}
