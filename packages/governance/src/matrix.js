/**
 * @fileoverview RepoKeel Governance File Matrix by Maturity Stage
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Maturity stages and their required governance files.
 */
export const STAGE_FILE_MATRIX = {
  seed: [
    'LICENSE',
    '.gitignore',
    'AGENTS.md'
  ],
  public: [
    'LICENSE',
    '.gitignore',
    'AGENTS.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CODE_OF_CONDUCT.md',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.github/ISSUE_TEMPLATE/config.yml',
    '.github/pull_request_template.md',
    'CODEOWNERS',
    '.github/copilot-instructions.md'
  ],
  community: [
    'LICENSE',
    '.gitignore',
    'AGENTS.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CODE_OF_CONDUCT.md',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.github/ISSUE_TEMPLATE/config.yml',
    '.github/pull_request_template.md',
    'CODEOWNERS',
    '.github/copilot-instructions.md',
    'SUPPORT.md',
    'CHANGELOG.md',
    'GOVERNANCE.md',
    'MAINTAINERS.md',
    '.github/FUNDING.yml'
  ],
  governed: [
    'LICENSE',
    '.gitignore',
    'AGENTS.md',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CODE_OF_CONDUCT.md',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.github/ISSUE_TEMPLATE/config.yml',
    '.github/pull_request_template.md',
    'CODEOWNERS',
    '.github/copilot-instructions.md',
    'SUPPORT.md',
    'CHANGELOG.md',
    'GOVERNANCE.md',
    'MAINTAINERS.md',
    '.github/FUNDING.yml',
    'ADOPTERS.md',
    'CONTRIBUTOR_LADDER.md',
    'DESIGN-PROPOSALS.md'
  ]
};

/**
 * Returns the list of files required for a given stage.
 * @param {'seed' | 'public' | 'community' | 'governed'} stage 
 * @returns {string[]}
 */
export function getRequiredFilesForStage(stage) {
  return STAGE_FILE_MATRIX[stage] || STAGE_FILE_MATRIX.public;
}

/**
 * Computes missing files given existing files and a target stage.
 * @param {string[]} existingFiles 
 * @param {'seed' | 'public' | 'community' | 'governed'} targetStage 
 * @returns {string[]}
 */
export function computeMissingGovernanceFiles(existingFiles, targetStage) {
  const required = getRequiredFilesForStage(targetStage);
  const existingSet = new Set(existingFiles);

  return required.filter(file => {
    // Normalization for templates/codeowners
    if (file === 'CODEOWNERS' && existingSet.has('.github/CODEOWNERS')) return false;
    return !existingSet.has(file);
  });
}
