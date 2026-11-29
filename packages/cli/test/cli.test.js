/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, runCli } from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '../../core/fixtures/good-repo');

test('packages/cli: parses args accurately', () => {
  const parsed = parseArgs(['init', '--preset', 'library', '--stage', 'public', '--preview']);
  assert.strictEqual(parsed.command, 'init');
  assert.strictEqual(parsed.options.preset, 'library');
  assert.strictEqual(parsed.options.stage, 'public');
  assert.strictEqual(parsed.flags.preview, true);
});

test('packages/cli: audit runs on good-repo fixture', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['audit', '--json', '--path', fixturesDir]);
    const parsed = JSON.parse(output.trim());
    assert.strictEqual(parsed.totalScore, 100);
    assert.strictEqual(parsed.stage, 'public');
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: plan runs without modifying disk', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['plan', '--path', fixturesDir]);
    assert.ok(output.includes('RepoKeel Execution Plan'));
    assert.ok(output.includes('README.md'));
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: preflight runs and approves good-repo fixture', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['preflight', '--json', '--path', fixturesDir]);
    const report = JSON.parse(output.trim());
    assert.strictEqual(report.verdict, 'APPROVED_FOR_PUBLISH');
    assert.strictEqual(report.allHardGatesPassed, true);
    assert.ok(report.conversionIndex.score >= 80);
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: identity writes only evidence-backed assets; decorative machine.svg is opt-in', async () => {
  const os = await import('node:os');
  const tmpOut = path.join(os.tmpdir(), `repokeel-identity-test-${Date.now()}`);

  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['identity', '--out', tmpOut, '--path', fixturesDir]);
    assert.ok(output.includes('Generated SVG identity assets'));
    assert.ok(output.includes('architecture.svg'), 'good-repo has src/, so a layout diagram is drawn');
    assert.ok(!output.includes('machine.svg'), 'machine.svg is decorative and needs --extras');

    const hero = await fs.readFile(path.join(tmpOut, 'hero.svg'), 'utf8');
    const proofStrip = await fs.readFile(path.join(tmpOut, 'proof-strip.svg'), 'utf8');
    const sectionRule = await fs.readFile(path.join(tmpOut, 'section-rule.svg'), 'utf8');
    const arch = await fs.readFile(path.join(tmpOut, 'architecture.svg'), 'utf8');

    assert.ok(hero.startsWith('<svg'));
    assert.ok(!hero.includes('ZERO UNVERIFIED CLAIMS'), 'no RepoKeel branding inside a user hero');
    assert.ok(proofStrip.startsWith('<svg'));
    for (const invented of ['Passing', '100% Real']) assert.ok(!proofStrip.includes(invented), invented);
    assert.ok(sectionRule.startsWith('<svg'));
    assert.ok(arch.includes('src/'), 'diagram boxes come from real folders');
    assert.ok(!arch.includes('Claude Code'), 'no invented components');

    await runCli(['identity', '--out', tmpOut, '--path', fixturesDir, '--extras']);
    const machine = await fs.readFile(path.join(tmpOut, 'machine.svg'), 'utf8');
    assert.ok(machine.includes('FIG. 01'));
  } finally {
    console.log = originalLog;
    await fs.rm(tmpOut, { recursive: true, force: true });
  }
});

test('packages/cli: gate status returns JSON structure', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['gate', 'status', '--json', '--path', path.resolve(__dirname, '../../..')]);
    const parsed = JSON.parse(output.trim());
    assert.strictEqual(typeof parsed.gateEnabled, 'boolean');
    assert.strictEqual(typeof parsed.headCovered, 'boolean');
    assert.ok(parsed.repo);
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: codemap status returns JSON structure', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['codemap', 'status', '--json', '--path', path.resolve(__dirname, '../../..')]);
    const parsed = JSON.parse(output.trim());
    assert.strictEqual(typeof parsed.exists, 'boolean');
    assert.ok(parsed.repo);
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: pr risk evaluates changed files and outputs JSON structure', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['pr', 'risk', '--files', 'src/auth/jwt.js,test/auth.test.js', '--json']);
    const parsed = JSON.parse(output.trim());
    assert.strictEqual(typeof parsed.score, 'number');
    assert.strictEqual(typeof parsed.level, 'string');
    assert.strictEqual(parsed.changedFilesCount, 2);
    assert.strictEqual(parsed.sensitiveTouches.length, 2);
    assert.strictEqual(parsed.sensitiveTouches[0].category, 'auth');
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: pr format outputs formatted PR markdown JSON', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['pr', 'format', '--files', 'src/utils/calc.js', '--summary', 'Add calculation helpers', '--json']);
    const parsed = JSON.parse(output.trim());
    assert.ok(parsed.markdown.includes('## Summary'));
    assert.ok(parsed.markdown.includes('Add calculation helpers'));
    assert.ok(parsed.markdown.includes('## Evidence'));
    assert.ok(parsed.markdown.includes('## Merge Danger'));
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: deps status outputs JSON structure', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['deps', 'status', '--json', '--path', path.resolve(__dirname, '../../..')]);
    const parsed = JSON.parse(output.trim());
    assert.strictEqual(typeof parsed.hasDependabot, 'boolean');
    assert.strictEqual(typeof parsed.hasRenovate, 'boolean');
    assert.ok(parsed.health);
    assert.strictEqual(typeof parsed.health.totalDependencies, 'number');
  } finally {
    console.log = originalLog;
  }
});

