/**
 * @fileoverview Codemap Cryptographic Lock & Staleness Checker
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { safePath } from './codemap-path.js';
import { CODEMAP_DIR, codemapFolder, assertCodemapIdle, readCodemapFile } from './codemap-storage.js';

export { CODEMAP_DIR };

/**
 * Computes SHA-256 hash of a string or buffer.
 * @param {string|Buffer} content 
 * @returns {string} Hex SHA-256
 */
export function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Computes per-node file fingerprints for tracked files under each node path.
 * 
 * @param {string} repoDir 
 * @param {object} data 
 * @returns {Record<string, string>} Map of nodeId -> sha256 fingerprint
 */
export function computeNodeFingerprints(repoDir, data) {
  const out = {};
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];

  for (const n of nodes) {
    if (!n || typeof n !== 'object' || !n.id || !n.path) continue;
    const full = safePath(repoDir, n.path);
    if (!full || !fs.existsSync(full)) continue;

    let files = [];
    try {
      const gitOut = execFileSync('git', ['-C', repoDir, 'ls-files', '-z', '--', n.path], {
        encoding: 'utf8',
        timeout: 5000, stdio: ['pipe', 'pipe', 'ignore']
      });
      files = gitOut.split('\0').filter(Boolean).sort();
    } catch {
      // Fallback: single file or directory walk
      const stat = fs.statSync(full);
      if (stat.isFile()) {
        files = [n.path];
      }
    }

    const hash = crypto.createHash('sha256');
    for (const rel of files) {
      const filePath = safePath(repoDir, rel);
      if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        hash.update(Buffer.from(rel + '\0', 'utf8'));
        const fileContent = fs.readFileSync(filePath);
        hash.update(crypto.createHash('sha256').update(fileContent).digest('hex') + '\0');
      }
    }
    out[n.id] = hash.digest('hex');
  }

  return out;
}

/** Git state shared by the JSON, HTML and lock for one build. */
export function readCodemapRevision(repoDir) {
  const opts = { encoding: 'utf8', timeout: 5000, stdio: ['pipe', 'pipe', 'ignore'] };
  let commit = 'none';
  let dirty = null;
  try {
    commit = execFileSync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], opts).trim();
    const status = execFileSync('git', ['-C', repoDir, 'status', '--porcelain', '--', '.', `:(exclude)${CODEMAP_DIR}`], opts);
    dirty = Boolean(status.trim());
  } catch {
    // Git metadata is optional for a stand-alone map.
  }
  return { commit, dirty, generated_at: new Date().toISOString() };
}

/**
 * Builds the cryptographic codemap.lock object.
 * 
 * @param {string} repoDir 
 * @param {object} data 
 * @param {string} jsonText 
 * @param {string} htmlText 
 * @returns {object} Lock record
 */
export function buildCodemapLock(repoDir, data, jsonText, htmlText, revision = readCodemapRevision(repoDir)) {
  return {
    ...revision,
    ignored: [CODEMAP_DIR],
    codemap: {
      json_sha256: sha256(jsonText),
      html_sha256: sha256(htmlText),
      node_fingerprints: computeNodeFingerprints(repoDir, data),
      generator: 'repokeel codemap; staged artifacts, lock published last'
    }
  };
}

/**
 * Checks if docs/codemap is stale compared to repository code.
 * 
 * @param {string} repoDir 
 * @returns {{ stale: boolean, changedNodes: string[], reason?: string }}
 */
export function checkCodemapStale(repoDir, source) {
  try {
    const dir = codemapFolder(repoDir);
    assertCodemapIdle(dir);
    const lock = readCodemapFile(dir, 'codemap.lock');
    const lockData = JSON.parse(lock);
    const json = readCodemapFile(dir, 'codemap.json');
    const html = readCodemapFile(dir, 'codemap.html');
    if (source && !json.equals(source)) throw new Error('codemap.json changed during validation');
    if (sha256(json) !== lockData?.codemap?.json_sha256) throw new Error('codemap.json modified since lock');
    if (sha256(html) !== lockData?.codemap?.html_sha256) throw new Error('codemap.html modified since lock');
    const mapData = JSON.parse(json);
    const savedFingerprints = lockData.codemap?.node_fingerprints || {};
    const currentFingerprints = computeNodeFingerprints(repoDir, mapData);
    const changedNodes = [];

    for (const [id, fp] of Object.entries(currentFingerprints)) {
      if (savedFingerprints[id] !== fp) {
        changedNodes.push(id);
      }
    }

    for (const id of Object.keys(savedFingerprints)) {
      if (!(id in currentFingerprints) && !changedNodes.includes(id)) {
        changedNodes.push(id);
      }
    }

    if (changedNodes.length > 0) {
      return { stale: true, changedNodes, reason: `nodes changed: ${changedNodes.join(', ')}` };
    }

    // A writer may have completed while the artifacts and source were being read.
    if (!readCodemapFile(dir, 'codemap.json').equals(json)) throw new Error('codemap.json changed during validation');
    if (!readCodemapFile(dir, 'codemap.lock').equals(lock)) throw new Error('codemap.lock changed during validation');
    assertCodemapIdle(dir);
    return { stale: false, changedNodes: [] };
  } catch (err) {
    return { stale: true, changedNodes: [], reason: err.message };
  }
}
