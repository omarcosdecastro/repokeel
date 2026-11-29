/**
 * CLI Command: repokeel pr
 * Evaluates Pull Request Merge Risk, Door Reversibility, and formats PR bodies
 * Adapted from warpdotdev/common-skills/merge-risk and mattpocock/skills/pr
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  evaluateMergeRiskFromDiff,
  formatPrBody,
  detectSensitiveTouches,
  TOTAL_WEIGHT
} from '@repokeel/lifecycle';
import { c } from './colors.js';
import { handlePrApprove, handlePrCalibrate, printApproveHelp } from './commands-pr-approve.js';
import { handlePrNext, printNextHelp } from './commands-pr-next.js';

// argv array, never a shell string: --path and refs may hold quotes, $(...) or a leading "-".
function runGit(repoDir, args) {
  try {
    return execFileSync('git', ['-C', repoDir, ...args], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    }).trim();
  } catch {
    return '';
  }
}

/** A ref name from --base (or from PR data) must not start with "-" or hold spaces or controls. */
export function isSafeRef(ref) {
  return typeof ref === 'string' && /^[A-Za-z0-9._\/@{}~^-]{1,200}$/.test(ref) && !ref.startsWith('-') && !ref.includes('..');
}

/**
 * Gathers changed files and diff stats from git.
 */
function getGitChanges(repoDir, baseBranch) {
  let changedFiles = [];
  let additions = 0;
  let deletions = 0;

  // Attempt diff against base branch if specified
  if (baseBranch && !isSafeRef(baseBranch)) throw new Error(`unsafe --base ref: ${JSON.stringify(String(baseBranch).slice(0, 60))}`);
  const diffTarget = baseBranch ? `${baseBranch}...HEAD` : 'HEAD';

  const nameOnly = runGit(repoDir, ['diff', '--name-only', diffTarget]);
  if (nameOnly) {
    changedFiles = nameOnly.split('\n').map(s => s.trim()).filter(Boolean);
  }

  // If no diff against HEAD (e.g. uncommitted/staged or initial commit), check status
  if (changedFiles.length === 0) {
    const status = runGit(repoDir, ['status', '--porcelain']);
    if (status) {
      changedFiles = status.split('\n')
        .map(l => l.slice(3).trim())
        .filter(Boolean);
    }
  }

  // Get additions and deletions
  const numstat = runGit(repoDir, ['diff', '--numstat', diffTarget]);
  if (numstat) {
    for (const line of numstat.split('\n')) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 3) {
        const add = parseInt(parts[0], 10);
        const del = parseInt(parts[1], 10);
        if (!isNaN(add)) additions += add;
        if (!isNaN(del)) deletions += del;
      }
    }
  }

  return { changedFiles, additions, deletions };
}

/**
 * Entry point for repokeel pr
 */
export async function cmdPr(parsed, targetDir) {
  if (parsed.flags?.help || parsed.options?.help || parsed.subcommand === 'help') {
    printPrHelp();
    return 0;
  }
  const subcommand = parsed.subcommand || parsed.args?.[0] || parsed.positionals?.[0] || 'risk';
  const isJson = Boolean(parsed.flags?.json || parsed.options?.json);
  if (parsed.options?.base !== undefined && !isSafeRef(parsed.options.base)) {
    console.error(`${c.red}repokeel pr: unsafe --base ref ${JSON.stringify(String(parsed.options.base).slice(0, 60))}; use a branch or tag name${c.reset}`);
    return 2;
  }

  switch (subcommand) {
    case 'risk':
      return handlePrRisk(parsed, targetDir, isJson);

    case 'format':
      return handlePrFormat(parsed, targetDir, isJson);

    case 'approve':
      return handlePrApprove(parsed, targetDir, isJson);

    case 'calibrate':
      return handlePrCalibrate(parsed, targetDir, isJson);

    case 'next':
      return handlePrNext(parsed, targetDir, isJson);

    case 'help':
    default:
      printPrHelp();
      return 0;
  }
}

