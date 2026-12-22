/**
 * @fileoverview RepoKeel Core Type Definitions
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * The 6 canonical layers of repository architecture.
 * @typedef {'identity' | 'content' | 'signal' | 'governance' | 'architecture' | 'lifecycle'} LayerId
 */

/**
 * Maturity stages of a repository.
 * @typedef {'seed' | 'public' | 'community' | 'governed'} Stage
 */

/**
 * Presets available in RepoKeel.
 * @typedef {'seed' | 'library' | 'app' | 'monorepo' | 'profile' | 'docs' | 'agent-toolkit' | 'systems'} PresetName
 */

/**
 * Severity level of an audit finding.
 * @typedef {'error' | 'warning' | 'info'} Severity
 */

/**
 * @typedef {Object} AuditFinding
 * @property {string} id Unique finding identifier
 * @property {LayerId} layer The layer affected
 * @property {Severity} severity Finding severity
 * @property {string} title Short readable title
 * @property {string} message Detailed description of the problem
 * @property {string} [evidencePath] Path to file or directory presenting the evidence
 * @property {string} [fixHint] Actionable recommendation to resolve the finding
 * @property {boolean} autoFixable Whether RepoKeel can automatically fix this
 */

/**
 * @typedef {Object} LayerScore
 * @property {LayerId} layer
 * @property {string} name
 * @property {number} score 0 to 100
 * @property {AuditFinding[]} findings
 */

/**
 * @typedef {Object} Scorecard
 * @property {number} totalScore 0 to 100
 * @property {Stage} stage
 * @property {Record<LayerId, LayerScore>} layers
 * @property {AuditFinding[]} findings
 * @property {string} timestamp
 */

/**
 * @typedef {Object} BadgeEvidence
 * @property {string} alt
 * @property {string} url
 * @property {string} raw
 * @property {'build' | 'coverage' | 'version' | 'license' | 'downloads' | 'social' | 'profile' | 'other'} type
 */

/**
 * @typedef {Object} ProjectEvidence
 * @property {ReturnType<typeof import('./pqc-inventory.js').inspectPqc>} [pqc] Static, bounded local inventory
 * @property {string} rootDir
 * @property {string} name
 * @property {string} description
 * @property {'node' | 'python' | 'go' | 'rust' | 'polyglot' | 'unknown'} manifestType
 * @property {string} [manifestPath]
 * @property {boolean} [packageUnreadable]
 * @property {string} [version]
 * @property {{ type?: string, path: string, content?: string }} [license]
 * @property {string} [contributingPath]
 * @property {Record<string, string>} [scripts]
 * @property {string[]} [toolingDependencies] Known tool package names declared in the root manifest
 * @property {string} [packageManager]
 * @property {string[]} [makeTargets]
 * @property {string} [nodeVersionFile]
 * @property {string} [pythonVersionFile]
 * @property {number} [pnpmMajor]
 * @property {string} [pytestSource]
 * @property {boolean} [installPythonProject]
 * @property {boolean} hasGit
 * @property {string} [gitRemote]
 * @property {string} [author] Manifest author or license copyright holder
 * @property {string} [manifestAuthor]
 * @property {boolean} hasWorkflows
 * @property {string[]} workflowFiles
 * @property {boolean} hasTests
 * @property {string[]} testPaths
 * @property {boolean} hasDocs
 * @property {string[]} docFiles
 * @property {boolean} hasReadme
 * @property {string} [readmePath]
 * @property {string} [readmeContent]
 * @property {number} readmeWordCount
 * @property {number} readmeH1Count
 * @property {BadgeEvidence[]} badges
 * @property {string[]} brokenRelativeLinks
 * @property {Array<{ raw: string, filePath: string, startLine?: number, endLine?: number, valid: boolean, error?: string }>} [groundedClaims]
 * @property {Array<{ line: number, rule: string, message: string }>} [mermaidLintFindings]
 * @property {Record<string, boolean>} governanceFiles
 * @property {boolean} isMonorepo
 * @property {string[]} workspacePackages
 * @property {{ rootFiles: string[], isRootPolluted: boolean }} structure
 */

/**
 * @typedef {Object} PlannedFile
 * @property {string} relativePath
 * @property {string} content
 * @property {'create' | 'update' | 'noop'} action
 * @property {string} reason
 * @property {string} [expectedSha256] Reviewed byte digest required before an update
 */

/**
 * @typedef {Object} PlanResult
 * @property {Stage} stage
 * @property {PresetName} preset
 * @property {PlannedFile[]} files
 * @property {string[]} warnings
 */
