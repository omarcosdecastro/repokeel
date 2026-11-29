/**
 * @fileoverview Codemap Cryptographic Lock & Staleness Checker
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { safePath } from './codemap-path.js';

export const CODEMAP_DIR = 'docs/codemap';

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
        stdio: ['pipe', 'pipe', 'ignore']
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
      const filePath = path.resolve(repoDir, rel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        hash.update(Buffer.from(rel + '\0', 'utf8'));
        const fileContent = fs.readFileSync(filePath);
        hash.update(crypto.createHash('sha256').update(fileContent).digest('hex') + '\0');
      }
    }
    out[n.id] = hash.digest('hex');
  }

  return out;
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
export function buildCodemapLock(repoDir, data, jsonText, htmlText) {
  let commit = 'none';
  let dirty = false;

  try {
    commit = execFileSync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
    const status = execFileSync('git', ['-C', repoDir, 'status', '--porcelain'], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
    dirty = status.split('\n').some(l => l && !l.includes(CODEMAP_DIR));
  } catch {
    // Git not available or repo uninitialized
  }

  const now = new Date().toISOString();
  return {
    commit,
    dirty,
    generated_at: now,
    ignored: [CODEMAP_DIR],
    codemap: {
      json_sha256: sha256(jsonText),
      html_sha256: sha256(htmlText),
      node_fingerprints: computeNodeFingerprints(repoDir, data),
      generator: 'repokeel codemap; the three files are written together'
    }
  };
}

/**
 * Checks if docs/codemap is stale compared to repository code.
 * 
 * @param {string} repoDir 
 * @returns {{ stale: boolean, changedNodes: string[], reason?: string }}
 */
export function checkCodemapStale(repoDir) {
  const jsonPath = path.join(repoDir, CODEMAP_DIR, 'codemap.json');
  const lockPath = path.join(repoDir, CODEMAP_DIR, 'codemap.lock');

  if (!fs.existsSync(jsonPath) || !fs.existsSync(lockPath)) {
    return { stale: true, changedNodes: [], reason: 'codemap files missing' };
  }

  let lockData;
  let mapData;
  try {
    lockData = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    mapData = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  } catch (err) {
    return { stale: true, changedNodes: [], reason: `parse error: ${err.message}` };
  }

  const currentJsonSha = sha256(fs.readFileSync(jsonPath, 'utf8'));
  if (lockData.codemap?.json_sha256 !== currentJsonSha) {
    return { stale: true, changedNodes: [], reason: 'codemap.json modified since lock' };
  }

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

  return { stale: false, changedNodes: [] };
}
