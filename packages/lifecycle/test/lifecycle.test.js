/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  getCIWorkflow,
  getRepoKeelAuditWorkflow,
  getAgentApprovalWorkflow,
  getWorkflowPublishPath,
  getAgentWorkflowInstructions
} from '../src/workflows.js';
import { getRenovateConfig, getDependabotConfig } from '../src/renovate.js';
import { getChangesetsConfig } from '../src/changesets.js';
import { COMMIT_TITLE_LIMIT } from '../../core/src/codemap.js';

test('packages/lifecycle: CI workflows generate appropriate setup by runtime', () => {
  const nodeCI = getCIWorkflow('node', false);
  assert.ok(nodeCI.includes('setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0'));
  assert.ok(nodeCI.includes('actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1'));
  assert.ok(nodeCI.includes('package-manager-cache: false'));
  assert.ok(nodeCI.includes('npm test'));

  const pnpmMonorepoCI = getCIWorkflow('node', true);
  assert.ok(pnpmMonorepoCI.includes('pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1'));
  assert.ok(pnpmMonorepoCI.includes('pnpm install'));
  assert.ok(pnpmMonorepoCI.includes('version: 10'), 'no packageManager pin: the action needs a version');
  const pinned = getCIWorkflow('node', true, { packageManager: 'pnpm@10.33.0' });
  assert.ok(pinned.includes('pnpm/action-setup@') && !/^\s+version:/m.test(pinned),
    'pnpm/action-setup fails when the version is set both here and in package.json packageManager');

  const pythonCI = getCIWorkflow('python', false);
  assert.ok(pythonCI.includes('setup-python@a26af69be951a213d495a4c3e4e4022e16d87065 # v5.6.0'));
  assert.ok(pythonCI.includes('pytest'));

  const goCI = getCIWorkflow('go', false);
  assert.ok(goCI.includes('setup-go@40f1582b2485089dde7abd97c1529aa768e1baff # v5.6.0'));
  assert.ok(goCI.includes('go test'));
});

