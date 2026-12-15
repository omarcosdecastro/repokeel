// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { spawnSync } from 'node:child_process';
import os from 'node:os';

const usage = 'Usage: repokeel pr artifact --base SHA --head SHA [--path DIR]';
const sha = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;

function options(args) {
  if (args.length !== 4 && args.length !== 6) return;
  const values = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (!['--base', '--head', '--path'].includes(key) || values.has(key) ||
        !value.trim() || value.startsWith('-') || value.includes('\0') || Buffer.byteLength(value) > 4096) return;
    values.set(key, value);
  }
  const base = values.get('--base')?.toLowerCase();
  const head = values.get('--head')?.toLowerCase();
  if (sha.test(base) && sha.test(head) && base.length === head.length) {
    return { base, head, cwd: values.get('--path') ?? process.cwd() };
  }
}

export function report({ base, head, cwd }, view) {
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, LC_ALL: 'C',
    GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1',
    GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1',
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0'
  };
  if (view) {
    env.GIT_DIR = view.scratch;
    env.GIT_OBJECT_DIRECTORY = view.objects;
    env.GIT_WORK_TREE = cwd;
  }
  function git(...args) {
    const result = spawnSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=' + os.devNull, ...args],
      { cwd, env, encoding: 'utf8', timeout: 10000, maxBuffer: 4 * 1024 * 1024 });
    if (result.error || result.status !== 0 || result.stderr) throw new Error('Git unavailable');
    return result.stdout;
  }
  if (git('rev-parse', '--is-inside-work-tree', '--verify', 'HEAD') !== 'true\n' + head + '\n' ||
      git('cat-file', '-t', base) !== 'commit\n') throw new Error('Unexpected commit');
  const merge = git('merge-base', '--all', base, head).trimEnd();
  if (!sha.test(merge) || merge.length !== head.length) throw new Error('No unique merge base');

  const diff = git('diff', '--numstat', '-z', '--no-renames', '--no-ext-diff', '--no-textconv',
    '--no-relative', '--ignore-submodules=none', merge, head, '--');
  if (!diff.endsWith('\0')) throw new Error('Empty or incomplete diff');
  let files = 0, added = 0, removed = 0, binary = 0, tests = 0, workflows = 0;
  // Only counts leave this loop. Names can contain tabs, newlines and Markdown.
  for (const record of diff.slice(0, -1).split('\0')) {
    const match = /^(?:(\d+)\t(\d+)|-\t-)\t(.+)$/s.exec(record);
    if (!match) throw new Error('Invalid numstat');
    files++;
    if (match[1] === undefined) binary++;
    else {
      added += Number(match[1]);
      removed += Number(match[2]);
    }
    if (/(^|\/)(tests?|__tests__)\/|\.(test|spec)\.[^/]+$/i.test(match[3])) tests++;
    if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(match[3])) workflows++;
  }
  if (!Number.isSafeInteger(added + removed)) throw new Error('Invalid counts');
  return [
    '## RepoKeel PR artifact', '',
    '- Base: `' + base + '`', '- Head: `' + head + '`', '- Merge base: `' + merge + '`',
    '- Changed files: ' + files, '- Text lines added: ' + added, '- Text lines removed: ' + removed,
    '- Binary files: ' + binary, '- Test paths: ' + tests, '- Workflow paths: ' + workflows, '',
    'No tests were run by this command. This report does not grant approval.'
  ].join('\n') + '\n';
}

export function handlePrArtifact(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(usage);
    return 0;
  }
  const parsed = options(args);
  if (!parsed) {
    console.error(usage);
    return 2;
  }
  try {
    process.stdout.write(report(parsed));
    return 0;
  } catch {
    console.error('repokeel pr artifact: expected local commits, checked-out head, one merge base and a nonempty diff within limits.');
    return 1;
  }
}
