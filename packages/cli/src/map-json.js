// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { isNoisePath, scoreFilePath, SECRET_PATTERNS } from '@repokeel/core';

const privateName = /^(?:\.env(?:\..*)?|\.git|\.repokeel|\.ssh|\.aws|\.gnupg|\.npmrc|\.netrc|\.pypirc|id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?|.*\.(?:key|pem|p12|pfx|jks|keystore))$/i;
const privateTerm = /(?:^|[._-])(?:secrets?|credentials?|passwords?|tokens?|api[_-]?keys?)(?:$|[._-])/i;

function safePath(path) {
  return Buffer.byteLength(path) <= 4096 && !/[\p{C}\p{Zl}\p{Zp}\uFFFD\\:*?"<>|]/u.test(path) &&
    path.split('/').every(part => part && part.trim() === part && part !== '.' && part !== '..' &&
      !part.startsWith('-') && !privateName.test(part) && !privateTerm.test(part)) &&
    !SECRET_PATTERNS.some(({ pattern }) => pattern.test(path));
}

function validTerm(term) {
  return term.length > 0 && Buffer.byteLength(term) <= 128 && term.trim() === term &&
    !/[/\\\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(term);
}

function validArgs({ rawArgs, options, flags, subcommand, positionals }) {
  // The shared parser collapses repeated options. Check the original spellings too.
  const keys = rawArgs.filter(arg => arg.startsWith('-')).map(arg => arg.split('=', 1)[0]);
  return flags.json && !subcommand && !positionals.length && keys.includes('--json') &&
    keys.length === new Set(keys).size && keys.every(k => ['--json', '--commit', '--path', '--limit', '--focus', '--match'].includes(k)) &&
    Object.keys(flags).length === 1 && options.json === undefined &&
    (options.commit === undefined || /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(options.commit)) &&
    (options.match === undefined || validTerm(options.match)) &&
    (options.focus === undefined || options.focus === '.' || safePath(options.focus)) &&
    (options.limit === undefined || /^(?:[1-9]\d?|100)$/.test(options.limit));
}

function snapshot(cwd, prefix, requested) {
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
    GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_NO_LAZY_FETCH: '1',
    GIT_ALLOW_PROTOCOL: '', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0', GIT_LITERAL_PATHSPECS: '1'
  };
  function git(...args) {
    const result = spawnSync('git', args, { cwd, env, encoding: 'utf8', timeout: 15000, maxBuffer: 16 * 1024 * 1024 });
    if (result.error || result.status !== 0 || result.stderr) throw new Error('Git failed');
    return result.stdout;
  }
  const revision = git('rev-parse', '--is-inside-work-tree', '--show-prefix', '--verify', (requested ?? 'HEAD') + '^{commit}');
  const match = /^true\r?\n([^\r\n]*)\r?\n([a-f0-9]{40}|[a-f0-9]{64})\r?\n$/.exec(revision);
  if (!match) throw new Error('Missing commit');
  const [, nested, commit] = match;
  // Git can peel an annotated tag or expand a 40-digit prefix in a SHA-256 repository.
  if (requested !== undefined && requested !== commit) throw new Error('Not an exact commit ID');
  // Keep Git's cwd-relative paths. --full-tree would include siblings of a nested target.
  const tree = git('ls-tree', '-r', '-z', commit, '--', prefix || '.');
  if (!tree && (nested || prefix)) throw new Error('Missing directory');
  // A nested --path must not bypass exclusions that apply at the repository root.
  const excludedRoot = nested && (!safePath(nested.slice(0, -1)) || isNoisePath(nested));
  return { commit, tree, excludedRoot };
}

function comparePath(a, b) {
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

function matchRank(path, term) {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  if (name === term) return 4;
  // A stem match ends exactly where the final extension begins.
  if (name.startsWith(term)) return name.lastIndexOf('.') === term.length ? 3 : 2;
  return name.includes(term) ? 1 : 0;
}

function report(cwd, { focus = '.', limit: max = 7, match, commit: requested }) {
  const limit = Number(max);
  const prefix = focus === '.' ? '' : focus + '/';
  const term = match?.toLowerCase();
  const { commit, tree, excludedRoot } = snapshot(cwd, prefix, requested?.toLowerCase());
  const files = [];
  const counts = new Map();
  let total = 0;
  let eligible = 0;
  for (const record of tree.split('\0')) {
    if (!record) continue;
    const path = record.slice(record.indexOf('\t') + 1);
    if (!path.startsWith(prefix)) throw new Error('Out of scope');
    total++;
    if (excludedRoot || !/^100(?:644|755) blob /.test(record) || !safePath(path)) continue;
    const score = scoreFilePath(path);
    if (!score) continue;
    eligible++;
    const rank = term === undefined ? 1 : matchRank(path, term);
    if (!rank) continue;
    files.push({ path, score, rank });
    const slash = path.indexOf('/', prefix.length);
    if (slash !== -1) {
      const dir = path.slice(0, slash);
      counts.set(dir, (counts.get(dir) ?? 0) + 1);
    }
  }
  const directories = Array.from(counts, ([path, count]) => ({ path, count }));
  files.sort((a, b) => b.rank - a.rank || b.score - a.score || comparePath(a, b));
  directories.sort((a, b) => b.count - a.count || comparePath(a, b));
  const shown = Math.min(files.length, limit);
  const coverage = { total, excluded: total - eligible, eligible, shown, omitted: files.length - shown };
  if (term !== undefined) coverage.unmatched = eligible - files.length;
  return {
    commit, focus, coverage,
    files: files.slice(0, limit).map(({ path, score }) => ({ path, score })),
    directories: directories.slice(0, limit),
    omittedDirectories: Math.max(0, directories.length - limit)
  };
}

export function cmdMapJson(parsed, cwd) {
  if (!validArgs(parsed)) {
    const error = 'map --json takes --commit (full ID, 40 or 64 hex digits), ' +
      '--match (1-128 bytes, no slashes, controls or padding), --focus DIR, --limit 1..100, --path DIR. ' +
      'Once each. No --write or --out.';
    console.error(JSON.stringify({ error }));
    return 2;
  }
  try {
    console.log(JSON.stringify(report(cwd, parsed.options)));
    return 0;
  } catch {
    console.error(JSON.stringify({ error: 'Cannot list this directory at the selected local Git commit within the map limits.' }));
    return 1;
  }
}
