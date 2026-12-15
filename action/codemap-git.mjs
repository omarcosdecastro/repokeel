// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
// Core reads commit subjects and tracked names for codemaps. Give Git its own config-free
// repository so checkout hooks, filters, fsmonitor, aliases and helpers never participate.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync as execute } from 'node:child_process';
import { contains, refuse } from './checkout.mjs';

let workspace;
let target;
let view;
export function setGitRoot(base, directory) { workspace = base; target = directory; }
export function closeGitView() {
  if (view?.scratch) fs.rmSync(view.scratch, { recursive: true, force: true });
}

function metadataPath(git, name) {
  const file = path.resolve(git, name);
  if (!contains(git, file)) refuse();
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return;
  if (fs.realpathSync.native(file) !== file || (!stat.isFile() && !stat.isDirectory())) refuse();
  return file;
}

function textFile(git, name) {
  const file = metadataPath(git, name);
  if (!file) return '';
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) refuse();
  return fs.readFileSync(file, 'utf8');
}

function headRevision(git) {
  let text = textFile(git, 'HEAD').trim();
  if (text.startsWith('ref: ')) {
    const ref = text.slice(5);
    if (!/^refs\/[A-Za-z0-9._/-]+$/.test(ref) || ref.split('/').includes('..')) refuse();
    text = textFile(git, ref).trim();
    if (!text) {
      const entry = textFile(git, 'packed-refs').split('\n').find(line => line.split(' ')[1] === ref);
      text = entry?.split(' ')[0] || '';
    }
  }
  // An unborn branch provides an empty log.
  if (!text) return 'ref: refs/heads/unborn';
  if (!/^[a-f\d]{40}$/.test(text)) refuse();
  return text;
}

function createGitView() {
  let checkout = target;
  while (!fs.existsSync(path.join(checkout, '.git'))) {
    if (checkout === workspace) return {};
    checkout = path.dirname(checkout);
  }
  const git = path.join(checkout, '.git');
  if (!fs.lstatSync(git).isDirectory()) refuse();
  const objects = metadataPath(git, 'objects');
  const index = metadataPath(git, 'index');
  if (!objects || !fs.statSync(objects).isDirectory() || (index && !fs.statSync(index).isFile())) refuse();
  if (metadataPath(git, 'commondir') || metadataPath(git, 'objects/info/alternates')) refuse();
  const head = headRevision(git);
  const tmp = fs.realpathSync.native(os.tmpdir());
  if (contains(workspace, tmp)) refuse();
  const scratch = fs.mkdtempSync(path.join(tmp, 'repokeel-codemap-'));
  view = { scratch }; // Clean up even if preparation fails.
  fs.mkdirSync(path.join(scratch, 'refs'));
  fs.mkdirSync(path.join(scratch, 'objects'));
  fs.writeFileSync(path.join(scratch, 'HEAD'), head + '\n');
  const shallow = textFile(git, 'shallow');
  if (shallow) fs.writeFileSync(path.join(scratch, 'shallow'), shallow);
  return { scratch, checkout, objects, index };
}

// Build a fresh config-free view of the workspace root after the audit.
export function artifactGitView(cwd) {
  closeGitView();
  setGitRoot(cwd, cwd);
  view = createGitView();
  if (!view.scratch || fs.existsSync(path.join(view.scratch, 'shallow'))) refuse();
  return view;
}

export function execFileSync(command, args) {
  const [at, workingDir, operation, ...rest] = args;
  if (command !== 'git' || at !== '-C' || target !== workingDir) refuse();
  const list = operation === 'ls-files' && rest.length === 3 && rest[0] === '-z' && rest[1] === '--';
  const log = operation === 'log' && rest.length === 2 && /^-n\d{1,5}$/.test(rest[0]) && rest[1] === '--format=%s';
  if (!list && !log) refuse();
  if (!view) {
    try { view = createGitView(); }
    catch { refuse(); }
  }
  if (!view.scratch) throw new Error('Git metadata absent'); // Use core's archive fallback.
  const env = {
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull, GIT_OPTIONAL_LOCKS: '0',
    GIT_LITERAL_PATHSPECS: '1', GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1',
    GIT_OBJECT_DIRECTORY: view.objects, GIT_DIR: view.scratch, GIT_WORK_TREE: view.checkout
  };
  if (view.index) env.GIT_INDEX_FILE = view.index;
  const windows = process.platform === 'win32';
  if (windows) env.SystemRoot = process.env.SystemRoot;
  const git = windows ? path.join(process.env.ProgramFiles, 'Git', 'cmd', 'git.exe') : '/usr/bin/git';
  try {
    return execute(git, ['--no-pager', operation, ...rest], {
      cwd: target, env, timeout: 5000, maxBuffer: 8 * 1024 * 1024,
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']
    });
  } catch {
    if (log && fs.readFileSync(path.join(view.scratch, 'HEAD'), 'utf8').startsWith('ref:')) return '';
    refuse();
  }
}
