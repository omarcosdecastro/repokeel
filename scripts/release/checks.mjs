// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
const repo = 'omarcosdecastro/repokeel';
const js = 'CodeQL JavaScript and TypeScript';
const reader = 'Load the pinned RepoKeel summary reader outside the application checkout';
const workflows = [
  {
    file: 'ci.yml',
    jobs: [{ name: 'test', steps: [
      'Verify the public CodeQL workflow pin',
      'Check the security review action outputs', 'Check the scanner coverage statuses', 'Check the consumer outputs',
      'Install dependencies', 'Run tests', 'RepoKeel Audit', 'Check files for sharing'
    ] }]
  },
  {
    file: 'actions-security.yml',
    jobs: [{ name: 'CodeQL Actions', verdict: 'Reviewed Actions finding identities: match', steps: [
      'Require standard runner logging', 'Check out workflow source', 'Initialize GitHub CodeQL',
      'Analyze workflow source', reader, 'Check the empty Actions baseline'
    ] }]
  },
  {
    file: 'application-security.yml',
    jobs: [
      { name: 'scan / ' + js, verdict: 'Reviewed finding identities: match', steps: [
        'Require standard runner logging', 'Validate reviewed baseline configuration',
        'Check out application source', 'Initialize GitHub CodeQL',
        'Analyze application source', reader, 'Summarize the local CodeQL report'
      ] },
      { name: js, steps: ['Require a successful analysis job'] }
    ]
  }
];

function successful(item) {
  return item?.status === 'completed' && item.conclusion === 'success';
}

function validId(id) {
  return Number.isSafeInteger(id) && id > 0;
}

function hasVerdict(log, step, expected) {
  // The runner echoes shell source containing templates. Require one timestamped
  // output line within the summary step. Step metadata has whole-second precision.
  if (typeof log !== 'string' || log.length > 8 * 1024 * 1024) return false;
  const lines = log.split(/\r?\n/).filter(line => /^(?:\S+ )?Reviewed (?:Actions )?finding identities:/.test(line));
  if (lines.length !== 1) return false;
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z) (.*)$/.exec(lines[0]);
  if (!match || match[2] !== expected) return false;
  const time = Date.parse(match[1]);
  return time >= Date.parse(step.started_at) && time < Date.parse(step.completed_at) + 1000;
}

export function verifyChecks(sha, gh) {
  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid release SHA.');
  const ids = new Set();
  const jobIds = new Set();
  const api = (path, ...args) => gh('api', 'repos/' + repo + '/actions/' + path, ...args);
  const read = path => {
    try { return JSON.parse(api(path)); }
    catch { throw new Error('Could not read GitHub Actions metadata.'); }
  };
  const snapshots = [];
  for (const { file, jobs } of workflows) {
    const requireProof = (condition, reason) => {
      if (!condition) throw new Error(file + ': ' + reason);
    };
    // Do not filter by SHA or success. That could select an older green run.
    const latest = 'workflows/' + file + '/runs?branch=main&event=push&per_page=1';
    const runs = read(latest)?.workflow_runs;
    const run = runs?.[0];
    requireProof(Array.isArray(runs) && runs.length === 1 && validId(run?.id) && !ids.has(run.id) &&
      run.path === '.github/workflows/' + file && run.event === 'push' && run.head_branch === 'main' &&
      run.repository?.full_name === repo && run.head_repository?.full_name === repo &&
      run.head_sha === sha && validId(run.run_attempt) && successful(run), 'missing successful latest main push run at release SHA');
    snapshots.push({ latest, run });
    ids.add(run.id);
    const path = 'runs/' + run.id;
    const data = read(path + '/jobs');
    requireProof(data?.total_count === jobs.length && Array.isArray(data.jobs) &&
      data.jobs.length === jobs.length, 'unexpected job count');
    for (const { name, steps, verdict } of jobs) {
      const job = data.jobs.find(item => item?.name === name);
      requireProof(successful(job) && validId(job.id) && !jobIds.has(job.id) &&
        job.run_id === run.id && job.run_attempt === run.run_attempt && job.head_sha === sha && job.head_branch === 'main' &&
        Array.isArray(job.steps) && job.steps.every(successful), 'invalid job or step in ' + name);
      jobIds.add(job.id);
      const required = job.steps.filter(step => steps.includes(step.name));
      requireProof(required.length === steps.length && steps.every((s, i) => required[i].name === s),
        'missing, duplicated or reordered steps in ' + name);
      if (!verdict) continue;
      const artifacts = read(path + '/artifacts');
      requireProof(artifacts?.total_count === 0 && Array.isArray(artifacts.artifacts) &&
        artifacts.artifacts.length === 0, 'expected zero security artifacts');
      let verified = false;
      try {
        // ANSI runner output stays in memory. Never print logs or propagate gh diagnostics.
        const log = api('jobs/' + job.id + '/logs', '--allow-escape-sequences');
        verified = hasVerdict(log, required.at(-1), verdict);
      } catch { /* Fail closed without disclosing log content. */ }
      requireProof(verified, 'missing or conflicting runtime verdict in ' + name);
    }
  }
  // A rerun keeps its ID. Recheck the attempt after reading all job logs.
  for (const { latest, run } of snapshots) {
    const runs = read(latest)?.workflow_runs;
    if (!Array.isArray(runs) || runs.length !== 1 || runs[0]?.id !== run.id ||
        runs[0].run_attempt !== run.run_attempt || runs[0].head_sha !== sha || !successful(runs[0])) {
      throw new Error('GitHub Actions run changed while verifying the release.');
    }
  }
  return [...ids];
}
