/**
 * @fileoverview Canonical Codemap Engine & Words vs Names Vocabulary Drift Detector
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { CODEMAP_HTML_TEMPLATE } from './codemap-template.js';
import { computeCodemapLayout } from './codemap-layout.js';
import { embedJsonSafe, renderCodemapHtml } from './codemap-render.js';
import { sha256, computeNodeFingerprints, readCodemapRevision, buildCodemapLock, checkCodemapStale } from './codemap-lock.js';
import { codemapFolder, readCodemapFile } from './codemap-storage.js';
import { safePath } from './codemap-path.js';
import { codemapRepositoryName, inferCodemap } from './codemap-infer.js';

export {
  computeCodemapLayout,
  embedJsonSafe,
  renderCodemapHtml,
  sha256,
  computeNodeFingerprints,
  readCodemapRevision,
  buildCodemapLock,
  checkCodemapStale,
  safePath,
  codemapRepositoryName,
  inferCodemap
};

export { CODEMAP_DIR, CODEMAP_FILES, publishCodemap, codemapFolder, readCodemapFile } from './codemap-storage.js';

export const EDGE_TYPES = Object.freeze([
  'imports',
  'depends_on',
  'calls',
  'reads',
  'writes',
  'publishes',
  'subscribes'
]);

export const ALIAS_SOURCES = Object.freeze([
  'README',
  'docs',
  'UI text',
  'routes',
  'issue titles',
  'commit titles'
]);

export const USER_FACING_SOURCES = Object.freeze(['UI text', 'routes']);

export const NODE_KINDS = Object.freeze([
  'ui',
  'controller',
  'shared',
  'database',
  'api',
  'infra',
  'external',
  'queue',
  'service',
  'module'
]);

export const TOP_KEYS = Object.freeze([
  'generated_at',
  'generated_from_commit',
  'scope',
  'nodes',
  'edges',
  'flows',
  'mismatches'
]);

export const MAX_NODES = 20;
export const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MiB
export const COMMIT_TITLE_LIMIT = 5000;


/**
 * Tokenizes text by splitting camelCase, snake_case, kebab-case, spaces,
 * and dropping trailing plural 's' (words > 3 chars not ending in 'ss').
 * 
 * @param {string} text 
 * @returns {Set<string>}
 */
export function tokenize(text) {
  if (!text || typeof text !== 'string') return new Set();
  const spaced = text
    .replace(/([A-Z])(?=[A-Z][a-z])/g, '$1 ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2');

  const out = new Set();
  for (const t of spaced.toLowerCase().split(/[^a-z0-9]+/)) {
    if (!t) continue;
    const norm = (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) ? t.slice(0, -1) : t;
    out.add(norm);
  }
  return out;
}

/**
 * Extracts all recognized code names for a node:
 * evidence symbols + explicit code_names + file stem.
 * 
 * @param {object} node 
 * @returns {string[]}
 */
export function extractCodeNames(node) {
  if (!node || typeof node !== 'object') return [];
  const names = [];

  if (Array.isArray(node.code_names)) {
    for (const cn of node.code_names) {
      if (typeof cn === 'string' && cn.trim()) names.push(cn.trim());
    }
  }

  if (Array.isArray(node.evidence)) {
    for (const ev of node.evidence) {
      if (ev && typeof ev.symbol === 'string' && ev.symbol.trim()) {
        names.push(ev.symbol.trim());
      }
    }
  }

  if (node.path && typeof node.path === 'string') {
    const ext = path.extname(node.path);
    const stem = path.basename(node.path, ext);
    if (stem) names.push(stem);
  }

  return [...new Set(names)];
}

/**
 * Checks if a human word matches any of the node's code names via subset tokenization.
 * 
 * @param {string} word 
 * @param {string[]} names 
 * @returns {boolean}
 */
export function wordMatches(word, names) {
  const want = tokenize(word);
  if (want.size === 0) return false;

  return names.some(name => {
    const nameTokens = tokenize(name);
    for (const w of want) {
      if (!nameTokens.has(w)) return false;
    }
    return true;
  });
}

/**
 * Finds the node owning a mismatch: explicit 'node' id,
 * or the deepest node path containing mismatch.path.
 * 
 * @param {object} mismatch 
 * @param {object[]} nodes 
 * @returns {object|null}
 */
export function mismatchOwner(mismatch, nodes) {
  if (!mismatch || !Array.isArray(nodes)) return null;
  if (mismatch.node) {
    return nodes.find(n => n && n.id === mismatch.node) || null;
  }

  const p = String(mismatch.path || '');
  const hits = nodes.filter(n => {
    if (!n || !n.path) return false;
    const np = String(n.path);
    let end = np.length;
    while (end && np[end - 1] === '/') end--;
    return p === np || p.startsWith(np.slice(0, end) + '/');
  });

  if (hits.length === 0) return null;
  hits.sort((a, b) => String(b.path).length - String(a.path).length);
  return hits[0];
}

