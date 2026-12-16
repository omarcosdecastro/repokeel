/**
 * @fileoverview RepoKeel Core Repository Auditor
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { STAGE_REQUIREMENTS } from './audit-stages.js';
import {
  auditIdentity,
  auditContent,
  auditSignal,
  auditGovernance,
  auditArchitecture,
  auditLifecycle
} from './audit-layers.js';
import { auditPqc } from './pqc-lifecycle.js';
import { lintReadme } from './readme-quality.js';

export { STAGE_REQUIREMENTS };

/**
 * Audits a repository based on observed evidence and target stage.
 * @param {import('./types.js').ProjectEvidence} evidence 
 * @param {import('./types.js').Stage} [stage='public'] 
 * @param {import('./types.js').PresetName} [preset='library']
 * @returns {import('./types.js').AuditFinding[]}
 */
export function auditRepository(evidence, stage = 'public', preset = 'library') {
  return [
    ...auditIdentity(evidence, preset),
    ...auditContent(evidence, preset),
    ...auditSignal(evidence, preset),
    ...auditGovernance(evidence, stage),
    ...auditArchitecture(evidence, stage, preset),
    ...(evidence.packageUnreadable ? [{
      id: 'ARCH_PACKAGE_UNREADABLE', layer: 'architecture', severity: 'warning',
      title: 'Cannot inspect package.json', evidencePath: 'package.json',
      message: 'RepoKeel could not verify the root package metadata.',
      fixHint: 'Use a regular UTF-8 file containing a JSON object of at most 256 KiB.',
      autoFixable: false
    }] : []),
    ...auditLifecycle(evidence, stage),
    ...auditPqc(evidence, preset),
    ...(evidence.readmeContent
      ? lintReadme(evidence.readmeContent, { rootDir: evidence.rootDir, file: evidence.readmePath || 'README.md' }).findings
      : [])
  ];
}
