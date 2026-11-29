/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { evaluateTaskReadiness } from '../src/task-readiness.js';

test('packages/core/task-readiness: missing outcome results in Clarity 1 and blocks plan', () => {
  const result = evaluateTaskReadiness({
    outcome: '',
    scope: 'packages/core',
    doneDefinition: 'Tests pass'
  });

  assert.strictEqual(result.clarity.score, 1);
  assert.strictEqual(result.readyForPlan, false);
  assert.strictEqual(result.confidence, 1);
  assert.ok(result.clarity.summary.includes('does not state what should change'));
});

test('packages/core/task-readiness: open choices yield Clarity 2, allowing first-pass plan', () => {
  const result = evaluateTaskReadiness({
    outcome: 'Add role selector dropdown',
    scope: 'web/src/pages',
    doneDefinition: 'Dropdown renders',
    openChoices: ['Whether open list or closed control clips'],
    runnableChecks: ['npm test']
  });

  assert.strictEqual(result.clarity.score, 2);
  assert.strictEqual(result.readyForPlan, true);
  assert.strictEqual(result.confidence, 2);
  assert.strictEqual(result.readyForStart, false);
});

test('packages/core/task-readiness: fully defined contained task yields 3/3/3 and confidence 3', () => {
  const result = evaluateTaskReadiness({
    outcome: 'Add SVG viewBox overflow linter',
    scope: 'packages/core/src/svg-lint.js',
    doneDefinition: 'Flags elements painted outside viewBox boundaries',
    openChoices: [],
    seamsTouched: 1,
    hasExistingPattern: true,
    runnableChecks: ['node --test packages/core/test/svg-lint.test.js'],
    uncoveredCriteria: []
  });

  assert.strictEqual(result.clarity.score, 3);
  assert.strictEqual(result.complexity.score, 3);
  assert.strictEqual(result.verifiability.score, 3);
  assert.strictEqual(result.confidence, 3);
  assert.strictEqual(result.readyForStart, true);
  assert.strictEqual(result.recommendedActions.length, 0);
});

test('packages/core/task-readiness: blast radius triggers Complexity 1 override', () => {
  const result = evaluateTaskReadiness({
    outcome: 'Refactor Stripe subscription billing webhook',
    scope: 'packages/billing',
    doneDefinition: 'Webhooks verify signature',
    blastRadius: { touchesBilling: true },
    runnableChecks: ['npm test']
  });

  assert.strictEqual(result.complexity.score, 1);
  assert.strictEqual(result.confidence, 1);
  assert.ok(result.complexity.summary.includes('Touches high blast-radius areas'));
  assert.ok(result.recommendedActions.some(a => a.includes('human approval')));
});

test('packages/core/task-readiness: missing checks yields Verifiability 1 and weakest-link confidence', () => {
  const result = evaluateTaskReadiness({
    outcome: 'Improve button visual hierarchy',
    scope: 'packages/ui',
    doneDefinition: 'Looks cleaner',
    openChoices: [],
    runnableChecks: []
  });

  assert.strictEqual(result.verifiability.score, 1);
  assert.strictEqual(result.confidence, 1);
  assert.ok(result.verifiability.summary.includes('No available automated checks'));
  assert.ok(result.recommendedActions.some(a => a.includes('failing automated test')));
});