/**
 * Derives red words and ranks mismatches by cognitive confusion blast radius.
 * Ranking criteria:
 *   - +4 if word collides with another module's code name or alias
 *   - +2 if source is user-facing (UI text, routes)
 *   - +1 per source occurrence
 * 
 * @param {object} data codemap.json payload
 * @returns {{ red: Record<string, string[]>, ranked_mismatches: object[] }}
 */
export function deriveMismatches(data) {
  const nodes = Array.isArray(data?.nodes) ? data.nodes.filter(n => n && typeof n === 'object') : [];
  const names = {};
  for (const n of nodes) {
    names[n.id] = extractCodeNames(n);
  }

  const red = {};
  for (const n of nodes) {
    const nid = n.id;
    for (const a of n.aliases || []) {
      if (a && a.word && !wordMatches(a.word, names[nid])) {
        if (!red[nid]) red[nid] = new Set();
        red[nid].add(a.word);
      }
    }
  }

  const ranked = [];
  const mismatches = Array.isArray(data?.mismatches) ? data.mismatches : [];

  for (const m of mismatches) {
    if (!m || typeof m !== 'object') continue;
    const owner = mismatchOwner(m, nodes);
    const ownerId = owner?.id;
    const others = Object.keys(names).filter(id => !ownerId || id !== ownerId);
    const wordLower = String(m.word || '').toLowerCase();

    // Check which modules have an alias matching this word
    const aliasedModules = new Set();
    for (const n of nodes) {
      for (const a of n.aliases || []) {
        if (a && String(a.word || '').toLowerCase() === wordLower) {
          aliasedModules.add(n.id);
        }
      }
    }

    // Collides if word matches another module's code name OR another module has the same alias
    const collidesWith = others.filter(id => wordMatches(wordLower, names[id]) || aliasedModules.has(id));

    // Count sources
    const matchingSources = [];
    for (const n of nodes) {
      for (const a of n.aliases || []) {
        if (a && String(a.word || '').toLowerCase() === wordLower) {
          matchingSources.push(a);
        }
      }
    }

    const hasCollision = collidesWith.length > 0;
    const isUserFacing = matchingSources.some(a => USER_FACING_SOURCES.includes(a.source));
    const score = (4 * (hasCollision ? 1 : 0)) + (2 * (isUserFacing ? 1 : 0)) + matchingSources.length;

    ranked.push({
      ...m,
      score,
      collides_with: collidesWith
    });
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return String(a.word).localeCompare(String(b.word));
  });

  const finalRed = {};
  for (const [k, v] of Object.entries(red)) {
    finalRed[k] = [...v].sort();
  }

  return {
    red: finalRed,
    ranked_mismatches: ranked
  };
}

/**
 * File cache helper for fast, memoized file reads and git commit log queries.
 */
class FileCache {
  constructor(repoDir) {
    this.repoDir = repoDir;
    this.cache = new Map();
    this._titles = null;
  }

  getText(relPath) {
    if (this.cache.has(relPath)) return this.cache.get(relPath);
    const full = safePath(this.repoDir, relPath);
    if (!full || !fs.existsSync(full)) {
      this.cache.set(relPath, null);
      return null;
    }
    try {
      const stat = fs.statSync(full);
      if (!stat.isFile() || stat.size > MAX_FILE_BYTES) {
        this.cache.set(relPath, null);
        return null;
      }
      const content = fs.readFileSync(full, 'utf8');
      this.cache.set(relPath, content);
      return content;
    } catch {
      this.cache.set(relPath, null);
      return null;
    }
  }

  getCommitTitles() {
    if (this._titles !== null) return this._titles;
    try {
      const out = execFileSync('git', ['-C', this.repoDir, 'log', `-n${COMMIT_TITLE_LIMIT}`, '--format=%s'], {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore']
      });
      this._titles = out || '';
    } catch {
      this._titles = '';
    }
    return this._titles;
  }
}

/**
 * Validates a codemap.json payload against repository ground truth.
 * 
 * @param {object} data Parsed codemap.json object
 * @param {string} repoDir Absolute path to repository root
 * @returns {{ ok: boolean, errors: string[], warnings: string[], unknown: string[], red: Record<string, string[]>, ranked_mismatches: object[] }}
 */
