/**
 * @fileoverview RepoKeel GitHub Actions Workflows Generator
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

const checkout = 'actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0';
const setupNode = 'actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0';
const setupPnpm = 'pnpm/action-setup@b906affcce14559ad1aafd4ab0e942779e9f58b1 # v4.3.0';

function nodeSteps(manager, command, files, options) {
  const packageManager = options.packageManager;
  const has = (name) => files.includes(name);
  const versionFile = ['.nvmrc', '.node-version'].find(has) || (options.nodeVersionFile === 'package.json' && 'package.json');
  const steps = [`uses: ${setupNode}` + (versionFile ? '\n        with:\n          node-version-file: ' + versionFile : '')];
  let install;
  switch (manager) {
    case 'npm': {
      const pinnedNpm = /^(npm@\d+\.\d+\.\d+(?:-[\w.-]+)?)(?:\+[\w.-]+)?$/.exec(packageManager || '');
      if (pinnedNpm) steps.push('run: npm install --global ' + pinnedNpm[1]);
      install = has('package-lock.json') || has('npm-shrinkwrap.json') ? 'npm ci' : 'npm install';
      break;
    }
    case 'pnpm': {
      const pinned = /^pnpm@\d/.test(packageManager || '');
      const major = [6, 7, 8, 9, 10].includes(options.pnpmMajor) ? options.pnpmMajor : undefined;
      if (!pinned && has('pnpm-lock.yaml') && !major) return null;
      steps.push(`uses: ${setupPnpm}` + (pinned ? '' : '\n        with:\n          version: ' + (major || 10)));
      install = has('pnpm-lock.yaml') ? 'pnpm install --frozen-lockfile' : 'pnpm install --no-frozen-lockfile';
      break;
    }
    case 'yarn':
      // Corepack reads the project's Yarn version. Newer Node distributions may omit Corepack.
      steps.push('run: |\n          if ! command -v corepack >/dev/null; then npm install --global corepack@0.33.0; fi');
      install = 'corepack yarn install';
      if (has('yarn.lock')) {
        const major = Number(/^yarn@(\d+)/.exec(packageManager || '')?.[1]);
        if (major === 1) install += ' --frozen-lockfile';
        else if (major > 1 || has('.yarnrc.yml')) install += ' --immutable';
      }
      command = 'corepack ' + command;
      break;
    case 'bun':
      steps.push('uses: oven-sh/setup-bun@735343b667d3e6f658f44d0eca948eb6282f2b76 # v2.0.2' +
        (/^bun@\d/.test(packageManager || '') ? '\n        with:\n          bun-version-file: package.json' : ''));
      install = has('bun.lock') || has('bun.lockb') ? 'bun install --frozen-lockfile' : 'bun install';
      break;
    default:
      return null;
  }
  return [...steps, 'run: ' + install, 'run: ' + command];
}

/**
 * With rootFiles, generate CI only for a detected project check. The optional
 * verification command is a named package script, never the script body.
 * Without repository evidence the Node/Python examples retain their legacy defaults.
 * @returns {string|null} Null when the caller must supply a project-specific workflow.
 */
export function getCIWorkflow(manifestType = 'node', isMonorepo = false, options = {}) {
  if (!options || typeof options !== 'object') return null;
  if (options.rootFiles !== undefined && !Array.isArray(options.rootFiles)) return null;
  if (options.packageManager !== undefined && typeof options.packageManager !== 'string') return null;
  const detected = Array.isArray(options.rootFiles);
  const files = options.rootFiles || [];
  let steps;
  if (manifestType === 'node') {
    const legacyManager = options.packageManager?.split('@')[0] || (isMonorepo ? 'pnpm' : 'npm');
    const command = detected ? options.verification : legacyManager + ' test';
    const match = /^(npm|pnpm|yarn|bun) (?:run )?(?:test(?::ci|:unit)?|check|verify|lint|typecheck|build)$/.exec(command || '');
    if (!match || match[0] !== command) return null;
    steps = nodeSteps(match[1], command, files, options);
  } else if (manifestType === 'go') {
    steps = ['uses: actions/setup-go@40f1582b2485089dde7abd97c1529aa768e1baff # v5.6.0\n        with:\n          go-version-file: go.mod', 'run: go test -v ./...'];
  } else if (manifestType === 'rust') {
    // The runner's rustup honors a checked-in rust-toolchain.toml or rust-toolchain file.
    steps = ['run: cargo test' + (files.includes('Cargo.lock') ? ' --locked' : '')];
  } else if (manifestType === 'python') {
    if (detected && !options.pytestSource && !files.some((file) => ['pytest.ini', 'conftest.py'].includes(file))) return null;
    if (files.includes('uv.lock')) {
      steps = ['uses: astral-sh/setup-uv@b75a909f75acd358c2196fb9a5f1299a9a8868a4 # v6.7.0', 'run: uv run --locked pytest'];
    } else {
      const versionFile = files.includes('.python-version') ? '.python-version' : options.pythonVersionFile;
      steps = ['uses: actions/setup-python@a26af69be951a213d495a4c3e4e4022e16d87065 # v5.6.0\n        with:\n          ' +
        (['.python-version', 'pyproject.toml'].includes(versionFile) ? 'python-version-file: ' + versionFile : "python-version: '3.x'")];
      for (const file of ['requirements.txt', 'requirements-dev.txt']) {
        if (files.includes(file)) steps.push('run: python -m pip install -r ' + file);
      }
      if (files.includes('setup.py') || options.installPythonProject) steps.push('run: python -m pip install -e .');
      steps.push('run: python -m pip install pytest', 'run: python -m pytest');
    }
  } else {
    return null;
  }
  if (!steps) return null;
  return `name: CI

on: [push, pull_request]

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: ${checkout}
${steps.map((step) => '      - ' + step).join('\n')}
`;
}

