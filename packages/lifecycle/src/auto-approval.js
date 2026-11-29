/**
 * @fileoverview Fail-Closed PR Auto-Approval Policy Engine
 * Adapted (with skeptical hardening) from the Qodo auto-approval workflow
 * pattern described by @omarsar0 (DAIR.AI x Qodo sponsored article, 2026-11-18).
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Upstream rule: "approve when the AI reviewer reports no medium+ findings".
 * RepoKeel hardening: absence of findings is NOT evidence of safety. A PR enters the
 * fast lane only with positive evidence (tests on the exact head SHA, low merge
 * risk, two-way door, no sensitive touches), an independent reviewer, scope
 * guards, a hash-bound receipt and session-level (multi-PR) evaluation.
 */

import crypto from 'node:crypto';
import { evaluateMergeRiskFromDiff } from './merge-risk.js';
import { calculateDependencyMergeRisk, checkSemverPinSafety } from './dependencies.js';

export const SEVERITY_RANK = Object.freeze({ info: 0, low: 1, medium: 2, high: 3, critical: 4 });

/** Categories that block auto-approval at ANY severity (Example 2: debug endpoint). */
export const HARD_BLOCK_CATEGORIES = Object.freeze([
  'security', 'secrets', 'auth', 'authorization', 'injection', 'path-traversal',
  'command-execution', 'data-loss', 'privacy', 'permissions', 'payments', 'migration'
]);

export const APPROVAL_MODES = Object.freeze(['observe', 'approve']);

export const DEFAULT_APPROVAL_POLICY = Object.freeze({
  name: 'repokeel-low-risk-fast-lane',
  mode: 'observe', // observe = label only; approve = submit approving review
  maxFindingSeverity: 'low', // any finding above this holds the PR
  hardBlockCategories: HARD_BLOCK_CATEGORIES,
  scope: { allowRepos: [], denyRepos: [], allowAuthors: [], denyAuthors: [] },
  maxMergeRiskScore: 1.49, // strictly LOW band of merge-risk.js
  maxChangedFiles: 10,
  maxChangedLines: 300,
  requireTestsOnHeadSha: true,
  requireIndependentReviewer: true,
  allowDependencyMajorBumps: false
});

const ZERO_OR_EMPTY = /^0*$/;

function rankOf(severity) {
  const key = String(severity || '').trim().toLowerCase();
  // Unknown severity fails closed as high.
  return Object.prototype.hasOwnProperty.call(SEVERITY_RANK, key) ? SEVERITY_RANK[key] : SEVERITY_RANK.high;
}

function isValidSha(sha) {
  return typeof sha === 'string' && /^[a-f0-9]{7,64}$/i.test(sha) && !ZERO_OR_EMPTY.test(sha);
}

function matchesAny(value, patterns = []) {
  const v = String(value || '').toLowerCase();
  return patterns.some(p => {
    const pat = String(p || '').toLowerCase();
    if (!pat) return false;
    if (pat.endsWith('*')) return v.startsWith(pat.slice(0, -1));
    return v === pat;
  });
}

/**
 * Deterministic hash of the policy, so every receipt names the exact rules it met.
 * @param {object} policy
 * @returns {string}
 */
export function hashPolicy(policy) {
  const canon = v => Array.isArray(v) ? v.map(canon)
    : (v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v);
  return crypto.createHash('sha256').update(JSON.stringify(canon(policy))).digest('hex').slice(0, 16);
}

/**
 * Merges a partial policy over the defaults and validates it.
 * @param {object} [partial]
 * @returns {{ policy: object, errors: string[] }}
 */
export function resolveApprovalPolicy(partial = {}) {
  const errors = [];
  const src = partial && typeof partial === 'object' ? partial : {};
  const policy = {
    ...DEFAULT_APPROVAL_POLICY,
    ...src,
    scope: { ...DEFAULT_APPROVAL_POLICY.scope, ...(src.scope || {}) },
    hardBlockCategories: Array.from(new Set([
      ...HARD_BLOCK_CATEGORIES,
      ...(Array.isArray(src.hardBlockCategories) ? src.hardBlockCategories : [])
    ]))
  };
  if (!APPROVAL_MODES.includes(policy.mode)) errors.push(`Invalid mode '${policy.mode}'.`);
  if (!Object.prototype.hasOwnProperty.call(SEVERITY_RANK, policy.maxFindingSeverity)) {
    errors.push(`Invalid maxFindingSeverity '${policy.maxFindingSeverity}'.`);
  }
  if (typeof policy.maxMergeRiskScore !== 'number' || policy.maxMergeRiskScore >= 2.25) {
    errors.push('maxMergeRiskScore must be a number below the High Risk band (2.25).');
  }
  return { policy, errors };
}

