/**
 * CLI Command: repokeel pr
 * Evaluates Pull Request Merge Risk, Door Reversibility, and formats PR bodies
 * Adapted from warpdotdev/common-skills/merge-risk and mattpocock/skills/pr
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateMergeRiskFromDiff,
  formatPrBody,
  findPrivateSessionLinks,
  runGit,
  TOTAL_WEIGHT
} from '@repokeel/lifecycle';
import { c } from './colors.js';
import { handlePrApprove, handlePrCalibrate, printApproveHelp } from './commands-pr-approve.js';
import { handlePrNext, printNextHelp } from './commands-pr-next.js';
import { handlePrCheck, reportPrSessionLinks } from './commands-pr-check.js';

const MAX_FORMAT_TEXT = 64 * 1024;

/** A ref name from --base (or from PR data) must not start with "-" or hold spaces or controls. */
export function isSafeRef(ref) {
  return typeof ref === 'string' && /^[A-Za-z0-9._\/@{}~^-]{1,200}$/.test(ref) && !ref.startsWith('-') && !ref.includes('..');
}

/**
 * A missing Git comparison is different from a successful empty one.
 * NUL delimiters preserve the names Git would otherwise quote.
 */
function getGitChanges(repoDir, baseBranch) {
  const diffTarget = baseBranch ? `${baseBranch}...HEAD` : 'HEAD';
  const numstat = runGit(['diff', '--numstat', '-z', '--no-renames', diffTarget, '--'], repoDir);
  if (numstat === null && (baseBranch || runGit(['rev-parse', '--is-inside-work-tree'], repoDir) !== 'true' ||
    runGit(['rev-parse', '--verify', 'HEAD'], repoDir) !== null)) {
    return { diffStatus: 'unavailable' };
  }

  const changedFiles = [];
  let textStats = true;
  let additions = 0;
  let deletions = 0;
  for (const record of (numstat || '').split('\0').filter(Boolean)) {
    const [added, removed] = record.split('\t', 2);
    if (added === '-' || removed === '-') textStats = false;
    additions += Number(added) || 0;
    deletions += Number(removed) || 0;
    changedFiles.push(record.slice(added.length + removed.length + 2));
  }
  // With no base, include new files in the working tree even before the first commit.
  const newFiles = baseBranch ? '' : runGit(['ls-files', '-z', '--others', '--exclude-standard', ...(numstat === null ? ['--cached'] : [])], repoDir);
  if (newFiles === null) return { diffStatus: 'unavailable' };
  changedFiles.push(...newFiles.split('\0').filter(Boolean));
  if (!changedFiles.length) return { diffStatus: 'empty' };
  return { changedFiles, additions, deletions, lineStatsKnown: numstat !== null && !newFiles && textStats };
}

function getPrChanges(parsed, targetDir) {
  const filesArg = parsed.options?.files;
  if (filesArg === undefined) return getGitChanges(targetDir, parsed.options?.base);
  const changedFiles = filesArg.split(',').map(s => s.trim()).filter(Boolean);
  return changedFiles.length
    ? { changedFiles, lineStatsKnown: false }
    : { diffStatus: 'unavailable' };
}

function getReversibility(parsed) {
  if (parsed.flags?.['two-way'] || parsed.options?.['two-way']) return false;
  if (parsed.flags?.['one-way'] || parsed.options?.['one-way']) return true;
  return undefined;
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
  if (subcommand === 'check') return handlePrCheck(parsed.rawArgs.slice(1), targetDir);
  const isJson = Boolean(parsed.flags?.json || parsed.options?.json);
  if (parsed.flags?.base || (parsed.options?.base !== undefined && !isSafeRef(parsed.options.base))) {
    console.error(`${c.red}repokeel pr: unsafe --base ref; use a branch or tag name${c.reset}`);
    return 2;
  }

  if (['risk', 'format'].includes(subcommand) && (parsed.flags?.files ||
    ((parsed.flags?.['one-way'] || parsed.options?.['one-way']) && (parsed.flags?.['two-way'] || parsed.options?.['two-way'])))) {
    console.error('repokeel pr: give --files a comma-separated value and choose at most one reversibility flag.');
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

    default:
      console.error('Unknown pr command. Use repokeel pr --help.');
      return 2;
  }
}

