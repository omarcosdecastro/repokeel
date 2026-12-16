/**
 * @fileoverview Commit message checks: Git's subject/body shape, Conventional Commits 1.0.0,
 * DCO sign-off and trailer syntax. Read-only; usable as a commit-msg hook.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import { parsePackageJson } from './dependencies.js';

export const CONVENTIONAL_TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert'];
const HEADER = /^(?<type>[a-z]+)(?:\((?<scope>[^()\r\n]+)\))?(?<bang>!)?: (?<desc>\S.*)$/;
// The spec's one multi-word token, matched in any case so a wrong-case footer can be flagged.
const TRAILER = /^(?<key>[Bb][Rr][Ee][Aa][Kk][Ii][Nn][Gg] [Cc][Hh][Aa][Nn][Gg][Ee]|[A-Za-z][A-Za-z0-9-]*)\s*:\s*(?<value>.*)$/;

export const PRIVATE_SESSION_LINK = 'PRIVATE_SESSION_LINK';
const URL_START = /(?<![\w+./-])/.source;
const URL_END = /(?=$|[/#?\s"'()<>\x60\[\]{},.!;:])/.source;
const ROUTE_END = /(?=$|[#?]|[,.!;:]*(?:$|[\s"'()<>\x60\[\]{}]))/.source;
const UUID = /[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}/.source;
const OPENCODE_ID = /ses(?![A-Za-z0-9._-]{0,252}\.\.)[A-Za-z0-9._-]{1,253}(?![A-Za-z0-9._-])/.source;
const OPENCODE_KEY = /[A-Za-z0-9_-]{2,2048}/.source;
const ANTIGRAVITY_PARAMS = /(?:[^\s"'()<>\x60\[\]{}#&]*&)*(?:amp;)?(?:p|%70)=(?:c|%63)(?:%2[fF]|\/)[A-Za-z0-9_-]{1,256}/.source;
const WEB_AUTHORITY = /(?:[^\s"'()<>\x60\[\]{}\\/?#@]{1,255}@)?(?:\[[0-9a-f:.]{2,45}\]|[a-z0-9][a-z0-9.-]{0,252})(?::[0-9]{1,5})?/.source;
const VENDOR_START = /(?:https?:\/\/(claude\.ai|chatgpt\.com)|https:\/\/(antigravity\.google\.com|cursor\.com)|claude:\/\/(claude\.ai\/chat)|codex:\/\/(threads)|opencode:\/\/(session)|ghapp:\/\/(sessions))\//.source;
const OPENCODE_WEB_START = `https?://${WEB_AUTHORITY}/(?=(?:server/)?${OPENCODE_KEY}/session/)`;
const SESSION_START = new RegExp(`${URL_START}(?:${OPENCODE_WEB_START}|${VENDOR_START})`, 'gi');

const SESSION_PATHS = {
  'claude.ai': [
    ['Claude Code', new RegExp(`code/session_[A-Za-z0-9_-]+${URL_END}`, 'y')],
    ['Claude Desktop', new RegExp(`chat/${UUID}${ROUTE_END}`, 'y')],
  ],
  'claude.ai/chat': [['Claude Desktop', new RegExp(`${UUID}${ROUTE_END}`, 'y')]],
  'chatgpt.com': [['Codex Cloud', new RegExp(`(?:codex/(?:cloud/)?tasks|remote)/task_[A-Za-z0-9_-]+${URL_END}`, 'y')]],
  threads: [['Codex', new RegExp(`${UUID}${URL_END}`, 'y')]],
  'antigravity.google.com': [['Antigravity', new RegExp(`r/[A-Za-z0-9_-]{1,256}\\?${ANTIGRAVITY_PARAMS}(?=&|${ROUTE_END})`, 'y')]],
  'cursor.com': [['Grok Build', new RegExp(`agents/bc-${UUID}${ROUTE_END}`, 'y')]],
  session: [['OpenCode', new RegExp(`${OPENCODE_ID}${ROUTE_END}`, 'y')]],
  sessions: [['GitHub Copilot', new RegExp(`[A-Za-z0-9_-]{1,256}${ROUTE_END}`, 'y')]],
  openCodeWeb: [['OpenCode', new RegExp(`(?:(?:server/(?<server>${OPENCODE_KEY}))|(?<directory>${OPENCODE_KEY}))/session/${OPENCODE_ID}${ROUTE_END}`, 'y')]],
};

function validOpenCodeWebKey(origin, { server, directory }) {
  if (!URL.canParse(origin)) return false;
  const key = server ?? directory;
  const decoded = Buffer.from(key, 'base64url').toString('utf8');
  if (Buffer.from(decoded).toString('base64url') !== key) return false;
  // Older OpenCode routes encode an absolute workspace directory.
  if (directory) return /^(?:\/|[A-Za-z]:[\\/])/.test(decoded);
  if (/^https?:\/\//i.test(decoded)) return URL.canParse(decoded);
  return decoded === 'sidecar' || /^[A-Za-z0-9_.-]+:[^/\s][^\s]*$/.test(decoded);
}

/** Scan publication text as stored. Keep only provider labels and raw line numbers. */
export function findPrivateSessionLinks(raw) {
  const findings = [];
  for (const [index, line] of String(raw ?? '').split(/\r\n|\n|\r/).entries()) {
    const found = new Set();
    for (const start of line.matchAll(SESSION_START)) {
      const key = start.slice(1).find(Boolean)?.toLowerCase() ?? 'openCodeWeb';
      for (const [provider, sessionPath] of SESSION_PATHS[key]) {
        if (found.has(provider)) continue;
        sessionPath.lastIndex = start.index + start[0].length;
        const match = sessionPath.exec(line);
        if (!match || (key === 'openCodeWeb' && !validOpenCodeWebKey(start[0], match.groups))) continue;
        found.add(provider);
        findings.push({
          id: PRIVATE_SESSION_LINK, severity: 'error', provider, line: index + 1,
          message: `${provider} private session link on line ${index + 1}.`,
          fixHint: 'Remove the private session link and keep any required credits and disclosures.',
        });
      }
    }
  }
  return findings;
}

