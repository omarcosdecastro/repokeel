// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
// Maintainer tooling only. Never called from the distributed audit Action.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { prepareMetadata, versionAt } from './metadata.mjs';
import { review } from './review.mjs';
import { verifyEvidence } from './evidence.mjs';
import { verifyReleaseMap } from './codemap.mjs';
import { verifyChecks } from './checks.mjs';
import { checkRepository, confirmMarketplace, github, listing, marketplace, noOverlap, publish, repo, requirePreviousEvidence, requireState, slot, stable, Stop, validPrevious } from './state.mjs';

const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
function run(tool, ...args) {
  return execFileSync(tool, args, {
    cwd: root, encoding: 'utf8', timeout: tool === 'pnpm' ? 600000 : 60000,
    stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, GH_HOST: 'github.com', GH_REPO: repo, GH_PROMPT_DISABLED: '1', GH_DEBUG: '' }
  });
}
const gh = (...args) => run('gh', ...args);
const git = (...args) => run('git', ...args).trim();
const checkout = () => checkRepository((...args) => run('git', ...args).replace(/\r?\n$/, ''), process.env.GITHUB_REPOSITORY);
const hub = github(gh);
const evidence = target => verifyEvidence(target, gh);
const cli = (...args) => run(process.execPath, 'packages/cli/bin/repokeel.js', ...args);
const tagAt = () => 'v' + versionAt(root);

async function listed(tag, attempt = 1) {
  // No credentials, cookies or redirects. A changed page format blocks confirmation.
  const request = attempt === 1 ? [listing] :
    ['-H', 'Cache-Control: no-cache', listing + '?check=' + Date.now() + '-' + attempt];
  const response = run('curl', '-q', '-fsS', '--max-filesize', '4194304', '--max-time', '30',
    '--write-out', '%{http_code}', ...request);
  requireState(response.endsWith('200'), 'Marketplace request failed.');
  return marketplace(response.slice(0, -3), tag);
}

function clean() {
  requireState(!git('status', '--porcelain', '--untracked-files=all'), 'Start with a clean, disposable checkout.');
}
function preflight() {
  for (const args of [['codemap','validate'], ['audit','--strict'], ['share','check','--strict']]) cli(...args);
  requireState(JSON.parse(cli('preflight', '--json')).allHardGatesPassed === true, 'Preflight blocked.');
}

async function prepare(next, base, previous) {
  const branch = slot(previous);
  for (const identity of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']) {
    requireState(/<[^<>\s]+@users\.noreply\.github\.com>/.test(git('var', identity)),
      'Use GitHub noreply identities for public metadata commits.');
  }
  const available = () => {
    requireState(hub.main() === base, 'Main advanced. Start again on main.');
    noOverlap(hub.pulls());
    const latest = hub.latest();
    validPrevious(previous, hub.tag(previous), latest);
    requirePreviousEvidence(latest, evidence);
    requireState(!hub.tag(next), 'Version already tagged.');
  };
  available();
  requireState(await listed(previous), 'Finish the previous Marketplace publication.');
  requireState(!git('ls-remote','--heads','origin','refs/heads/' + branch), 'Release branch already reserved.');
  git('switch', '-c', branch);
  prepareMetadata(root, next.slice(1));
  cli('codemap', 'build');
  verifyReleaseMap(root);
  const files = git('diff','--name-only').split('\n');
  requireState(files.length === 15 && files.every(file =>
    /^(?:(?:packages\/[-a-z]+\/)?package\.json|packages\/cli\/src\/index\.js|packages\/repokeel\/SKILL\.md|CHANGELOG\.md|docs\/codemap\/codemap\.(?:json|lock|html))$/.test(file)),
  'Review the unexpected metadata diff.');
  git('add','--',...files);
  git('diff','--cached','--check');
  const tree = git('write-tree');
  run('pnpm','test');
  preflight();
  requireState(tree === git('write-tree') && !git('diff','--name-only'), 'Files changed during validation.');
  const title = 'chore: prepare RepoKeel ' + next;
  git('commit','-m',title);
  clean();
  requireState(git('rev-parse','HEAD^{tree}') === tree && git('rev-parse','HEAD^') === base, 'Commit changed.');
  requireState(git('log', '-1', '--format=%ae%n%ce').split('\n').every(email =>
    /^[^<>\s]+@users\.noreply\.github\.com$/.test(email)), 'Commit identity changed.');
  const risk = JSON.parse(cli('pr','risk','--base',base,'--two-way','--json'));
  requireState(Number.isFinite(risk.score), 'Review merge risk manually.');
  available();
  checkout();
  // Concurrent candidates for the same predecessor share one ref. Never force or overwrite.
  git('push','--no-follow-tags','--recurse-submodules=no','origin','HEAD:refs/heads/' + branch);
  const body = ['Promote reviewed Unreleased notes and align package versions.',
    '```text\nmain -> metadata -> reviewed merge -> verified tag\n```',
    'A-tier evidence: pnpm test, strict audit, sharing and preflight passed.',
    'Merge Danger: ' + risk.score + '/3. Two-way door. Revert this commit before publishing to roll back.',
    'Require human review. Keep published tags immutable.'].join('\n\n');
  gh('pr','create','--draft','--base','main','--head',branch,'--title',title,'--body',body);
  return { tag: next, branch, status: 'review-required' };
}

