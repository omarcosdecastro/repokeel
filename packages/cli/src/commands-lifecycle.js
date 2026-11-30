/**
 * @fileoverview RepoKeel CLI — Lifecycle commands: github, skill, launch (i18n lives in commands-i18n.js).
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { detectProject } from '@repokeel/core';
import { checkGitHubAuth, getLocalTopics, getGitRemoteUrl, generateLaunchPlaybook, shareableReference } from '@repokeel/lifecycle';
import { c } from './colors.js';

export async function cmdGithub(parsed, targetDir) {
  console.log(`\n${c.cyan}${c.bold}RepoKeel GitHub Automation Bridge${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  const auth = checkGitHubAuth();
  console.log(`Status: ${auth.authenticated ? c.green + 'AUTHENTICATED' : c.yellow + 'UNAUTHENTICATED'}${c.reset}`);
  console.log(`Method: ${auth.method} (${auth.details})`);
  if (auth.user) console.log(`User:   ${auth.user}`);

  const origin = getGitRemoteUrl(targetDir);
  const remoteUrl = shareableReference(origin);
  const unavailable = origin ? 'No shareable origin reference' : 'No remote origin configured';
  console.log(`Remote: ${remoteUrl ? c.cyan + remoteUrl + c.reset : c.gray + unavailable + c.reset}`);

  const topics = await getLocalTopics(targetDir);
  if (topics.length > 0) {
    console.log(`Topics: ${topics.join(', ')}`);
  }
  console.log('');
}

export async function cmdSkill([action, ...args]) {
  const installer = await import('../../repokeel/scripts/install-skill.js');
  if (action === 'install') return installer.runSkillInstaller(args);
  if (!action || ['help', '--help', '-h'].includes(action)) {
    console.log(installer.USAGE);
    return 0;
  }
  console.error('Expected repokeel skill install. Run repokeel skill --help for usage.');
  return 2;
}

export { cmdI18n } from './commands-i18n.js';

export async function cmdLaunch(parsed, targetDir) {
  console.log(`\n${c.cyan}${c.bold}RepoKeel Launch Playbook & Distribution Sequence${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  
  const evidence = await detectProject(targetDir);
  const remoteUrl = getGitRemoteUrl(targetDir);
  const localTopics = await getLocalTopics(targetDir);
  const preset = parsed.options.preset || 'library';
  
  const playbook = generateLaunchPlaybook({
    name: evidence.name,
    description: evidence.description,
    preset,
    topics: localTopics,
    repoUrl: remoteUrl || undefined
  });

  if (parsed.flags.write) {
    const docsDir = path.join(targetDir, 'docs');
    await fs.mkdir(docsDir, { recursive: true });
    const targetFile = path.join(docsDir, 'launch-playbook.md');
    await fs.writeFile(targetFile, playbook, 'utf8');
    console.log(`\n${c.green}✓ Successfully generated:${c.reset} docs/launch-playbook.md`);
    console.log(`${c.dim}Draft checklist ready. Review the facts and current channel rules before sharing.${c.reset}\n`);
  } else {
    console.log(playbook);
    console.log(`\n${c.yellow}Run \`repokeel launch --write\` to persist this playbook to docs/launch-playbook.md.${c.reset}\n`);
  }
}
