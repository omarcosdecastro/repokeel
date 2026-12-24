// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { requireState, stable, Stop } from './state.mjs';

const lab = 'omarcosdecastro/repokeel-codeql-validation';
const anchor = 'f61998280ac5f838dad0f4597c2b42035c6c4884';
const runs = 'https://github.com/' + lab + '/actions/runs/';
const validId = id => Number.isSafeInteger(id) && id > 0;
const validSha = sha => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha);
const successful = item => item?.status === 'completed' && item.conclusion === 'success';
const trusted = repo => repo?.id === 1479879961 && repo.full_name === lab;

function receipt(read, { tag, sha, releaseId }) {
  // GitHub returns statuses newest first. Never fall back past a failed replacement.
  const pages = read('commits/' + anchor + '/statuses?per_page=100', '--paginate', '--slurp');
  requireState(Array.isArray(pages) && pages.length && pages.every(Array.isArray),
    'Invalid validation status response.');
  const status = pages.flat().find(item => item?.context === 'repokeel/coverage-codemap/' + tag);
  if (!status) return null;
  const id = typeof status.target_url === 'string' ? Number(status.target_url.slice(runs.length)) : null;
  requireState(validId(status.id) && status.creator?.id === 41898282 &&
    status.creator.login === 'github-actions[bot]' && status.creator.type === 'Bot' &&
    status.description === releaseId + '@' + sha && validId(id) && status.target_url === runs + id,
  'Validation receipt identity mismatch.');
  if (status.state === 'pending') return null;
  requireState(status.state === 'success', 'Release validation failed.');
  return { id, statusId: status.id, created: Date.parse(status.created_at) };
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

function checkJobs(read, run, { tag, sha, releaseId }, created) {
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
  // The target URL omits the attempt. Bind the receipt to this recording step.
  const writer = step(record, 'Run python3 -IB scripts/releases.py record');
  requireState(probe.id !== record.id && Date.parse(writer.started_at) <= created &&
    created <= Date.parse(writer.completed_at), 'Validation receipt does not match this attempt.');
}

export function verifyEvidence(release, gh) {
  requireState(typeof release?.tag === 'string' && release.tag.length <= 100 && stable.test(release.tag) &&
    validSha(release.sha) && validId(release.releaseId), 'Invalid release identity.');
  function read(path, ...args) {
    try { return JSON.parse(gh('api', 'repos/' + lab + '/' + path, ...args)); }
    catch { throw new Stop('Could not read release validation metadata.'); }
  }
  const initial = receipt(read, release);
  if (!initial) return null;
  const run = workflow(read, initial.id);
  if (!run) return null;
  checkJobs(read, run, release, initial.created);
  const artifacts = read('actions/runs/' + run.id + '/artifacts');
  requireState(artifacts?.total_count === 0 && Array.isArray(artifacts.artifacts) &&
    artifacts.artifacts.length === 0, 'Expected no validation artifacts.');
  const latest = workflow(read, initial.id);
  const current = receipt(read, release);
  requireState(latest?.run_attempt === run.run_attempt && latest.head_sha === run.head_sha &&
    current?.statusId === initial.statusId && current.id === initial.id && current.created === initial.created,
  'Validation evidence changed during verification.');
  return run.id;
}
