/**
 * CLI Command: repokeel identity social --upload-snippet [--file assets/social-preview.png]
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Prints the browser snippet that uploads the committed card, after proving the PNG passes GitHub's
 * limits, is committed unchanged and is on the remote. It changes nothing itself.
 * Exit 0 snippet printed, 1 a precondition failed, 2 bad input.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { checkSocialPreviewPng, renderSocialUploadSnippet, SOCIAL_UPLOAD_VERIFY_QUERY } from '@repokeel/identity';
import { parseGithubRemote } from '@repokeel/lifecycle';
import { c } from './colors.js';

const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

export { parseGithubRemote };

export function originContainsCommit(targetDir, commit) {
  try {
    return Boolean(git(targetDir, [
      'for-each-ref', '--count=1', '--format=%(refname)', '--contains', commit, 'refs/remotes/origin/'
    ]));
  } catch {
    return false;
  }
}

export function cmdSocialUploadSnippet(parsed, targetDir) {
  const file = String(parsed.options.file || 'assets/social-preview.png').split(path.sep).join('/');
  const fail = (msg) => { console.log(`${c.red}not ready:${c.reset} ${msg}`); return 1; };
  if (!/\.png$/i.test(file) || file.startsWith('/') || file.includes('..')) {
    console.log(`${c.red}--file must be a relative .png path inside the repository${c.reset}`);
    return 2;
  }
  let buf;
  try { buf = fs.readFileSync(path.join(targetDir, file)); } catch { return fail(`${file} not found; run repokeel identity social first`); }
  const check = checkSocialPreviewPng(buf);
  if (!check.ok) return fail(`${file}: ${check.problems.join('; ')}`);

  let remote; let commit;
  try {
    remote = parseGithubRemote(git(targetDir, ['remote', 'get-url', 'origin']));
    git(targetDir, ['ls-files', '--error-unmatch', '--', file]);
    if (git(targetDir, ['status', '--porcelain', '--', file])) return fail(`${file} has uncommitted changes; commit and push it`);
    commit = git(targetDir, ['log', '-1', '--format=%H', '--', file]);
  } catch {
    return fail(`${file} is not committed in a git repository with an origin remote`);
  }
  if (!remote) return fail('origin is not a github.com repository');
  if (!originContainsCommit(targetDir, commit)) {
    return fail(`commit ${commit.slice(0, 7)} is not on the remote yet or origin could not be verified. Fetch origin and retry.`);
  }

  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const snippet = renderSocialUploadSnippet({ ...remote, commit, file, sha256 });
  const { owner, repo } = remote;
  console.log(`${c.green}ready${c.reset} ${file} (${check.info.width}x${check.info.height}, ${buf.length} bytes) at ${commit.slice(0, 7)}, sha256 ${sha256}`);
  console.log(`
1. The repository owner signs in to GitHub in the browser you control. Never type their password.
2. Open https://github.com/${owner}/${repo}/settings and run this snippet on that page:

${snippet}
3. Verify (the URL must serve the same sha256):
   gh api graphql -f query='${SOCIAL_UPLOAD_VERIFY_QUERY}' -f owner=${owner} -f name=${repo}
   curl -sSL "<openGraphImageUrl>" | shasum -a 256
4. repokeel github check --repo ${owner}/${repo} no longer reports GH_NO_SOCIAL_PREVIEW.`);
  return 0;
}
