/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../../../', import.meta.url);
const readWorkflow = name => readFileSync(new URL('.github/workflows/' + name + '.yml', root), 'utf8');
const caller = readWorkflow('application-security');
const scan = readWorkflow('repokeel-codeql-job');
const configStep = 'Validate reviewed baseline configuration';
const summarizeStep = 'Summarize the local CodeQL report';
const guardStep = 'Require a successful analysis job';

function runStep(workflow, name, env) {
  const step = workflow.split('      - name: ' + name + '\n')[1].split('\n      - name: ')[0];
  const script = step.split('        run: |\n')[1].replace(/^          /gm, '');
  return spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
    cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH, ...env }
  });
}

const downstream = 'example/application';
const upstream = 'omarcosdecastro/repokeel';
function configuration(mode, digest, repo = downstream) {
  return { REQUIRE_REVIEWED_BASELINE: mode, REVIEWED_SET_SHA256: digest, GITHUB_REPOSITORY: repo };
}

test('workflow passes the pin through the secret channel, validates before checkout and retains the terminal check', () => {
  assert.match(caller, /require-reviewed-baseline: false/);
  assert.match(caller, /secrets:\n      reviewed-set-sha256: \$\{\{ vars\.REPOKEEL_CODEQL_BASELINE_SHA256 \}\}/);
  assert.match(caller, /needs: scan\n    if: \$\{\{ always\(\) \}\}/);
  assert.match(caller, /SCAN_RESULT: \$\{\{ needs\.scan\.result \}\}/);
  assert.match(scan, /require-reviewed-baseline:\n        type: boolean\n        required: true/);
  assert.match(scan, /REQUIRE_REVIEWED_BASELINE: \$\{\{ toJSON\(inputs.require-reviewed-baseline\) \}\}/);
  assert.equal(scan.match(/REVIEWED_SET_SHA256: \$\{\{ secrets\.reviewed-set-sha256 \}\}/g)?.length, 2);
  assert.ok(scan.indexOf(configStep) < scan.indexOf('Check out application source'));
});

test('configuration accepts the optional counts mode, either pinned mode and the built-in policy', () => {
  const pin = 'a'.repeat(64);
  for (const env of [configuration('false', ''), configuration('false', pin),
    configuration('true', pin), configuration('true', '', upstream)]) {
    assert.equal(runStep(scan, configStep, env).status, 0);
  }
});

test('configuration rejects missing and malformed inputs with fixed diagnostics', () => {
  const invalid = 'Invalid reviewed baseline configuration. Expected a lowercase SHA-256 digest.\n';
  for (const [env, expected] of [
    ...['private/marker', 'A'.repeat(64), '0'.repeat(63), '0'.repeat(4096), 'a'.repeat(64) + '\n']
      .map(pin => [configuration('false', pin), invalid]),
    [configuration('true', 'private/marker', upstream), invalid],
    [configuration('true', ''), 'Missing required reviewed baseline. Configure REPOKEEL_CODEQL_BASELINE_SHA256.\n'],
    [configuration('private-mode', ''), 'Invalid reviewed baseline mode. Set require-reviewed-baseline to true or false.\n']
  ]) {
    const run = runStep(scan, configStep, env);
    assert.equal(run.status, 1);
    assert.equal(run.stdout, '');
    assert.equal(run.stderr, expected);
  }
});

test('summary requires a reported scan and every enforced comparison must match', t => {
  const dir = mkdtempSync(join(tmpdir(), 'repokeel-workflow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'repokeel-codeql-results'));
  const pin = createHash('sha256').update(JSON.stringify({ schema: 'repokeel-codeql-js-baseline-v1', digests: [] })).digest('hex');
  const run = { tool: { driver: { name: 'CodeQL' } }, invocations: [{ executionSuccessful: true }], results: [] };
  const report = join(dir, 'repokeel-codeql-results/javascript.sarif');
  const write = () => writeFileSync(report, JSON.stringify({ version: '2.1.0', runs: [run] }));
  write();
  function summarize(env) {
    return runStep(scan, summarizeStep, { ...env, RUNNER_TEMP: dir, GITHUB_STEP_SUMMARY: join(dir, 'summary') });
  }
  for (const [env, status, verdict] of [
    [configuration('false', ''), 0, 'not applicable'],
    [configuration('true', pin), 0, 'match'],
    [configuration('false', pin), 0, 'match'],
    [configuration('true', '0'.repeat(64)), 1, 'mismatch'],
    [configuration('true', ''), 1, 'not applicable'],
    [configuration('false', pin, upstream), 1, 'mismatch']
  ]) {
    const result = summarize(env);
    assert.equal(result.status, status, result.stderr);
    assert.ok(result.stdout.includes('Reviewed finding identities: ' + verdict));
  }
  run.invocations[0].executionSuccessful = false;
  write();
  assert.equal(summarize(configuration('false', '')).status, 1);
});

test('the terminal check accepts only an explicitly successful analysis job', () => {
  for (const result of ['success', 'skipped', 'failure', 'cancelled', '', 'unknown']) {
    assert.equal(runStep(caller, guardStep, { SCAN_RESULT: result }).status, result === 'success' ? 0 : 1);
  }
});
