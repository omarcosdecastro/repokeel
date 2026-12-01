/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import path from 'node:path';
import { safePath } from './codemap-path.js';
import { headingSlugs } from './markdown-gfm.js';
import { markdownLinks, destination } from './markdown-links.js';
import { readCheckedText } from './readme-file.js';

const MAX_LINKED_DOC_BYTES = 32 * 1024 * 1024;

/**
 * Extracts relative markdown links and checks if they exist on disk, including verifying
 * in-page heading anchors (#target-anchor) when referencing markdown files.
 * Adapted from Docusaurus brokenLinks algorithm.
 * @param {string} content
 * @param {string} baseDir
 * @param {(link: string) => void} [onUncheckedLink] Receives out-of-scope or unreadable destinations.
 * @returns {Promise<string[]>} List of broken relative link paths
 */
export async function findBrokenRelativeLinks(content, baseDir, onUncheckedLink) {
  const brokenLinks = [];
  const root = path.resolve(baseDir);
  let realRoot;
  let headings;
  const linkedHeadings = new Map();
  for (const link of markdownLinks(content)) {
    if (!link.target || link.close === link.start + 1) continue;
    const rawLink = destination(content, link.target);
    // Ignore external URLs and mailto
    if (/^(https?:\/\/|mailto:)/i.test(rawLink)) continue;

    const hash = rawLink.indexOf('#');
    const beforeFragment = hash < 0 ? rawLink : rawLink.slice(0, hash);
    const [cleanPath] = beforeFragment.split('?', 1);
    let anchor = hash < 0 ? '' : rawLink.slice(hash + 1);
    try { anchor = decodeURIComponent(anchor); } catch { /* A literal % can occur in an explicit anchor. */ }
    anchor = anchor.toLowerCase();

    if (!cleanPath) {
      if (!anchor) continue;
      headings ??= headingSlugs(content);
      if (!headings.has(anchor)) {
        brokenLinks.push(rawLink);
      }
      continue;
    }

    const relative = path.relative(root, path.resolve(root, cleanPath));
    const candidate = safePath(root, relative || '.');
    if (!candidate) { onUncheckedLink?.(rawLink); continue; }
    let resolved;
    try {
      resolved = fs.realpathSync(candidate);
      realRoot ??= fs.realpathSync(root);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') brokenLinks.push(rawLink);
      else onUncheckedLink?.(rawLink);
      continue;
    }
    if (!safePath(realRoot, path.relative(realRoot, resolved) || '.')) {
      onUncheckedLink?.(rawLink);
      continue;
    }
    if (!anchor || !/\.(md|markdown)$/i.test(cleanPath)) continue;
    try {
      if (!linkedHeadings.has(resolved)) {
        const text = readCheckedText(root, resolved, MAX_LINKED_DOC_BYTES, true);
        linkedHeadings.set(resolved, headingSlugs(text));
      }
    } catch {
      onUncheckedLink?.(rawLink);
      continue;
    }
    if (!linkedHeadings.get(resolved).has(anchor)) brokenLinks.push(rawLink);
  }

  return brokenLinks;
}
