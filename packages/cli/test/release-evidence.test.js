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

function fixture(tag = release.tag) {
  const status = {
    id: receiptCount, state: 'success', context: 'repokeel/coverage-codemap/' + tag,
    description: '71@' + release.sha, target_url: 'https://github.com/' + lab + '/' + path,
    creator: { login: 'github-actions[bot]', type: 'Bot', id: 41898282 },
    created_at: '2026-12-24T14:25:53Z'
  };
  const source = { head_branch: 'main', head_sha: 'b'.repeat(40), run_attempt: 1 };
  const repository = { full_name: lab, id: 1479879961 };
  const run = { ...ok, ...source, id: 42, workflow_id: 464349863, name: 'RepoKeel release coverage',
    path: '.github/workflows/release-coverage.yml', repository, head_repository: { ...repository },
    event: 'schedule', html_url: status.target_url };
  const prefix = 'validate (' + tag + ', ' + release.sha + ', 71) / ';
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
    if (route === base + path + '/attempts/' + run.run_attempt + '/jobs?per_page=100') return JSON.stringify(jobs);
    if (route === base + path + '/artifacts') return JSON.stringify(artifacts);
    assert.fail('Unexpected read');
  }
  return { target: { ...release, tag }, status, run, probe, record, jobs, pages, artifacts, gh, calls };
}

const extensions = [
  ['release-contract-v18', 'Verify PowerShell sharing, scanner guidance and native maps'],
  ['sharing-v20', 'Verify Git LFS coverage and telemetry privacy'],
  ['pipeline-v21', 'Verify dlt, Streamlit and Meltano file privacy'],
  ['map-snapshot-v22', 'Verify pinned map snapshots and workflow configuration ranking']
];

const receiptCount = extensions.length + 1;

function evidence(tag = 'v0.22.0', count = receiptCount) {
  const f = fixture(tag);
  const receipts = [f.status];
  const steps = [];
  for (const [context, name] of extensions.slice(0, count - 1)) {
    const receipt = { ...f.status, id: f.status.id - receipts.length, creator: { ...f.status.creator },
      context: 'repokeel/' + context + '/' + tag, created_at: '2026-12-24T14:25:52Z' };
    const step = { ...ok, name };
    receipts.push(receipt);
    steps.push(step);
    f.pages.push([receipt]);
    f.probe.steps.push(step);
  }
  return { ...f, receipts, steps };
}

