/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  waitsForPerson,
  formatAttentionBlocker,
  filterTicketsWaitingForPerson
} from '../src/attention.js';

test('packages/core/attention: waitsForPerson returns true when latest report is blocked or failed', () => {
  const blockedTicket = {
    id: 'ticket-1',
    assignments: [
      {
        id: 'asg-1',
        report: { state: 'blocked', at: '2026-11-01T10:00:00Z', summary: 'Missing credential' }
      }
    ],
    inputs: []
  };
  assert.strictEqual(waitsForPerson(blockedTicket), true);

  const failedTicket = {
    id: 'ticket-2',
    assignments: [
      {
        id: 'asg-1',
        report: { state: 'failed', at: '2026-11-01T10:00:00Z', summary: 'Subprocess crashed' }
      }
    ],
    inputs: []
  };
  assert.strictEqual(waitsForPerson(failedTicket), true);
});

test('packages/core/attention: waitsForPerson returns false for healthy states (progress, ready, waiting, dropped)', () => {
  const activeTicket = {
    id: 'ticket-3',
    assignments: [
      {
        id: 'asg-1',
        report: { state: 'progress', at: '2026-11-01T10:00:00Z', summary: 'Building AST' }
      }
    ],
    inputs: []
  };
  assert.strictEqual(waitsForPerson(activeTicket), false);

  const readyTicket = {
    id: 'ticket-4',
    assignments: [
      {
        id: 'asg-1',
        report: { state: 'ready', at: '2026-11-01T10:00:00Z', summary: 'PR opened' }
      }
    ],
    inputs: []
  };
  assert.strictEqual(waitsForPerson(readyTicket), false);
});

test('packages/core/attention: waitsForPerson returns false when human input arrived after blocker', () => {
  const unblockedTicket = {
    id: 'ticket-5',
    assignments: [
      {
        id: 'asg-1',
        report: { state: 'blocked', at: '2026-11-01T10:00:00Z', summary: 'Waiting for decision' }
      }
    ],
    inputs: [
      {
        kind: 'trigger',
        human: true,
        at: '2026-11-01T10:05:00Z',
        text: 'Proceed with option A'
      }
    ]
  };
  assert.strictEqual(waitsForPerson(unblockedTicket), false);
});

test('packages/core/attention: formatAttentionBlocker renders single structured decision question', () => {
  const attention = {
    question: 'Should we migrate to TypeScript 6 or stay on 5.8?',
    context: 'packages/core/package.json:14',
    impact: 'Breaking change for downstream Node 18 consumers',
    options: ['Migrate to TS 6 and drop Node 18', 'Stay on TS 5.8 for LTS compatibility']
  };

  const formatted = formatAttentionBlocker(attention);
  assert.ok(formatted.includes('[ATTENTION REQUIRED] Should we migrate to TypeScript 6'));
  assert.ok(formatted.includes('Context: packages/core/package.json:14'));
  assert.ok(formatted.includes('Impact: Breaking change'));
  assert.ok(formatted.includes('1. Migrate to TS 6'));
  assert.ok(formatted.includes('2. Stay on TS 5.8'));
});

test('packages/core/attention: filterTicketsWaitingForPerson selects only blocked/failed tickets', () => {
  const tickets = [
    { id: 't1', assignments: [{ report: { state: 'progress' } }] },
    { id: 't2', assignments: [{ report: { state: 'blocked' } }] },
    { id: 't3', assignments: [{ report: { state: 'ready' } }] },
    { id: 't4', assignments: [{ report: { state: 'failed' } }] }
  ];

  const waiting = filterTicketsWaitingForPerson(tickets);
  assert.strictEqual(waiting.length, 2);
  assert.deepStrictEqual(waiting.map(t => t.id), ['t2', 't4']);
});