function handlePrRisk(parsed, targetDir, isJson) {
  let changedFiles = [];
  let additions = 0;
  let deletions = 0;
  const filesArg = parsed.options?.files || parsed.flags?.files;

  if (filesArg) {
    changedFiles = String(filesArg).split(',').map(s => s.trim()).filter(Boolean);
  } else {
    const gitData = getGitChanges(targetDir, parsed.options?.base);
    changedFiles = gitData.changedFiles;
    additions = gitData.additions;
    deletions = gitData.deletions;
  }

  let isOneWayDoor = undefined;
  if (parsed.flags?.['one-way'] || parsed.options?.['one-way']) isOneWayDoor = true;
  if (parsed.flags?.['two-way'] || parsed.options?.['two-way']) isOneWayDoor = false;

  const evaluation = evaluateMergeRiskFromDiff({
    changedFiles,
    additions,
    deletions,
    isOneWayDoor,
    hasTests: (parsed.options?.tests !== undefined || parsed.flags?.tests !== undefined)
      ? Boolean(parsed.options?.tests || parsed.flags?.tests)
      : undefined
  });

  if (isJson) {
    console.log(JSON.stringify(evaluation, null, 2));
    return 0;
  }

  // Formatted terminal scorecard
  console.log(`\n${c.cyan}${c.bold}RepoKeel PR Merge Risk Evaluator${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`Composite Risk: ${evaluation.symbol} ${c.bold}${evaluation.label}${c.reset} (Score: ${c.bold}${evaluation.score}${c.reset} / 3.00)`);
  console.log(`Reversibility:  ${evaluation.isOneWayDoor ? c.red + '🚪⚠️ One-Way Door (Irreversible / Migration)' : c.green + '🚪✅ Two-Way Door (Reversible)'}${c.reset}`);
  console.log(`Blast Radius:   ${evaluation.blastRadius} (${evaluation.changedFilesCount} files, +${evaluation.additions} -${evaluation.deletions} lines)\n`);

  if (evaluation.sensitiveTouches.length > 0) {
    console.log(`${c.yellow}${c.bold}⚠️  Sensitive Touches Detected (${evaluation.sensitiveTouches.length}):${c.reset}`);
    for (const touch of evaluation.sensitiveTouches) {
      console.log(`  • ${c.bold}${touch.file}${c.reset} [${touch.name}]: ${touch.reason}`);
    }
    console.log('');
  }

  console.log(`${c.bold}Risk Dimensions:${c.reset}`);
  for (const b of evaluation.breakdown) {
    const weightStr = `${b.weight.toFixed(1)}x`;
    console.log(`  ${b.symbol} ${b.name.padEnd(16)} ${weightStr.padStart(5)}  ->  ${b.label} (contribution: ${b.contribution.toFixed(2)})`);
  }
  console.log(`  ${c.gray}${'─'.repeat(45)}${c.reset}`);
  console.log(`  ${evaluation.symbol} Total / Composite: ${TOTAL_WEIGHT.toFixed(1)}x -> ${evaluation.score.toFixed(2)} / 3.00 (${evaluation.label})\n`);

  if ((parsed.flags?.strict || parsed.options?.strict) && evaluation.level === 'high') {
    console.error(`${c.red}[STRICT ERROR] PR merge risk is HIGH (score: ${evaluation.score}). Merge blocked by Layer F policy.${c.reset}`);
    return 1;
  }

  return 0;
}

function handlePrFormat(parsed, targetDir, isJson) {
  let changedFiles = [];
  let additions = 0;
  let deletions = 0;
  const filesArg = parsed.options?.files || parsed.flags?.files;

  if (filesArg) {
    changedFiles = String(filesArg).split(',').map(s => s.trim()).filter(Boolean);
  } else {
    const gitData = getGitChanges(targetDir, parsed.options?.base);
    changedFiles = gitData.changedFiles;
    additions = gitData.additions;
    deletions = gitData.deletions;
  }

  let isOneWayDoor = undefined;
  if (parsed.flags?.['one-way'] || parsed.options?.['one-way']) isOneWayDoor = true;
  if (parsed.flags?.['two-way'] || parsed.options?.['two-way']) isOneWayDoor = false;

  let diagram = parsed.options?.diagram || parsed.flags?.diagram || null;
  if (diagram && fs.existsSync(path.resolve(targetDir, diagram))) {
    diagram = fs.readFileSync(path.resolve(targetDir, diagram), 'utf-8');
  }

  const markdown = formatPrBody({
    summary: parsed.options?.summary || 'Describe what changed and why.',
    diagram,
    evidenceTier: parsed.options?.tier || 'A-Tier (Automated Test Suite Execution)',
    evidenceLog: parsed.options?.evidence || 'All unit tests, integration tests, and preflight checks pass.',
    changedFiles,
    additions,
    deletions,
    isOneWayDoor
  });

  if (isJson) {
    console.log(JSON.stringify({ markdown }, null, 2));
    return 0;
  }

  const outOption = parsed.options?.output || parsed.flags?.output;
  if (outOption) {
    const outPath = path.resolve(targetDir, outOption);
    fs.writeFileSync(outPath, markdown, 'utf-8');
    console.log(`PR description written to: ${outPath}`);
  } else {
    console.log(markdown);
  }

  return 0;
}

function printPrHelp() {
  console.log(`
Usage: repokeel pr <command> [options]

Commands:
  risk             Evaluate 5-dimension weighted merge risk from git diff or files
  format           Generate standardized visual PR description markdown${printApproveHelp()}${printNextHelp()}

Options:
  --files <list>   Comma-separated list of changed file paths
  --base <branch>  Target branch for git diff comparison (e.g. main)
  --one-way        Mark change as irreversible One-Way Door
  --two-way        Mark change as reversible Two-Way Door
  --diagram <text> ASCII diagram or path to diagram text file
  --summary <text> One-line punchy summary description
  --evidence <log> Test output, benchmark results, or verification log
  --tier <grade>   Evidence tier (S-Tier, A-Tier, B-Tier)
  --output <file>  Write formatted PR markdown to file
  --strict         Exit with code 1 if merge risk is High (score >= 2.25)
  --json           Output machine-readable JSON
`);
}
