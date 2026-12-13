/**
 * CLI Command: repokeel pr approve | repokeel pr calibrate
 * Fail-closed auto-approval policy evaluation and shadow-mode calibration.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

import fs from 'node:fs';
import path from 'node:path';
import { readCheckedBytes } from '@repokeel/core';
import {
  evaluateAutoApproval,
  formatApprovalReceipt,
  computeShadowCalibration,
  DEFAULT_APPROVAL_POLICY
} from '@repokeel/lifecycle';
import { c } from './colors.js';

export const MAX_INPUT_BYTES = 2 * 1024 * 1024;
export const DEFAULT_POLICY_PATH = '.repokeel/approval-policy.json';

function readBounded(targetDir, rel) {
  try {
    const bytes = readCheckedBytes(targetDir, rel, MAX_INPUT_BYTES, false);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Expected a readable UTF-8 file of at most 2 MiB.');
  }
}

function readJson(targetDir, rel) {
  const text = readBounded(targetDir, rel);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Expected a valid JSON document.');
  }
}

function loadPolicy(parsed, targetDir) {
  const explicit = parsed.options?.policy;
  if (parsed.flags?.policy || explicit === '') throw new Error('--policy requires a trusted policy file.');
  if (explicit) {
    const policy = readJson(targetDir, explicit);
    if (!policy || typeof policy !== 'object' || Array.isArray(policy)) throw new Error('Policy must be a JSON object.');
    return policy;
  }
  if (fs.existsSync(path.resolve(targetDir, DEFAULT_POLICY_PATH))) {
    throw new Error(`Select a trusted policy with --policy. The checkout contains ${DEFAULT_POLICY_PATH}.`);
  }
  return {};
}

export function handlePrApprove(parsed, targetDir, isJson) {
  const inputArg = parsed.options?.input;
  if (!inputArg) {
    console.error(`${c.red}repokeel pr approve requires --input <file.json> with { pr, findings, evidence, dependencyChanges }.${c.reset}`);
    return 2;
  }
  let input;
  let policy;
  try {
    input = readJson(targetDir, inputArg);
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Evidence must be a JSON object.');
    if (Object.hasOwn(input, 'policy')) throw new Error('Evidence contains policy. Select trusted rules with --policy.');
    policy = loadPolicy(parsed, targetDir);
    if (parsed.flags?.mode || parsed.options?.mode === '') throw new Error('--mode requires observe or approve.');
  } catch (err) {
    console.error(`${c.red}Invalid input: ${err.message}${c.reset}`);
    return 2;
  }
  if (parsed.options?.mode) policy.mode = String(parsed.options.mode);

  const result = evaluateAutoApproval({ ...input, policy });

  if (isJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('');
    console.log(formatApprovalReceipt(result));
    console.log('');
  }
  const strict = Boolean(parsed.flags?.strict || parsed.options?.strict);
  return strict && result.decision !== 'fast-lane' ? 1 : 0;
}

export function handlePrCalibrate(parsed, targetDir, isJson) {
  // The shared parser discards repeated values. A typo must never silently pool repositories.
  const args = parsed.rawArgs.slice(1);
  const repeated = args.filter(arg => arg === '--repo' || arg.startsWith('--repo=')).length > 1;
  const unknown = args.some((arg, index) => {
    if (!arg.startsWith('-') || arg === '--json') return false;
    // Negative thresholds still produce a readable invalid-thresholds report.
    if (args[index - 1] === '--min-samples' && !Number.isNaN(Number(arg))) return false;
    return !['--log', '--path', '--min-samples', '--repo'].includes(arg.split('=', 1)[0]);
  });
  if (unknown || repeated || parsed.flags.repo || parsed.positionals.length || parsed.options.json !== undefined) {
    console.error('Usage: repokeel pr calibrate --log FILE [--repo owner/name] [--min-samples N] [--path DIR] [--json]');
    return 2;
  }
  const logArg = parsed.options?.log;
  if (!logArg) {
    console.error(`${c.red}repokeel pr calibrate requires --log <file.jsonl> of { receipt, human, reviewedHeadSha } records.${c.reset}`);
    return 2;
  }
  const records = [];
  let malformed = 0;
  try {
    for (const line of readBounded(targetDir, logArg).split('\n')) {
      if (!line.trim()) continue;
      try { records.push(JSON.parse(line)); } catch { malformed += 1; records.push(null); }
    }
  } catch (err) {
    console.error(`${c.red}Invalid log: ${err.message}${c.reset}`);
    return 2;
  }
  const result = { ...computeShadowCalibration(records, {
    ...(Object.hasOwn(parsed.options, 'repo') ? { repo: parsed.options.repo } : {}),
    minSamples: parsed.flags?.['min-samples'] ? NaN : (parsed.options?.['min-samples'] === undefined ? undefined : Number(parsed.options['min-samples']))
  }), malformedLines: malformed };
  if (result.blockerCode === 'invalid-repository') {
    console.error('repokeel pr calibrate: --repo must be owner/name.');
    return 2;
  }

  if (isJson) {
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }
  const { paired } = result;
  console.log(`\n${c.cyan}${c.bold}RepoKeel Auto-Approval Shadow Calibration${c.reset}`);
  console.log(`Scope ${result.scope} · Repositories ${result.repositoryCount} · Excluded records ${result.excludedRecords}`);
  console.log(`Paired PRs ${paired.samples} · Fast-lane proposals ${paired.fastLaneProposals} · Human change requests ${paired.humanChangeRequests}`);
  console.log(`Paired agreement ${paired.agreement} · False approvals ${paired.falseApprovals} · Missed approvals ${paired.missedApprovals}`);
  if (result.legacySamples) console.log(`Counted ${result.legacySamples} legacy diagnostic record(s).`);
  console.log(result.readyToPromote
    ? `${c.green}Paired evidence meets the configured calibration thresholds.${c.reset}\n`
    : `${c.yellow}Stay in observe mode. ${result.blocker}${c.reset}\n`);
  return 0;
}

export function printApproveHelp() {
  return `
  approve          Evaluate fail-closed auto-approval policy (default mode: observe)
  calibrate        Compare shadow decisions with human reviews before promotion

Approve/Calibrate Options:
  --input <file>   JSON { pr, findings, evidence, dependencyChanges } (max 2 MB)
  --policy <file>  Explicitly selected trusted policy JSON (built-in default: ${DEFAULT_APPROVAL_POLICY.name})
  For session bundles, include pr.id (positive PR number). Reissue older receipts with pr.id.
  --mode <mode>    observe (recommend a label) | approve (recommend a review)
  --log <file>     JSONL with { receipt, human, reviewedHeadSha }.
                   Use current observe receipts with policyValid set to true.
                   Use one receipt per PR from pr approve --json with pr.id in the input.
                   Use observe mode, one policy, and matching receipt and review heads.
  --repo owner/name  Calibrate one repository (case-insensitive). Omit to pool repositories.
  --min-samples N  Minimum distinct paired PRs (default 30)`;
}
