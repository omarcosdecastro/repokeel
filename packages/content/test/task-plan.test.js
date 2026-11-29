/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { formatTaskPlan } from '../src/task-plan.js';

test('packages/content/task-plan: formatTaskPlan renders canonical 7-heading structure', () => {
  const plan = {
    title: 'Duplicate Backlog Task Card Action',
    goal: 'A duplicate action copies a backlog card into a new draft so users can edit it before start.',
    problem: 'A similar task must be typed again from scratch.',
    proposedOutcome: 'The card gets a duplicate action. A new draft opens with the chosen fields filled.',
    constraints: ['Do not start the new task immediately.', 'Do not copy run history or comments.'],
    scope: {
      in: ['Card dropdown menu', 'Draft creation modal'],
      out: ['Batch duplication']
    },
    approach: [
      'Add duplicate button to card menu in web/src/components/card.tsx',
      'Wire action to draft creation handler',
      'Add unit test in web/src/components/card.test.tsx'
    ],
    acceptance: [
      'pnpm --filter web test',
      'Clicking duplicate opens draft modal with identical fields'
    ],
    clarity: 3,
    complexity: 3,
    verifiability: 3
  };

  const md = formatTaskPlan(plan);
  assert.ok(md.startsWith('# Duplicate Backlog Task Card Action\n\nA duplicate action copies a backlog card'));
  assert.ok(md.includes('## Problem\n\nA similar task must be typed again from scratch.'));
  assert.ok(md.includes('## Proposed outcome\n\nThe card gets a duplicate action.'));
  assert.ok(md.includes('## Constraints\n\n- Do not start the new task immediately.'));
  assert.ok(md.includes('## Scope\n\n**In scope:**\n- Card dropdown menu'));
  assert.ok(md.includes('## Approach\n\n1. Add duplicate button'));
  assert.ok(md.includes('## Acceptance\n\n- pnpm --filter web test'));
  // When all scores are 3 and no risks declared, Risks section is omitted
  assert.ok(!md.includes('## Risks'));
});

test('packages/content/task-plan: formatTaskPlan enforces Risks section when any score is below 3', () => {
  const planWithRisk = {
    title: 'Migrate User Table Schema',
    goal: 'Add organizationId column to users table.',
    problem: 'Users cannot belong to multiple organizations.',
    proposedOutcome: 'Users have organizationId column.',
    scope: 'db/migrations',
    approach: 'Run migration',
    acceptance: 'pnpm test:db',
    clarity: 3,
    complexity: 1, // High blast radius
    verifiability: 3
  };

  const md = formatTaskPlan(planWithRisk);
  assert.ok(md.includes('## Risks'));
  assert.ok(md.includes('Complexity is elevated: task touches multiple seams or high blast radius.'));
});
