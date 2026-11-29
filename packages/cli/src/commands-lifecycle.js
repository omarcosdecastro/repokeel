/**
 * @fileoverview RepoKeel CLI — Lifecycle commands: github, skill, launch (i18n lives in commands-i18n.js).
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { detectProject } from '@repokeel/core';
import { checkGitHubAuth, getLocalTopics, getGitRemoteUrl, generateLaunchPlaybook } from '@repokeel/lifecycle';
import { c } from './colors.js';

export async function cmdGithub(parsed, targetDir) {
  console.log(`\n${c.cyan}${c.bold}RepoKeel GitHub Automation Bridge${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  const auth = checkGitHubAuth();
  console.log(`Status: ${auth.authenticated ? c.green + 'AUTHENTICATED' : c.yellow + 'UNAUTHENTICATED'}${c.reset}`);
  console.log(`Method: ${auth.method} (${auth.details})`);
  if (auth.user) console.log(`User:   ${auth.user}`);

  const remoteUrl = getGitRemoteUrl(targetDir);
  console.log(`Remote: ${remoteUrl ? c.cyan + remoteUrl + c.reset : c.gray + 'No remote origin configured' + c.reset}`);

  const topics = await getLocalTopics(targetDir);
  if (topics.length > 0) {
    console.log(`Topics: ${topics.join(', ')}`);
  }
  console.log('');
}

export async function cmdSkill(parsed, targetDir) {
  const installer = await import('../../repokeel/scripts/install-skill.js');
  if (parsed.subcommand === 'install' && parsed.flags.yes) {
    await installer.installSkill();
  } else if (parsed.subcommand === 'install') {
    installer.printPlan();
  } else {
    console.log(installer.USAGE);
  }
}

export { cmdI18n } from './commands-i18n.js';

export async function cmdLaunch(parsed, targetDir) {
  console.log(`\n${c.cyan}${c.bold}RepoKeel Launch Playbook & Distribution Sequence${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  
  const evidence = await detectProject(targetDir);
  const remoteUrl = await getGitRemoteUrl(targetDir);
  const localTopics = await getLocalTopics(targetDir);
  const preset = parsed.options.preset || 'library';
  
  const playbook = generateLaunchPlaybook({
    name: evidence.name,
    description: evidence.description,
    preset,
    topics: localTopics,
    repoUrl: remoteUrl || `https://github.com/owner/${evidence.name}`
  });

  if (parsed.flags.write) {
    const docsDir = path.join(targetDir, 'docs');
    await fs.mkdir(docsDir, { recursive: true });
    const targetFile = path.join(docsDir, 'launch-playbook.md');
    await fs.writeFile(targetFile, playbook, 'utf8');
    console.log(`\n${c.green}✓ Successfully generated:${c.reset} docs/launch-playbook.md`);
    console.log(`${c.dim}Action plan ready for 4-phase rollout across 300+ distribution channels.${c.reset}\n`);
  } else {
    console.log(playbook);
    console.log(`\n${c.yellow}Run \`repokeel launch --write\` to persist this playbook to docs/launch-playbook.md.${c.reset}\n`);
  }
}
