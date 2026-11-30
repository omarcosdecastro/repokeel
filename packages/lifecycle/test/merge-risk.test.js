/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  CATEGORIES,
  WEIGHTS,
  TOTAL_WEIGHT,
  VERDICTS,
  RISK_LEVELS,
  detectSensitiveTouches,
  calculateMergeRisk,
  evaluateMergeRiskFromDiff,
  formatPrBody
} from '../src/merge-risk.js';

test('packages/lifecycle/merge-risk: constants and weights integrity', () => {
  assert.strictEqual(TOTAL_WEIGHT, 7.5);
  assert.strictEqual(WEIGHTS.impact, 2.0);
  assert.strictEqual(WEIGHTS.verification, 2.0);
  assert.strictEqual(WEIGHTS.rollback, 1.5);
  assert.strictEqual(WEIGHTS.errorDetection, 1.0);
  assert.strictEqual(WEIGHTS.alignment, 1.0);
  assert.strictEqual(CATEGORIES.length, 5);

  const sumWeights = CATEGORIES.reduce((acc, c) => acc + c.weight, 0);
  assert.strictEqual(sumWeights, 7.5);
});

test('packages/lifecycle/merge-risk: calculateMergeRisk arithmetic and thresholds', () => {
  // Lowest possible: all 1s
  const low = calculateMergeRisk({
    impact: 1,
    verification: 1,
    rollback: 1,
    errorDetection: 1,
    alignment: 1
  });
  assert.strictEqual(low.score, 1.0);
  assert.strictEqual(low.level, RISK_LEVELS.LOW);
  assert.strictEqual(low.symbol, '✅');

  // Highest possible: all 3s
  const high = calculateMergeRisk({
    impact: 3,
    verification: 3,
    rollback: 3,
    errorDetection: 3,
    alignment: 3
  });
  assert.strictEqual(high.score, 3.0);
  assert.strictEqual(high.level, RISK_LEVELS.HIGH);
  assert.strictEqual(high.symbol, '⚠️');

  // Exact threshold testing
  // Score < 1.5 -> low
  // Impact: 1 (2), Verification: 1 (2), Rollback: 2 (3), Error: 1 (1), Alignment: 1 (1) = 9.0 / 7.5 = 1.20
  const underThreshold = calculateMergeRisk({
    impact: 1,
    verification: 1,
    rollback: 2,
    errorDetection: 1,
    alignment: 1
  });
  assert.strictEqual(underThreshold.score, 1.2);
  assert.strictEqual(underThreshold.level, 'low');

  // Score = 1.50 -> medium (threshold 1.5 to < 2.25)
  // Impact: 1 (2), Verification: 2 (4), Rollback: 2 (3), Error: 1 (1), Alignment: 1.25 -> let's make sum 11.25 -> 11.25/7.5 = 1.5
  // Impact 2 (4) + Verification 1 (2) + Rollback 2 (3) + Error 1 (1) + Alignment 1.25...
  // With discrete values:
  // Impact 2 (4) + Verification 2 (4) + Rollback 1 (1.5) + Error 1 (1) + Alignment 1 (1) = 11.5 / 7.5 = 1.53 -> medium
  const mid = calculateMergeRisk({
    impact: 2,
    verification: 2,
    rollback: 1,
    errorDetection: 1,
    alignment: 1
  });
  assert.strictEqual(mid.score, 1.53);
  assert.strictEqual(mid.level, 'medium');
  assert.strictEqual(mid.symbol, '👀');

  // High threshold >= 2.25
  // Impact 3 (6) + Verification 3 (6) + Rollback 2 (3) + Error 1 (1) + Alignment 1 (1) = 17 / 7.5 = 2.27 -> high
  const highTier = calculateMergeRisk({
    impact: 3,
    verification: 3,
    rollback: 2,
    errorDetection: 1,
    alignment: 1
  });
  assert.strictEqual(highTier.score, 2.27);
  assert.strictEqual(highTier.level, 'high');
  assert.strictEqual(highTier.symbol, '⚠️');
});

