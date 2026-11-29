/**
 * @fileoverview RepoKeel Skill Entry Point
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Returns the raw content of SKILL.md.
 * @returns {Promise<string>}
 */
export async function getSkillDefinition() {
  const skillPath = path.resolve(__dirname, '../SKILL.md');
  return fs.readFile(skillPath, 'utf8');
}
