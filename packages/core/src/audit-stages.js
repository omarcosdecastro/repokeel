/**
 * @fileoverview RepoKeel Stage Governance Hierarchy Requirements
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

export const STAGE_REQUIREMENTS = {
  seed: ['LICENSE', '.gitignore', 'AGENTS.md'],
  public: [
    'LICENSE',
    '.gitignore',
    'AGENTS.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CODE_OF_CONDUCT.md',
    '.github/ISSUE_TEMPLATE',
    '.github/pull_request_template.md',
    'CODEOWNERS'
  ],
  community: [
    'LICENSE',
    '.gitignore',
    'AGENTS.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CODE_OF_CONDUCT.md',
    '.github/ISSUE_TEMPLATE',
    '.github/pull_request_template.md',
    'CODEOWNERS',
    'SUPPORT.md',
    'CHANGELOG.md',
    'GOVERNANCE.md',
    'MAINTAINERS.md'
  ],
  governed: [
    'LICENSE',
    '.gitignore',
    'AGENTS.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CODE_OF_CONDUCT.md',
    '.github/ISSUE_TEMPLATE',
    '.github/pull_request_template.md',
    'CODEOWNERS',
    'SUPPORT.md',
    'CHANGELOG.md',
    'GOVERNANCE.md',
    'MAINTAINERS.md',
    'ADOPTERS.md',
    'CONTRIBUTOR_LADDER.md',
    'DESIGN-PROPOSALS.md'
  ]
};
