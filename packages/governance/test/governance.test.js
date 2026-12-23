/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { getRequiredFilesForStage, computeMissingGovernanceFiles } from '../src/matrix.js';
import { generateGovernanceFiles, renderGovernanceFile } from '../src/writer.js';

test('packages/governance: matrix escalation across stages', () => {
  const seedFiles = getRequiredFilesForStage('seed');
  const publicFiles = getRequiredFilesForStage('public');
  const communityFiles = getRequiredFilesForStage('community');
  const governedFiles = getRequiredFilesForStage('governed');

  assert.strictEqual(seedFiles.length, 3);
  assert.ok(publicFiles.length > seedFiles.length);
  assert.ok(communityFiles.length > publicFiles.length);
  assert.ok(governedFiles.length > communityFiles.length);

  assert.ok(governedFiles.includes('ADOPTERS.md'));
  assert.ok(governedFiles.includes('CONTRIBUTOR_LADDER.md'));
  assert.ok(governedFiles.includes('DESIGN-PROPOSALS.md'));
});

test('packages/governance: compute missing files', () => {
  const existing = ['LICENSE', '.gitignore', 'AGENTS.md'];
  const missingForPublic = computeMissingGovernanceFiles(existing, 'public');

  assert.ok(missingForPublic.includes('CONTRIBUTING.md'));
  assert.ok(missingForPublic.includes('SECURITY.md'));
  assert.ok(!missingForPublic.includes('LICENSE'));
});

test('packages/governance: generate governance files renders complete templates', () => {
  const info = {
    name: 'test-project',
    description: 'A test project',
    author: 'Alice Developer',
    ownerHandle: 'alicedev',
    securityEmail: 'security@test.org'
  };

  const files = generateGovernanceFiles('public', info);
  assert.ok(files['LICENSE'].includes('Alice Developer'));
  assert.ok(files['SECURITY.md'].includes('security@test.org'));
  assert.ok(files['CODEOWNERS'].includes('@alicedev'));
  assert.ok(files['AGENTS.md'].includes('test-project'));
  // A sparse repository gets a short, explicit command-evidence gap.
  assert.ok(files['AGENTS.md'].split('\n').length < 100);
  assert.ok(files['AGENTS.md'].includes('## Commands'));
  assert.ok(files['.github/copilot-instructions.md'].includes('AGENTS.md'));
  // The full policy template stays available with --agents full.
  const full = generateGovernanceFiles('public', { ...info, agentsTemplate: 'full' })['AGENTS.md'];
  assert.ok(full.includes('Attention Economy & Proactive Work Gating'));
  assert.ok(full.includes('Minimum Noise Invariant'));
  assert.ok(full.includes('Proactive Work Bounded by Mode'));
  assert.ok(full.includes('Structured Blocker Questions'));
  assert.ok(full.includes('One-Shot Task Readiness & Refinement Rubric'));
  assert.ok(full.includes('Three-Parameter Scoring'));
  assert.ok(full.includes('Clarity Gate'));
  assert.ok(full.includes('One-Run Complexity Calibration'));
  assert.ok(full.includes('Verifiability Gate'));
  assert.ok(full.includes('Autonomous Loop Safety, Circuit Breakers & Code/Data Split'));
  assert.ok(full.includes('Monotonic Hop Budget'));
  assert.ok(full.includes('Code / Data Split Invariant'));
  assert.ok(full.includes('Zero-Cost Suspension Protocol'));
  assert.ok(full.includes('Canonical Markup Precedence & Sanitizer Invariant'));
  assert.ok(full.includes('Verification Stop Gate & Pre-Push Comprehension Invariant'));
  assert.ok(full.includes('Post-Edit Verification Enforcement'));
  assert.ok(full.includes('Pre-Push Comprehension Gate'));
  assert.ok(full.includes('Interactive TTY Anti-Forgery Guard'));
  assert.ok(full.includes('Codemap Freshness & Vocabulary Drift Invariant'));
  assert.ok(full.includes('Grounded Source Evidence'));
  assert.ok(full.includes('Atomic Synchronization'));
  assert.ok(full.includes('Words vs Names Audit'));
  assert.ok(full.includes('PR Merge Risk & Two-Way Door Invariant'));
  assert.ok(full.includes('Weighted Merge Risk Scoring'));
  assert.ok(full.includes('One-Way Door Reversibility Gate'));
  assert.ok(full.includes('Visual PR Anatomy & Graded Evidence'));
  assert.ok(full.includes('Dependency Pinning & Bot PR Gating Invariant'));
  assert.ok(full.includes('Fail-Closed Auto-Approval Invariant'));
  assert.ok(full.includes('Absence of reviewer findings is never approval'));
  assert.ok(full.includes('Deterministic Pinning'));
  assert.ok(full.includes('Monorepo Version Alignment'));
  assert.ok(full.includes('Automated Bot PR Gate'));
});

test('packages/governance: repository and generated PR templates request observed evidence', () => {
  const template = renderGovernanceFile('.github/pull_request_template.md', { name: 'fixture' });
  const ownTemplate = fs.readFileSync(new URL('../../../.github/pull_request_template.md', import.meta.url), 'utf8');
  assert.strictEqual(template, ownTemplate.replace(/^<!--[\s\S]*?-->\n/, ''));
  assert.match(template, /what changed and why/);
  assert.match(template, /the smallest flow, tree or diff/);
  assert.match(template, /alt text/);
  assert.match(template, /test command and its observed result/);
  assert.match(template, /skipped or not run/);
  assert.match(template, /what remains unverified/);
  assert.match(template, /whether you can undo the change/);
  assert.doesNotMatch(template.replace(/<!--[\s\S]*?-->/g, ''), /Fixes #|pass/i);
});

test('packages/governance: public generator separates private security reports from ordinary bugs', () => {
  const files = generateGovernanceFiles('public', { name: 'sample-project' });
  const security = files['SECURITY.md'];
  const bug = files['.github/ISSUE_TEMPLATE/bug_report.yml'];
  assert.match(security, /If the repository's Security tab offers/);
  assert.match(security, /ask a maintainer for a private contact without sharing the details/);
  assert.match(security, /private route to share the affected version or revision/);
  assert.match(security, /does not authorize testing on live systems/);
  assert.match(security, /sanitized evidence you already have/);
  assert.match(security, /preconditions.*expected and observed behavior/);
  assert.match(security, /potential impact and what you could not verify/);
  assert.match(security, /Do not post vulnerability details, raw scan reports, diagnostic bundles, patches/);
  assert.match(security, /before sharing it privately too/);
  assert.match(bug, /Use this form for ordinary bugs/);
  assert.match(bug, /this repository's\s+security policy and use its private reporting route/);
  assert.match(bug, /If no private route is listed,\s+ask a maintainer for a private contact without sharing the details/);
  assert.match(bug, /Do not post vulnerability details, raw scan reports, diagnostic bundles, credentials/);
  for (const id of ['description', 'reproduction', 'environment']) assert.match(bug, new RegExp(`id: ${id}`));
  assert.match(bug, /Minimal commands or code to reproduce, with credentials and private data removed/);
  assert.doesNotMatch(security + bug, /@|within \d+|response time|guarantee|always available/i);
  const supplied = generateGovernanceFiles('public', { name: 'sample-project', securityEmail: 'private@example.invalid' });
  assert.match(supplied['SECURITY.md'], /Email private@example.invalid privately/);
  assert.equal(supplied['.github/ISSUE_TEMPLATE/bug_report.yml'], bug, 'the form defers to the target policy instead of duplicating its contact');
});
