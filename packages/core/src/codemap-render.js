/**
 * @fileoverview Codemap HTML Template Renderer
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { CODEMAP_HTML_TEMPLATE } from './codemap-template.js';
import { computeCodemapLayout } from './codemap-layout.js';

/**
 * Escapes embedded JSON string so left-angle-bracket is replaced by \u003c.
 * Prevents untrusted repository strings from breaking out of <script> tag.
 * 
 * @param {object} payload 
 * @returns {string}
 */
export function embedJsonSafe(payload) {
  return JSON.stringify(payload, null, 1).replace(/</g, '\\u003c');
}

/**
 * Renders complete self-contained offline HTML page.
 * 
 * @param {object} data codemap.json
 * @param {object} derived derived red words and ranked mismatches
 * @param {object} lock codemap.lock
 * @param {string} repoName Name of repository
 * @returns {{ page: string, layout: object }}
 */
export function renderCodemapHtml(data, derived, lock, repoName) {
  const layout = computeCodemapLayout(data);
  const payload = {
    repo: repoName || 'Repository',
    map: data,
    derived,
    layout,
    lock: {
      commit: lock?.commit || '',
      dirty: lock?.dirty ?? null,
      generated_at: lock?.generated_at || data.generated_at || new Date().toISOString()
    }
  };

  const title = payload.repo.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const page = CODEMAP_HTML_TEMPLATE.replace(/__TITLE__|__DATA__/g, (slot) =>
    slot === '__TITLE__' ? `${title} codemap` : embedJsonSafe(payload));
  return { page, layout };
}
