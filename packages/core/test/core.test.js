/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectProject } from '../src/detector.js';
import { auditRepository } from '../src/auditor.js';
import { scoreRepository } from '../src/scorer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const badRepoPath = path.resolve(__dirname, '../fixtures/bad-repo');
const goodRepoPath = path.resolve(__dirname, '../fixtures/good-repo');

test('packages/core: detects bad-repo evidence and violations', async () => {
  const evidence = await detectProject(badRepoPath);
  assert.strictEqual(evidence.name, 'bad-repo');
  assert.strictEqual(evidence.hasReadme, true);
  assert.strictEqual(evidence.readmeH1Count, 2);
  assert.strictEqual(evidence.brokenRelativeLinks.length, 2);
  assert.strictEqual(evidence.badges.length, 3);
  assert.strictEqual(evidence.structure.isRootPolluted, true);

  const findings = auditRepository(evidence, 'public', 'library');
  const findingIds = findings.map(f => f.id);

  // Assert expected violation detections
  assert.ok(findingIds.includes('CONTENT_MULTIPLE_H1'), 'Should detect multiple H1 headings');
  assert.ok(findingIds.includes('CONTENT_BROKEN_LINKS'), 'Should detect broken relative links');
  assert.ok(findingIds.includes('CONTENT_PLACEHOLDER_FOUND'), 'Should detect TODO placeholder');
  assert.ok(findingIds.includes('SIGNAL_ORPHAN_BUILD_BADGE'), 'Should detect unverified build badge');
  assert.ok(findingIds.includes('SIGNAL_ORPHAN_COVERAGE_BADGE'), 'Should detect unverified coverage badge');
  assert.ok(findingIds.includes('SIGNAL_UNSUITABLE_PROFILE_WIDGET'), 'Should detect personal streak widget');
  assert.ok(findingIds.includes('GOVERNANCE_MISSING_LICENSE'), 'Should detect missing LICENSE');
  assert.ok(findingIds.includes('GOVERNANCE_MISSING_CONTRIBUTING_MD'), 'Should detect missing CONTRIBUTING.md');
  assert.ok(findingIds.includes('ARCH_ROOT_POLLUTED'), 'Should detect polluted root');
  assert.ok(findingIds.includes('LIFECYCLE_NO_CI'), 'Should detect missing CI');

  const scorecard = scoreRepository(findings, 'public');
  assert.ok(scorecard.totalScore <= 55, `Score for bad-repo should be penalized heavily, got: ${scorecard.totalScore}`);
});

test('packages/core: evaluates good-repo cleanly with high defensible score', async () => {
  const evidence = await detectProject(goodRepoPath);
  assert.strictEqual(evidence.name, 'good-repo');
  assert.strictEqual(evidence.hasReadme, true);
  assert.strictEqual(evidence.readmeH1Count, 1);
  assert.strictEqual(evidence.brokenRelativeLinks.length, 0);
  assert.strictEqual(evidence.structure.isRootPolluted, false);
  assert.strictEqual(evidence.hasWorkflows, true);
  assert.strictEqual(evidence.hasTests, true);

  const findings = auditRepository(evidence, 'public', 'library');
  // No error or warning level findings
  const criticalFindings = findings.filter(f => f.severity === 'error' || f.severity === 'warning');
  assert.strictEqual(criticalFindings.length, 0, `good-repo should have zero critical findings, got: ${JSON.stringify(criticalFindings)}`);

  const scorecard = scoreRepository(findings, 'public');
  assert.strictEqual(scorecard.totalScore, 100, `good-repo score should be 100, got: ${scorecard.totalScore}`);
});

test('packages/core: architecture auditor recognizes semantic headings and Mermaid flowcharts', () => {
  const baseEvidence = {
    hasReadme: true,
    readmePath: 'README.md',
    readmeContent: '# Tool\n\n## How it works\n\nSystem flow description.\n\n```mermaid\ngraph TD\n  A --> B\n```',
    readmeH1Count: 1,
    badges: [],
    brokenRelativeLinks: [],
    groundedClaims: [],
    mermaidLintFindings: [],
    svgFiles: [],
    svgLintFindings: [],
    governanceFiles: { license: true, contributing: true },
    hasGit: true,
    hasWorkflows: true,
    hasTests: true,
    structure: { rootFiles: ['README.md', 'package.json'], isRootPolluted: false },
    hasMermaidDiagram: true,
    hasSemanticArchHeading: true
  };

  const findings = auditRepository(baseEvidence, 'public', 'agent-toolkit');
  const archMissing = findings.find(f => f.id === 'ARCH_MISSING_MAP');
  assert.strictEqual(archMissing, undefined, 'ARCH_MISSING_MAP should not be raised when semantic heading + Mermaid diagram exist');
});

test('packages/core: audits source file bloat, fresh clone hazards, and CSV formula injection', () => {
  const evidence = {
    hasReadme: true,
    readmePath: 'README.md',
    readmeContent: '# Tool\n\n## Architecture\n\nMap here.',
    readmeH1Count: 1,
    badges: [],
    brokenRelativeLinks: [],
    groundedClaims: [],
    mermaidLintFindings: [],
    svgFiles: ['docs/arch.svg'],
    svgLintFindings: [],
    governanceFiles: { license: true },
    hasGit: true,
    hasWorkflows: false,
    hasStagedWorkflows: true,
    stagedWorkflows: ['docs/workflows/ci.yml.example'],
    hasTests: true,
    structure: { rootFiles: ['README.md'], isRootPolluted: false },
    oversizedSourceFiles: [
      { file: 'src/giant.js', size: 24500, estimatedTokens: 6125 }
    ],
    freshCloneHazards: [
      'packages/empty-dir'
    ],
    csvFormulaRisks: [
      { file: 'data/risky.csv', violations: [{ line: 2, column: 1, snippet: '=cmd|"/C calc"!A0', trigger: '=' }] }
    ]
  };

  const findings = auditRepository(evidence, 'public', 'library');
  const ids = findings.map(f => f.id);

  assert.ok(ids.includes('ARCH_SOURCE_FILE_BLOAT'), 'Should flag files exceeding 20 KB / 5k tokens');
  assert.ok(ids.includes('LIFECYCLE_FRESH_CLONE_GATE'), 'Should flag empty untracked directories');
  assert.ok(ids.includes('SECURITY_CSV_FORMULA_INJECTION_RISK'), 'Should flag CWE-1236 triggers');
  assert.ok(ids.includes('LIFECYCLE_WORKFLOW_STAGED'), 'Should flag staged workflow info when no active CI');
  assert.ok(!ids.includes('LIFECYCLE_NO_CI'), 'Should not flag missing CI error when staged workflow exists');
});
