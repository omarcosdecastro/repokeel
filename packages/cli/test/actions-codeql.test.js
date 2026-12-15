// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = new URL('../../../', import.meta.url);
const workflow = fs.readFileSync(new URL('.github/workflows/actions-security.yml', root), 'utf8');
const script = workflow.split("node --input-type=module <<'JS'\n")[1].split('\n          JS')[0];

test('Actions runs independently without uploading reports or sharing the JavaScript baseline', () => {
  for (const text of ['pull_request:', 'branches: [main]', 'languages: actions', 'build-mode: none',
    'upload: never', 'upload-database: \'false\'', 'persist-credentials: false', 'RUNNER_DEBUG',
    "CODEQL_ACTION_DIFF_INFORMED_QUERIES: 'false'", 'CODEQL_OVERLAY_DATABASE_MODE: none']) {
    assert.ok(workflow.includes(text), text);
  }
  assert.doesNotMatch(workflow, /pull_request_target|continue-on-error|REPOKEEL_CODEQL_BASELINE|upload-artifact|: write\b/);
  for (const [, ref] of workflow.matchAll(/uses: (\S+)/g)) assert.match(ref, /@[a-f0-9]{40}$/);
});

test('Actions guard accepts only a successful report with the empty reviewed set', t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'actions-check-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const results = path.join(dir, 'repokeel-codeql-results');
  fs.mkdirSync(results);
  const file = path.join(results, 'actions.sarif');
  const summary = path.join(dir, 'summary');
  const pack = { name: 'codeql/actions-queries', rules: [{ id: 'actions/example' }] };
  const tool = { driver: { name: 'CodeQL' }, extensions: [pack] };
  const run = { tool, invocations: [{ executionSuccessful: true }], results: [] };
  function check(input, verdict = 'inconclusive') {
    fs.rmSync(file, { force: true });
    if (input !== undefined) fs.writeFileSync(file, typeof input === 'string' ? input : JSON.stringify(input));
    fs.writeFileSync(summary, '');
    const r = spawnSync(process.execPath, ['--input-type=module'], { input: script, cwd: root, encoding: 'utf8',
      env: { PATH: process.env.PATH, RUNNER_TEMP: dir, GITHUB_STEP_SUMMARY: summary } });
    const expected = 'Reviewed Actions finding identities: ' + verdict + '\n';
    assert.equal(r.status, verdict === 'match' ? 0 : 1);
    assert.equal(r.stdout, expected);
    assert.equal(r.stderr, '');
    assert.equal(fs.readFileSync(summary, 'utf8'), expected);
  }
  const log = (...runs) => ({ version: '2.1.0', runs });
  check(log(run), 'match');
  check(log({ ...run, results: [{ ruleId: 'actions/example', message: { text: 'PRIVATE' } }] }), 'mismatch');
  for (const input of [undefined, '', 'PRIVATE', 'x'.repeat(8388609), log(), log(run, run)]) check(input);
  for (const partial of [{ results: null }, { results: undefined }, { invocations: [] },
    { invocations: [{ executionSuccessful: false }] }, { invocations: [{ executionSuccessful: true, exitCode: 1 }] },
    { conversion: { tool } }, { tool: { ...tool, driver: { name: 'other' } } }]) check(log({ ...run, ...partial }));
  for (const extensions of [[], [pack, pack], [{ ...pack, rules: [] }],
    [{ ...pack, name: 'codeql/javascript-queries' }], [{ ...pack, rules: [{ id: 'js/example' }] }]]) {
    check(log({ ...run, tool: { ...tool, extensions } }));
  }
});
