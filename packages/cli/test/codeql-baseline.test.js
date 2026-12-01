/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesCodeqlBaseline } from '../src/codeql-baseline.js';

function finding(ruleId, uri, hash, column) {
  return {
    ruleId, message: { text: 'Synthetic finding' },
    locations: [{ physicalLocation: { artifactLocation: { uri }, region: { startLine: 4 } } }],
    partialFingerprints: { primaryLocationLineHash: hash, primaryLocationStartColumnFingerprint: column }
  };
}

function scan() {
  return {
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: 'CodeQL' } }, invocations: [{ executionSuccessful: true }],
      results: [
        finding('js/incomplete-multi-character-sanitization', 'packages/governance/test/governance.test.js', '1ec517543db2673d:1', '20'),
        finding('js/second-order-command-line-injection', 'packages/lifecycle/src/gh-runner.js', '38170d9102f3a67f:1', '27')
      ]
    }]
  };
}

test('matches both reviewed identities regardless of order and line number', () => {
  const log = scan();
  assert.equal(matchesCodeqlBaseline(log), true);
  log.runs[0].results.reverse()[0].locations[0].physicalLocation.region.startLine += 120;
  assert.equal(matchesCodeqlBaseline(log), true);
});

for (const [name, mutate] of Object.entries({
  'swapped rules': (r, a, b) => { [a.ruleId, b.ruleId] = [b.ruleId, a.ruleId]; },
  'duplicate result': (r, a) => { r.results[1] = a; },
  'new line hash': (r, a) => { a.partialFingerprints.primaryLocationLineHash = 'new:1'; },
  'new occurrence': (r, a) => { a.partialFingerprints.primaryLocationLineHash = '1ec517543db2673d:2'; },
  'new column fingerprint': (r, a) => { a.partialFingerprints.primaryLocationStartColumnFingerprint = '21'; },
  'other file': (r, a) => { a.locations[0].physicalLocation.artifactLocation.uri = 'elsewhere.js'; },
  'unresolved artifact index': (r, a) => { a.locations[0].physicalLocation.artifactLocation.index = 0; },
  'conflicting rule identity': (r, a) => { a.rule = { id: 'other' }; },
  'missing location': (r, a) => { delete a.locations; },
  'ambiguous location': (r, a) => { a.locations.push(a.locations[0]); },
  'suppressed result': (r, a) => { a.suppressions = [{ kind: 'external' }]; },
  'absent result': (r, a) => { a.baselineState = 'absent'; },
  'informational result': (r, a) => { a.kind = 'informational'; },
  'missing result': r => { r.results.pop(); },
  'other scanner': r => { r.tool.driver.name = 'other'; },
  'external results': r => { r.externalPropertyFileReferences = { results: [] }; },
  'failed invocation': r => { r.invocations.push({ executionSuccessful: false }); },
  'missing invocation': r => { delete r.invocations; },
  'execution error': r => { r.invocations[0].toolExecutionNotifications = [{ level: 'error', message: { text: 'failure' } }]; }
})) {
  test('rejects ' + name, () => {
    const log = scan();
    const [run] = log.runs;
    mutate(run, ...run.results);
    assert.equal(matchesCodeqlBaseline(log), false);
  });
}

test('rejects malformed, missing and multiple runs', () => {
  const log = scan();
  log.runs.push(log.runs[0]);
  for (const input of [null, '', {}, { version: '2.1.0', runs: [] }, log]) {
    assert.equal(matchesCodeqlBaseline(input), false);
  }
});