let phase = 'arguments';
try {
  const [mode, tag, ...extra] = process.argv.slice(2);
  if (mode === 'review' && !tag && !extra.length) {
    verifyReleaseMap(root);
    if (process.env.GITHUB_EVENT_NAME === 'push') {
      tagAt();
      process.exit(0);
    }
    requireState(process.env.GITHUB_EVENT_NAME === 'pull_request', 'Expected a pull request.');
    phase = 'release review';
    const { pull_request: pr } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    requireState(git('rev-parse', 'HEAD^1') === pr.base.sha, 'Unexpected pull request base.');
    review({ previous: 'v' + JSON.parse(git('show', 'HEAD^1:package.json')).version,
      candidate: tagAt(), branch: pr.head.ref, number: pr.number, hub });
    process.exit(0);
  }
  requireState(!extra.length && ['prepare','publish','verify'].includes(mode) && stable.test(tag) && tag.length <= 65,
    'Usage: node scripts/release/run.mjs prepare|publish|verify vX.Y.Z');
  phase = 'checkout';
  checkout();
  clean();
  const sha = git('rev-parse', 'HEAD');
  requireState(sha === hub.main(), 'Use the current main commit.');
  const current = tagAt();
  phase = mode;
  let result;
  if (mode === 'prepare') result = await prepare(tag, sha, current);
  else {
    requireState(tag === current, 'Requested version differs from main.');
    const log = readFileSync(root + '/CHANGELOG.md','utf8');
    const previous = 'v' + log.match(/^## (\d+\.\d+\.\d+)\r?$/gm)?.[1]?.slice(3).trim();
    requireState(stable.test(previous), 'Missing previous stable release.');
    const old = tag === 'v0.13.1';
    verifyReleaseMap(root);
    if (old && mode === 'verify') {
      // The last release before this process used a PR tag. Never move it.
      const prior = hub.tag(tag);
      const latest = hub.latest();
      validPrevious(tag, prior, latest);
      requireState(prior === '40a5100bb26fa8485a07714ef19c665acc8d7e76' &&
        hub.api('git/commits/' + prior).tree.sha === hub.api('git/commits/3e98c6213a1fe096ba56824f1fc34f38b93916e7').tree.sha,
      'Legacy tree mismatch.');
      result = { tag, sha, legacyTreeOnly: true, runs: verifyChecks(sha, gh),
        ...await confirmMarketplace({ hub, tag, sha, tagSha: prior, releaseId: latest.id, listed }) };
    } else {
      if (mode === 'publish') preflight();
      result = await publish({ hub, tag, sha, previous, evidence, checks: s => verifyChecks(s, gh), listed, write: mode === 'publish' });
    }
    if (result.marketplace === 'pending') {
      result.editor = 'https://github.com/' + repo + '/releases/edit/' + tag;
      process.exitCode = 3;
    } else if (result.validation === 'pending') {
      process.exitCode = 4;
    }
  }
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(error instanceof Stop ? error.message : 'Release stopped during ' + phase + '. Check metadata, permissions and workflow results privately.');
  process.exitCode = 1;
}