test('packages/lifecycle: consumer workflow runs only pinned actions with read access', () => {
  const ref = 'abcde12345'.repeat(4);
  const workflow = getRepoKeelAuditWorkflow({ ref });
  assert.match(workflow, /# RepoKeel by Marcos de Castro — https:\/\/github\.com\/omarcosdecastro\/repokeel/);
  assert.deepEqual([...workflow.matchAll(/uses: (\S+)/g)].map(match => match[1]), [
    'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1', `omarcosdecastro/repokeel@${ref}`
  ]);
  assert.match(workflow, /permissions:\n  contents: read\n\n/);
  assert.ok(workflow.includes(`with:\n          fetch-depth: ${COMMIT_TITLE_LIMIT}\n          persist-credentials: false\n`));
  assert.match(workflow, /pull_request:\n  workflow_dispatch:/);
  assert.match(workflow, /cancel-in-progress: true/);
  assert.match(workflow, /timeout-minutes: 10/);
  assert.match(workflow, /cron: '17 4 \* \* 1'/);
  assert.match(workflow, /mode: report\n          stage: public/);
  assert.doesNotMatch(workflow, /pull_request_target|branches:|\brun:|npm|secrets\.|: write/);
  assert.match(getRepoKeelAuditWorkflow({ ref, schedule: 'daily' }), /cron: '17 4 \* \* \*'/);
  for (const stage of ['seed', 'public', 'community', 'governed']) {
    const manual = getRepoKeelAuditWorkflow({ ref, schedule: 'off', mode: 'enforce', stage });
    assert.doesNotMatch(manual, /schedule:|cron:/);
    assert.ok(manual.includes(`mode: enforce\n          stage: ${stage}\n`));
  }
});

test('packages/lifecycle: agent approval stays opt-in and checks the base branch without checkout', () => {
  const defaultWF = getAgentApprovalWorkflow();
  assert.doesNotMatch(getCIWorkflow('node'), /agent-approval-check/);
  assert.doesNotMatch(getRepoKeelAuditWorkflow(), /agent-approval-check/);
  assert.ok(defaultWF.includes('name: agent-approval-check'));
  assert.ok(defaultWF.includes('required_approvals: 1\n'));
  assert.ok(defaultWF.includes('agent_logins: claude[bot],claude-code[bot],github-actions[bot],copilot[bot]'));
  assert.ok(defaultWF.includes('agent_emails: noreply@anthropic.com,actions@github.com'));
  assert.ok(defaultWF.includes('protected_bases: main,master,release'));

  const customWF = getAgentApprovalWorkflow({
    requiredApprovals: 2,
    agentLogins: ['my-bot[bot]'],
    agentEmails: ['bot@myorg.com'],
    protectedBases: ['main', 'production'],
    workflowName: 'custom-agent-gate'
  });
  for (const workflow of [defaultWF, customWF]) {
    assert.ok(workflow.includes('on:\n  pull_request_target:\n    types: [opened, synchronize, reopened, ready_for_review]\n' +
      '  issue_comment:\n    types: [created]\n\n'));
    assert.ok(workflow.includes("if: github.event_name != 'issue_comment' || github.event.issue.pull_request"));
    assert.match(workflow, /^permissions:\n  contents: read\n  pull-requests: write\n  statuses: write\n\n/m);
    assert.doesNotMatch(workflow, /^ +permissions:|\brun:|actions\/checkout/m);
    assert.deepStrictEqual([...workflow.matchAll(/\buses: (.+)/g)].map(match => match[1]), [
      'anthropics/claude-code-action/agent-approval-check@bbf0250c9672175517039bce8e01e0ec1dfc7b23 # v1.0.298'
    ]);
  }
  assert.ok(customWF.includes('name: custom-agent-gate'));
  assert.ok(customWF.includes('required_approvals: 2'));
  assert.ok(customWF.includes('agent_logins: my-bot[bot]'));
  assert.ok(customWF.includes('agent_emails: bot@myorg.com'));
  assert.ok(customWF.includes('protected_bases: main,production'));
});

test('packages/lifecycle: renovate and changesets configs are valid JSON', () => {
  const renovate = JSON.parse(getRenovateConfig());
  assert.strictEqual(renovate.extends[0], 'config:recommended');

  const changesets = JSON.parse(getChangesetsConfig());
  assert.strictEqual(changesets.access, 'public');

  const dependabot = getDependabotConfig('node');
  assert.ok(dependabot.includes('package-ecosystem: "npm"'));
});

test('packages/lifecycle: getWorkflowPublishPath and getAgentWorkflowInstructions enforce agent safe staging', () => {
  // Normal human or workflow-scoped environment writes directly to .github/workflows/
  const normalPath = getWorkflowPublishPath('ci.yml', { isAgent: false });
  assert.strictEqual(normalPath, '.github/workflows/ci.yml');

  // Agent environment or safe staging routes to docs/workflows/*.example
  const agentPath = getWorkflowPublishPath('ci.yml', { isAgent: true });
  assert.strictEqual(agentPath, 'docs/workflows/ci.yml.example');

  const stagedPath = getWorkflowPublishPath('audit.yml', { safeStaging: true });
  assert.strictEqual(stagedPath, 'docs/workflows/audit.yml.example');

  const instructions = getAgentWorkflowInstructions('ci.yml');
  assert.ok(instructions.includes('docs/workflows/ci.yml.example'));
  assert.ok(instructions.includes('.github/workflows/ci.yml'));
  assert.ok(instructions.includes('workflow'));
});

test('CI generator omits a workflow for incomplete or unsafe verification input', () => {
  assert.equal(getCIWorkflow('unknown'), null);
  for (const options of [null, { packageManager: [] }, { rootFiles: 'package.json' },
    { rootFiles: [], verification: '' }, { rootFiles: [], verification: 'npm test\nnext-command' }]) {
    assert.equal(getCIWorkflow('node', true, options), null);
  }
});
