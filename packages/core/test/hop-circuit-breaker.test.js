/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_AUTOLOOP_HOPS,
  trackHopProgression,
  evaluateCircuitBreaker
} from '../src/hop-circuit-breaker.js';

test('trackHopProgression increments hop depth monotonically', () => {
  const emitted = [
    { id: 'ev-1', type: 'test.step' },
    { id: 'ev-2', type: 'test.followup' }
  ];

  const result = trackHopProgression(0, emitted);
  assert.equal(result.nextHop, 1);
  assert.equal(result.events[0].hops, 1);
  assert.equal(result.events[1].hops, 1);
});

test('trackHopProgression overrides forged child hops', () => {
  const forged = [
    { id: 'ev-fake', type: 'test.cheat', hops: 0 } // child attempts to reset hop depth
  ];

  const result = trackHopProgression(5, forged);
  assert.equal(result.nextHop, 6);
  assert.equal(result.events[0].hops, 6); // Must be strictly 6
});

test('trackHopProgression rejects invalid currentHop types', () => {
  assert.throws(() => trackHopProgression(-1, []), /TypeError/);
  assert.throws(() => trackHopProgression(1.5, []), /TypeError/);
  assert.throws(() => trackHopProgression('2', []), /TypeError/);
});

test('evaluateCircuitBreaker allows cascades up to MAX_AUTOLOOP_HOPS', () => {
  const okResult = evaluateCircuitBreaker(MAX_AUTOLOOP_HOPS);
  assert.equal(okResult.tripped, false);
  assert.equal(okResult.routed, true);
  assert.equal(okResult.hops, 8);
});

test('evaluateCircuitBreaker trips and halts routing when hops exceed limit', () => {
  const trippedResult = evaluateCircuitBreaker(MAX_AUTOLOOP_HOPS + 1, {
    source: 'github-webhook',
    type: 'issues.labeled'
  });

  assert.equal(trippedResult.tripped, true);
  assert.equal(trippedResult.routed, false);
  assert.equal(trippedResult.hops, 9);
  assert.ok(trippedResult.blocker);
  assert.ok(trippedResult.blocker.title.includes('Ceiling Exceeded'));
  assert.ok(trippedResult.blocker.description.includes('9 hops'));
  assert.equal(trippedResult.blocker.options.length, 3);
});
