// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyEvidence } from '../../../scripts/release/evidence.mjs';
import { Stop } from '../../../scripts/release/state.mjs';

const release = { tag: 'v0.16.0', sha: 'a'.repeat(40), releaseId: 71 };
const lab = 'omarcosdecastro/repokeel-codeql-validation';
const anchor = 'f61998280ac5f838dad0f4597c2b42035c6c4884';
const base = 'repos/' + lab + '/';
const path = 'actions/runs/42';
const ok = { status: 'completed', conclusion: 'success' };
const probeSteps = [
  'Validate the release inputs', 'Verify the checked-out release and action entry point',
  'Verify codemap status JSON and privacy', 'Prepare synthetic reports outside the checkout',
  'Report duplicate coverage', 'Report distinct coverage', 'Report mixed coverage',
  'Verify report results', 'Enforce duplicate coverage', 'Enforce mixed coverage',
  'Verify enforcement on a clean example', 'Check the release summary and privacy contract',
  'Remove synthetic reports'
];

function fixture() {
  const status = {
    id: 4, state: 'success', context: 'repokeel/coverage-codemap/v0.16.0',
    description: '71@' + release.sha, target_url: 'https://github.com/' + lab + '/' + path,
    creator: { login: 'github-actions[bot]', type: 'Bot', id: 41898282 },
    created_at: '2026-12-24T14:25:53Z'
  };
  const source = { head_branch: 'main', head_sha: 'b'.repeat(40), run_attempt: 1 };
  const repository = { full_name: lab, id: 1479879961 };
  const run = { ...ok, ...source, id: 42, workflow_id: 464349863, name: 'RepoKeel release coverage',
    path: '.github/workflows/release-coverage.yml', repository, head_repository: { ...repository },
    event: 'schedule', html_url: status.target_url };
  const prefix = 'validate (v0.16.0, ' + release.sha + ', 71) / ';
  const probe = { ...ok, ...source, id: 8, run_id: 42, name: prefix + 'probe / coverage',
    steps: probeSteps.map(name => ({ ...ok, name })) };
  const record = { ...probe, id: 9, name: prefix + 'record', steps: [
    { ...ok, name: 'Run python3 -IB scripts/releases.py record',
      started_at: '2026-12-24T14:25:51Z', completed_at: '2026-12-24T14:25:54Z' }
  ] };
  const jobs = { total_count: 2, jobs: [probe, record] };
  const artifacts = { total_count: 0, artifacts: [] };
  const pages = [[status]];
  const calls = [];
  function gh(...args) {
    calls.push(args);
    const [command, route, ...flags] = args;
    assert.equal(command, 'api');
    if (route === base + 'commits/' + anchor + '/statuses?per_page=100') {
      assert.deepEqual(flags, ['--paginate', '--slurp']);
      return JSON.stringify(pages);
    }
    assert.deepEqual(flags, []);
    if (route === base + path) return JSON.stringify(run);
    if (route === base + path + '/attempts/1/jobs?per_page=100') return JSON.stringify(jobs);
    if (route === base + path + '/artifacts') return JSON.stringify(artifacts);
    assert.fail('Unexpected read');
  }
  return { status, run, probe, record, jobs, pages, artifacts, gh, calls };
}

test('read only lab metadata, accepting the latest exact status and no artifacts', () => {
  for (const event of ['schedule', 'workflow_dispatch']) {
    const f = fixture();
    f.run.event = event;
    f.pages.unshift([{ ...f.status, context: 'repokeel/coverage/v0.16.0' }]);
    f.pages.push([{ ...f.status, id: 2, state: 'failure' }]);
    assert.equal(verifyEvidence(release, f.gh), 42);
    assert.equal(f.calls.length, 6);
  }
});

test('missing or in-progress evidence remains pending', () => {
  for (const change of [
    f => { f.status.context = 'repokeel/coverage/v0.16.0'; },
    f => { f.status.state = 'pending'; },
    f => { f.run.status = 'in_progress'; f.run.conclusion = null; }
  ]) {
    const f = fixture();
    change(f);
    assert.equal(verifyEvidence(release, f.gh), null);
  }
});

test('no fallback to stale or mismatched evidence', () => {
  for (const change of [
    f => f.pages[0].unshift({ ...f.status, state: 'failure' }),
    f => f.status.creator.id++, f => f.status.creator.login = 'other',
    f => f.status.description = '72@' + release.sha,
    f => f.status.description = '71@' + f.run.head_sha,
    f => f.status.target_url += '/logs', f => f.status.target_url += '0'.repeat(30),
    f => f.run.head_repository.id++, f => f.run.workflow_id++, f => f.run.path += '.bak',
    f => f.run.event = 'pull_request', f => f.run.head_branch = 'other',
    f => f.run.conclusion = 'failure', f => f.run.id++,
    f => f.probe.run_attempt++, f => f.probe.run_id++, f => f.probe.name += 'extra',
    f => f.record.steps[0].conclusion = 'skipped', f => f.record.name += 'extra',
    f => f.status.created_at = '2026-12-23T14:25:53Z',
    f => f.jobs.total_count++, f => f.artifacts.total_count++, f => f.artifacts.artifacts.push({}),
    f => { f.jobs.jobs.push(f.probe); f.jobs.total_count++; },
    ...probeSteps.map((_, i) => f => f.probe.steps[i].conclusion = 'skipped')
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => verifyEvidence(release, f.gh), Stop, String(change));
  }
});

test('reject drift during verification', () => {
  for (const change of [f => f.run.run_attempt++, f => f.status.id++]) {
    const f = fixture();
    assert.throws(() => verifyEvidence(release, (...args) => {
      if (f.calls.length === 4) change(f);
      return f.gh(...args);
    }), Stop);
  }
});

test('invalid input and unreadable metadata never echo raw values', () => {
  for (const tag of ['', 'v0.1', 'v' + '9'.repeat(10000) + '.1.1']) {
    const f = fixture();
    assert.throws(() => verifyEvidence({ ...release, tag }, f.gh), Stop);
    assert.equal(f.calls.length, 0);
  }
  for (const gh of [() => { throw Error('private'); }, () => 'private', () => 'null', () => '{}']) {
    assert.throws(() => verifyEvidence(release, gh), e => e instanceof Stop && !e.message.includes('private'));
  }
});
