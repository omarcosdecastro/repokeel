/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  isCodeFile,
  evaluateStopVerificationGate,
  evaluatePushComprehensionGate,
  generatePrePushScript,
  CODE_EXTENSIONS,
  EDIT_TOOL_NAMES,
  COMMAND_TOOL_NAMES,
  ZERO_SHA
} from '../src/verification-gate.js';

test('packages/lifecycle/verification-gate: isCodeFile identifies code vs non-code extensions', () => {
  assert.strictEqual(isCodeFile('src/index.js'), true);
  assert.strictEqual(isCodeFile('/path/to/script.py'), true);
  assert.strictEqual(isCodeFile('pkg/main.go'), true);
  assert.strictEqual(isCodeFile('crates/lib.rs'), true);
  assert.strictEqual(isCodeFile('App.tsx'), true);
  assert.strictEqual(isCodeFile('script.sh'), true);
  assert.strictEqual(isCodeFile('schema.sql'), true);

  assert.strictEqual(isCodeFile('README.md'), false);
  assert.strictEqual(isCodeFile('package.json'), false);
  assert.strictEqual(isCodeFile('evidence.json'), false);
  assert.strictEqual(isCodeFile('image.png'), false);
  assert.strictEqual(isCodeFile(''), false);
  assert.strictEqual(isCodeFile(null), false);
  assert.strictEqual(isCodeFile(undefined), false);
});

test('packages/lifecycle/verification-gate: evaluateStopVerificationGate blocks when code is edited without verification command', () => {
  const transcriptEntries = [
    { name: 'read_file', input: { Path: 'src/index.js' } },
    { name: 'edit_file', input: { Path: 'src/index.js' } }
  ];

  const result = evaluateStopVerificationGate({ transcriptEntries });
  assert.strictEqual(result.decision, 'block');
  assert.strictEqual(result.editedFile, 'src/index.js');
  assert.ok(result.reason.includes('verification-gate: you edited src/index.js'));
});

test('packages/lifecycle/verification-gate: evaluateStopVerificationGate allows when command runs after edit', () => {
  const transcriptEntries = [
    { name: 'edit_file', input: { Path: 'src/index.js' } },
    { name: 'run_command', input: { CommandLine: 'npm test' } }
  ];

  const result = evaluateStopVerificationGate({ transcriptEntries });
  assert.strictEqual(result.decision, 'allow');
  assert.strictEqual(result.reason, undefined);
});

test('packages/lifecycle/verification-gate: evaluateStopVerificationGate blocks if edit happens after command', () => {
  const transcriptEntries = [
    { name: 'run_command', input: { CommandLine: 'npm test' } },
    { name: 'Edit', input: { file_path: 'lib/core.py' } }
  ];

  const result = evaluateStopVerificationGate({ transcriptEntries });
  assert.strictEqual(result.decision, 'block');
  assert.strictEqual(result.editedFile, 'lib/core.py');
});

test('packages/lifecycle/verification-gate: evaluateStopVerificationGate allows on second stop (stopHookActive = true)', () => {
  const transcriptEntries = [
    { name: 'edit_file', input: { Path: 'src/index.js' } }
  ];

  const result = evaluateStopVerificationGate({ transcriptEntries, stopHookActive: true });
  assert.strictEqual(result.decision, 'allow');
});

test('packages/lifecycle/verification-gate: evaluateStopVerificationGate allows when only non-code files are edited', () => {
  const transcriptEntries = [
    { name: 'edit_file', input: { Path: 'README.md' } },
    { name: 'write_file', input: { Path: 'notes/audits/evidence.json' } }
  ];

  const result = evaluateStopVerificationGate({ transcriptEntries });
  assert.strictEqual(result.decision, 'allow');
});

test('packages/lifecycle/verification-gate: evaluatePushComprehensionGate allows when gate is disabled', () => {
  const result = evaluatePushComprehensionGate({
    gateEnabled: false,
    headSha: 'abc1234567890123456789012345678901234567'
  });
  assert.strictEqual(result.allowed, true);
});

test('packages/lifecycle/verification-gate: evaluatePushComprehensionGate allows for empty or zero SHA', () => {
  const res1 = evaluatePushComprehensionGate({
    gateEnabled: true,
    headSha: ''
  });
  assert.strictEqual(res1.allowed, true);

  const res2 = evaluatePushComprehensionGate({
    gateEnabled: true,
    headSha: ZERO_SHA
  });
  assert.strictEqual(res2.allowed, true);
});

test('packages/lifecycle/verification-gate: evaluatePushComprehensionGate denies push when gate enabled and HEAD uncovered', () => {
  const result = evaluatePushComprehensionGate({
    gateEnabled: true,
    headSha: '1111111111111111111111111111111111111111',
    passedSha: '2222222222222222222222222222222222222222',
    isAncestorFn: () => false
  });
  assert.strictEqual(result.allowed, false);
  assert.ok(result.refusal.includes('verification-gate: repository requires a comprehension quiz before push'));
  assert.ok(result.refusal.includes('111111111111'));
});

test('packages/lifecycle/verification-gate: evaluatePushComprehensionGate allows when HEAD matches passed SHA exactly', () => {
  const sha = '3333333333333333333333333333333333333333';
  const result = evaluatePushComprehensionGate({
    gateEnabled: true,
    headSha: sha,
    passedSha: sha
  });
  assert.strictEqual(result.allowed, true);
});

test('packages/lifecycle/verification-gate: evaluatePushComprehensionGate allows when HEAD is ancestor of passed SHA', () => {
  const result = evaluatePushComprehensionGate({
    gateEnabled: true,
    headSha: '4444444444444444444444444444444444444444',
    passedSha: '5555555555555555555555555555555555555555',
    isAncestorFn: (sha, passed) => sha === '4444444444444444444444444444444444444444' && passed === '5555555555555555555555555555555555555555'
  });
  assert.strictEqual(result.allowed, true);
});

test('packages/lifecycle/verification-gate: generatePrePushScript generates chained POSIX pre-push script', () => {
  const script = generatePrePushScript({ scriptCommand: 'repokeel gate check' });
  assert.ok(script.startsWith('#!/bin/sh'));
  assert.ok(script.includes('repokeel gate check'));
  assert.ok(script.includes('local_hook="$common_dir/hooks/pre-push"'));
  assert.ok(script.includes('"$local_hook" "$@"'));
});