function handlePrRisk(parsed, targetDir, isJson) {
  const changes = getPrChanges(parsed, targetDir);
  const isOneWayDoor = getReversibility(parsed);

  const evaluation = evaluateMergeRiskFromDiff({
    ...changes,
    isOneWayDoor,
    hasTests: (parsed.options?.tests !== undefined || parsed.flags?.tests !== undefined)
      ? Boolean(parsed.options?.tests || parsed.flags?.tests)
      : undefined
  });

  const strictFailure = (parsed.flags?.strict || parsed.options?.strict) && evaluation.level === 'high';
  if (isJson) {
    console.log(JSON.stringify(evaluation, null, 2));
    return strictFailure ? 1 : 0;
  }

  console.log(`\n${c.cyan}${c.bold}RepoKeel PR Merge Risk Estimate${c.reset}`);
  if (evaluation.level === 'unknown') {
    const reason = changes.diffStatus === 'empty' ? 'The Git comparison found no changed paths.' : 'Changed paths are unavailable.';
    console.log(`Merge risk not assessed. ${reason}`);
    if (isOneWayDoor === undefined) console.log('Reversibility unknown.');
    else console.log(`Reversibility reported as ${isOneWayDoor ? 'one-way' : 'two-way'}.`);
    return 0;
  }

  const { additions, deletions, changedFilesCount } = evaluation;
  const lineCounts = changes.lineStatsKnown ? `+${additions} -${deletions} text lines` : 'line counts unavailable';
  const door = evaluation.isOneWayDoor ? 'one-way' : 'two-way';
  const basis = isOneWayDoor === undefined ? 'estimated from changed paths' : 'reported by the author';
  console.log(`Composite risk estimate: ${evaluation.label} (${evaluation.score.toFixed(2)} / 3.00)`);
  console.log(`Reversibility: ${door} (${basis}). Confirm how to undo the change.`);
  console.log(`Scope: ${evaluation.blastRadius} (${changedFilesCount} changed paths, ${lineCounts})\n`);

  if (evaluation.sensitiveTouches.length > 0) {
    console.log(`${c.yellow}${c.bold}⚠️  Sensitive Touches Detected (${evaluation.sensitiveTouches.length}):${c.reset}`);
    for (const touch of evaluation.sensitiveTouches) {
      console.log(`  • ${c.bold}${JSON.stringify(touch.file)}${c.reset} [${touch.name}]: ${touch.reason}`);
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

  if (strictFailure) {
    console.error(`${c.red}[STRICT ERROR] PR merge risk is HIGH (score: ${evaluation.score}). Review the changes with a maintainer before merging.${c.reset}`);
    return 1;
  }

  return 0;
}

const FORMAT_OPTIONS = [
  'summary', 'why', 'diagram', 'diagram-description', 'check-command', 'check-result',
  'evidence', 'tier', 'before', 'after', 'visual', 'limitations', 'output'
];

function handlePrFormat(parsed, targetDir, isJson) {
  const { options, flags } = parsed;
  const invalidOption = FORMAT_OPTIONS.find(name =>
    flags[name] || Buffer.byteLength(options[name] || '') > MAX_FORMAT_TEXT);
  if (invalidOption) {
    console.error(`repokeel pr format: --${invalidOption} needs a text value of at most 64 KiB.`);
    return 2;
  }
  const result = options['check-result']?.trim().toLowerCase();
  if (result && !['passed', 'failed', 'skipped', 'not-run'].includes(result)) {
    console.error('repokeel pr format: --check-result must be passed, failed, skipped or not-run.');
    return 2;
  }

  let diagram = options.diagram;
  if (diagram && !/[\r\n\0]/.test(diagram)) {
    const diagramPath = path.resolve(targetDir, diagram);
    if (fs.existsSync(diagramPath)) {
      try {
        const stat = fs.statSync(diagramPath);
        if (!stat.isFile() || stat.size > MAX_FORMAT_TEXT) {
          console.error('repokeel pr format: the diagram must be a text file of at most 64 KiB.');
          return 2;
        }
        diagram = fs.readFileSync(diagramPath, 'utf8');
        if (diagram.includes('\0')) {
          console.error('repokeel pr format: the diagram file must contain text.');
          return 2;
        }
      } catch {
        console.error('repokeel pr format: could not read the diagram file.');
        return 2;
      }
    }
  }

  const markdown = formatPrBody({
    ...getPrChanges(parsed, targetDir),
    isOneWayDoor: getReversibility(parsed),
    summary: options.summary,
    why: options.why,
    diagram,
    diagramDescription: options['diagram-description'],
    evidenceTier: options.tier,
    evidenceLog: options.evidence,
    checkCommand: options['check-command'],
    checkResult: result,
    evidenceBeforeAfter: { before: options.before, after: options.after },
    visual: options.visual,
    limitations: options.limitations
  });
  const privacy = findPrivateSessionLinks(markdown);
  if (privacy.length) return reportPrSessionLinks(privacy, isJson);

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
  artifact         Print local Markdown counts with --base SHA --head SHA [--path DIR]
  check            Check private session links in a PR description
  format           Draft a pull request description from supplied evidence${printApproveHelp()}${printNextHelp()}

Check Options:
  --body-file <file> Check a local Markdown draft, or
  --pr <number>      read the PR description via gh [--repo owner/name]
  --path <dir>       Resolve the draft file or GitHub repository from this directory

Options:
  --files <list>   Comma-separated list of changed file paths
  --base <branch>  Target branch for git diff comparison (e.g. main)
  --one-way        Mark change as irreversible One-Way Door
  --two-way        Mark change as reversible Two-Way Door
  --diagram <text> ASCII diagram or path to diagram text file
  --diagram-description <text> Explain the diagram in words
  --summary <text> What changed
  --why <text>     Why the change was needed
  --check-command <text> Command used to check the change
  --check-result <outcome> Passed, failed, skipped or not-run
  --evidence <log> Additional reported results or output
  --before <text>  Describe the observed behavior before the change
  --after <text>   Describe the observed behavior after the change
  --visual <url>   Link to a visual comparison with --before and --after
  --tier A-Tier    Prefer the test grade when both evidence types qualify
  --limitations <text> What remains unverified
  --tests          Factor the presence of test files into the risk estimate
  --output <file>  Write formatted PR markdown to file
  --strict         Exit with code 1 if merge risk is High (score >= 2.25)
  --json           Output machine-readable JSON
`);
}