/** Drops comment lines (#) and everything after Git's scissors line, as `git commit` does. */
export function cleanMessage(raw) {
  const out = [];
  for (const line of String(raw || '').replace(/\r\n/g, '\n').split('\n')) {
    if (/^# -+ >8 -+$/.test(line)) break;
    if (line.startsWith('#')) continue;
    out.push(line.replace(/\s+$/, ''));
  }
  while (out.length && !out[out.length - 1]) out.pop();
  while (out.length && !out[0]) out.shift();
  return out.join('\n');
}

function f(id, severity, message, fixHint) {
  return { id, severity, message, fixHint };
}

/**
 * @param {string} raw commit message
 * @param {{conventional?: boolean, signoff?: boolean, types?: string[]}} [opts]
 * @returns {object[]} findings
 */
export function lintCommitMessage(raw, opts = {}) {
  const privacy = findPrivateSessionLinks(raw);
  if (privacy.length) return privacy;
  const msg = cleanMessage(raw);
  if (!msg) return [f('COMMIT_EMPTY', 'error', 'The commit message is empty.', 'Write a subject line that says what the change does.')];
  const lines = msg.split('\n');
  const subject = lines[0];
  const findings = [];
  const conventional = HEADER.exec(subject);
  const description = conventional?.groups.desc || subject;
  if (/^(?:todo|tbd|updates?|changes?|misc|placeholder)\.?$/i.test(description.trim())) {
    findings.push(f('COMMIT_PLACEHOLDER_SUBJECT', 'warning',
      'The subject looks like a placeholder.',
      'Name what the change does, for example "fix(parser): keep quoted values". Add why in the body when it helps.'));
  }
  const merge = /^(Merge|Revert ")/.test(subject);

  if (/^(fixup!|squash!|amend!)\s/.test(subject) || /^wip\b/i.test(subject)) {
    findings.push(f('COMMIT_WIP', 'warning', `"${subject.slice(0, 40)}" is a work-in-progress commit.`, 'Squash it before merge: git rebase -i --autosquash.'));
  }
  if (subject.length > 100) findings.push(f('COMMIT_SUBJECT_TOO_LONG', 'error', `Subject is ${subject.length} characters; tools cut it at 72.`, 'Keep the subject at 72 characters or fewer. Move detail to the body.'));
  else if (subject.length > 72) findings.push(f('COMMIT_SUBJECT_LONG', 'warning', `Subject is ${subject.length} characters (aim for 50, max 72).`, 'Shorten the subject. Explain why in the body.'));
  if (/[.]$/.test(subject) && !/\.\.\.$/.test(subject)) findings.push(f('COMMIT_SUBJECT_PERIOD', 'info', 'Subject ends with a period.', 'Drop the trailing period.'));
  if (lines.length > 1 && lines[1] !== '') findings.push(f('COMMIT_NO_BLANK_LINE', 'error', 'Line 2 is not blank, so Git reads the body as part of the subject.', 'Leave one empty line between subject and body.'));
  const longBody = lines.slice(2).filter((l) => l.length > 100 && !/https?:\/\/|^\s{4}|^\s*[|>]/.test(l));
  if (longBody.length) findings.push(f('COMMIT_BODY_WRAP', 'info', `${longBody.length} body line(s) exceed 100 characters.`, 'Wrap prose at 72 characters. Keep URLs and code intact.'));

  // Trailers: the last paragraph when every line in it is "Key: value".
  const paras = msg.split(/\n\s*\n/);
  const last = paras.length > 1 ? paras[paras.length - 1].split('\n') : [];
  const trailers = last.length && last.every((l) => TRAILER.test(l) || /^\s/.test(l)) ? last.filter((l) => TRAILER.test(l)) : [];
  const keys = trailers.map((l) => TRAILER.exec(l).groups.key);

  for (const l of trailers) {
    const { key, value } = TRAILER.exec(l).groups;
    if (/^(co-authored-by|signed-off-by)$/i.test(key) && !/^[^<>]+ <[^<>\s]+@[^<>\s]+>$/.test(value.trim())) {
      findings.push(f('COMMIT_TRAILER_FORMAT', 'warning', `"${key}: ${value.slice(0, 40)}" is not "Name <email>".`, `Write ${key}: Full Name <email@example.com>; GitHub links co-authors by email.`));
    }
    if (/^breaking[ -]change$/i.test(key) && key !== 'BREAKING CHANGE' && key !== 'BREAKING-CHANGE') {
      findings.push(f('COMMIT_BREAKING_TOKEN', 'warning', `"${key}:" is not recognized; the spec requires capitals.`, 'Write the footer as BREAKING CHANGE: <what breaks and how to migrate>.'));
    }
  }

  if (opts.signoff && !keys.some((k) => /^signed-off-by$/i.test(k))) {
    findings.push(f('COMMIT_NO_SIGNOFF', 'error', 'No Signed-off-by trailer, and this repository requires the DCO.', 'Amend with: git commit --amend -s (adds Signed-off-by from your git config).'));
  }

  if (opts.conventional && !merge) {
    const m = conventional;
    const types = opts.types || CONVENTIONAL_TYPES;
    if (!m) {
      findings.push(f('COMMIT_NOT_CONVENTIONAL', 'error', `"${subject.slice(0, 50)}" is not "type(scope): description".`, `Start with one of ${types.join(', ')}, e.g. "fix(parser): keep trailing newline".`));
    } else {
      if (!types.includes(m.groups.type)) findings.push(f('COMMIT_UNKNOWN_TYPE', 'warning', `Type "${m.groups.type}" is not in the allowed list.`, `Use one of ${types.join(', ')}.`));
      if (/^[A-Z][a-z]/.test(m.groups.desc)) findings.push(f('COMMIT_DESC_CAPITAL', 'info', 'Description starts with a capital letter; most conventional configs expect lower case.', 'Use a lowercase verb, as in "fix: handle empty input". Keep the spelling of names and identifiers.'));
      const breakingFooter = keys.includes('BREAKING CHANGE') || keys.includes('BREAKING-CHANGE');
      if (m.groups.bang && !breakingFooter && lines.length < 3) {
        findings.push(f('COMMIT_BREAKING_UNEXPLAINED', 'warning', '"!" marks a breaking change but no body or footer says what breaks.', 'Add BREAKING CHANGE: <what breaks and how to migrate>.'));
      }
    }
  }
  return findings;
}

/**
 * Detects what this repository expects: Conventional Commits when a commitlint config exists or the
 * contributing guide asks for it; the DCO when the guide or a DCO workflow asks for sign-off.
 */
export function detectCommitPolicy(root) {
  const exists = (p) => { try { return fs.existsSync(path.join(root, p)); } catch { return false; } };
  const read = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return ''; } };
  const commitlint = ['commitlint.config.js', 'commitlint.config.cjs', 'commitlint.config.mjs', 'commitlint.config.ts', '.commitlintrc', '.commitlintrc.json', '.commitlintrc.yml', '.commitlintrc.yaml']
    .find(exists);
  const pkg = parsePackageJson(path.join(root, 'package.json')) ?? {};
  const guide = ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'docs/CONTRIBUTING.md'].map(read).join('\n');
  const workflows = (() => { try { return fs.readdirSync(path.join(root, '.github/workflows')).map((n) => read(`.github/workflows/${n}`)).join('\n'); } catch { return ''; } })();
  const conventional = Boolean(commitlint || pkg.commitlint || /conventional commits|conventionalcommits\.org/i.test(guide));
  const signoff = /\bDCO\b|Developer Certificate of Origin|Signed-off-by|git commit -s\b/i.test(guide) || /\bdco\b/i.test(workflows) || exists('.github/dco.yml');
  return { conventional, signoff, sources: { commitlint: commitlint || (pkg.commitlint ? 'package.json' : null), guide: Boolean(guide) } };
}