test('packages/lifecycle/merge-risk: detectSensitiveTouches identifies critical files', () => {
  const files = [
    'src/auth/jwt.js',
    'packages/billing/stripe.ts',
    'config/vault.secret.env',
    'db/migrations/20261107_create_users.sql',
    '.github/workflows/deploy.yml',
    'pnpm-lock.yaml',
    'src/components/Button.jsx',
    'README.md'
  ];

  const touches = detectSensitiveTouches(files);
  assert.strictEqual(touches.length, 6);

  const categories = touches.map(t => t.category);
  assert.ok(categories.includes('auth'));
  assert.ok(categories.includes('payments'));
  assert.ok(categories.includes('secrets'));
  assert.ok(categories.includes('migrations'));
  assert.ok(categories.includes('infra'));
  assert.ok(categories.includes('dependencies'));

  // Clean files should return 0 touches
  const clean = detectSensitiveTouches(['src/utils/math.js', 'docs/guide.md']);
  assert.strictEqual(clean.length, 0);
});

test('packages/lifecycle/merge-risk: evaluateMergeRiskFromDiff infers risk, blast radius and door type', () => {
  // Scenario 1: Small localized change with test
  const eval1 = evaluateMergeRiskFromDiff({
    changedFiles: ['src/utils/math.js', 'test/math.test.js'],
    additions: 15,
    deletions: 3
  });
  assert.strictEqual(eval1.blastRadius, 'Localized');
  assert.strictEqual(eval1.isOneWayDoor, false);
  assert.strictEqual(eval1.level, 'low');
  assert.strictEqual(eval1.sensitiveTouches.length, 0);

  // Scenario 2: Database migration -> automatic One-Way Door
  const eval2 = evaluateMergeRiskFromDiff({
    changedFiles: ['src/db/migrations/001_drop_table.sql', 'src/db/client.js'],
    additions: 50,
    deletions: 100
  });
  assert.strictEqual(eval2.isOneWayDoor, true);
  assert.strictEqual(eval2.sensitiveTouches.length, 1);
  assert.strictEqual(eval2.sensitiveTouches[0].category, 'migrations');
  // Rollback should be flagged as High (3) due to one-way door
  const rollbackEntry = eval2.breakdown.find(b => b.id === 'rollback');
  assert.strictEqual(rollbackEntry.value, 3);

  // Scenario 3: Global blast radius with no tests
  const broadFiles = Array.from({ length: 30 }, (_, i) => `src/module_${i}.js`);
  const eval3 = evaluateMergeRiskFromDiff({
    changedFiles: broadFiles,
    additions: 1600,
    deletions: 200
  });
  assert.strictEqual(eval3.blastRadius, 'Global');
  assert.strictEqual(eval3.level, 'high');
  assert.strictEqual(eval3.symbol, '⚠️');

  // Scenario 4: Custom overrides
  const eval4 = evaluateMergeRiskFromDiff({
    changedFiles: ['src/index.js'],
    overrides: {
      impact: 1,
      verification: 1,
      rollback: 1,
      errorDetection: 1,
      alignment: 1
    }
  });
  assert.strictEqual(eval4.score, 1.0);
  assert.strictEqual(eval4.level, 'low');
});

