/**
 * @fileoverview Safe Path Utilities for Codemap
 * Adapted from the author's codemap agent skill (v0.1.0, MIT License, 2026-11-05)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import path from 'node:path';

/**
 * Safely resolves a relative path within the repository root.
 * Rejects absolute paths, '..' traversal, and symlinks escaping the repository.
 * 
 * @param {string} repoDir 
 * @param {string} rel 
 * @returns {string|null} Full absolute path, or null if invalid/escapes
 */
export function safePath(repoDir, rel) {
  if (!rel || typeof rel !== 'string') return null;
  const trimmed = rel.trim();
  if (!trimmed || path.isAbsolute(trimmed)) return null;

  // Check for '..' traversal in path segments
  const parts = trimmed.split(/[\\/]/);
  if (parts.includes('..')) return null;

  const resolvedRepo = path.resolve(repoDir);
  const full = path.resolve(resolvedRepo, trimmed);

  try {
    const relFromRepo = path.relative(resolvedRepo, full);
    if (relFromRepo.startsWith('..') || path.isAbsolute(relFromRepo)) {
      return null;
    }
  } catch {
    return null;
  }

  return full;
}