test('packages/cli: deps config outputs valid Dependabot JSON representation', async () => {
  let output = '';
  const originalLog = console.log;
  console.log = (...args) => { output += args.join(' ') + '\n'; };

  try {
    await runCli(['deps', 'config', '--json', '--stage', 'public']);
    const parsed = JSON.parse(output.trim());
    assert.strictEqual(parsed.stage, 'public');
    assert.ok(parsed.dependabot.includes('version: 2'));
    assert.ok(parsed.dependabot.includes('minor-and-patch'));
    assert.ok(parsed.renovate);
  } finally {
    console.log = originalLog;
  }
});



test('packages/cli: pr approve evaluates fail-closed policy and pr calibrate reads JSONL', async () => {
  const os = await import('node:os');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-approve-'));
  const sha = 'c'.repeat(40);
  await fs.writeFile(path.join(dir, 'input.json'), JSON.stringify({
    pr: { repo: 'acme/app', author: 'agent', reviewer: 'reviewer', headSha: sha,
      changedFiles: ['src/title.js', 'test/title.test.js'], additions: 4, deletions: 1 },
    findings: [],
    evidence: { testsPassed: true, testedSha: sha }
  }));
  await fs.writeFile(path.join(dir, 'empty.json'), '');
  await fs.writeFile(path.join(dir, 'log.jsonl'), '{"repokeel":"fast-lane","human":"approved"}\nnot-json\n');

  let output = '';
  const originalLog = console.log;
  const originalErr = console.error;
  console.log = (...args) => { output += args.join(' ') + '\n'; };
  console.error = () => {};
  try {
    await runCli(['pr', 'approve', '--input', path.join(dir, 'input.json'), '--json']);
    const parsed = JSON.parse(output.trim());
    assert.strictEqual(parsed.decision, 'fast-lane');
    assert.strictEqual(parsed.action, 'label');
    assert.strictEqual(parsed.receipt.headSha, sha);

    output = '';
    await runCli(['pr', 'calibrate', '--log', path.join(dir, 'log.jsonl'), '--json']);
    const cal = JSON.parse(output.trim());
    assert.strictEqual(cal.samples, 1);
    assert.strictEqual(cal.malformedLines, 1);
    assert.strictEqual(cal.readyToPromote, false);

    output = '';
    await runCli(['pr', 'approve', '--input', path.join(dir, 'empty.json'), '--json']);
    assert.strictEqual(output.trim(), '', 'empty input must not produce a decision');
  } finally {
    console.log = originalLog;
    console.error = originalErr;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('packages/cli: --help never runs a writing command', async () => {
  const os = await import('node:os');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-help-'));
  const originalLog = console.log;
  console.log = () => {};
  try {
    for (const cmd of ['identity', 'geo', 'launch', 'map', 'docs', 'apply', 'init', 'codemap', 'gate', 'i18n']) {
      await runCli([cmd, '--help', '--path', dir]);
    }
  } finally {
    console.log = originalLog;
  }
  assert.deepStrictEqual(await fs.readdir(dir), []);
  await fs.rm(dir, { recursive: true, force: true });
});

test('packages/cli: pr next and release check exit codes', async () => {
  const os = await import('node:os');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-next-'));
  const originalLog = console.log;
  const originalErr = console.error;
  console.log = () => {};
  console.error = () => {};
  try {
    await fs.writeFile(path.join(dir, 'pr.json'), JSON.stringify({ state: 'OPEN', mergeable: 'CONFLICTING' }));
    await fs.writeFile(path.join(dir, 'blank.json'), '');
    assert.strictEqual(await runCli(['pr', 'next', '--input', 'pr.json', '--path', dir]), 1);
    assert.strictEqual(await runCli(['pr', 'next', '--input', 'blank.json', '--path', dir]), 2);
    assert.strictEqual(await runCli(['pr', 'next', '--input', 'pr.json', '--cap', '0', '--path', dir]), 2);
    assert.strictEqual(await runCli(['pr', 'next', '--pr', '12;rm', '--path', dir]), 2);
    await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));
    assert.strictEqual(await runCli(['release', 'check', '--path', dir]), 0);
    assert.strictEqual(await runCli(['release', 'check', '--strict', '--path', dir]), 1);
    await fs.writeFile(path.join(dir, 'CHANGELOG.md'), '## 0.9.0\n- old\n');
    assert.strictEqual(await runCli(['release', 'check', '--path', dir]), 1);
    assert.strictEqual(await runCli(['release', 'check', '--stage', 'nope', '--path', dir]), 2);
  } finally {
    console.log = originalLog;
    console.error = originalErr;
    await fs.rm(dir, { recursive: true, force: true });
  }
});
