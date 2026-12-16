// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyChecks } from '../../../scripts/release/checks.mjs';

const sha = 'a'.repeat(40);
const root = 'repos/omarcosdecastro/repokeel/actions/';
const ok = { status: 'completed', conclusion: 'success' };
const source = { head_sha: sha, head_branch: 'main', run_attempt: 1 };
const repository = { full_name: 'omarcosdecastro/repokeel' };
const js = 'CodeQL JavaScript and TypeScript';
const stamp = '2026-12-16T16:11:36.0651057Z ';

function job(run_id, id, name, file) {
  // Keep this fixture independent of the release verifier's step list.
  const yaml = readFileSync(new URL('../../../.github/workflows/' + file + '.yml', import.meta.url), 'utf8');
  const steps = [...yaml.matchAll(/^      - name: (.+)$/gm)].map(([, name]) => ({
    ...ok, name, started_at: '2026-12-16T16:11:32Z', completed_at: '2026-12-16T16:11:36Z'
  }));
  return { ...ok, ...source, run_id, id, name, steps };
}

function fixture() {
  const responses = new Map();
  const runs = ['ci.yml', 'actions-security.yml', 'application-security.yml'].map((file, index) => {
    const run = { ...ok, ...source, repository, head_repository: repository, event: 'push',
      id: index + 1, path: '.github/workflows/' + file };
    responses.set('workflows/' + file + '/runs?branch=main&event=push&per_page=1', { workflow_runs: [run] });
    return run;
  });
  const jobs = [
    job(1, 10, 'test', 'ci'),
    job(2, 20, 'CodeQL Actions', 'actions-security'),
    job(3, 30, 'scan / ' + js, 'repokeel-codeql-job'),
    job(3, 31, js, 'application-security')
  ];
  for (const run of runs) {
    const group = jobs.filter(job => job.run_id === run.id);
    responses.set('runs/' + run.id + '/jobs', { total_count: group.length, jobs: group });
    if (run.id > 1) responses.set('runs/' + run.id + '/artifacts', { total_count: 0, artifacts: [] });
  }
  responses.set('jobs/20/logs', stamp + 'Reviewed Actions finding identities: match\r\n');
  responses.set('jobs/30/logs', stamp + 'console.log(`Reviewed finding identities: ${baseline}`)\n' +
    stamp + 'Reviewed finding identities: match\n');
  const seen = new Set();
  function gh(command, path, ...args) {
    assert.equal(command, 'api');
    assert.ok(path.startsWith(root));
    const key = path.slice(root.length);
    assert.ok(responses.has(key));
    const value = responses.get(key);
    if (key.startsWith('workflows/') && !seen.has(key)) seen.add(key);
    else responses.delete(key);
    assert.deepEqual(args, key.endsWith('/logs') ? ['--allow-escape-sequences'] : []);
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  return { gh, runs, jobs, responses };
}

test('release consumes exactly three main push runs and only two private logs', () => {
  const { gh, responses } = fixture();
  assert.deepEqual(verifyChecks(sha, gh), [1, 2, 3]);
  assert.equal(responses.size, 0);
});

test('release rejects invalid SHAs before reading GitHub', () => {
  for (const value of ['', 'abc', sha.repeat(1000), [sha]]) {
    assert.throws(() => verifyChecks(value, () => assert.fail()), /Invalid release SHA/);
  }
});

test('release rejects stale runs, other origins, reruns and incomplete checks', () => {
  for (const mutate of [
    f => f.runs[0].head_sha = 'b'.repeat(40),
    f => f.runs[0].head_branch = 'other',
    f => f.runs[0].event = 'pull_request',
    f => f.runs[0].head_repository = { full_name: 'fork/repokeel' },
    f => f.runs[1].path = f.runs[2].path,
    f => f.runs[1].status = 'in_progress',
    f => f.runs[2].conclusion = 'failure',
    f => f.runs[1].run_attempt++,
    f => f.jobs[0].steps.pop(),
    f => f.jobs[1].run_attempt++,
    f => f.jobs[2].run_id++,
    f => f.jobs[2].steps.at(-1).conclusion = 'skipped',
    f => f.jobs[3].name = 'other',
    f => f.responses.get('runs/3/jobs').total_count++,
    f => f.responses.get('runs/2/artifacts').total_count++,
    f => f.responses.get('runs/3/artifacts').artifacts.push({})
  ]) {
    const f = fixture();
    mutate(f);
    assert.throws(() => verifyChecks(sha, f.gh), /\.yml:/, String(mutate));
  }
});

test('release rejects ambiguous verdicts and never echoes private output', () => {
  const good = stamp + 'Reviewed finding identities: match\n';
  for (const log of ['', 'x'.repeat(8388609) + '\n' + good, 'echo ' + good, good + good,
    good + good.replace('match', 'mismatch'), good.replace('match', 'match.'),
    good.replace('finding', 'Actions finding'), good.replace('16:11', '16:01')]) {
    const f = fixture();
    f.responses.set('jobs/30/logs', 'private data\n' + log);
    assert.throws(() => verifyChecks(sha, f.gh), e => /runtime verdict/.test(e.message) && !e.message.includes('private'));
  }
  assert.throws(() => verifyChecks(sha, () => 'private data'), /^Error: Could not read GitHub Actions metadata\.$/);
});

test('only a stable rerun with all jobs from its latest attempt is accepted', () => {
  const f = fixture();
  f.runs[2].run_attempt = f.jobs[2].run_attempt = f.jobs[3].run_attempt = 2;
  assert.deepEqual(verifyChecks(sha, f.gh), [1, 2, 3]);
  const mixed = fixture();
  mixed.runs[2].run_attempt = mixed.jobs[2].run_attempt = 2;
  assert.throws(() => verifyChecks(sha, mixed.gh), /invalid job/);
  for (const field of ['id', 'run_attempt']) {
    const moving = fixture();
    assert.throws(() => verifyChecks(sha, (...args) => {
      if (args[1].endsWith('/30/logs')) moving.runs[0][field]++;
      return moving.gh(...args);
    }), /run changed/);
  }
});