/**
 * Evaluates one PR against the fail-closed auto-approval policy.
 *
 * @param {object} input
 * @param {{ repo: string, author: string, reviewer: string, headSha: string,
 *   changedFiles: string[], additions?: number, deletions?: number,
 *   isAgentAuthored?: boolean, isOneWayDoor?: boolean }} input.pr
 * @param {Array<{ severity: string, category?: string, title?: string }>|null} input.findings
 *   Reviewer output. null/undefined means the reviewer did not run (fails closed).
 * @param {{ testsPassed?: boolean, testedSha?: string }} [input.evidence]
 * @param {Array<{ name: string, from?: string, to?: string, type?: 'prod'|'dev' }>} [input.dependencyChanges]
 * @param {object} [input.policy]
 * @returns {object} decision with guards, reasons and a hash-bound receipt
 */
export function evaluateAutoApproval(input = {}) {
  const { policy, errors: policyErrors } = resolveApprovalPolicy(input.policy);
  const pr = input.pr && typeof input.pr === 'object' ? input.pr : {};
  const changedFiles = Array.isArray(pr.changedFiles) ? pr.changedFiles.map(String) : [];
  const guards = [];
  const guard = (id, passed, detail) => guards.push({ id, passed: Boolean(passed), detail });

  guard('policy-valid', policyErrors.length === 0, policyErrors.join(' ') || 'Policy is valid.');
  guard('head-sha', isValidSha(pr.headSha), isValidSha(pr.headSha) ? `Bound to ${pr.headSha}.` : 'Missing or invalid head SHA.');

  // Scope guards
  const repoDenied = matchesAny(pr.repo, policy.scope.denyRepos);
  const repoAllowed = policy.scope.allowRepos.length === 0 || matchesAny(pr.repo, policy.scope.allowRepos);
  guard('scope-repo', Boolean(pr.repo) && repoAllowed && !repoDenied,
    repoDenied ? `Repo '${pr.repo}' is excluded.` : (repoAllowed ? 'Repo in scope.' : `Repo '${pr.repo}' not in allow list.`));
  const authorDenied = matchesAny(pr.author, policy.scope.denyAuthors);
  const authorAllowed = policy.scope.allowAuthors.length === 0 || matchesAny(pr.author, policy.scope.allowAuthors);
  guard('scope-author', Boolean(pr.author) && authorAllowed && !authorDenied,
    authorDenied ? `Author '${pr.author}' is excluded.` : (authorAllowed ? 'Author in scope.' : `Author '${pr.author}' not in allow list.`));

  // Independent reviewer (no self-approval)
  const independent = Boolean(pr.reviewer) && String(pr.reviewer).toLowerCase() !== String(pr.author || '').toLowerCase();
  guard('independent-reviewer', !policy.requireIndependentReviewer || independent,
    independent ? `Reviewer '${pr.reviewer}' differs from author.` : 'Reviewer missing or identical to author (self-approval).');

  // Findings: reviewer must have run; severity and category thresholds
  const findings = Array.isArray(input.findings) ? input.findings.filter(f => f && typeof f === 'object') : null;
  guard('reviewer-ran', findings !== null, findings !== null ? `${findings.length} finding(s) reported.` : 'No reviewer output; absence of review is not approval.');
  const maxRank = rankOf(policy.maxFindingSeverity);
  const blockingBySeverity = (findings || []).filter(f => rankOf(f.severity) > maxRank);
  const hardCats = policy.hardBlockCategories.map(c => String(c).toLowerCase());
  const blockingByCategory = (findings || []).filter(f => hardCats.includes(String(f.category || '').toLowerCase()));
  guard('finding-severity', blockingBySeverity.length === 0,
    blockingBySeverity.length ? `${blockingBySeverity.length} finding(s) above '${policy.maxFindingSeverity}'.` : 'No finding above threshold.');
  guard('finding-category', blockingByCategory.length === 0,
    blockingByCategory.length ? `Hard-block categories: ${[...new Set(blockingByCategory.map(f => f.category))].join(', ')}.` : 'No hard-block category.');

  // Positive evidence: tests passed on the exact head SHA
  const ev = input.evidence || {};
  const testsOnHead = ev.testsPassed === true && isValidSha(ev.testedSha) && ev.testedSha === pr.headSha;
  guard('tests-on-head', !policy.requireTestsOnHeadSha || testsOnHead,
    testsOnHead ? 'Tests passed on the head SHA.' : 'No passing test evidence bound to the head SHA (stale or missing).');

  // Merge risk, blast radius, door type, sensitive touches
  const risk = evaluateMergeRiskFromDiff({
    changedFiles, additions: pr.additions, deletions: pr.deletions,
    hasTests: testsOnHead || undefined, isOneWayDoor: pr.isOneWayDoor
  });
  const depChanges = Array.isArray(input.dependencyChanges) ? input.dependencyChanges : [];
  const isPureDependencyUpdate = depChanges.length > 0 &&
    risk.sensitiveTouches.length > 0 && risk.sensitiveTouches.every(t => t.category === 'dependencies');
  const blockingTouches = risk.sensitiveTouches.filter(t => !(isPureDependencyUpdate && t.category === 'dependencies'));
  guard('sensitive-touches', blockingTouches.length === 0,
    blockingTouches.length ? `Sensitive zones: ${[...new Set(blockingTouches.map(t => t.category))].join(', ')}.` : 'No sensitive zone touched.');
  guard('two-way-door', !risk.isOneWayDoor, risk.isOneWayDoor ? 'One-way door (irreversible change).' : 'Two-way door.');

  let effectiveScore = risk.score;
  if (depChanges.length > 0) {
    const depRisk = calculateDependencyMergeRisk(depChanges);
    // A manifest + lockfile pair double-counts as two sensitive touches in the diff model;
    // pure dependency updates are scored by the purpose-built dependency model instead.
    effectiveScore = isPureDependencyUpdate ? depRisk.score : Math.max(effectiveScore, depRisk.score);
    const unsafeTargets = depChanges.filter(c => c.to && checkSemverPinSafety(String(c.to)).status !== 'pinned');
    guard('dependency-major', policy.allowDependencyMajorBumps || !depRisk.hasProdMajorBump,
      depRisk.hasProdMajorBump ? 'Production major version bump.' : 'No production major bump.');
    guard('dependency-pin', unsafeTargets.length === 0,
      unsafeTargets.length ? `Unsafe target ranges: ${unsafeTargets.map(c => c.name).join(', ')}.` : 'Target versions are pinned.');
    guard('dependency-one-way', !depRisk.isOneWayDoor, depRisk.isOneWayDoor ? 'Dependency change is a one-way door.' : 'Dependency change is reversible.');
  }
  guard('merge-risk', effectiveScore <= policy.maxMergeRiskScore, `Merge risk ${effectiveScore} (max ${policy.maxMergeRiskScore}).`);
  const totalLines = (pr.additions || 0) + (pr.deletions || 0);
  guard('blast-radius', changedFiles.length > 0 && changedFiles.length <= policy.maxChangedFiles && totalLines <= policy.maxChangedLines,
    `${changedFiles.length} file(s), ${totalLines} line(s) (max ${policy.maxChangedFiles} / ${policy.maxChangedLines}).`);

  const failed = guards.filter(g => !g.passed);
  const qualifies = failed.length === 0;
  const decision = qualifies ? 'fast-lane' : 'hold';
  const action = qualifies ? (policy.mode === 'approve' ? 'review-approve' : 'label') : 'none';

  return {
    decision,
    action,
    label: qualifies ? 'repokeel:fast-lane' : 'repokeel:needs-human',
    // Never-Rule 7: an automated approval never replaces the human approval for agent PRs.
    humanApprovalStillRequired: Boolean(pr.isAgentAuthored) || !qualifies,
    reasons: failed.map(g => `${g.id}: ${g.detail}`),
    guards,
    mergeRisk: { score: effectiveScore, level: risk.level, blastRadius: risk.blastRadius, isOneWayDoor: risk.isOneWayDoor },
    receipt: {
      policy: policy.name,
      policyHash: hashPolicy(policy),
      mode: policy.mode,
      repo: pr.repo || null,
      headSha: isValidSha(pr.headSha) ? pr.headSha : null,
      reviewer: pr.reviewer || null,
      decision,
      evaluatedAt: input.now || new Date().toISOString()
    }
  };
}

