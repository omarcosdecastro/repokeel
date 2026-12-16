/**
 * @fileoverview One read-only way to call `gh` and `git`: argv arrays (never a shell string),
 * a timeout, and errors classified so "no permission" never reads as "feature off".
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { execFileSync } from 'node:child_process';

export const OWNER_REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

/** Accepts owner/name, a github.com URL or a git remote; returns "owner/name" or null. */
export function parseRepoSlug(input) {
  const s = String(input || '').trim();
  if (!s || s.length > 300) return null;
  if (OWNER_REPO.test(s)) return validSlug(s) ? s : null;
  const url = s.replace(/^(https?:\/\/github\.com\/[^/\s]+\/[^/\s#?]+)[/#?].*$/i, '$1');
  const remote = parseGithubRemote(url);
  return remote ? `${remote.owner}/${remote.repo}` : null;
}

function validSlug(slug) {
  return OWNER_REPO.test(slug) && !slug.includes('..') && !slug.endsWith('/.');
}

export function parseGithubRemote(input) {
  if (typeof input !== 'string' || input.length > 300) return null;
  const match = /^(?:(?:https?:\/\/|ssh:\/\/(?:git@)?)github\.com\/|git@github\.com:)([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(input);
  if (!match || !validSlug(`${match[1]}/${match[2]}`)) return null;
  return { owner: match[1], repo: match[2] };
}

/**
 * Runs gh with argv. Result: {ok, data, text, status}; status is 'ok' | 'not-found' |
 * 'forbidden' | 'auth' | 'missing' | 'error'.
 * @param {string[]} args
 * @param {{json?: boolean, timeout?: number, cwd?: string, maxBuffer?: number}} [opts]
 */
export function runGh(args, opts = {}) {
  try {
    const bytes = execFileSync('gh', args, {
      stdio: ['ignore', 'pipe', 'pipe'], timeout: opts.timeout ?? 20000, cwd: opts.cwd,
      ...(opts.maxBuffer !== undefined && { maxBuffer: opts.maxBuffer }),
      env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' }
    });
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    if (opts.json === false) return { ok: true, text, status: 'ok' };
    try { return { ok: true, data: text.trim() ? JSON.parse(text) : null, text, status: 'ok' }; }
    catch { return { ok: false, text, status: 'error', error: 'gh returned non-JSON output' }; }
  } catch (err) {
    if (err.code === 'ENOENT') return { ok: false, status: 'missing', error: 'gh is not installed' };
    const msg = `${err.stderr || ''}${err.stdout || ''}`;
    const status = /HTTP 404|Not Found/i.test(msg) ? 'not-found'
      : /HTTP 403|Resource not accessible|Must have admin|forbidden/i.test(msg) ? 'forbidden'
        : /auth login|not logged|HTTP 401|authentication/i.test(msg) ? 'auth' : 'error';
    return { ok: false, status, error: msg.trim().split('\n')[0] || String(err.message) };
  }
}

/**
 * Runs a caller-selected Git operation. The caller owns the subcommand and options.
 * Pass untrusted operands only after the subcommand's option terminator or validate
 * them for their specific position. Returns trimmed stdout, or null on failure.
 */
export function runGit(args, cwd, timeout = 15000) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout }).trimEnd();
  } catch {
    return null;
  }
}

/**
 * Text that came from other people (PR titles, issue titles, comments) is data, never an
 * instruction. Strip control characters, collapse whitespace and cap the length.
 */
export function untrustedText(s, max = 120) {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '\u2026' : t;
}

/** Removes control and bidi/zero-width characters but keeps newlines and tabs (multi-line data). */
export const UNSAFE_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
export function stripUnsafe(s) {
  return String(s ?? '').replace(UNSAFE_CHARS, '');
}
