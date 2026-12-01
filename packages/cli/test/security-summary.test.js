/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/repokeel.js', import.meta.url));
const marker = 'PRIVATE-SYNTHETIC-MARKER';
const tool = { driver: { name: marker } };
const message = { text: marker };
const invocation = { executionSuccessful: true };
const run = (results, extra) => ({ tool, invocations: [invocation], results, ...extra });
const log = (...runs) => ({ version: '2.1.0', runs });

function fixture(t) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'repokeel-summary-'));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const dir = path.join(parent, 'project');
  fs.mkdirSync(dir);
  const name = marker + '.sarif';
  const file = path.join(dir, name);
  function cli(args, cwd = dir) {
    const result = spawnSync(process.execPath, [bin, 'security', ...args], { cwd, encoding: 'utf8', timeout: 10000 });
    assert.ifError(result.error);
    assert.ok(!(result.stdout + result.stderr).includes(marker), 'scanner data and filenames must remain private');
    return result;
  }
  function read(data, json = true) {
    fs.writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
    return cli(['summarize', '--file', name, ...(json ? ['--json'] : [])]);
  }
  return { parent, dir, name, file, cli, read };
}

test('offline CLI aggregates every inline run, keeps SARIF kinds and suppressions distinct, and identifies exact input bytes', t => {
  const { dir, name, read } = fixture(t);
  const input = log(run([
    { message, level: 'error', ruleId: marker, locations: [{ physicalLocation: { artifactLocation: { uri: 'file:///' + marker } } }],
      suppressions: [{ kind: 'external', status: 'underReview' }, { kind: 'inSource', status: 'rejected' }] },
    { message, level: 'warning', baselineState: 'absent', suppressions: [{ kind: 'external', status: 'accepted' }] },
    { message, level: 'note', suppressions: [{ kind: 'inSource' }] },
    { message, kind: 'pass', level: 'none' }, { message, kind: 'review' }, { message, kind: 'open' },
    { message, kind: 'informational' }, { message, kind: 'notApplicable' }
  ], { properties: { approved: true, validation: marker } }), run([{ message }]));
  input.$schema = 'https://example.invalid/' + marker;
  const raw = Buffer.from('\ufeff' + JSON.stringify(input, null, 2) + '\n');
  const output = read(raw);
  assert.equal(output.status, 0, output.stderr);
  const report = JSON.parse(output.stdout);
  assert.equal(report.status, 'reported');
  assert.equal(report.localAnalysis, 'NOT_RUN');
  assert.equal(report.inputSha256, createHash('sha256').update(raw).digest('hex'));
  assert.equal(report.runs.total, 2);
  assert.equal(report.invocations.successful, 2);
  assert.deepEqual(report.results, {
    total: 9, kinds: { fail: 4, pass: 1, open: 1, review: 1, informational: 1, notApplicable: 1 },
    explicitLevels: { error: 1, warning: 1, note: 1, none: 1, omitted: 5 },
    baselineAbsent: 1, withSuppressionRecords: 3, suppressionRecords: { accepted: 1, underReview: 1, rejected: 1, unspecified: 1 }
  });
  const human = read(raw, false);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Result records: 9\. Kind fail: 4/);
  assert.doesNotMatch(human.stdout, /approved|verified|validated|fixed/i);
  assert.deepEqual(fs.readdirSync(dir), [name]);
});

test('explicit empty results, missing analysis, and unknown execution have distinct receipts', t => {
  const { read } = fixture(t);
  const empty = read(log(run([])));
  assert.equal(empty.status, 0);
  assert.equal(JSON.parse(empty.stdout).runs.emptyResults, 1);
  for (const [runs, state] of [[[], 'empty'], [null, 'unavailable']]) {
    const res = read({ version: '2.1.0', runs });
    assert.equal(res.status, 1);
    assert.equal(JSON.parse(res.stdout).runs.state, state);
  }
  const res = read(log({ tool }, run(null, { invocations: [{}] }), run([], { invocations: [{ executionSuccessful: false }] })));
  const report = JSON.parse(res.stdout);
  assert.equal(res.status, 1);
  assert.equal(report.status, 'partial');
  assert.deepEqual(report.runs, { state: 'listed', total: 3, withoutInvocations: 1, missingResults: 1, nullResults: 1, emptyResults: 1 });
  assert.equal(report.invocations.failed, 1);
  assert.equal(report.invocations.unspecified, 1);
  assert.equal(read(log({ tool, results: [] }), false).status, 1);
});