/**
 * Re-validates a stored receipt against the current head. Any new commit withdraws it.
 * @param {object} receipt
 * @param {string} currentHeadSha
 * @param {object} [currentPolicy]
 * @returns {{ valid: boolean, reason: string }}
 */
export function revalidateApproval(receipt, currentHeadSha, currentPolicy) {
  if (!receipt || receipt.decision !== 'fast-lane') return { valid: false, reason: 'Receipt is not a fast-lane approval.' };
  if (!isValidSha(currentHeadSha) || receipt.headSha !== currentHeadSha) {
    return { valid: false, reason: `Head moved (${receipt.headSha} -> ${currentHeadSha}); approval withdrawn.` };
  }
  if (currentPolicy) {
    const { policy } = resolveApprovalPolicy(currentPolicy);
    if (hashPolicy(policy) !== receipt.policyHash) return { valid: false, reason: 'Policy changed since approval; re-evaluate.' };
  }
  return { valid: true, reason: 'Receipt matches the current head and policy.' };
}

/**
 * Evaluates PRs from one coding-agent session as a single unit.
 * A split change must never be half auto-approved.
 * @param {Array<{ id: string, repo: string, result: object }>} sessionPrs
 * @returns {{ decision: 'fast-lane'|'hold', crossRepo: boolean, reasons: string[] }}
 */
