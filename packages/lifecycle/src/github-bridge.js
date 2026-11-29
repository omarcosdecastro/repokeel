/**
 * @fileoverview RepoKeel GitHub Automation Bridge
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * @typedef {Object} GitHubAuthStatus
 * @property {boolean} authenticated
 * @property {'gh-cli' | 'token' | 'none'} method
 * @property {string} [user]
 * @property {string} [details]
 */

/**
 * Checks GitHub authentication status via GitHub CLI (`gh`) or environment token.
 * @returns {GitHubAuthStatus}
 */
export function checkGitHubAuth() {
  // 1. Check gh CLI authentication
  try {
    const output = execSync('gh auth status', { stdio: 'pipe', encoding: 'utf8' });
    const userMatch = output.match(/Logged in to github\.com account ([A-Za-z0-9_-]+)/i);
    return {
      authenticated: true,
      method: 'gh-cli',
      user: userMatch ? userMatch[1] : 'authenticated-user',
      details: 'Authenticated via GitHub CLI (gh auth)'
    };
  } catch (err) {
    // Check if error output contains logged in details
    const stderr = err.stderr ? err.stderr.toString() : '';
    const stdout = err.stdout ? err.stdout.toString() : '';
    const full = `${stdout} ${stderr}`;
    const match = full.match(/Logged in to github\.com account ([A-Za-z0-9_-]+)/i);
    if (match) {
      return {
        authenticated: true,
        method: 'gh-cli',
        user: match[1],
        details: 'Authenticated via GitHub CLI'
      };
    }
  }

  // 2. Check environment tokens
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (token) {
    return {
      authenticated: true,
      method: 'token',
      user: 'token-user',
      details: 'Authenticated via GH_TOKEN / GITHUB_TOKEN environment variable'
    };
  }

  return {
    authenticated: false,
    method: 'none',
    details: 'Not authenticated. Run `gh auth login` or set GH_TOKEN environment variable.'
  };
}

/**
 * Reads topics from .github/topics.json if available.
 * @param {string} rootDir 
 * @returns {Promise<string[]>}
 */
export async function getLocalTopics(rootDir) {
  try {
    const topicsPath = path.join(rootDir, '.github', 'topics.json');
    const content = await fs.readFile(topicsPath, 'utf8');
    return JSON.parse(content);
  } catch {
    return [];
  }
}

/**
 * Checks whether the local repository has a configured git remote.
 * @param {string} rootDir 
 * @returns {string | null}
 */
export function getGitRemoteUrl(rootDir) {
  try {
    const url = execSync('git remote get-url origin', { cwd: rootDir, stdio: 'pipe', encoding: 'utf8' }).trim();
    return url;
  } catch {
    return null;
  }
}