test('an error in either notification list or an unresolved notification level preserves the partial status', t => {
  const { read } = fixture(t);
  for (const key of ['toolConfigurationNotifications', 'toolExecutionNotifications']) {
    for (const level of ['error', undefined, 'warning']) {
      const res = read(log(run([], { invocations: [{ ...invocation, [key]: [{ message, level }] }] })));
      assert.equal(res.status, level === 'warning' ? 0 : 1);
      const counts = JSON.parse(res.stdout).invocations;
      assert.equal(counts.errorNotifications, Number(level === 'error'));
      assert.equal(counts.notificationsWithoutExplicitLevel, Number(level === undefined));
    }
  }
});

test('unsupported report forms and invalid fields produce a fixed error without echoing input', t => {
  const { read } = fixture(t);
  const invalidDocs = [
    '', '  ', '{' + marker, Buffer.from([0x7b, 0xff, 0x7d]), [], {}, { version: '2.0.0', runs: [] },
    { ...log(run([])), inlineExternalProperties: [{ results: [{ message }] }] },
    log(run([], { externalPropertyFileReferences: { results: [{ location: { uri: marker } }] } })),
    log({ results: [] }), log(run(marker)), log(run([null])), log(run([{}])),
    log(run([{ message, baselineState: marker }])), log(run([{ message, level: marker }])), log(run([{ message, kind: '__proto__' }])),
    log(run([{ message, kind: 'pass', level: 'error' }])), log(run([{ message, level: 'none' }])),
    log(run([{ message, suppressions: [{ kind: 'external', status: marker }] }])),
    log(run([], { invocations: [{ executionSuccessful: 'false' }] })), log(run([], { invocations: null }))
  ];
  for (const doc of invalidDocs) {
    const res = read(doc);
    assert.equal(res.status, 2);
    assert.deepEqual(JSON.parse(res.stdout), { status: 'invalid', error: 'Expected a supported inline SARIF 2.1.0 report in UTF-8 JSON.' });
    assert.equal(res.stderr, '');
  }
});

test('CLI reads only a bounded regular file within the selected directory', t => {
  const { cli, dir, file, name, parent, read } = fixture(t);
  const max = 8 * 1024 * 1024;
  const json = JSON.stringify(log(run([])));
  const sized = Buffer.alloc(max, ' ');
  sized.write(json);
  assert.equal(read(sized).status, 0);
  fs.appendFileSync(file, ' ');
  const status = (target, cwd = parent) => cli(['summarize', '--file', target, '--json', '--path', dir], cwd).status;
  assert.equal(status(name), 2);
  fs.writeFileSync(file, json);
  assert.equal(status(name), 0);
  const outside = path.join(parent, 'outside');
  fs.writeFileSync(outside, json);
  fs.symlinkSync(outside, path.join(dir, 'link'));
  fs.symlinkSync(parent, path.join(dir, 'escape'), 'dir');
  for (const target of [outside, '../outside', 'link', 'escape/outside', '.', 'missing']) assert.equal(status(target), 2);
  if (process.platform !== 'win32') {
    const mkfifo = spawnSync('mkfifo', [path.join(dir, 'pipe')]);
    assert.equal(mkfifo.status, 0);
    assert.equal(status('pipe'), 2);
  }
});

test('CLI rejects missing and duplicate arguments, positional input, and unknown options with fixed output', t => {
  const { cli, name } = fixture(t);
  for (const args of [
    [], [marker], ['summarize'], ['summarize', '--file'], ['summarize', '--file', '  '],
    ['summarize', '--file', name, '--path='], ['summarize', '--file', name, '--file', name],
    ['summarize', '--file', name, '--json', '--json'], ['summarize', '--file', name, marker],
    ['summarize', '--file', name, '--' + marker], ['summarize', '--file', name, '--write'],
    ['summarize', '--file', '--json'], ['summarize', '--json=true']
  ]) {
    const res = cli(args);
    assert.equal(res.status, 2);
    assert.match(res.stdout + res.stderr, /Usage: repokeel security summarize/);
  }
  assert.equal(cli(['summarize', '--help']).status, 0);
});

