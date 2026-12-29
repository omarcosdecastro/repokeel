// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { requireState, stable, Stop } from './state.mjs';

const lab = 'omarcosdecastro/repokeel-codeql-validation';
const anchor = 'f61998280ac5f838dad0f4597c2b42035c6c4884';
const runs = 'https://github.com/' + lab + '/actions/runs/';
const validId = id => Number.isSafeInteger(id) && id > 0;
const validSha = sha => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha);
const timestamp = value => typeof value === 'string' ? Date.parse(value) : NaN;
const successful = item => item?.status === 'completed' && item.conclusion === 'success';
const trusted = repo => repo?.id === 1479879961 && repo.full_name === lab;

const extensions = [
  { since: 18n, context: 'release-contract-v18', step: 'Verify PowerShell sharing, scanner guidance and native maps' },
  { since: 20n, context: 'sharing-v20', step: 'Verify Git LFS coverage and telemetry privacy' },
  { since: 21n, context: 'pipeline-v21', step: 'Verify dlt, Streamlit and Meltano file privacy' },
  { since: 22n, context: 'map-snapshot-v22', step: 'Verify pinned map snapshots and workflow configuration ranking' }
];

function receipt(status, { sha, releaseId }) {
  const runId = typeof status.target_url === 'string' ? Number(status.target_url.slice(runs.length)) : null;
  const created = timestamp(status.created_at);
  requireState(validId(status.id) && status.creator?.id === 41898282 &&
    status.creator.login === 'github-actions[bot]' && status.creator.type === 'Bot' &&
    status.description === releaseId + '@' + sha && validId(runId) && status.target_url === runs + runId &&
    Number.isFinite(created),
  'Validation receipt identity mismatch.');
  requireState(['success', 'pending'].includes(status.state), 'Release validation failed.');
  return { runId, statusId: status.id, created, pending: status.state === 'pending' };
}

function receipts(read, release, contexts) {
  const pages = read('commits/' + anchor + '/statuses?per_page=100', '--paginate', '--slurp');
  requireState(Array.isArray(pages) && pages.length && pages.every(Array.isArray),
    'Invalid validation status response.');
  // GitHub returns statuses newest first. Validate each latest match before reporting missing evidence.
  const statuses = pages.flat();
  const found = contexts.map(context => statuses.find(item => item?.context === context))
    .filter(Boolean).map(status => receipt(status, release));
  requireState(found.every(item => item.runId === found[0].runId) &&
    new Set(found.map(item => item.statusId)).size === found.length,
  'Validation receipts do not identify one run with distinct statuses.');
  if (found.length !== contexts.length || found.some(item => item.pending)) return null;
  return found;
}

function workflow(read, id) {
  const run = read('actions/runs/' + id);
  requireState(run?.id === id && run.html_url === runs + id && trusted(run.repository) &&
    trusted(run.head_repository) && run.workflow_id === 464349863 &&
    run.path === '.github/workflows/release-coverage.yml' && run.name === 'RepoKeel release coverage' &&
    ['schedule', 'workflow_dispatch'].includes(run.event) && run.head_branch === 'main' &&
    validSha(run.head_sha) && validId(run.run_attempt), 'Unexpected validation workflow.');
  if (['queued', 'in_progress', 'waiting', 'requested', 'pending'].includes(run.status) &&
      run.conclusion === null) return null;
  requireState(successful(run), 'Validation workflow did not succeed.');
  return run;
}

function checkJobs(read, run, { tag, sha, releaseId }, proof, required) {
  const data = read('actions/runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100');
  requireState(Array.isArray(data?.jobs) && data.total_count === data.jobs.length,
    'Incomplete validation job list.');
  const prefix = 'validate (' + [tag, sha, releaseId].join(', ') + ') / ';
  function job(name) {
    const matches = data.jobs.filter(item => item?.name === prefix + name);
    const item = matches[0];
    requireState(matches.length === 1 && successful(item) && validId(item.id) &&
      item.run_id === run.id && item.run_attempt === run.run_attempt && item.head_branch === 'main' &&
      item.head_sha === run.head_sha && Array.isArray(item.steps), 'Missing or invalid validation job.');
    return item;
  }
  function step(item, name) {
    const matches = item.steps.filter(s => s?.name === name);
    requireState(matches.length === 1 && successful(matches[0]), 'Missing or invalid validation step.');
    return matches[0];
  }
  const probe = job('probe / coverage');
  const record = job('record');
  for (const name of [
    'Validate the release inputs', 'Verify the checked-out release and action entry point',
    'Verify codemap status JSON and privacy', 'Prepare synthetic reports outside the checkout',
    'Report duplicate coverage', 'Report distinct coverage', 'Report mixed coverage',
    'Verify report results', 'Enforce duplicate coverage', 'Enforce mixed coverage',
    'Verify enforcement on a clean example', 'Check the release summary and privacy contract',
    'Remove synthetic reports'
  ]) step(probe, name);
  for (const extension of required) step(probe, extension.step);
  // The target URL omits the attempt. Bind every receipt to this recording step.
  const writer = step(record, 'Run python3 -IB scripts/releases.py record');
  const start = timestamp(writer.started_at);
  const end = timestamp(writer.completed_at);
  requireState(probe.id !== record.id && proof.every(({ created }) => start <= created && created <= end),
    'Validation receipt does not match this attempt.');
}

export function verifyEvidence(release, gh) {
  requireState(typeof release?.tag === 'string' && release.tag.length <= 65 && stable.test(release.tag) &&
    validSha(release.sha) && validId(release.releaseId), 'Invalid release identity.');
  const [major, minor] = release.tag.slice(1).split('.').map(BigInt);
  const required = extensions.filter(extension => major > 0n || minor >= extension.since);
  const contexts = ['coverage-codemap', ...required.map(extension => extension.context)]
    .map(name => 'repokeel/' + name + '/' + release.tag);
  function read(path, ...args) {
    try { return JSON.parse(gh('api', 'repos/' + lab + '/' + path, ...args)); }
    catch { throw new Stop('Could not read release validation metadata.'); }
  }
  const initial = receipts(read, release, contexts);
  if (!initial) return null;
  const run = workflow(read, initial[0].runId);
  if (!run) return null;
  checkJobs(read, run, release, initial, required);
  const artifacts = read('actions/runs/' + run.id + '/artifacts');
  requireState(artifacts?.total_count === 0 && Array.isArray(artifacts.artifacts) &&
    artifacts.artifacts.length === 0, 'Expected no validation artifacts.');
  const latest = workflow(read, run.id);
  const current = receipts(read, release, contexts);
  requireState(latest?.run_attempt === run.run_attempt && latest.head_sha === run.head_sha &&
    current?.every((item, i) => item.runId === run.id && item.statusId === initial[i].statusId &&
      item.created === initial[i].created),
  'Validation evidence changed during verification.');
  return run.id;
}