test('packages/lifecycle/merge-risk: formatPrBody renders canonical visual PR markdown', () => {
  const prMarkdown = formatPrBody({
    summary: 'Update authentication session refresh.',
    why: 'Expired sessions should get a recoverable response.',
    diagramDescription: 'The client sends a refresh request. The token service reads the session store.',
    visual: 'https://example.com/compare',
    checkCommand: 'node --test test/session.test.js',
    checkResult: 'passed',
    limitations: 'The production session store was untested.',
    diagram: `
[Client] ──> (POST /auth/refresh) ──> [TokenService]
                                             │
                                     [SessionStore (Redis)]
    `,
    evidenceLog: 'PASS: 42 session tests passed.',
    evidenceBeforeAfter: {
      before: 'Expired sessions threw 500 unhandled errors.',
      after: 'Expired sessions return 401 with structured token renewal payload.'
    },
    changedFiles: ['src/auth/session.js', 'test/auth.test.js'],
    additions: 45,
    deletions: 12
  });

  assert.ok(prMarkdown.includes('## Summary'));
  assert.ok(prMarkdown.includes('[Client] ──> (POST /auth/refresh)'));
  assert.ok(prMarkdown.includes('## Evidence'));
  assert.ok(prMarkdown.includes('Evidence Grade: S-Tier'));
  assert.ok(prMarkdown.includes('### Before'));
  assert.ok(prMarkdown.includes('### After'));
  assert.ok(prMarkdown.includes('View the visual comparison'));
  assert.ok(prMarkdown.includes('Reported result** — Passed'));
  assert.ok(prMarkdown.includes('## Merge Danger'));
  assert.ok(prMarkdown.includes('Two-Way Door (estimated from changed paths)'));
  assert.ok(prMarkdown.includes('Composite Merge Risk'));
  assert.ok(prMarkdown.includes('Sensitive Touches (2)'));
  assert.ok(prMarkdown.includes('Risk Dimension Breakdown'));
  assert.ok(prMarkdown.includes('Total / Composite'));
});

test('formatPrBody reports missing, partial and failed evidence without asserting a passing run', () => {
  const missing = formatPrBody({ summary: ' \n ', evidenceTier: 'A-Tier', checkResult: 'prototype' });
  assert.match(missing, /Change description not supplied/);
  assert.match(missing, /Reason for the change not supplied/);
  assert.match(missing, /Diagram not supplied/);
  assert.match(missing, /Ungraded/);
  assert.match(missing, /No check command or outcome supplied/);
  assert.match(missing, /Not assessed. Changed paths are unavailable/);
  assert.doesNotMatch(missing, /Two-Way Door|Low Risk|passed/i);

  const partial = formatPrBody({
    checkResult: 'skipped',
    evidenceBeforeAfter: { before: 'Parsing failed | code `E_PARSE`' },
    visual: 'javascript:void(0)'
  });
  assert.match(partial, /Skipped. Check command not supplied/);
  assert.match(partial, /Parsing failed \| code `E_PARSE`/);
  assert.match(partial, /After description not supplied/);
  assert.match(partial, /Visual comparison link unavailable/);
  assert.doesNotMatch(partial, /javascript:|Evidence Grade: [AS]-Tier/);

  const failed = formatPrBody({
    changedFiles: ['src/parser.js'],
    checkCommand: 'pnpm test',
    checkResult: 'failed',
    evidenceLog: 'Test output:\n```\n<script>literal</script>'
  });
  assert.match(failed, /A-Tier \(reported test execution\)/);
  assert.match(failed, /Reported result\*\* — Failed/);
  assert.match(failed, /Estimated Medium Risk/);
  assert.ok(failed.includes('````text\nTest output:\n```\n<script>literal</script>\n````'));
});

test('formatPrBody treats an evidence grade request as a preference when supported', () => {
  const evidence = {
    evidenceTier: 'A-Tier',
    checkCommand: 'pnpm test',
    checkResult: 'passed',
    evidenceBeforeAfter: { before: 'Quotes were dropped.', after: 'Quotes were retained.' },
    visual: 'https://example.com/compare'
  };
  assert.match(formatPrBody(evidence), /A-Tier \(reported test execution\)/);
  assert.match(formatPrBody({ ...evidence, checkResult: 'not-run' }), /S-Tier \(supplied visual comparison\)/);
  assert.match(formatPrBody({ ...evidence, visual: '', checkResult: 'not-run' }), /Evidence Grade: Ungraded/);
});