test('conversion failures and notifications stay separate from original analysis evidence', t => {
  const { read } = fixture(t);
  for (const [entry, status] of [[invocation, 0], [{ executionSuccessful: false }, 1], [undefined, 1],
    [{ ...invocation, toolExecutionNotifications: [{ message, level: 'error' }] }, 1]]) {
    const conversion = { tool, invocation: entry };
    const res = read(log(run([], { conversion })));
    assert.equal(res.status, status);
    const report = JSON.parse(res.stdout);
    assert.equal(report.invocations.successful, 1);
    assert.equal(report.conversions.total, 1);
    assert.equal(report.conversions.withoutInvocation, Number(entry === undefined));
    assert.equal(report.conversions.failed, Number(entry?.executionSuccessful === false));
    assert.equal(report.conversions.errorNotifications, Number(Boolean(entry?.toolExecutionNotifications)));
  }
});

test('private CodeQL candidates drive an exact downstream gate without revealing scanner data', t => {
  const { dir, name, file, cli } = fixture(t);
  const record = {
    message, ruleId: 'js/' + marker,
    locations: [{ physicalLocation: { artifactLocation: { uri: marker + '.js' }, region: { startLine: 1 } } }],
    partialFingerprints: { primaryLocationLineHash: 'a:1', primaryLocationStartColumnFingerprint: '2' }
  };
  const input = log(run([record, record], { tool: { driver: { name: 'CodeQL' } } }));
  const save = () => fs.writeFileSync(file, JSON.stringify(input));
  const invoke = (...args) => cli(['summarize', '--file', name, ...args]);
  save();
  const candidate = invoke('--candidate-digests');
  assert.equal(candidate.status, 0);
  const baseline = JSON.parse(candidate.stdout);
  const digest = createHash('sha256').update(JSON.stringify([record.ruleId, marker + '.js', 'a:1', '2'])).digest('hex');
  assert.deepEqual(baseline, { schema: 'repokeel-codeql-js-baseline-v1', digests: [digest, digest] });
  const baselinePath = path.join(dir, 'reviewed.json');
  fs.writeFileSync(baselinePath, candidate.stdout);
  const compare = () => invoke('--baseline', 'reviewed.json', '--json');
  assert.equal(compare().status, 0);
  assert.equal(JSON.parse(compare().stdout).baseline, 'match');
  input.runs[0].results.pop();
  save();
  assert.equal(compare().status, 1);
  assert.equal(JSON.parse(compare().stdout).baseline, 'mismatch');
  input.runs[0].results = [];
  save();
  fs.writeFileSync(baselinePath, JSON.stringify({ ...baseline, digests: [] }));
  assert.equal(compare().status, 0);
  input.runs[0].invocations = [];
  save();
  assert.equal(compare().status, 2);
  assert.equal(invoke('--candidate-digests').status, 2);
});

test('baseline options fail closed for unsafe, missing, oversized or malformed inputs', t => {
  const { dir, parent, name, file, cli } = fixture(t);
  fs.writeFileSync(file, JSON.stringify(log(run([], { tool: { driver: { name: 'CodeQL' } } }))));
  const invoke = (...args) => cli(['summarize', '--file', name, '--json', ...args]);
  const target = path.join(dir, 'baseline.json');
  const valid = { schema: 'repokeel-codeql-js-baseline-v1', digests: [] };
  for (const content of ['', '{', Buffer.from([0xff]), 'null', '{}', Buffer.alloc(8 * 1024 * 1024 + 1),
    JSON.stringify({ ...valid, secret: marker }), JSON.stringify({ ...valid, digests: [marker] }),
    JSON.stringify({ ...valid, schema: 'unknown' })]) {
    fs.writeFileSync(target, content);
    assert.equal(invoke('--baseline', 'baseline.json').status, 2);
  }
  fs.writeFileSync(path.join(parent, 'outside.json'), JSON.stringify(valid));
  fs.symlinkSync(path.join(parent, 'outside.json'), path.join(dir, 'linked.json'));
  for (const value of ['', ' ', 'absent.json', '../outside.json', 'linked.json', '.']) {
    assert.equal(invoke('--baseline', value).status, 2);
  }
  assert.equal(invoke('--candidate-digests', '--baseline', 'baseline.json').status, 2);
});
