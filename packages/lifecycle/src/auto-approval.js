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

import {
  record, nonblank, listOf, rankOf, isValidSha, matchesAny, resolveApprovalPolicy, hashPolicy, DEFAULT_APPROVAL_POLICY
} from './approval-policy.js';
export {
  SEVERITY_RANK, HARD_BLOCK_CATEGORIES, APPROVAL_MODES, DEFAULT_APPROVAL_POLICY, hashPolicy, resolveApprovalPolicy
} from './approval-policy.js';
import { evaluateMergeRiskFromDiff } from './merge-risk.js';
import { calculateDependencyMergeRisk, checkSemverPinSafety } from './dependencies.js';

// GitHub PR numbers are positive integers. Normalize JSON strings and numbers to one identity.
function prNumber(id) {
  if (typeof id === 'string' && (id.length > 16 || !/^[1-9][0-9]*$/.test(id))) return null;
  const number = typeof id === 'string' ? Number(id) : id;
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

/**
 * Evaluates one PR against the fail-closed auto-approval policy.
 *
 * @param {object} input
 * @param {{ id?: number|string, repo: string, author: string, reviewer: string, headSha: string,
 *   changedFiles: string[], additions: number, deletions: number,
 *   isAgentAuthored?: boolean, isOneWayDoor?: boolean }} input.pr
 * @param {Array<{ severity: string, category: string, title?: string }>|null} input.findings
 *   Reviewer output. null/undefined means the reviewer did not run (fails closed).
 * @param {{ testsPassed?: boolean, testedSha?: string }} [input.evidence]
 * @param {Array<{ name: string, from: string, to: string, type?: 'prod'|'dev' }>} [input.dependencyChanges]
 * @param {object} [input.policy] Rules selected by the trusted library caller.
 * @returns {object} decision with guards, reasons and a hash-bound receipt
 */
export function evaluateAutoApproval(input = {}) {
  if (!record(input)) input = {};
  const resolved = resolveApprovalPolicy(input.policy);
  const policyErrors = resolved.errors;
  const policy = policyErrors.length ? DEFAULT_APPROVAL_POLICY : resolved.policy;
  const pr = record(input.pr) ? input.pr : {};
  const changedFiles = listOf(pr.changedFiles, nonblank) ? pr.changedFiles : [];
  const lineStatsKnown = [pr.additions, pr.deletions].every(n => Number.isSafeInteger(n) && n >= 0) &&
    (pr.lineStatsKnown === undefined || pr.lineStatsKnown === true);
  const scopeKnown = changedFiles.length > 0 && lineStatsKnown;
  const totalLines = lineStatsKnown ? pr.additions + pr.deletions : null;
  const repo = nonblank(pr.repo) ? pr.repo.trim() : '';
  const author = nonblank(pr.author) ? pr.author.trim() : '';
  const reviewer = nonblank(pr.reviewer) ? pr.reviewer.trim() : '';
  const guards = [];
  const guard = (id, passed, detail) => guards.push({ id, passed: Boolean(passed), detail });

  guard('policy-valid', policyErrors.length === 0, policyErrors.join(' ') || 'Policy is valid.');
  guard('head-sha', isValidSha(pr.headSha), isValidSha(pr.headSha) ? `Bound to ${pr.headSha}.` : 'Missing or invalid head SHA.');

  // Scope guards
  const repoDenied = matchesAny(repo, policy.scope.denyRepos);
  const repoAllowed = policy.scope.allowRepos.length === 0 || matchesAny(repo, policy.scope.allowRepos);
  guard('scope-repo', Boolean(repo) && repoAllowed && !repoDenied,
    !repo ? 'Repository identity is missing.' : repoDenied ? `Repo '${repo}' is excluded.` : (repoAllowed ? 'Repo in scope.' : `Repo '${repo}' not in allow list.`));
  const authorDenied = matchesAny(author, policy.scope.denyAuthors);
  const authorAllowed = policy.scope.allowAuthors.length === 0 || matchesAny(author, policy.scope.allowAuthors);
  guard('scope-author', Boolean(author) && authorAllowed && !authorDenied,
    !author ? 'Author identity is missing.' : authorDenied ? `Author '${author}' is excluded.` : (authorAllowed ? 'Author in scope.' : `Author '${author}' not in allow list.`));

  // Independent reviewer (no self-approval)
  const independent = Boolean(reviewer && author) && reviewer.toLowerCase() !== author.toLowerCase();
  guard('independent-reviewer', independent,
    independent ? `Reviewer '${reviewer}' differs from author.` : 'Reviewer missing or identical to author (self-approval).');

  // Findings: reviewer must have run; severity and category thresholds
  const findings = listOf(input.findings, record) ? input.findings : null;
  guard('reviewer-ran', findings !== null, findings !== null ? `${findings.length} finding(s) reported.` : 'Missing or malformed reviewer output.');
  const maxRank = rankOf(policy.maxFindingSeverity);
  const blockingBySeverity = (findings || []).filter(f => rankOf(f.severity) > maxRank);
  const hardCats = policy.hardBlockCategories.map(c => c.trim().toLowerCase());
  const blockingByCategory = (findings || []).filter(f => !nonblank(f.category) || hardCats.includes(f.category.trim().toLowerCase()));
  guard('finding-severity', blockingBySeverity.length === 0,
    blockingBySeverity.length ? `${blockingBySeverity.length} finding(s) above '${policy.maxFindingSeverity}'.` : 'No finding above threshold.');
  guard('finding-category', blockingByCategory.length === 0,
    blockingByCategory.length ? `${blockingByCategory.length} finding(s) with missing or hard-block categories.` : 'No hard-block category.');

  // Positive evidence: tests passed on the exact head SHA
  const ev = input.evidence || {};
  const testsOnHead = ev.testsPassed === true && isValidSha(ev.testedSha) && ev.testedSha === pr.headSha;
  guard('tests-on-head', testsOnHead,
    testsOnHead ? 'Tests passed on the head SHA.' : 'No passing test evidence bound to the head SHA (stale or missing).');

  // Merge risk, blast radius, door type, sensitive touches
  const risk = evaluateMergeRiskFromDiff({
    changedFiles, additions: pr.additions, deletions: pr.deletions,
    hasTests: testsOnHead || undefined, isOneWayDoor: pr.isOneWayDoor, diffStatus: scopeKnown ? undefined : 'unavailable'
  });
  const depsValid = input.dependencyChanges === undefined || listOf(input.dependencyChanges, c =>
    record(c) && nonblank(c.name) && nonblank(c.from) && nonblank(c.to) &&
    (c.type === undefined || c.type === 'dev' || c.type === 'prod'));
  const depChanges = depsValid ? input.dependencyChanges || [] : [];
  guard('dependency-evidence', depsValid, depsValid ? 'Dependency records have valid fields.' : 'Malformed dependency records.');
  const isPureDependencyUpdate = depChanges.length > 0 &&
    new Set(risk.sensitiveTouches.map(t => t.file)).size === changedFiles.length &&
    risk.sensitiveTouches.every(t => t.category === 'dependencies');
  const blockingTouches = risk.sensitiveTouches.filter(t => !(isPureDependencyUpdate && t.category === 'dependencies'));
  guard('sensitive-touches', blockingTouches.length === 0,
    blockingTouches.length ? `Sensitive zones: ${[...new Set(blockingTouches.map(t => t.category))].join(', ')}.` : 'No sensitive zone touched.');
  const doorKnown = typeof risk.isOneWayDoor === 'boolean' && (pr.isOneWayDoor === undefined || typeof pr.isOneWayDoor === 'boolean');
  guard('two-way-door', doorKnown && !risk.isOneWayDoor, !doorKnown ? 'Unknown door type.' :
    (risk.isOneWayDoor ? 'One-way door (irreversible change).' : 'Two-way door.'));

  let effectiveRisk = risk;
  if (depChanges.length > 0) {
    const depRisk = calculateDependencyMergeRisk(depChanges);
    // A manifest + lockfile pair double-counts as two sensitive touches in the diff model;
    // pure dependency updates are scored by the purpose-built dependency model instead.
    if (scopeKnown && (isPureDependencyUpdate || depRisk.score > risk.score)) effectiveRisk = depRisk;
    const unsafeTargets = depChanges.filter(c => checkSemverPinSafety(c.to).status !== 'pinned');
    guard('dependency-major', policy.allowDependencyMajorBumps || !depRisk.hasProdMajorBump,
      depRisk.hasProdMajorBump ? 'Production major version bump.' : 'No production major bump.');
    guard('dependency-pin', unsafeTargets.length === 0,
      unsafeTargets.length ? `Unsafe target ranges: ${unsafeTargets.map(c => c.name).join(', ')}.` : 'Target versions are pinned.');
    guard('dependency-one-way', !depRisk.isOneWayDoor, depRisk.isOneWayDoor ? 'Dependency change is a one-way door.' : 'Dependency change is reversible.');
  }
  guard('merge-risk', Number.isFinite(effectiveRisk.score) && effectiveRisk.score <= policy.maxMergeRiskScore,
    `Merge risk ${effectiveRisk.score ?? 'unknown'} (max ${policy.maxMergeRiskScore}).`);
  guard('blast-radius', scopeKnown && changedFiles.length <= policy.maxChangedFiles && totalLines <= policy.maxChangedLines,
    `${changedFiles.length} file(s), ${totalLines ?? 'unknown'} line(s) (max ${policy.maxChangedFiles} / ${policy.maxChangedLines}).`);

  const failed = guards.filter(g => !g.passed);
  const qualifies = failed.length === 0;
  const decision = qualifies ? 'fast-lane' : 'hold';
  const action = qualifies ? (policy.mode === 'approve' ? 'review-approve' : 'label') : 'none';

  return {
    decision,
    action,
    label: qualifies ? 'repokeel:fast-lane' : 'repokeel:needs-human',
    // Never-Rule 7: an automated approval never replaces the human approval for agent PRs.
    humanApprovalStillRequired: pr.isAgentAuthored !== false || !qualifies,
    reasons: failed.map(g => `${g.id}: ${g.detail}`),
    guards,
    mergeRisk: { score: effectiveRisk.score, level: effectiveRisk.level, blastRadius: risk.blastRadius, isOneWayDoor: risk.isOneWayDoor },
    receipt: {
      policy: policy.name,
      policyHash: hashPolicy(policy),
      mode: policy.mode,
      repo: repo || null,
      prId: prNumber(pr.id),
      headSha: isValidSha(pr.headSha) ? pr.headSha : null,
      reviewer: reviewer || null,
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
    return { valid: false, reason: 'Head SHA changed or is invalid; approval withdrawn.' };
  }
  if (typeof receipt.policyHash !== 'string' || !/^[0-9a-f]{16}$/.test(receipt.policyHash)) {
    return { valid: false, reason: 'Receipt has no valid policy hash.' };
  }
  if (currentPolicy !== undefined) {
    const { policy, errors } = resolveApprovalPolicy(currentPolicy);
    if (errors.length || hashPolicy(policy) !== receipt.policyHash) return { valid: false, reason: 'Policy changed since approval; re-evaluate.' };
  }
  return { valid: true, reason: currentPolicy === undefined ? 'Receipt matches the current head. Policy was not compared.' : 'Receipt matches the current head and policy.' };
}

/**
 * Evaluates PRs from one coding-agent session as a single unit.
 * A split change must never be half auto-approved.
 * @param {Array<{ id: number|string, repo: string, headSha: string, result: object }>} sessionPrs Current members from the trusted caller.
 * @param {object} [currentPolicy] Current rules selected by the caller, independent of the receipt.
 * @returns {{ decision: 'fast-lane'|'hold', crossRepo: boolean, reasons: string[] }}
 */
export function evaluateSessionBundle(sessionPrs = [], currentPolicy = DEFAULT_APPROVAL_POLICY) {
  if (!Array.isArray(sessionPrs) || !sessionPrs.length) {
    return { decision: 'hold', crossRepo: false, reasons: ['Missing or empty session bundle.'] };
  }
  const reasons = [];
  const repos = new Set();
  const members = new Set();
  for (const pr of sessionPrs) {
    const id = prNumber(pr?.id);
    if (!id || !nonblank(pr.repo)) {
      reasons.push('Session member lacks a positive PR number or repository identity.');
      continue;
    }
    repos.add(pr.repo);
    const key = JSON.stringify([pr.repo, id]);
    if (members.has(key)) reasons.push(`PR ${id} (${pr.repo}) appears twice in the bundle.`);
    members.add(key);
    const result = pr.result;
    if (result?.decision !== 'fast-lane') {
      const details = listOf(result?.reasons, nonblank) ? result.reasons.slice(0, 2).join('; ') : '';
      reasons.push(`PR ${pr.id} (${pr.repo}) lacks a qualifying decision. ${details}`.trim());
    } else if (result.receipt?.repo !== pr.repo || result.receipt?.prId !== id) {
      reasons.push(`PR ${id} (${pr.repo}) needs a receipt bound to its repository and PR number. Re-evaluate with pr.id.`);
    } else {
      const check = revalidateApproval(result.receipt, pr.headSha, currentPolicy);
      if (!check.valid) reasons.push(`PR ${id} (${pr.repo}): ${check.reason}`);
    }
  }
  const crossRepo = repos.size > 1;
  if (crossRepo) reasons.push(`Session spans ${repos.size} repositories; compatibility and deploy order need a human.`);
  return { decision: reasons.length ? 'hold' : 'fast-lane', crossRepo, reasons };
}

/**
 * Shadow-mode calibration: compares RepoKeel decisions with human review outcomes.
 * Promotion from observe to approve requires enough samples and ZERO false approvals.
 * @param {Array<{ repokeel: 'fast-lane'|'hold', human: 'approved'|'changes-requested' }>} records
 * @param {{ minSamples?: number, minAgreement?: number }} [opts]
 */
export function computeShadowCalibration(records = [], opts = {}) {
  const minSamples = opts?.minSamples === undefined ? 30 : opts.minSamples;
  const minAgreement = opts?.minAgreement === undefined ? 0.9 : opts.minAgreement;
  let samples = 0, invalidRecords = 0, agree = 0, falseApprovals = 0, missedApprovals = 0;
  const validLog = Array.isArray(records);
  for (const r of validLog ? records : []) {
    if (!['fast-lane', 'hold'].includes(r?.repokeel) || !['approved', 'changes-requested'].includes(r?.human)) {
      invalidRecords += 1;
      continue;
    }
    samples += 1;
    const repokeelApproves = r.repokeel === 'fast-lane';
    const humanApproves = r.human === 'approved';
    if (repokeelApproves === humanApproves) agree += 1;
    else if (repokeelApproves) falseApprovals += 1;
    else missedApprovals += 1;
  }
  const agreement = samples ? agree / samples : 0;
  let blocker = null;
  if (!record(opts) || !Number.isSafeInteger(minSamples) || minSamples < 1 ||
      !Number.isFinite(minAgreement) || minAgreement < 0 || minAgreement > 1) {
    blocker = 'Invalid calibration thresholds.';
  } else if (!validLog || invalidRecords) blocker = 'Calibration contains invalid records.';
  else if (samples < minSamples) blocker = `Need ${minSamples - samples} more sample(s).`;
  else if (falseApprovals > 0) blocker = `${falseApprovals} false approval(s); keep observe mode.`;
  else if (agreement < minAgreement) blocker = `Agreement ${agreement} below ${minAgreement}.`;
  return {
    samples, invalidRecords, agreement: Number(agreement.toFixed(3)), falseApprovals, missedApprovals,
    readyToPromote: blocker === null, blocker
  };
}

/**
 * Renders the explainable decision note (PR comment / triage timeline entry).
 * @param {object} result output of evaluateAutoApproval
 * @returns {string}
 */
export function formatApprovalReceipt(result) {
  const cell = value => String(value).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[\\|&<>\x60*_[\]~!]/g, ch => '&#' + ch.charCodeAt(0) + ';');
  const r = result.receipt;
  const door = result.mergeRisk.isOneWayDoor;
  const doorLabel = typeof door === 'boolean' ? (door ? 'one-way' : 'two-way') : 'unknown';
  const lines = [
    `### RepoKeel Auto-Approval Decision: ${result.decision === 'fast-lane' ? '✅ fast-lane' : '⛔ hold'}`,
    '',
    `- **Policy:** ${cell(r.policy)} (hash \`${r.policyHash}\`, mode \`${r.mode}\`)`,
    `- **Bound to commit:** \`${r.headSha || 'unknown'}\` — any new commit withdraws this decision`,
    `- **Action:** \`${result.action}\` · **Label:** \`${result.label}\``,
    `- **Merge risk:** ${result.mergeRisk.score ?? 'unknown'} (${result.mergeRisk.blastRadius}, ${doorLabel} door)`,
    `- **Human approval still required:** ${result.humanApprovalStillRequired ? 'yes' : 'no'}`,
    '',
    '| Guard | Result | Detail |',
    '| --- | --- | --- |',
    ...result.guards.map(g => `| ${cell(g.id)} | ${g.passed ? 'pass' : 'FAIL'} | ${cell(g.detail)} |`)
  ];
  return lines.join('\n');
}