test('read only lab metadata, accepting the latest exact status and no artifacts', () => {
  for (const event of ['schedule', 'workflow_dispatch']) {
    const f = fixture();
    f.run.event = event;
    f.pages.unshift([{ ...f.status, id: f.status.id + 1, context: 'repokeel/coverage/v0.16.0' }]);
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
    f => f.pages[0].unshift({ ...f.status, id: f.status.id + 1, state: 'failure' }),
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

test('require the cumulative release contexts and steps at each version boundary', () => {
  for (const [tag, count] of [
    ['v0.16.0', 1], ['v0.17.100', 1], ['v0.18.0', 2], ['v0.19.2', 2],
    ['v0.20.0', 3], ['v0.20.100', 3], ['v0.21.0', 4], ['v0.21.100', 4],
    ['v0.22.0', 5], ['v0.22.1', 5], ['v0.100.0', 5], ['v1.0.0', 5], ['v12.3.4', 5]
  ]) {
    const f = evidence(tag, count);
    const last = f.receipts.at(-1);
    f.pages[0].unshift({ ...last, id: f.status.id + 1, context: last.context + '-other', state: 'failure' });
    for (const [context] of extensions.slice(count - 1)) {
      f.pages.push([{ context: 'repokeel/' + context + '/' + tag, state: 'failure' }]);
    }
    f.pages.push(f.receipts.map(item => ({ ...item, id: item.id + 10, state: 'failure' })));
    assert.equal(verifyEvidence(f.target, f.gh), 42, tag);
    assert.equal(f.calls.length, 6);
    f.pages.pop();
    last.context += '-other';
    assert.equal(verifyEvidence(f.target, f.gh), null, tag);
  }
});

test('a missing or pending receipt keeps validation pending without falling back', () => {
  // The lab writes the compatibility status last.
  for (let remaining = receiptCount; remaining > 0; remaining--) {
    const f = evidence();
    f.pages.splice(0, remaining, []);
    assert.equal(verifyEvidence(f.target, f.gh), null);
    assert.equal(f.calls.length, 1);
  }
  for (let i = 0; i < receiptCount; i++) {
    for (const replace of [
      item => { item.context += '-other'; },
      (item, f) => f.pages.unshift([{ ...item, id: f.status.id + 1, state: 'pending' }])
    ]) {
      const f = evidence();
      replace(f.receipts[i], f);
      assert.equal(verifyEvidence(f.target, f.gh), null);
      assert.equal(f.calls.length, 1);
    }
  }
});

test('reject a failed or invalid latest receipt even if its peer is missing or pending', () => {
  for (let i = 0; i < receiptCount; i++) {
    for (const change of [
      item => item.state = 'failure', item => item.state = 'error', item => item.state = 'private',
      item => item.creator.id++, item => item.creator.type = 'User', item => item.creator.login = 'private',
      item => item.description = '72@' + release.sha, item => item.description = '71@' + 'b'.repeat(40),
      item => item.description = '71@' + release.sha.slice(0, 7),
      item => item.target_url += '/private', item => item.target_url = item.target_url.replace('/42', '/042'),
      item => item.created_at = 'private', item => item.created_at = [item.created_at], item => item.id = 0
    ]) {
      for (const state of ['success', 'pending', 'missing']) {
        const f = evidence();
        const item = f.receipts[i];
        const peer = f.receipts[(i + 1) % receiptCount];
        if (state === 'missing') peer.context += '-other';
        else peer.state = state;
        const replacement = { ...item, creator: { ...item.creator }, id: f.status.id + 1 };
        change(replacement);
        f.pages.unshift([replacement]);
        assert.throws(() => verifyEvidence(f.target, f.gh),
          e => e instanceof Stop && !e.message.includes('private'), i + ': ' + change);
        assert.equal(f.calls.length, 1);
      }
    }
  }
});

test('reject conflicting runs and duplicate status IDs even with partial evidence', () => {
  for (const [tag, count] of [['v0.21.0', 4], ['v0.22.0', 5]]) {
    for (const change of [
      (item, peer) => item.id = peer.id,
      item => item.target_url = item.target_url.replace('/42', '/43')
    ]) {
      for (let missing = 0; missing <= count - 2; missing++) {
        const f = evidence(tag, count);
        // Retain the first and last statuses even with missing peers.
        f.pages.splice(1, missing);
        change(f.receipts.at(-1), f.status);
        assert.throws(() => verifyEvidence(f.target, f.gh), /one run with distinct statuses/);
        assert.equal(f.calls.length, 1);
      }
    }
  }
});

test('require exactly one successful step for each applicable extension', () => {
  for (const [tag, count] of [['v0.18.0', 2], ['v0.20.0', 3], ['v0.21.0', 4], ['v0.22.0', 5]]) {
    for (let i = 0; i < count - 1; i++) {
      for (const change of [
        item => item.name += ' extra', item => item.conclusion = 'skipped', item => item.conclusion = 'failure',
        item => item.status = 'in_progress', (item, f) => f.probe.steps.push({ ...item })
      ]) {
        const f = evidence(tag, count);
        change(f.steps[i], f);
        assert.throws(() => verifyEvidence(f.target, f.gh), /invalid validation step/, tag + ': ' + i);
      }
    }
  }
});

test('require both jobs and their own steps in the current run and attempt', () => {
  for (const change of [
    f => f.record.steps.push(f.probe.steps.pop()),
    f => f.probe.run_id++, f => f.probe.run_attempt++,
    f => f.record.steps.push({ ...f.record.steps[0] }),
    f => f.record.steps[0].started_at = [f.record.steps[0].started_at],
    f => f.record.steps[0].completed_at = { toString: 'private' },
    f => f.probe.steps[1].conclusion = 'failure'
  ]) {
    const f = evidence();
    change(f);
    assert.throws(() => verifyEvidence(f.target, f.gh),
      e => e instanceof Stop && !e.message.includes('Could not read'), String(change));
  }
});

test('all receipts must fall within the recording step of the current run attempt', () => {
  const f = evidence();
  f.run.run_attempt = f.probe.run_attempt = f.record.run_attempt = 2;
  f.receipts.at(-1).created_at = f.record.steps[0].started_at;
  f.status.created_at = f.record.steps[0].completed_at;
  assert.equal(verifyEvidence(f.target, f.gh), 42);
  for (const item of f.receipts) {
    const original = item.created_at;
    for (const time of ['2026-12-24T14:25:50Z', '2026-12-24T14:25:55Z']) {
      item.created_at = time;
      assert.throws(() => verifyEvidence(f.target, f.gh), Stop);
    }
    item.created_at = original;
  }
  f.record.run_attempt = 1;
  assert.throws(() => verifyEvidence(f.target, f.gh), Stop);
});

test('reread every context and reject drift in any receipt', () => {
  for (let i = 0; i < receiptCount; i++) {
    for (const change of [
      item => item.id += 10, item => item.created_at = '2026-12-24T14:25:51Z',
      item => item.context += '-other', item => item.state = 'pending', item => item.state = 'failure'
    ]) {
      const f = evidence();
      assert.throws(() => verifyEvidence(f.target, (...args) => {
        if (f.calls.length === 5) change(f.receipts[i]);
        return f.gh(...args);
      }), Stop, i + ': ' + change);
      assert.equal(f.calls.length, 6);
    }
  }
});

test('invalid input and unreadable metadata never echo raw values', () => {
  for (const tag of ['', 'v0.1', 'v0.018.0', 'v0.18.0-rc.1',
    'v' + '9'.repeat(61) + '.1.1', 'v' + '9'.repeat(10000) + '.1.1']) {
    const f = fixture();
    assert.throws(() => verifyEvidence({ ...release, tag }, f.gh), Stop);
    assert.equal(f.calls.length, 0);
  }
  for (const gh of [() => { throw Error('private'); }, () => 'private', () => 'null', () => '{}']) {
    assert.throws(() => verifyEvidence(release, gh), e => e instanceof Stop && !e.message.includes('private'));
  }
});
