import test from 'node:test';
import assert from 'node:assert';
import { greet } from '../src/index.js';

test('greet returns message', () => {
  assert.strictEqual(greet('World'), 'Hello, World!');
});
