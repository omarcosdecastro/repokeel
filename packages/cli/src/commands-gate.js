/**
 * CLI Command: repokeel gate
 * Controls the Pre-Push Comprehension Gate and Verification Status
 * Adapted from the author's verification-gate hook (MIT, 2026-11-05)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import readline from 'node:readline';
import { evaluatePushComprehensionGate } from '@repokeel/lifecycle';

const CONFIG_KEY = 'verify.comprehensionGate';
const PASS_FILE = 'comprehension-gate-passed';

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

function getGitDir(repoDir) {
  const out = runGit(repoDir, ['rev-parse', '--git-dir']);
  if (!out) return null;
  return path.resolve(repoDir, out);
}

function isGateEnabled(repoDir) {
  const val = runGit(repoDir, ['config', '--bool', CONFIG_KEY]);
  return val.toLowerCase() === 'true';
}

function getPassedSha(repoDir) {
  const gitDir = getGitDir(repoDir);
  if (!gitDir) return '';
  const passPath = path.join(gitDir, PASS_FILE);
  if (fs.existsSync(passPath)) {
    return fs.readFileSync(passPath, 'utf-8').trim();
  }
  return '';
}

function isAncestor(repoDir, sha, recordedSha) {
  if (!recordedSha || sha === recordedSha) return true;
  // The pass file is data: accept only object ids, so it can never become a git option.
  if (!/^[0-9a-f]{7,64}$/i.test(sha) || !/^[0-9a-f]{7,64}$/i.test(recordedSha)) return false;
  try {
    execFileSync('git', ['-C', repoDir, 'merge-base', '--is-ancestor', sha, recordedSha], {
      stdio: 'ignore'
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * CLI gate handler for `repokeel gate [status|enable|disable|pass|check]`
 */
export async function cmdGate(parsed, targetDir) {
  const sub = parsed.subcommand || parsed.positionals[0] || 'status';
  const gitDir = getGitDir(targetDir);

  if (!gitDir) {
    console.error('Error: Not a git repository.');
    process.exit(2);
  }

  const enabled = isGateEnabled(targetDir);
  const headSha = runGit(targetDir, ['rev-parse', 'HEAD']);
  const passedSha = getPassedSha(targetDir);
  const isCovered = evaluatePushComprehensionGate({
    gateEnabled: enabled,
    headSha,
    passedSha,
    isAncestorFn: (sha, rec) => isAncestor(targetDir, sha, rec)
  }).allowed;

  switch (sub) {
    case 'status': {
      if (parsed.flags?.json || parsed.options?.json) {
        console.log(JSON.stringify({
          repo: targetDir,
          gateEnabled: enabled,
          headSha: headSha || null,
          passedSha: passedSha || null,
          headCovered: isCovered
        }, null, 2));
      } else {
        console.log('\nRepoKeel Pre-Push Comprehension Gate Status');
        console.log('═'.repeat(50));
        console.log(`Gate Enabled : ${enabled ? 'YES (Strict)' : 'NO (Disabled)'}`);
        console.log(`Current HEAD : ${headSha ? headSha.slice(0, 12) : 'none'}`);
        console.log(`Passed SHA   : ${passedSha ? passedSha.slice(0, 12) : 'none'}`);
        console.log(`HEAD Covered : ${isCovered ? '✓ PASS' : '✗ BLOCKED (Requires Quiz Pass)'}`);
        console.log('═'.repeat(50) + '\n');
      }
      return;
    }

    case 'enable': {
      runGit(targetDir, ['config', CONFIG_KEY, 'true']);
      console.log('✓ Pre-push comprehension gate enabled for this repository.');
      return;
    }

    case 'disable': {
      runGit(targetDir, ['config', '--unset', CONFIG_KEY]);
      console.log('✓ Pre-push comprehension gate disabled.');
      return;
    }

    case 'check': {
      if (!isCovered) {
        console.error(`\nverification-gate: repository requires a comprehension quiz before push.`);
        console.error(`Commit ${headSha ? headSha.slice(0, 12) : 'HEAD'} has no recorded pass.`);
        console.error(`Ask your agent to quiz you on the change (answers hidden), then run 'repokeel gate pass' in an interactive terminal.\n`);
        process.exit(1);
      }
      return;
    }

    case 'pass': {
      // TTY guard: prevent headless agents from self-approving
      if (!process.stdin.isTTY || !process.stdout.isTTY) {
        console.error('refused: record a pass from your own interactive terminal, not from an agent process.');
        process.exit(3);
      }

      if (!headSha) {
        console.error('Error: No commits found in repository.');
        process.exit(1);
      }

      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });

      const promptUser = (query) => new Promise((resolve) => rl.question(query, resolve));
      const answer = await promptUser(`Did you pass the comprehension quiz for ${headSha.slice(0, 12)} with every answer right? [y/N] `);
      rl.close();

      const confirmed = ['y', 'yes', 's', 'sim'].includes(answer.trim().toLowerCase());
      if (!confirmed) {
        console.log('Quiz pass not recorded.');
        process.exit(1);
      }

      const passFilePath = path.join(gitDir, PASS_FILE);
      fs.writeFileSync(passFilePath, headSha + '\n', 'utf-8');
      console.log(`✓ Comprehension quiz pass recorded for commit ${headSha.slice(0, 12)}.`);
      return;
    }

    default: {
      console.error(`Unknown gate subcommand '${sub}'. Use: status, enable, disable, pass, check.`);
      process.exit(1);
    }
  }
}