/**
 * Generates the RepoKeel repository health audit workflow.
 * @returns {string}
 */
export function getRepoKeelAuditWorkflow() {
  return `name: RepoKeel Health Audit

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0
        with:
          node-version: 22
      - name: Install dependencies
        run: npm ci || npm install
      - name: Run RepoKeel Audit
        run: npx repokeel audit
`;
}

/**
 * Generates the AI Agent Pull Request Approval Check workflow.
 * Gated by pull_request_target and issue_comment to run securely from the base branch.
 * Requires human write-collaborator approval on any pull request containing agent-authored commits.
 *
 * @param {Object} [options]
 * @param {number} [options.requiredApprovals=1] - Number of human approvals required.
 * @param {string[]|string} [options.agentLogins] - Bot / agent GitHub logins.
 * @param {string[]|string} [options.agentEmails] - Bot / agent git commit emails.
 * @param {string[]|string} [options.protectedBases] - Protected base branches.
 * @param {string} [options.workflowName='agent-approval-check'] - Name of the workflow.
 * @returns {string}
 */
export function getAgentApprovalWorkflow(options = {}) {
  const name = options.workflowName || 'agent-approval-check';
  const requiredApprovals = options.requiredApprovals !== undefined ? options.requiredApprovals : 1;

  const logins = Array.isArray(options.agentLogins)
    ? options.agentLogins.join(',')
    : (options.agentLogins || 'claude[bot],claude-code[bot],github-actions[bot],copilot[bot]');

  const emails = Array.isArray(options.agentEmails)
    ? options.agentEmails.join(',')
    : (options.agentEmails || 'noreply@anthropic.com,actions@github.com');

  const bases = Array.isArray(options.protectedBases)
    ? options.protectedBases.join(',')
    : (options.protectedBases || 'main,master,release');

  return `# Require human approvals on PRs that contain agent-authored commits.
# Runs on pull_request_target and issue_comment from the base branch ref
# to prevent PR authors from modifying the approval gate to self-approve.
name: ${name}

on:
  pull_request_target:
    types: [opened, synchronize, reopened, ready_for_review]
  issue_comment:
    types: [created]

permissions:
  contents: read
  pull-requests: write
  statuses: write

jobs:
  check:
    if: github.event_name != 'issue_comment' || github.event.issue.pull_request
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action/agent-approval-check@4411a9e9b0283becf4b924f7bce360fd7756c78c # v1.0.290
        with:
          required_approvals: ${requiredApprovals}
          agent_emails: ${emails}
          agent_logins: ${logins}
          protected_bases: ${bases}
`;
}

/**
 * Resolves the destination path for publishing CI workflows safely.
 * When running in an agent session without GitHub Actions `workflow` OAuth scope,
 * returns a staged path in `docs/workflows/` or `.repokeel/workflows/` to avoid git push rejection.
 *
 * @param {string|Object} [filenameOrOptions='ci.yml']
 * @param {Object} [maybeOptions={}]
 * @param {boolean} [maybeOptions.isAgent=false]
 * @param {boolean} [maybeOptions.safeStaging=false]
 * @returns {string} Relative destination file path
 */
export function getWorkflowPublishPath(filenameOrOptions = 'ci.yml', maybeOptions = {}) {
  let filename = 'ci.yml';
  let options = {};
  if (typeof filenameOrOptions === 'string') {
    filename = filenameOrOptions;
    options = maybeOptions || {};
  } else if (filenameOrOptions && typeof filenameOrOptions === 'object') {
    options = filenameOrOptions;
    filename = options.filename || 'ci.yml';
  }
  const isAgent = Boolean(
    options.isAgent ||
    options.safeStaging ||
    process.env.AGENT_WORKFLOW_STAGING ||
    process.env.CI_AGENT_ENV
  );
  if (isAgent) {
    return `docs/workflows/${filename}.example`;
  }
  return `.github/workflows/${filename}`;
}

/**
 * Returns instructions for promoting a staged CI workflow to .github/workflows/
 * using a GitHub token with `workflow` scope.
 * @param {string} [filename='ci.yml']
 * @returns {string}
 */
export function getAgentWorkflowInstructions(filename = 'ci.yml') {
  return `### GitHub Actions Workflow Scope Requirement

The CI workflow has been staged at \`docs/workflows/${filename}.example\` to prevent OAuth app rejection (CWE-668 / GitHub OAuth token restriction).

To activate this workflow in your repository:
1. Ensure your GitHub Personal Access Token or CLI has the \`workflow\` scope.
2. Run:
   \`\`\`bash
   mkdir -p .github/workflows
   mv docs/workflows/${filename}.example .github/workflows/${filename}
   git add .github/workflows/${filename}
   git commit -m "ci: activate GitHub Actions verification workflow"
   git push
   \`\`\`
`;
}

