/**
 * @fileoverview RepoKeel GitHub Actions Workflows Generator
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Generates the canonical CI workflow for a repository.
 * @param {'node' | 'python' | 'go' | 'rust' | 'unknown'} manifestType 
 * @param {boolean} isMonorepo
 * @param {{packageManager?: string}} [options] package.json `packageManager`. When it pins pnpm,
 *   pnpm/action-setup reads the version from there, and naming it twice fails the job.
 * @returns {string}
 */
export function getCIWorkflow(manifestType = 'node', isMonorepo = false, options = {}) {
  const pnpmPinned = /^pnpm@\d/.test(options.packageManager || '');
  const pnpmSetup = pnpmPinned
    ? '      - uses: pnpm/action-setup@b906affcce14559ad1aafd4ab0e942779e9f58b1 # v4.3.0 (version from package.json)'
    : '      - uses: pnpm/action-setup@b906affcce14559ad1aafd4ab0e942779e9f58b1 # v4.3.0\n        with:\n          version: 10';
  if (manifestType === 'python') {
    return `name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: actions/setup-python@a26af69be951a213d495a4c3e4e4022e16d87065 # v5.6.0
        with:
          python-version: '3.11'
      - name: Install dependencies
        run: |
          python -m pip install --upgrade pip
          if [ -f requirements.txt ]; then pip install -r requirements.txt; fi
          pip install pytest
      - name: Run tests
        run: pytest
`;
  }

  if (manifestType === 'go') {
    return `name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: actions/setup-go@40f1582b2485089dde7abd97c1529aa768e1baff # v5.6.0
        with:
          go-version: '1.22'
      - name: Test
        run: go test -v ./...
`;
  }

  if (manifestType === 'rust') {
    return `name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: dtolnay/rust-toolchain@39008827e6b4319a349e9a42dfc90579dd25f1ca # stable
      - name: Build & Test
        run: cargo test --verbose
`;
  }

  // Default: Node.js (with pnpm support if monorepo)
  if (isMonorepo) {
    return `name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
${pnpmSetup}
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0
        with:
          node-version: 22
          cache: 'pnpm'
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Run tests
        run: pnpm test
`;
  }

  return `name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0
        with:
          node-version: 22
      - name: Install dependencies
        run: npm ci || npm install
      - name: Run tests
        run: npm test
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

