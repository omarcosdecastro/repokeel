/**
 * Check a literal Git push plan against local Git evidence.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { debuglog } from 'node:util';

const REPOSITORY_ENV = [
  'GIT_CONFIG', 'GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_IMPLICIT_WORK_TREE',
  'GIT_CEILING_DIRECTORIES', 'GIT_DISCOVERY_ACROSS_FILESYSTEM', 'GIT_INDEX_FILE', 'GIT_NAMESPACE',
  'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_QUARANTINE_PATH',
  'GIT_GRAFT_FILE', 'GIT_SHALLOW_FILE', 'GIT_REPLACE_REF_BASE', 'GIT_NO_REPLACE_OBJECTS'
];
const OID_LENGTH = { 'sha1\n': 40, 'sha256\n': 64 };
const blocked = reason => ({ status: 'blocked', reason });
const inconclusive = reason => ({ status: 'inconclusive', reason });
const cleanRead = result => result?.status === 0 && result.stderr === '';
const validText = (value, max) => typeof value === 'string' && value.length > 0 &&
  Buffer.byteLength(value) <= max && !/[\x00-\x1f\x7f]/.test(value);

function localGitReader(root) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    const normalizedKey = key.toUpperCase();
    if (normalizedKey.startsWith('GIT_TRACE') || normalizedKey === 'GIT_CURL_VERBOSE') delete env[key];
  }
  Object.assign(env, {
    GIT_TRACE2: '0', GIT_TRACE2_EVENT: '0', GIT_TRACE2_PERF: '0',
    GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0'
  });
  const deadline = performance.now() + 15000;
  return (...args) => {
    const timeout = Math.min(5000, Math.ceil(deadline - performance.now()));
    if (timeout <= 0) return null;
    const result = spawnSync('git', ['--no-pager', '-C', root, ...args], {
      env, timeout, maxBuffer: 64 * 1024, encoding: 'utf8', killSignal: 'SIGKILL',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return result.error ? null : result;
  };
}

function validDestination(url) {
  if (!validText(url, 160)) return false;
  const match = /^https:\/\/github\.com\/[A-Za-z0-9][A-Za-z0-9-]{0,38}\/([A-Za-z0-9._-]+)$/.exec(url);
  if (!match) return false;
  const name = match[1].endsWith('.git') ? match[1].slice(0, -4) : match[1];
  return name.length > 0 && name.length <= 100 && name !== '.' && name !== '..';
}

function pushConfigRisk(git, remote) {
  const remotePattern = remote.replaceAll('.', '\\.');
  const keys = `^(remote\\.${remotePattern}\\.(mirror|vcs|receivepack)|remotes\\..*|push\\.(pushoption|negotiate|gpgsign)|core\\.alternaterefscommand)$`;
  const result = git('config', '--includes', '--null', '--get-regexp', keys);
  if (result?.status === 1 && result.stdout === '' && result.stderr === '') return null;
  if (!cleanRead(result) || !result.stdout.endsWith('\0')) return inconclusive('config-unavailable');
  for (const entry of result.stdout.slice(0, -1).split('\0')) {
    const newline = entry.indexOf('\n');
    const key = newline === -1 ? entry : entry.slice(0, newline);
    const value = newline === -1 ? undefined : entry.slice(newline + 1);
    // Group keys may be case-normalized differently from named remote subsections.
    if (key.startsWith('remotes.') && key.slice('remotes.'.length).toLowerCase() !== remote.toLowerCase()) {
      continue;
    }
    if (
      key === `remote.${remote}.mirror` || key === 'push.negotiate' || key === 'push.gpgsign'
    ) {
      if (value !== undefined && ['', 'false', 'no', 'off', '0'].includes(value.toLowerCase())) continue;
    }
    return blocked('push-config-unsupported');
  }
  return null;
}

function historyRisk(git) {
  const shallow = git('rev-parse', '--is-shallow-repository');
  if (!cleanRead(shallow)) return inconclusive('history-unavailable');
  if (shallow.stdout === 'true\n') return inconclusive('shallow-history');
  if (shallow.stdout !== 'false\n') return inconclusive('history-unavailable');

  const grafts = git('rev-parse', '--path-format=absolute', '--git-path', 'info/grafts');
  if (!cleanRead(grafts) || !grafts.stdout.endsWith('\n')) return inconclusive('history-unavailable');
  const graftPath = grafts.stdout.slice(0, -1);
  if (!path.isAbsolute(graftPath)) return inconclusive('history-unavailable');
  try {
    fs.lstatSync(graftPath);
    return inconclusive('grafted-history');
  } catch (error) {
    if (error.code !== 'ENOENT') return inconclusive('history-unavailable');
  }

  const replacements = git('for-each-ref', '--count=1', '--format=%(refname)', 'refs/replace/');
  if (!cleanRead(replacements)) return inconclusive('history-unavailable');
  return replacements.stdout === '' ? null : inconclusive('replacement-history');
}

export function verifyPushPlan({ root, remote, expectUrl, expectCommit, expectRef }, argv) {
  if (!validText(root, 4096) || !path.isAbsolute(root)) return blocked('invalid-path');
  if (!validText(remote, 128) || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(remote)) {
    return blocked('invalid-remote');
  }
  if (!validDestination(expectUrl)) return blocked('invalid-url');
  if (!validText(expectCommit, 64) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(expectCommit)) {
    return blocked('invalid-commit');
  }
  if (!validText(expectRef, 1024) || !expectRef.startsWith('refs/heads/')) return blocked('invalid-ref');

  const expected = [
    'git', '-C', root, 'push', '--no-follow-tags', '--recurse-submodules=no', '--',
    remote, `${expectCommit}^{commit}:${expectRef}`
  ];
  if (argv.length !== expected.length || expected.some((arg, i) => arg !== argv[i])) {
    return blocked('argv-mismatch');
  }
  // Node can log the spawn options before Git's stderr can be captured.
  if (debuglog('child_process').enabled) return inconclusive('child-process-debug-enabled');
  if (REPOSITORY_ENV.some(key => process.env[key] !== undefined)) return blocked('environment-override');
  try {
    if (fs.realpathSync.native(root) !== root) return blocked('noncanonical-path');
  } catch {
    return inconclusive('worktree-unavailable');
  }

  const git = localGitReader(root);
  const worktree = git('rev-parse', '--is-inside-work-tree', '--show-prefix');
  if (!cleanRead(worktree)) return inconclusive('worktree-unavailable');
  if (worktree.stdout !== 'true\n\n') return blocked('worktree-root-required');
  const branch = git('check-ref-format', expectRef);
  if (branch?.status === 1 && branch.stderr === '') return blocked('invalid-ref');
  if (!cleanRead(branch)) return inconclusive('ref-check-unavailable');

  const config = pushConfigRisk(git, remote);
  if (config) return config;
  const destination = git('remote', 'get-url', '--push', '--all', '--', remote);
  if (!cleanRead(destination)) return inconclusive('push-url-unavailable');
  if (destination.stdout !== expectUrl + '\n') return blocked('push-url-mismatch');

  const objectFormat = git('rev-parse', '--show-object-format');
  const oidLength = cleanRead(objectFormat) && OID_LENGTH[objectFormat.stdout];
  if (!oidLength) return inconclusive('object-format-unavailable');
  if (expectCommit.length !== oidLength) return blocked('object-format-mismatch');
  const history = historyRisk(git);
  if (history) return history;
  const commit = git('cat-file', '-t', expectCommit);
  if (!cleanRead(commit)) return inconclusive('commit-unavailable');
  if (commit.stdout !== 'commit\n') return blocked('expected-commit-required');
  const objects = git('rev-list', '--objects', '--quiet', '--missing=error', expectCommit, '--');
  if (!cleanRead(objects) || objects.stdout !== '') return inconclusive('reachable-objects-unavailable');

  const planSha256 = createHash('sha256').update(JSON.stringify([expectUrl, argv])).digest('hex');
  return { status: 'match', reason: 'plan-matched', planSha256 };
}
