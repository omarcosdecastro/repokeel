/**
 * @fileoverview Demo utility library for RepoKeel showcases.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Formats a repository name and its governance stage into a display label.
 * @param {string} name 
 * @param {string} stage 
 * @returns {string}
 */
export function formatRepositoryLabel(name, stage) {
  if (!name) throw new Error('Repository name is required');
  const normalizedStage = (stage || 'seed').toUpperCase();
  return `[${normalizedStage}] ${name}`;
}
