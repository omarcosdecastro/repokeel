/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { isValidPolicyHash, isValidSha, prNumber, record } from './approval-policy.js';
import { parseRepoSlug } from './gh-runner.js';

const DECISIONS = ['fast-lane', 'hold'];
const HUMAN_OUTCOMES = ['approved', 'changes-requested'];
const EMPTY_OUTCOMES = { samples: 0, falseApprovals: 0, missedApprovals: 0, fastLaneProposals: 0, humanChangeRequests: 0 };

function canonicalRepository(repo) {
  // Require the slug itself to keep URL aliases and whitespace out of PR identity.
  if (typeof repo !== 'string' || repo !== parseRepoSlug(repo)) return null;
  const slug = repo.toLowerCase();
  return slug.endsWith('/.') || slug.endsWith('.git') ? null : slug;
}

function parseObservation(row) {
  const receipt = row.receipt;
  if (!record(receipt) || receipt.mode !== 'observe' || !DECISIONS.includes(receipt.decision) ||
      receipt.policyValid !== true || !isValidPolicyHash(receipt.policyHash) || !isValidSha(receipt.headSha) ||
      !isValidSha(row.reviewedHeadSha) ||
      (Object.hasOwn(row, 'repokeel') && row.repokeel !== receipt.decision)) return null;
  const { repo, decision, policyHash } = receipt;
  const headSha = receipt.headSha.toLowerCase();
  if (headSha !== row.reviewedHeadSha.toLowerCase()) return null;
  const number = prNumber(receipt.prId);
  const slug = canonicalRepository(repo);
  if (!number || !slug) return null;
  return { slug, key: `${slug}#${number}`, decision, human: row.human, headSha, policyHash };
}

function tally(outcomes, decision, human) {
  const proposal = decision === 'fast-lane';
  const approved = human === 'approved';
  outcomes.samples += 1;
  if (proposal) outcomes.fastLaneProposals += 1;
  if (!approved) outcomes.humanChangeRequests += 1;
  if (proposal && !approved) outcomes.falseApprovals += 1;
  if (!proposal && approved) outcomes.missedApprovals += 1;
}

function agreement({ samples, falseApprovals, missedApprovals }) {
  return samples ? (samples - falseApprovals - missedApprovals) / samples : 0;
}

/**
 * Compare human reviews with observe receipts at the same head and a validated policy.
 * Legacy labels contribute only to diagnostic totals.
 * @param {Array<{receipt: object, human: string, reviewedHeadSha: string} | {repokeel: string, human: string}>} records
 * @param {{ repo?: string, minSamples?: number, minAgreement?: number }} [opts]
 */
export function computeShadowCalibration(records = [], opts = {}) {
  const minSamples = opts?.minSamples === undefined ? 30 : opts.minSamples;
  const minAgreement = opts?.minAgreement === undefined ? 0.9 : opts.minAgreement;
  const scoped = record(opts) && Object.hasOwn(opts, 'repo');
  const selected = scoped ? canonicalRepository(opts.repo) : null;
  const repositories = new Set();
  const observations = new Map();
  const conflicts = new Set();
  const policies = new Set();
  const diagnostic = { ...EMPTY_OUTCOMES };
  let invalidRecords = 0, duplicateRecords = 0, legacySamples = 0, excludedRecords = 0;
  const validLog = Array.isArray(records);

  for (const row of validLog && (!scoped || selected) ? records : []) {
    if (!record(row) || !HUMAN_OUTCOMES.includes(row.human)) {
      invalidRecords += 1;
      continue;
    }
    if (!Object.hasOwn(row, 'receipt') && !Object.hasOwn(row, 'reviewedHeadSha') && DECISIONS.includes(row.repokeel)) {
      legacySamples += 1;
      tally(diagnostic, row.repokeel, row.human);
      continue;
    }
    const observation = parseObservation(row);
    if (!observation) {
      invalidRecords += 1;
      continue;
    }

    // Only a fully validated pair can be attributed to another repository.
    const { slug, key, decision, human, headSha, policyHash } = observation;
    if (scoped && slug !== selected) {
      excludedRecords += 1;
      continue;
    }
    repositories.add(slug);
    policies.add(policyHash);
    const previous = observations.get(key);
    if (previous) {
      duplicateRecords += 1;
      if (previous.decision !== decision || previous.human !== human ||
          previous.headSha !== headSha || previous.policyHash !== policyHash) conflicts.add(key);
    } else {
      observations.set(key, observation);
    }
  }

  const paired = { ...EMPTY_OUTCOMES };
  for (const { key, decision, human } of observations.values()) {
    if (conflicts.has(key)) continue;
    tally(paired, decision, human);
    tally(diagnostic, decision, human);
  }
  const pairedAgreement = agreement(paired);

  let blockerCode = null, blocker = null;
  if (scoped && !selected) {
    [blockerCode, blocker] = ['invalid-repository', 'Expected a repository in owner/name form.'];
  } else if (!record(opts) || !Number.isSafeInteger(minSamples) || minSamples < 1 ||
      !Number.isFinite(minAgreement) || minAgreement < 0 || minAgreement > 1) {
    [blockerCode, blocker] = ['invalid-thresholds', 'Invalid calibration thresholds.'];
  } else if (!validLog || invalidRecords) {
    [blockerCode, blocker] = ['invalid-records', 'Calibration contains invalid records.'];
  } else if (conflicts.size) {
    [blockerCode, blocker] = ['conflicting-observations', 'Calibration contains conflicting observations for the same PR.'];
  } else if (legacySamples) {
    [blockerCode, blocker] = ['unbound-observations', 'Legacy records lack a head-matched observe receipt.'];
  } else if (scoped && !repositories.size) {
    [blockerCode, blocker] = ['no-matching-repository', 'No valid observations match the selected repository.'];
  } else if (policies.size > 1) {
    [blockerCode, blocker] = ['mixed-policies', 'Calibration contains multiple policy hashes.'];
  } else if (paired.falseApprovals) {
    [blockerCode, blocker] = ['false-approvals', `${paired.falseApprovals} paired false approval(s).`];
  } else if (paired.samples < minSamples) {
    [blockerCode, blocker] = ['insufficient-samples', `Need ${minSamples - paired.samples} more distinct paired PR(s).`];
  } else if (!paired.fastLaneProposals) {
    [blockerCode, blocker] = ['no-fast-lane-proposals', 'Need a paired fast-lane proposal.'];
  } else if (!paired.humanChangeRequests) {
    [blockerCode, blocker] = ['no-human-change-requests', 'Need a paired human change request.'];
  } else if (pairedAgreement < minAgreement) {
    [blockerCode, blocker] = ['insufficient-agreement', `Paired agreement ${pairedAgreement} below ${minAgreement}.`];
  }

  const { samples, falseApprovals, missedApprovals } = diagnostic;
  return {
    scope: scoped ? 'repository' : 'all', repositoryCount: repositories.size, excludedRecords,
    samples, invalidRecords, agreement: Number(agreement(diagnostic).toFixed(3)), falseApprovals, missedApprovals,
    legacySamples, duplicateRecords, conflictingPullRequests: conflicts.size,
    policyCount: policies.size, policyHash: policies.size === 1 ? policies.values().next().value : null,
    paired: { ...paired, agreement: Number(pairedAgreement.toFixed(3)) },
    readyToPromote: blockerCode === null, blockerCode, blocker
  };
}
