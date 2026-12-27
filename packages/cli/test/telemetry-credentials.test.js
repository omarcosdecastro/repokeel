// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { SECRET_PATTERNS, runPreflight } from '@repokeel/core';
import { privacyFindings } from '../src/share-privacy.js';
import { inventory } from '../src/share-snapshots.js';
import { bin, fixture, token } from './share-fixture.js';

const grafana = ['glsa', 'Ab1c'.repeat(8), '1aBc'.repeat(2)].join('_');
const signoz = ['fe1a', '38b9', '02cc', '1234', 'd1b3'].join('-');
const bearer = 'Bb9_'.repeat(6);
const basic = 'QVh1'.repeat(5) + 'YQ==';
const encoded = 'eC%2b%2F'.repeat(5) + 'YQ%3D%3d';
const headers = 'OTEL_EXPORTER_OTLP_HEADERS';
const detects = line => SECRET_PATTERNS.some(({ pattern }) => pattern.test(line));

function concealed(result, values) {
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  for (const value of values) {
    assert.ok(!(result.stdout + result.stderr).includes(value), 'credential echoed');
  }
}

test('telemetry rules capture just the literal value in shell, YAML and OTLP lists', () => {
  const cases = [
    ['token: ' + grafana, grafana],
    ['"signoz-ingestion-key": "' + signoz + '"', signoz],
    ["'SigNoZ-Ingestion-Key': '" + signoz + "'", signoz],
    [headers + '=region=eu,signoz-ingestion-key=' + signoz + ',mode=dev', signoz],
    ['export ' + headers + '="Authorization=Basic%20' + basic + '"', basic],
    [headers + '="  Authorization=Basic%20' + encoded + '  "', encoded],
    ['OTEL_EXPORTER_OTLP_TRACES_HEADERS: Authorization=Bearer ' + bearer, bearer],
    ['"OTEL_EXPORTER_OTLP_METRICS_HEADERS": "id=1, AUTHORIZATION=bASIC ' + basic + ',id=2"', basic],
    ["otel_exporter_otlp_logs_headers='region=eu,authorization=BEARER%20" + bearer + "'", bearer]
  ];
  for (const [index, [line, value]] of cases.entries()) {
    const rule = SECRET_PATTERNS.find(({ pattern }) => pattern.test(line));
    assert.ok(rule?.pattern.exec(line)?.groups?.value === value, 'case ' + index);
  }
});

test('ordinary metadata, dynamic values, invalid shapes and unrelated authorization stay clear', () => {
  const examples = [
    '', 'Use signoz-ingestion-key to configure the collector.',
    'glsa_' + 'x'.repeat(31) + '_12345678', grafana + '0', grafana.slice(0, -1) + 'x',
    headers + '=service.name=collector,region=us-east-1',
    headers + '=custom-authorization=Basic ' + basic,
    headers + '="region=eu" OTHER=Authorization=Bearer ' + bearer,
    'Authorization=Bearer ' + bearer, 'OTHER_' + headers + '=Authorization=Bearer ' + bearer,
    'x-signoz-ingestion-key: ' + signoz, headers + '=Authorization=Basic%2' + basic,
    headers + '=Authorization=Digest ' + bearer, headers + '=Authorization=Bearer ',
    headers + '=note=Authorization=Basic ' + basic
  ];
  for (const value of ['', '$TOKEN', '${env:TOKEN}', '${{ secrets.KEY }}', '{{ .Values.token }}',
    'process.env.SIGNOZ_INGESTION_KEY', 'env.SIGNOZ_INGESTION_KEY', '<your-ingestion-key>',
    'YOUR_INGESTION_KEY', 'SIGNOZ_INGESTION_KEY', 'replace-with-your-token', bearer + '${SUFFIX}', 'demo']) {
    examples.push('signoz-ingestion-key: "' + value + '"', headers + '=Authorization=Bearer%20' + value);
  }
  for (const [index, line] of examples.entries()) assert.equal(detects(line), false, 'case ' + index);
});

test('oversized and malformed lists do not match partial credentials or hide subsequent rules', () => {
  const noise = (headers + '=service=demo,').repeat(20000);
  assert.equal(detects(noise), false);
  assert.equal(detects(headers + '=Authorization=Basic ' + 'X'.repeat(900000) + '$ref'), false);
  assert.ok(detects(noise + ' ' + headers + '=Authorization=Basic ' + basic));
  assert.ok(detects(noise + ' ' + token));
});

test('working files block share and preflight once per line without emitting credentials', async t => {
  const { root, put, run } = fixture(t);
  put('collector.yaml', ['# configuration', 'token: ' + grafana, 'signoz-ingestion-key: ' + signoz,
    headers + ': "region=eu,Authorization=Basic%20' + basic + ',Authorization=Bearer ' + bearer + '"'].join('\n'));
  const result = run(['--strict']);
  const values = [grafana, signoz, basic, bearer];
  concealed(result, values);
  assert.match(result.find('SHARE_SECRET').message, /^3 match.*working tree/);
  assert.equal(result.find('SHARE_SECRET').line, 2);
  const report = await runPreflight(root);
  const gate = report.hardGates.find(g => g.id === 'HG_SECRETS');
  assert.equal(gate.passed, false);
  assert.equal(gate.violations.length, 3);
  for (const value of values) assert.ok(!JSON.stringify(report).includes(value));
});

test('index-only headers redact all matching values echoed by other validators in JSON and text', async t => {
  const { root, put, run, git, base } = fixture(t);
  const password = 'Pq8z'.repeat(6);
  put('trace.sh', 'export ' + headers + '="Authorization=Bearer%20' + bearer +
    ',signoz-ingestion-key=' + signoz + ',Authorization=Basic%20' + encoded +
    ',Authorization=Basic ' + basic + '" password="' + password + '"');
  git('add', 'trace.sh');
  put('trace.sh', '# cleaned');
  const values = [bearer, signoz, encoded, basic, password];
  // The linter combines missing links into one message. Check each raw
  // redaction independently and use only the first bearer in the CLI proof.
  const redactions = new Set();
  privacyFindings(root, inventory(root), { terms: [], used: [] }, redactions);
  for (const value of values) assert.ok(redactions.has(value), 'missing redaction');
  put('llms.txt', '# Demo\n\n> A sample project.\n\n## Docs\n\n- [Guide](' + bearer + '.md)\n');
  const result = run();
  concealed(result, values);
  assert.match(result.find('SHARE_SECRET').message, /^1 match.*index/);
  assert.ok(result.find('LLMS_LINK_MISSING').message === '[redacted]');
  concealed(spawnSync(process.execPath, [bin, 'share', 'check', '--path', root], {
    cwd: base, encoding: 'utf8', timeout: 30000, env: { ...process.env, XDG_CONFIG_HOME: base }
  }), values);
  assert.ok((await runPreflight(root)).hardGates.find(g => g.id === 'HG_SECRETS').passed);
});

test('a credential-shaped filename stays out of share and secret gate locations', async t => {
  const { root, put, run } = fixture(t);
  put(grafana + '.txt', 'signoz-ingestion-key: ' + signoz);
  const result = run();
  concealed(result, [grafana, signoz]);
  assert.equal(result.find('SHARE_SECRET').evidencePath, '[redacted]');
  const gate = (await runPreflight(root)).hardGates.find(g => g.id === 'HG_SECRETS');
  assert.ok(gate.violations.some(v => v.startsWith('[redacted]:1 ')));
  assert.ok(!JSON.stringify(gate).includes(grafana));
});
