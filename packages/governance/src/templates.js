/**
 * @fileoverview RepoKeel Standard Governance File Templates
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { projectCommandGroups } from './project-commands.js';

/**
 * @typedef {Object} ProjectInfo
 * @property {string} name
 * @property {string} [description]
 * @property {string} [author]
 * @property {string} [year]
 * @property {string} [securityEmail]
 * @property {string} [conductEmail]
 * @property {string} [discussionsUrl]
 * @property {string} [repoUrl]
 * @property {string} [ownerHandle]
 */

export function getLicenseTemplate(info) {
  const author = info.author || 'Contributors';
  const year = info.year || new Date().getFullYear().toString();
  return `MIT License

Copyright (c) ${year} ${author}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
}

export function getGitignoreTemplate() {
  return `# Dependencies
node_modules/
.pnpm-store/

# Build artifacts
dist/
build/
*.tsbuildinfo

# RepoKeel preview & staging
.repokeel/preview/
.repokeel/preview-history/
.repokeel/.preview-*/
.repokeel/backup/
.repokeel/apply.lock/
.repokeel/cache/

# Logs
logs/
*.log
npm-debug.log*
yarn-debug.log*
pnpm-debug.log*

# Environment
.env
.env.local
.env.*.local

# OS & Editors
.DS_Store
Thumbs.db
.idea/
.vscode/*
!.vscode/settings.json
!.vscode/extensions.json
`;
}

export function getAgentsTemplate(info) {
  return `# AGENTS.md — Instructions for AI Coding Assistants

Project: ${info.name}
${info.description ? 'Description: ' + info.description : ''}

## Prime Directives
1. **Never Hallucinate Evidence**: Do not invent badges, statistics, adopters, or performance claims.
2. **Preview First**: Write proposed changes to \`.repokeel/preview\` before modifying production files.
3. **Never Push Without Approval**: Keep all commits and remote operations gated by explicit user instruction.
4. **README is a Hub**: Never dump encyclopedic guides into README.md; link to \`docs/\`.

## Subagent Orchestration & Context Invariants
1. **Fresh Context Window**: Start every subagent with a fresh context window seeing only its brief. Never fork the parent conversation.
2. **Fresh Implementer Per Ticket**: Use a fresh implementer subagent for each ticket, each in its own isolated worktree on its own branch. Never reuse an implementer subagent across tickets.
3. **Fresh Implementer for Code Review**: Fix all issues raised by code review in a single fresh implementer subagent.
4. **Sparse Communication**: Communicate primarily through context pointers (file paths, line spans, issue IDs, commit SHAs) rather than duplicating raw text.
5. **Reusable Merger**: Subagents performing purely mechanical branch merges onto integration branches may be reused across merges.

## Agent PR Governance & Base-Ref Isolation
1. **Human Approval Gate**: Pull requests containing commits authored by AI agents must require explicit review and approval from repository write-collaborators before merge.
2. **Base-Ref Config Primacy**: Sensitive agent configuration files (\`AGENTS.md\`, \`CLAUDE.md\`, \`GEMINI.md\`, \`.github/copilot-instructions.md\`, \`.claude/\`, \`.cursor/\`, \`.husky/\`, \`.gitmodules\`) must always resolve from the base branch ref to prevent prompt injection from untrusted forks.

## Attention Economy & Proactive Work Gating
1. **Minimum Noise Invariant**: Take as little human attention as possible and deliver maximum value. Confirm requests once, remain quiet while working, and speak only when action is needed or a result is ready.
2. **Proactive Work Bounded by Mode**: Unrequested or proactive work must start in \`observe\` mode (dry-run recording what would be done) and must never open pull requests or issues without an explicit matching team rule or user authorization.
3. **Structured Blocker Questions**: When blocked or requiring a decision, ask exactly one concrete question with discrete options and stated impact. Never bury decisions in conversational prose.

## One-Shot Task Readiness & Refinement Rubric
1. **Three-Parameter Scoring**: Evaluate tasks across Clarity (1-3), Complexity (1-3), and Verifiability (1-3). The headline confidence equals the weakest sub-parameter.
2. **Clarity Gate**: Never write build specifications when Clarity is 1; request refinement first. Only draft specifications when Clarity is >= 2.
3. **One-Run Complexity Calibration**: Score Complexity by touched seams and blast radius, not description length. If Complexity is 1, propose a narrower scope that fits one run.
4. **Verifiability Gate**: Every acceptance criterion must be covered by a runnable test or verification check before implementation starts.

## Autonomous Loop Safety, Circuit Breakers & Code/Data Split
1. **Monotonic Hop Budget**: Track event cascades monotonically. The maximum allowed cascade depth is 8 hops (\`MAX_AUTOLOOP_HOPS = 8\`). When exceeded, trip the circuit breaker, halt automated dispatch, and emit a human attention blocker card. Never reset or forge hop depth.
2. **Code / Data Split Invariant**: Untrusted external inputs (issue titles, PR bodies, webhook payloads, commit messages) must remain in isolated data fields and never be interpolated directly into raw prompt templates or system instructions. Events containing privileged control fields (\`cwd\`, \`agent\`, \`access\`, \`exec\`) must be rejected outright.
3. **Zero-Cost Suspension Protocol**: When an agent requires human decision or is waiting on asynchronous external events, the process must exit immediately and emit an \`agent-autoloop\` receipt block (\`ask\`, \`notice\`, \`resolve\`, \`later\`, \`events\`). Never keep long-running processes alive or poll in busy sleep loops.
4. **Canonical Markup Precedence & Sanitizer Invariant**: Maintain a single canonical README matching GitHub's precedence hierarchy (\`README.md\` over \`.rst\`, \`.adoc\`, etc.). All repository markup must remain free of raw HTML \`<script>\` tags, \`<style>\` blocks, and unsafe protocol URIs (\`javascript:\`, \`data:\`).

## Verification Stop Gate & Pre-Push Comprehension Invariant
1. **Post-Edit Verification Enforcement**: If an agent edits code files during a turn, it must execute a verification command (e.g. test or audit) before concluding the turn. The stop hook blocks termination once to enforce testing; the second consecutive stop is allowed to prevent deadlock.
2. **Pre-Push Comprehension Gate**: When the verification gate is enabled, all push attempts (including \`--no-verify\`) are blocked unless the HEAD commit has a recorded human comprehension approval in \`.git/comprehension-gate-passed\`.
3. **Interactive TTY Anti-Forgery Guard**: Human comprehension quiz passes must be recorded from an interactive terminal (\`repokeel gate pass\` requiring \`isTTY\`). Agents running in headless or subshell environments cannot self-approve pushes.

## Codemap Freshness & Vocabulary Drift Invariant
1. **Grounded Source Evidence**: When \`docs/codemap/\` exists, every module node, call edge, and flow step must cite verifiable source paths and literal symbols. Unverified relationships must carry \`"unknown": true\`.
2. **Atomic Synchronization**: The three codemap artifacts (\`codemap.json\`, \`codemap.html\`, and \`codemap.lock\`) must always be validated and written together atomically. Never edit the HTML or lock by hand.
3. **Words vs Names Audit**: Discrepancies between documentation vocabulary and code identifiers must be tracked as ranked mismatches and resolved before public release.

## PR Merge Risk & Two-Way Door Invariant
1. **Weighted Merge Risk Scoring**: Every pull request must be evaluated against the 5 weighted dimensions (Impact 2.0x, Verification 2.0x, Rollback Cost 1.5x, Error Detection 1.0x, Alignment 1.0x; total weight 7.5). Pull requests with High Merge Risk (score >= 2.25) require explicit senior review.
2. **One-Way Door Reversibility Gate**: Irreversible changes (database migrations, table drops, breaking contract changes) are classified as One-Way Doors and must never be merged autonomously without verified rollback procedures and explicit human sign-off.
3. **Visual PR Anatomy & Graded Evidence**: Pull request descriptions must feature the smallest visual diagram (ASCII flow, tree, diff, or sequence) and graded evidence (S-tier visual UI capture or A-tier automated test log).

## Dependency Pinning & Bot PR Gating Invariant
1. **Deterministic Pinning**: Production dependencies must specify strict or deterministic semver ranges. Never permit unpinned (\`*\`, \`latest\`) or untrusted arbitrary URL dependencies in production manifests.
2. **Monorepo Version Alignment**: Shared external dependencies must not drift across workspace packages; maintain consistent version constraints across all monorepo packages.
3. **Automated Bot PR Gate**: Automated dependency pull requests generated by bots (Dependabot, Renovate) must pass Layer F preflight and merge risk verification before merge. Never merge multi-package updates without verified lockfile integrity.

## Fail-Closed Auto-Approval Invariant
1. **Positive Evidence Only**: Absence of reviewer findings is never approval. A PR enters the fast lane only with tests passed on the exact head SHA, low merge risk, a two-way door, no sensitive zones, no hard-block finding category at any severity, and an independent reviewer (\`repokeel pr approve\`).
2. **Observe Before Approve**: Auto-approval starts in observe mode (label only). Promote to approving reviews only after shadow calibration shows enough samples and zero false approvals (\`repokeel pr calibrate\`).
3. **Commit- and Policy-Bound Receipts**: Every decision records the head SHA and policy hash; any new commit or policy change withdraws it. Enable branch protection "dismiss stale approvals".
4. **Session Units & Human Merge**: PRs from one agent session are evaluated together and never half-approved; cross-repo sessions always need a human. An automated approval never replaces the human approval required for agent-authored PRs, and a person controls the merge.

## Standard Commands
${contributorCommands(info)}
`;
}

function contributorCommands(info) {
  const groups = projectCommandGroups(info);
  const group = groups.find((item) => item.verification) || groups.find((item) => item.quickStart.length);
  if (!group) return 'Ask a maintainer which checks apply to your change. Record what you checked and the result.';
  const commands = group.verification
    ? [...group.quickStart.slice(0, -1), group.verification]
    : group.quickStart;
  const intro = [`Run these commands from the directory containing \`${group.source}\`.`, group.note].filter(Boolean).join(' ');
  return `${intro}\n\n\`\`\`sh\n${commands.join('\n')}\n\`\`\``;
}

function emailAddress(value) {
  return typeof value === 'string' && value.length <= 254 && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value.trim()) ? value.trim() : undefined;
}

function discussionsUrl(info) {
  const url = info.discussionsUrl;
  if (typeof url !== 'string' || url.length > 250) return undefined;
  return /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/discussions$/.test(url) && !url.includes('..') ? url : undefined;
}

export function getContributingTemplate(info) {
  return `# Contributing to ${info.name}

1. Start with the [README](README.md) and the [code of conduct](CODE_OF_CONDUCT.md).
2. Make a focused change. Add a test or an example when it helps someone verify the result.
3. In your pull request, explain what changed, why, and how you checked it.

## Local checks

${contributorCommands(info)}
`;
}

export function getSecurityTemplate(info) {
  const email = emailAddress(info.securityEmail);
  const securityPage = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(info.repoUrl || '') && !info.repoUrl.includes('..')
    ? `[Security tab](${info.repoUrl}/security)` : 'Security tab';
  const route = email ? `Email ${email} privately.` :
    `If the repository's ${securityPage} offers **Report a vulnerability**, use that form. Otherwise, ask a maintainer for a private contact without sharing the details.`;
  return `# Reporting a vulnerability

${route}

This policy does not authorize testing on live systems. Use only the sanitized evidence you already have.

Use the private route to share the affected version or revision, any preconditions, and the expected and observed behavior. Describe the potential impact and what you could not verify.

Do not post vulnerability details, raw scan reports, diagnostic bundles, patches that reveal a vulnerability, credentials, or private data in public issues or pull requests. Review and redact sensitive material before sharing it privately too.
`;
}

export function getCodeOfConductTemplate(info) {
  const email = emailAddress(info.conductEmail);
  const route = email ? `Contact ${email} privately.` : 'Ask a maintainer for a private way to report the incident.';
  return `# Code of conduct

Treat participants with respect. Discuss the work and give specific feedback. Harassment, threats, personal attacks, and sharing private information are unacceptable.

## Reporting an incident

${route} Share only the information needed to explain what happened.
`;
}

export function getIssueConfigTemplate(info = {}) {
  const url = discussionsUrl(info);
  return 'blank_issues_enabled: false\n' + (url ? `contact_links:
  - name: GitHub Discussions
    url: ${url}
    about: Ask questions and discuss ideas here.
` : '');
}

export function getBugReportTemplate() {
  return `name: Bug Report
description: File a bug report to help us improve
labels: ["bug"]
body:
  - type: markdown
    attributes:
      value: >-
        Use this form for ordinary bugs. For security findings, follow this repository's
        security policy and use its private reporting route. If no private route is listed,
        ask a maintainer for a private contact without sharing the details.
        Do not post vulnerability details, raw scan reports, diagnostic bundles, credentials,
        or private data here. Provide minimal reproducible steps with sensitive data removed.
  - type: textarea
    id: description
    attributes:
      label: Description
      description: A clear and concise description of what happened.
    validations:
      required: true
  - type: textarea
    id: reproduction
    attributes:
      label: Steps to Reproduce
      description: Minimal commands or code to reproduce, with credentials and private data removed.
    validations:
      required: true
  - type: textarea
    id: environment
    attributes:
      label: Environment Info
      description: Include the project version and relevant operating system or tool versions.
    validations:
      required: true
`;
}

export function getFeatureRequestTemplate() {
  return `name: Feature Request
description: Propose a new feature or enhancement
labels: ["enhancement"]
body:
  - type: textarea
    id: problem
    attributes:
      label: Problem Statement
      description: What problem are you trying to solve?
    validations:
      required: true
  - type: textarea
    id: proposal
    attributes:
      label: Proposed Solution
      description: Describe the solution you would like to see.
    validations:
      required: true
`;
}

export function getPullRequestTemplate() {
  return `## Summary
<!-- Describe what changed and why. Name the behavior or outcome a reviewer can check. -->

## Related issue
<!-- Use \`Fixes #123\` if this PR closes an issue. Otherwise link relevant context or leave this blank. -->

## Diagram and evidence
<!-- Include the smallest flow, tree or diff that explains the change. If it is unavailable, say why. -->
<!-- Explain the diagram in words. Add alt text and describe the observed difference for before-and-after screenshots. -->
<!-- Record the test command and its observed result. Say which checks were skipped or not run, and why. -->
<!-- Use S-Tier for supplied visual evidence or A-Tier for reported test execution. Leave the grade open if evidence is missing. -->
<!-- State what remains unverified or where verification stopped. -->

## Merge danger
<!-- Say whether you can undo the change and how. If you cannot tell, say what would establish that. -->
<!-- Include the merge-risk estimate or say what information is missing. -->
`;
}

export function getCodeownersTemplate(info) {
  const handle = String(info.ownerHandle || '').replace(/^@/, '');
  const owner = /^[A-Za-z0-9-]+(?:\/[A-Za-z0-9_-]+)?$/.test(handle) ? `* @${handle}\n` : '';
  return '# Code owners\n# Add a rule for a person or team with write access, after confirming ownership.\n' + owner;
}

export function getSupportTemplate(info) {
  const url = discussionsUrl(info);
  return `# Support for ${info.name}

Start with the [README](README.md).${info.hasDocs ? ' See the [project documentation](docs/) for more detail.' : ''}
${url ? `\nAsk questions in [GitHub Discussions](${url}).\n` : ''}
When asking for help, include the project version, what you tried, and what happened. Use the [security policy](SECURITY.md) for a suspected vulnerability.
`;
}

export function getChangelogTemplate(info) {
  return `# Changelog for ${info.name}

## Unreleased

<!-- Record changes that users need to know about. -->
`;
}

export function getGovernanceTemplate(info) {
  return `# Project governance

Record how ${info.name} makes decisions. Include who can review changes, approve a release, or resolve a disagreement.
`;
}

export function getMaintainersTemplate(info) {
  return `# Maintainers of ${info.name}

List maintainers who agree to be named, the areas they maintain, and their preferred public contact.
`;
}

export function getFundingTemplate() {
  return `# Funding links
# github: [maintainer]
`;
}

export function getAdoptersTemplate(info) {
  return `# Adopters of ${info.name}

List a project here only after its owner confirms the use and agrees to be named.
`;
}

export function getContributorLadderTemplate(info) {
  return `# Contributor Ladder

Document the responsibilities and selection process for roles the project uses. For a first contribution, follow the [contribution guide](${info.contributingPath || 'CONTRIBUTING.md'}).
`;
}

export function getDesignProposalsTemplate(info) {
  return `# Design Proposals (RFC Process)

For a proposed change to ${info.name}, describe the problem, possible solutions, trade-offs, and how to check the result. Ask a maintainer where to share the proposal.
`;
}
