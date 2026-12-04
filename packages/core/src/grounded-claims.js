/**
 * @fileoverview Local validation of repo:// citations in repository Markdown.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { safePath } from './codemap-path.js';
import { readCheckedText } from './readme-file.js';

const MAX_CITATION_BYTES = 1024 * 1024;
const CITATION = /repo:\/\/([^\s`<>()\[\]{}"'#,;!?*|]+)(?:#([^\s`<>()\[\]{}"',;!?*|]*))?/g;
const REPOSITORY_PATH = /^[A-Za-z0-9_./-]+$/;
const LINE_RANGE = /^L(\d+)(?:-L(\d+))?$/;
const BAD_RANGE = 'Citation line range must use positive, ordered line numbers';
const BAD_PATH = 'Citation path must stay within the checkout';
const UNREADABLE_FILE = `Citation requires a readable, regular checkout file of at most ${MAX_CITATION_BYTES} bytes`;

function inspectFile(baseDir, candidate) {
  try {
    const text = readCheckedText(baseDir, candidate, MAX_CITATION_BYTES, true);
    let lineCount = 1;
    for (let next = text.indexOf('\n'); next !== -1; next = text.indexOf('\n', next + 1)) {
      lineCount++;
    }
    return { lineCount };
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return { missing: true };
    return { error: UNREADABLE_FILE };
  }
}

/**
 * Extracts and verifies repo:// citations in Markdown.
 * @param {string} content
 * @param {string} baseDir
 * @returns {Promise<Array<{ raw: string, filePath: string, startLine?: number, endLine?: number, valid: boolean, error?: string }>>}
 */
export async function verifyGroundedClaims(content, baseDir) {
  const claims = [];
  const checkedFiles = new Map();

  for (const [raw, filePath, fragment] of content.matchAll(CITATION)) {
    const range = fragment === undefined ? null : LINE_RANGE.exec(fragment.replace(/\.$/, ''));
    const startLine = range ? Number(range[1]) : undefined;
    const endLine = range?.[2] === undefined ? startLine : Number(range[2]);
    const claim = { raw, filePath, startLine, endLine, valid: false, error: undefined };
    if (fragment !== undefined && (!Number.isSafeInteger(startLine) || startLine < 1 ||
      !Number.isSafeInteger(endLine) || endLine < startLine)) {
      claim.error = BAD_RANGE;
      claims.push(claim);
      continue;
    }

    const candidate = REPOSITORY_PATH.test(filePath) && safePath(baseDir, filePath);
    if (!candidate) {
      claim.error = BAD_PATH;
      claims.push(claim);
      continue;
    }

    if (!checkedFiles.has(candidate)) checkedFiles.set(candidate, inspectFile(baseDir, candidate));
    const { lineCount, missing, error } = checkedFiles.get(candidate);
    if (missing) {
      claim.error = `Referenced file '${filePath}' does not exist on disk`;
    } else if (error) {
      claim.error = error;
    } else if (endLine > lineCount) {
      claim.error = `Line range #L${startLine}-L${endLine} exceeds file line count (${lineCount}) in ${filePath}`;
    } else {
      claim.valid = true;
    }
    claims.push(claim);
  }

  return claims;
}
