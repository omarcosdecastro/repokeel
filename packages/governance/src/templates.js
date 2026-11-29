/**
 * @fileoverview RepoKeel Standard Governance File Templates
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * @typedef {Object} ProjectInfo
 * @property {string} name
 * @property {string} [description]
 * @property {string} [author]
 * @property {string} [year]
 * @property {string} [securityEmail]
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
Description: ${info.description || 'Open source project managed with RepoKeel'}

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
- Run verification tests: \`npm test\`
- Audit repository health: \`repokeel audit\`
- Plan repository updates: \`repokeel plan\`
- Preview changes: \`repokeel apply --preview\`
`;
}

export function getContributingTemplate(info) {
  return `# Contributing to ${info.name}

Thank you for investing your time in contributing to ${info.name}!

## Code of Conduct
By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

## Development Process
1. Fork the repository and create your branch from \`main\`.
2. Install dependencies: \`pnpm install\` or \`npm install\`.
3. Add tests for any new features or bug fixes.
4. Ensure the test suite passes: \`npm test\`.
5. Run \`repokeel audit\` to ensure governance and documentation standards are met.
6. Submit a pull request with a descriptive title following Conventional Commits.

## Commit Conventions
We adhere to Conventional Commits:
- \`feat:\` New feature
- \`fix:\` Bug fix
- \`docs:\` Documentation changes
- \`test:\` Adding or refactoring tests
- \`chore:\` Tooling, dependencies, or maintenance
`;
}

export function getSecurityTemplate(info) {
  const email = info.securityEmail || 'security@example.com';
  return `# Security Policy

## Supported Versions
We actively maintain and release security patches for the latest major version.

| Version | Supported          |
| ------- | ------------------ |
| latest  | :white_check_mark: |
| < latest| :x:                |

## Reporting a Vulnerability
If you discover a potential security vulnerability in ${info.name}, please do **NOT** open a public issue.

Instead, please send an email to **${email}** with:
- Description of the vulnerability
- Steps to reproduce or proof-of-concept
- Potential impact

We will acknowledge receipt within 48 hours and coordinate a private patch and disclosure timeline.
`;
}

export function getCodeOfConductTemplate(info) {
  const email = info.securityEmail || 'conduct@example.com';
  return `# Contributor Covenant Code of Conduct

## Our Pledge
We as members, contributors, and leaders pledge to make participation in our
community a harassment-free experience for everyone, regardless of age, body
size, visible or invisible disability, ethnicity, sex characteristics, gender
identity and expression, level of experience, education, socio-economic status,
nationality, personal appearance, race, caste, color, religion, or sexual identity
and orientation.

## Enforcement
Instances of abusive, harassing, or otherwise unacceptable behavior may be
reported to the project leadership at **${email}**.
`;
}

export function getIssueConfigTemplate() {
  return `blank_issues_enabled: false
contact_links:
  - name: GitHub Discussions
    url: https://github.com
    about: Please ask questions and discuss ideas here
`;
}

export function getBugReportTemplate() {
  return `name: Bug Report
description: File a bug report to help us improve
labels: ["bug"]
body:
  - type: markdown
    attributes:
      value: Thank you for reporting a bug. Please provide reproducible steps.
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
      description: Exact commands or code snippet to reproduce.
    validations:
      required: true
  - type: textarea
    id: environment
    attributes:
      label: Environment Info
      description: OS version, Node version, package manager version.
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
  return `## Description
Provide a brief summary of the changes proposed in this pull request.

## Related Issue / Decision Map
Fixes #

## Visual & Grounded Evidence
<!-- For visual, frontend, or structural changes, include screenshots, ASCII diagrams, or before/after diffs -->
| Before | After |
| --- | --- |
| <!-- screenshot or description --> | <!-- screenshot or description --> |

## Verification Checklist
- [ ] Tests added / updated and passing (\`npm test\`)
- [ ] RepoKeel audit passes (\`repokeel audit\`)
- [ ] Documentation updated to reflect changes
- [ ] Cleaned any temporary debug logs
- [ ] Follows project commit conventions
`;
}

export function getCodeownersTemplate(info) {
  const handle = info.ownerHandle ? `@${info.ownerHandle.replace(/^@/, '')}` : '@maintainer';
  return `# CODEOWNERS
# See: https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners

* ${handle}
`;
}

export function getSupportTemplate(info) {
  return `# Support for ${info.name}

## Getting Help
1. **Documentation**: First check the [docs/](docs/) directory.
2. **Discussions**: Ask questions in GitHub Discussions.
3. **Issue Tracker**: Search existing issues before opening a new one.

## Commercial / Priority Support
If your organization requires dedicated support or consulting, contact the maintainers.
`;
}

export function getChangelogTemplate(info) {
  return `# Changelog

All notable changes to ${info.name} will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
### Added
- Initial project scaffolding with RepoKeel.
`;
}

export function getGovernanceTemplate(info) {
  return `# Project Governance

## Overview
${info.name} is an open-source project committed to transparency, meritocracy, and open collaboration.

## Roles
- **Users**: Community members who use the software and report feedback.
- **Contributors**: Members who submit code, documentation, or design improvements.
- **Maintainers**: Core members with write and release permissions who shepherd architectural decisions.

## Decision Making
Decisions are consensus-seeking. Technical disagreements are resolved through design proposals (RFCs) in \`DESIGN-PROPOSALS.md\`.
`;
}

export function getMaintainersTemplate(info) {
  const author = info.author || 'Project Lead';
  const handle = info.ownerHandle || '@maintainer';
  return `# Project Maintainers

The following individuals are active maintainers responsible for reviewing code and publishing releases:

| Name | Role | GitHub |
| :--- | :--- | :--- |
| ${author} | Lead Architect | ${handle} |
`;
}

export function getFundingTemplate() {
  return `# Funding links
# github: [maintainer]
`;
}

export function getAdoptersTemplate(info) {
  return `# Adopters of ${info.name}

This document tracks organizations and projects utilizing ${info.name} in development or production.

| Organization / Project | Use Case | Contact |
| :--- | :--- | :--- |
| Example Org | Repository Governance | @maintainer |
`;
}

export function getContributorLadderTemplate(info) {
  return `# Contributor Ladder

## 1. Contributor
Anyone who submits issues, reviews PRs, or contributes code.

## 2. Reviewer
Active contributors invited to review pull requests and triage incoming issues.

## 3. Maintainer
Core leadership with merge rights, release responsibility, and governance voting power.
`;
}

export function getDesignProposalsTemplate(info) {
  return `# Design Proposals (RFC Process)

Significant architectural changes to ${info.name} should begin with a Design Proposal.

## Process
1. Copy the proposal template.
2. Formulate the motivation, trade-offs, and alternatives considered.
3. Submit a PR against \`docs/proposals/\`.
4. Gather feedback from maintainers and the community.
`;
}
