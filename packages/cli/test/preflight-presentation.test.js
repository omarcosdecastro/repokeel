/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const fixture = name => fileURLToPath(new URL(`../../core/fixtures/${name}`, import.meta.url));
function preflight(name, ...args) {
  const result = spawnSync(process.execPath, [bin, 'preflight', '--path', fixture(name), ...args], { encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  return result;
}

test('preflight human output explains local authority and advisory presentation', () => {
  const result = preflight('good-repo');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /README presentation signals \(advisory\)/);
  assert.match(result.stdout, /does not predict stars or adoption and does not control the verdict/);
  assert.match(result.stdout, /not publication authorization/);
  assert.doesNotMatch(result.stdout, /Star Magnet|Conversion Psychology Index|ready for release!/);
});

test('preflight JSON preserves the public score schema and blocked exit status', () => {
  for (const [name, exit, verdict] of [['good-repo', 0, 'APPROVED_FOR_PUBLISH'], ['bad-repo', 1, 'BLOCKED']]) {
    const result = preflight(name, '--json');
    assert.equal(result.status, exit, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.verdict, verdict);
    assert.equal(typeof report.conversionIndex.score, 'number');
    assert.deepEqual(Object.keys(report.conversionIndex.criteria), ['aboveTheFold', 'quickStart', 'credibility', 'starEngagement', 'scannability']);
    assert.equal(report.hardGates.length, 5);
  }
});

test('blocked human output recommends inspection and preview before a write', () => {
  const result = preflight('bad-repo');
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /repokeel plan/);
  assert.match(result.stdout, /repokeel apply --preview/);
  assert.doesNotMatch(result.stdout, /Resolve blockers with `repokeel apply`/);
});
