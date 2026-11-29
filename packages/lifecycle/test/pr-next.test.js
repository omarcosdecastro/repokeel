/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decidePrNextStep, isBot, PR_NEXT_FIELDS } from '../src/pr-next.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const shared = JSON.parse(fs.readFileSync(path.resolve(here, '../../repokeel/test/fixtures/pr-next-cases.json'), 'utf-8'));

test('packages/lifecycle/pr-next: every shared conformance case', () => {
  assert.ok(shared.cases.length >= 25);
  for (const c of shared.cases) {
    const got = decidePrNextStep({ ...shared.base, ...c.pr }, c.opts).action;
    assert.strictEqual(got, c.expect, c.name);
  }
});

test('packages/lifecycle/pr-next: bot detection and field list', () => {
  assert.ok(isBot({ login: 'copilot-pull-request-reviewer' }));
  assert.ok(isBot({ login: 'renovate[bot]' }));
  assert.ok(isBot({ login: 'vercel' }, '<!-- report -->'));
  assert.ok(!isBot({ login: 'alice' }, 'plain review'));
  assert.ok(!isBot(null));
  assert.ok(PR_NEXT_FIELDS.split(',').includes('statusCheckRollup'));
});

test('packages/lifecycle/pr-next: malformed lists and huge bodies are bounded', () => {
  const base = { ...shared.base, reviews: 'not a list', comments: [null, 7, { body: 'x'.repeat(2_000_000) }] };
  assert.strictEqual(decidePrNextStep(base).action, 'ready');
});