export function validateCodemap(data, repoDir) {
  const errors = [];
  const warnings = [];
  const unknown = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['codemap.json is not a valid JSON object'], warnings: [], unknown: [], red: {}, ranked_mismatches: [] };
  }

  for (const k of TOP_KEYS) {
    if (!(k in data)) {
      errors.append ? errors.append(`missing top-level key: ${k}`) : errors.push(`missing top-level key: ${k}`);
    }
  }

  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  if (nodes.length === 0) {
    errors.push('nodes must be a non-empty list');
  }
  if (nodes.length > MAX_NODES) {
    errors.push(`${nodes.length} nodes; group files under at most ${MAX_NODES} primary modules`);
  }

  const files = new FileCache(repoDir);
  const ids = new Set();

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n || typeof n !== 'object' || !n.id || typeof n.id !== 'string') {
      errors.push(`node #${i} needs a valid string id`);
      continue;
    }

    const nid = n.id;
    if (ids.has(nid)) {
      errors.push(`duplicate node id: ${nid}`);
    }
    ids.add(nid);

    for (const key of ['path', 'role', 'entrypoints', 'tests', 'constraints', 'evidence', 'aliases']) {
      if (!(key in n)) {
        errors.push(`node ${nid}: missing ${key}`);
      }
    }

    const full = safePath(repoDir, n.path);
    if (!full || !fs.existsSync(full)) {
      errors.push(`node ${nid}: path does not exist in the repository: ${n.path}`);
    }

    if (Array.isArray(n.tests)) {
      for (const t of n.tests) {
        const tp = safePath(repoDir, t);
        if (!tp || !fs.existsSync(tp)) {
          errors.push(`node ${nid}: test path does not exist: ${t}`);
        }
      }
    }

    if (Array.isArray(n.code_names) && full && fs.existsSync(full)) {
      const isFile = fs.statSync(full).isFile();
      const text = files.getText(n.path) || '';
      for (const cn of n.code_names) {
        if (isFile && !text.includes(String(cn))) {
          errors.push(`node ${nid}: code_name '${cn}' not found in ${n.path}`);
        } else if (!isFile) {
          errors.push(`node ${nid}: code_names need a file path; cite them as evidence instead`);
        }
      }
    }

    if (!Array.isArray(n.evidence) || n.evidence.length === 0) {
      errors.push(`node ${nid}: no evidence; cite at least one path and symbol`);
    } else {
      for (const ev of n.evidence) {
        if (!ev || typeof ev !== 'object' || !ev.path || !ev.symbol) {
          errors.push(`node ${nid}: evidence needs path and symbol`);
          continue;
        }
        const text = files.getText(ev.path);
        if (text === null) {
          errors.push(`node ${nid}: evidence file not found: ${ev.path}`);
        } else if (!text.includes(String(ev.symbol))) {
          errors.push(`node ${nid}: symbol '${ev.symbol}' not found in ${ev.path}`);
        }
      }
    }

    if (Array.isArray(n.aliases)) {
      for (const a of n.aliases) {
        if (!a || typeof a !== 'object' || !a.word) {
          errors.push(`node ${nid}: alias needs a word`);
          continue;
        }
        if (!ALIAS_SOURCES.includes(a.source)) {
          errors.push(`node ${nid}: alias '${a.word}' source must be one of ${ALIAS_SOURCES.join(', ')}`);
        }

        let found = false;
        const wordLower = String(a.word).toLowerCase();
        if (a.source === 'commit titles') {
          found = files.getCommitTitles().toLowerCase().includes(wordLower);
        } else {
          const text = files.getText(a.path);
          found = text !== null && text.toLowerCase().includes(wordLower);
        }

        if (a.unknown) {
          unknown.push(`alias '${a.word}' on ${nid} (${a.source})`);
          if (found) {
            warnings.push(`node ${nid}: alias '${a.word}' is marked unknown but was found`);
          }
        } else if (!found) {
          errors.push(`node ${nid}: alias '${a.word}' not found in ${a.path || a.source}; fix it or mark it unknown`);
        }
      }
    }
  }

  // Edges validation
  const edges = Array.isArray(data.edges) ? data.edges : [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (!e || typeof e !== 'object') {
      errors.push(`edge #${i} is not an object`);
      continue;
    }
    const label = `edge ${e.from}->${e.to}`;
    if (!ids.has(e.from)) errors.push(`${label}: from is not a valid node id`);
    if (!ids.has(e.to)) errors.push(`${label}: to is not a valid node id`);
    if (!EDGE_TYPES.includes(e.type)) {
      errors.push(`${label}: type must be one of ${EDGE_TYPES.join(', ')}`);
    }

    if (e.unknown) {
      unknown.push(`${label} (${e.type}): no source evidence`);
      if (Array.isArray(e.evidence) && e.evidence.length > 0) {
        errors.push(`${label}: an unknown edge carries no evidence`);
      }
    } else if (!Array.isArray(e.evidence) || e.evidence.length === 0) {
      errors.push(`${label}: no evidence; cite path and symbol or mark it unknown`);
    } else {
      for (const ev of e.evidence) {
        if (!ev || typeof ev !== 'object' || !ev.path || !ev.symbol) {
          errors.push(`${label}: evidence needs path and symbol`);
          continue;
        }
        const text = files.getText(ev.path);
        if (text === null) {
          errors.push(`${label}: evidence file not found: ${ev.path}`);
        } else if (!text.includes(String(ev.symbol))) {
          errors.push(`${label}: symbol '${ev.symbol}' not found in ${ev.path}`);
        }
      }
    }
  }

  // Flows validation
  const flows = Array.isArray(data.flows) ? data.flows : [];
  if (flows.length < 3 || flows.length > 5) {
    warnings.push(`${flows.length} flows; the map shows the 3-5 most important ones`);
  }

  for (let i = 0; i < flows.length; i++) {
    const f = flows[i];
    if (!f || typeof f !== 'object') {
      errors.push(`flow #${i} is not an object`);
      continue;
    }
    const fname = f.name || `#${i}`;
    for (const key of ['trigger', 'steps', 'outcome']) {
      if (!f[key]) errors.push(`flow ${fname}: missing ${key}`);
    }

    if (Array.isArray(f.steps)) {
      for (const s of f.steps) {
        const sid = (s && typeof s === 'object') ? s.node : s;
        if (!ids.has(sid)) {
          errors.push(`flow ${fname}: step '${sid}' is not a valid node id`);
        }
      }
    }
  }

  // Mismatches and red words validation
  const derived = deriveMismatches(data);
  const listed = new Set();

  if (Array.isArray(data.mismatches)) {
    for (const m of data.mismatches) {
      if (!m || typeof m !== 'object') {
        errors.push('mismatch is not an object');
        continue;
      }
      for (const key of ['word', 'code_name', 'path', 'change']) {
        if (!m[key]) errors.push(`mismatch '${m.word || 'unknown'}': missing ${key}`);
      }
      if (m.change && !['code', 'word'].includes(m.change)) {
        errors.push(`mismatch '${m.word}': change must be 'code' or 'word'`);
      }

      const text = files.getText(m.path);
      if (text === null || !text.includes(String(m.code_name))) {
        errors.push(`mismatch '${m.word}': code_name '${m.code_name}' not found in ${m.path}`);
      }

      const owner = mismatchOwner(m, nodes);
      if (!owner || !(derived.red[owner.id] || []).includes(m.word)) {
        errors.push(`mismatch '${m.word}': not a red alias of node ${owner?.id || m.path}`);
      } else {
        listed.add(`${owner.id}:${m.word}`);
      }
    }
  }

  for (const [nid, words] of Object.entries(derived.red)) {
    const node = nodes.find(n => n && n.id === nid);
    const knownWords = new Set((node?.aliases || []).filter(a => a && !a.unknown).map(a => a.word));
    for (const w of words) {
      if (knownWords.has(w) && !listed.has(`${nid}:${w}`)) {
        errors.push(`node ${nid}: red word '${w}' has no mismatches entry`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    unknown,
    ...derived
  };
}



/**
 * Audits docs/codemap/ for RepoKeel Layer B/E health scorecard.
 * 
 * @param {string} repoDir 
 * @returns {{ passed: boolean, findings: string[], metrics: object }}
 */
export function auditCodemap(repoDir) {
  const findings = [];
  let source;
  let data;
  try {
    const dir = codemapFolder(repoDir);
    if (!fs.existsSync(dir)) return { passed: true, findings, metrics: { exists: false } };
    source = readCodemapFile(dir, 'codemap.json');
    data = JSON.parse(source);
  } catch (err) {
    findings.push(`Cannot read docs/codemap/codemap.json: ${err.message}`);
    return { passed: false, findings, metrics: { exists: true, valid: false } };
  }

  const val = validateCodemap(data, repoDir);
  if (!val.ok) {
    for (const err of val.errors.slice(0, 5)) {
      findings.push(`Codemap validation error: ${err}`);
    }
  }

  const stale = checkCodemapStale(repoDir, source);
  if (stale.stale) {
    findings.push(`Codemap is stale: ${stale.reason || 'code files changed since lock'}`);
  }

  // Check for high-severity vocabulary collisions (score >= 6)
  const highSeverityMismatches = (val.ranked_mismatches || []).filter(m => m.score >= 6);
  if (highSeverityMismatches.length > 0) {
    findings.push(`Found ${highSeverityMismatches.length} critical vocabulary collisions (e.g. '${highSeverityMismatches[0].word}' collides with ${highSeverityMismatches[0].collides_with.join(', ')})`);
  }

  return {
    passed: findings.length === 0,
    findings,
    metrics: {
      exists: true,
      valid: val.ok,
      stale: stale.stale,
      nodesCount: (data?.nodes || []).length,
      redWordsCount: Object.values(val.red || {}).flat().length,
      mismatchesCount: (val.ranked_mismatches || []).length
    }
  };
}
