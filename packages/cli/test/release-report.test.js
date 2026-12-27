// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { releaseReport } from '../../../scripts/release/report.mjs';

const tag = 'v0.18.0';
const editor = 'https://github.com/omarcosdecastro/repokeel/releases/edit/' + tag;
const listing = '::error::Marketplace listing pending. Confirm the Marketplace checkbox in the release editor, then verify with publish off.';
const downstream = '::error::Downstream validation pending. Check RepoKeel release coverage on main in omarcosdecastro/repokeel-codeql-validation. Wait for it to pass, then verify with publish off.';

for (const [marketplace, validation, exitCode, annotations] of [
  ['pending', 'pending', 3, [listing, downstream]],
  ['pending', 'verified', 3, [listing]],
  ['verified', 'pending', 4, [downstream]],
  ['verified', 'verified', 0, []],
  ['verified', 'not-applicable', 0, []]
]) {
  test(`release report: Marketplace ${marketplace}, validation ${validation}`, () => {
    const result = Object.freeze({ tag, marketplace, validation, runs: [1, 2, 3], extra: '\n::error::PRIVATE_FIXTURE' });
    const json = JSON.stringify(marketplace === 'pending' ? { ...result, editor } : result);
    assert.deepEqual(releaseReport(result, 'true'), { json, exitCode, annotations });
    for (const flag of [undefined, '', 'false', 'true\n::error::PRIVATE_FIXTURE', 'x'.repeat(8192)]) {
      assert.deepEqual(releaseReport(result, flag), { json, exitCode, annotations: [] });
    }
  });
}

test('legacy verification and draft preparation keep their original JSON and succeed without annotations', () => {
  for (const result of [
    { tag: 'v0.13.1', legacyTreeOnly: true, marketplace: 'verified' },
    { tag, branch: 'codex/release-after-v0.17.0', status: 'review-required' }
  ]) {
    assert.deepEqual(releaseReport(result, 'true'), { json: JSON.stringify(result), exitCode: 0, annotations: [] });
  }
});

test('argument and command failures exit 1 without leaking input or reporting a pending release', () => {
  const script = fileURLToPath(new URL('../../../scripts/release/run.mjs', import.meta.url));
  for (const version of ['', 'v0.18.0\n::error::PRIVATE_FIXTURE', 'v1.2.' + '1'.repeat(65), tag]) {
    // Use a file as PATH so checkout cannot find git or gh.
    const result = spawnSync(process.execPath, [script, 'verify', version], {
      env: { GITHUB_ACTIONS: 'true', PATH: script }, encoding: 'utf8', timeout: 10000
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, version === tag ? /^Release stopped during checkout\./ : /^Usage:/);
    assert.doesNotMatch(result.stderr, /PRIVATE_FIXTURE|::error::|pending/);
  }
});
