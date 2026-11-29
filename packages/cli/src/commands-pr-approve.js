/**
 * CLI Command: repokeel pr approve | repokeel pr calibrate
 * Fail-closed auto-approval policy evaluation and shadow-mode calibration.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

import fs from 'node:fs';
import path from 'node:path';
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
  const full = path.resolve(targetDir, String(rel));
  const stat = fs.statSync(full);
  if (!stat.isFile()) throw new Error(`${rel} is not a file.`);
  if (stat.size > MAX_INPUT_BYTES) throw new Error(`${rel} exceeds ${MAX_INPUT_BYTES} bytes.`);
  return fs.readFileSync(full, 'utf-8');
}

function readJson(targetDir, rel) {
  const text = readBounded(targetDir, rel);
  if (!text.trim()) throw new Error(`${rel} is empty.`);
  return JSON.parse(text);
}

function loadPolicy(parsed, targetDir) {
  const explicit = parsed.options?.policy;
  if (explicit) return readJson(targetDir, explicit);
  if (fs.existsSync(path.resolve(targetDir, DEFAULT_POLICY_PATH))) return readJson(targetDir, DEFAULT_POLICY_PATH);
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
    policy = { ...loadPolicy(parsed, targetDir), ...(input.policy || {}) };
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
  const logArg = parsed.options?.log;
  if (!logArg) {
    console.error(`${c.red}repokeel pr calibrate requires --log <file.jsonl> of { repokeel, human } records.${c.reset}`);
    return 2;
  }
  let records = [];
  let malformed = 0;
  try {
    for (const line of readBounded(targetDir, logArg).split('\n')) {
      if (!line.trim()) continue;
      try { records.push(JSON.parse(line)); } catch { malformed += 1; }
    }
  } catch (err) {
    console.error(`${c.red}Invalid log: ${err.message}${c.reset}`);
    return 2;
  }
  const result = { ...computeShadowCalibration(records, {
    minSamples: parsed.options?.['min-samples'] ? Number(parsed.options['min-samples']) : undefined
  }), malformedLines: malformed };

  if (isJson) {
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }
  console.log(`\n${c.cyan}${c.bold}RepoKeel Auto-Approval Shadow Calibration${c.reset}`);
  console.log(`Samples: ${result.samples} · Agreement: ${result.agreement} · False approvals: ${result.falseApprovals} · Missed: ${result.missedApprovals}`);
  console.log(result.readyToPromote
    ? `${c.green}Ready to promote from observe to approve mode.${c.reset}\n`
    : `${c.yellow}Stay in observe mode: ${result.blocker}${c.reset}\n`);
  return 0;
}

export function printApproveHelp() {
  return `
  approve          Evaluate fail-closed auto-approval policy (default mode: observe)
  calibrate        Compare shadow decisions with human reviews before promotion

Approve/Calibrate Options:
  --input <file>   JSON { pr, findings, evidence, dependencyChanges } (max 2 MB)
  --policy <file>  Policy JSON (default ${DEFAULT_POLICY_PATH}; defaults: ${DEFAULT_APPROVAL_POLICY.name})
  --mode <mode>    observe (label only) | approve (approving review)
  --log <file>     JSONL of { "repokeel": "fast-lane|hold", "human": "approved|changes-requested" }`;
}