export function evaluateSessionBundle(sessionPrs = []) {
  const prs = Array.isArray(sessionPrs) ? sessionPrs.filter(p => p && p.result) : [];
  if (prs.length === 0) return { decision: 'hold', crossRepo: false, reasons: ['Empty session bundle.'] };
  const reasons = [];
  const held = prs.filter(p => p.result.decision !== 'fast-lane');
  for (const p of held) reasons.push(`PR ${p.id} (${p.repo}) is held: ${p.result.reasons.slice(0, 2).join('; ')}`);
  const repos = new Set(prs.map(p => p.repo));
  const crossRepo = repos.size > 1;
  if (crossRepo) reasons.push(`Session spans ${repos.size} repositories; compatibility and deploy order need a human.`);
  return { decision: held.length === 0 && !crossRepo ? 'fast-lane' : 'hold', crossRepo, reasons };
}

/**
 * Shadow-mode calibration: compares RepoKeel decisions with human review outcomes.
 * Promotion from observe to approve requires enough samples and ZERO false approvals.
 * @param {Array<{ repokeel: 'fast-lane'|'hold', human: 'approved'|'changes-requested' }>} records
 * @param {{ minSamples?: number, minAgreement?: number }} [opts]
 */
export function computeShadowCalibration(records = [], opts = {}) {
  const minSamples = opts.minSamples ?? 30;
  const minAgreement = opts.minAgreement ?? 0.9;
  const rows = (Array.isArray(records) ? records : []).filter(r => r && (r.repokeel === 'fast-lane' || r.repokeel === 'hold') &&
    (r.human === 'approved' || r.human === 'changes-requested'));
  let agree = 0, falseApprovals = 0, missedApprovals = 0;
  for (const r of rows) {
    const repokeelApproves = r.repokeel === 'fast-lane';
    const humanApproves = r.human === 'approved';
    if (repokeelApproves === humanApproves) agree += 1;
    else if (repokeelApproves) falseApprovals += 1;
    else missedApprovals += 1;
  }
  const samples = rows.length;
  const agreement = samples ? Number((agree / samples).toFixed(3)) : 0;
  const readyToPromote = samples >= minSamples && falseApprovals === 0 && agreement >= minAgreement;
  return {
    samples, agreement, falseApprovals, missedApprovals, readyToPromote,
    blocker: readyToPromote ? null : (samples < minSamples ? `Need ${minSamples - samples} more sample(s).`
      : (falseApprovals > 0 ? `${falseApprovals} false approval(s); keep observe mode.` : `Agreement ${agreement} below ${minAgreement}.`))
  };
}

/**
 * Renders the explainable decision note (PR comment / triage timeline entry).
 * @param {object} result output of evaluateAutoApproval
 * @returns {string}
 */
export function formatApprovalReceipt(result) {
  const r = result.receipt;
  const lines = [
    `### RepoKeel Auto-Approval Decision: ${result.decision === 'fast-lane' ? '✅ fast-lane' : '⛔ hold'}`,
    '',
    `- **Policy:** \`${r.policy}\` (hash \`${r.policyHash}\`, mode \`${r.mode}\`)`,
    `- **Bound to commit:** \`${r.headSha || 'unknown'}\` — any new commit withdraws this decision`,
    `- **Action:** \`${result.action}\` · **Label:** \`${result.label}\``,
    `- **Merge risk:** ${result.mergeRisk.score} (${result.mergeRisk.blastRadius}, ${result.mergeRisk.isOneWayDoor ? 'one-way' : 'two-way'} door)`,
    `- **Human approval still required:** ${result.humanApprovalStillRequired ? 'yes' : 'no'}`,
    '',
    '| Guard | Result | Detail |',
    '| --- | --- | --- |',
    ...result.guards.map(g => `| ${g.id} | ${g.passed ? 'pass' : 'FAIL'} | ${String(g.detail).replace(/\|/g, '\\|')} |`)
  ];
  return lines.join('\n');
}
