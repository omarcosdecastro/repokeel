import test from 'node:test';
import assert from 'node:assert';
import { formatRepositoryLabel } from '../src/index.js';

test('formatRepositoryLabel formats standard project', () => {
  const result = formatRepositoryLabel('repokeel', 'public');
  assert.strictEqual(result, '[PUBLIC] repokeel');
});

test('formatRepositoryLabel defaults to seed', () => {
  const result = formatRepositoryLabel('repokeel');
  assert.strictEqual(result, '[SEED] repokeel');
});
