/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeqlCandidate, matchesCodeqlBaseline, matchesReviewedBaseline } from '../src/codeql-baseline.js';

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

function groupedScan() {
  const log = scan();
  const [run] = log.runs;
  const pack = {
    name: 'codeql/javascript-queries', guid: '9f5fb991-3a09-4529-8d94-9ececb9f8dde',
    rules: run.results.map(result => ({ id: result.ruleId }))
  };
  run.tool.driver.rules = [];
  run.tool.extensions = [{ name: 'codeql/javascript-all', rules: [] }, pack];
  for (const [index, result] of run.results.entries()) {
    result.rule = { id: result.ruleId, index, toolComponent: { index: 1 } };
  }
  return log;
}

test('resolves grouped CodeQL rules from index, name and GUID, including unspecified indices', () => {
  const log = groupedScan();
  assert.equal(matchesCodeqlBaseline(log), true);
  const [run] = log.runs;
  const [first, second] = run.results;
  first.ruleIndex = -1;
  first.rule.toolComponent = { name: 'codeql/javascript-queries' };
  second.rule.toolComponent = { index: -1, guid: run.tool.extensions[1].guid };
  second.rule.index = -1;
  assert.equal(matchesCodeqlBaseline(log), true);
});

for (const [name, mutate] of Object.entries({
  'other extension': r => { r.results[0].rule.toolComponent.index = 0; },
  'contradictory component name': r => { r.results[0].rule.toolComponent.name = 'other'; },
  'contradictory component GUID': r => { r.results[0].rule.toolComponent.guid = 'other'; },
  'ambiguous pack name': r => {
    r.tool.extensions.push(r.tool.extensions[1]);
    r.results[0].rule.toolComponent = { name: 'codeql/javascript-queries' };
  },
  'unreviewed pack': r => { r.tool.extensions[1].name = 'other'; },
  'conflicting rule indices': r => { r.results[0].ruleIndex = 1; },
  'conflicting rule GUID': r => { r.results[0].rule.guid = 'other'; },
  'other indexed descriptor': r => { r.results[0].rule.index = 1; },
  'malformed negative index': r => { r.results[0].ruleIndex = -2; },
  'absent grouped rules': r => { delete r.tool.extensions[1].rules; }
})) {
  test('rejects grouped result with ' + name, () => {
    const log = groupedScan();
    mutate(log.runs[0]);
    assert.equal(matchesCodeqlBaseline(log), false);
  });
}

test('portable identities match across grouped and ungrouped representations', () => {
  const reviewed = codeqlCandidate(groupedScan());
  reviewed.digests.reverse();
  assert.equal(matchesReviewedBaseline(codeqlCandidate(scan()), reviewed), true);
  const replacement = scan();
  replacement.runs[0].results[0].partialFingerprints.primaryLocationLineHash = 'abcd:2';
  assert.equal(matchesReviewedBaseline(codeqlCandidate(replacement), reviewed), false);
});

test('portable candidates require repository-relative files and supported CodeQL fingerprints', () => {
  for (const uri of [undefined, '', '/outside.js', 'file:///outside.js', 'C:%5Cfoo.js',
    '../outside.js', 'src/%2e%2e/outside.js', 'src/%00.js', 'src/%zz.js']) {
    const input = scan();
    input.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri = uri;
    assert.throws(() => codeqlCandidate(input));
  }
  for (const [key, value] of [['primaryLocationLineHash', ''], ['primaryLocationLineHash', 123],
    ['primaryLocationStartColumnFingerprint', null], ['primaryLocationStartColumnFingerprint', 'a']]) {
    const input = scan();
    input.runs[0].results[0].partialFingerprints[key] = value;
    assert.throws(() => codeqlCandidate(input));
  }
  const input = scan();
  input.runs[0].results[0].ruleId = 'py/example';
  assert.throws(() => codeqlCandidate(input));
});
