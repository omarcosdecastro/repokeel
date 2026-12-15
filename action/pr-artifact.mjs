// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import fs from 'node:fs';
import path from 'node:path';
import { contains } from './checkout.mjs';
import { artifactGitView, closeGitView } from './codemap-git.mjs';
import { report } from '../packages/cli/src/commands-pr-artifact.js';

const name = 'repokeel-action-diff';
const sha = /^[a-f0-9]{40}$/;
const positive = value => Number.isSafeInteger(value) && value > 0;

export async function publishPrArtifact({ env = process.env, fetchImpl = globalThis.fetch, cwd = process.cwd() } = {}) {
  try {
    const token = env['INPUT_GITHUB-TOKEN'];
    const repo = env.GITHUB_REPOSITORY;
    if (env.GITHUB_EVENT_NAME !== 'pull_request' || env.GITHUB_SERVER_URL !== 'https://github.com' ||
        env.GITHUB_API_URL !== 'https://api.github.com' || !token || !/^[!-~]{1,4096}$/.test(token) ||
        !/^[a-zA-Z0-9-]{1,39}\/(?!\.{1,2}$)[a-zA-Z0-9_.-]{1,100}$/.test(repo)) throw new Error();
    if (!path.isAbsolute(env.GITHUB_EVENT_PATH)) throw new Error();
    const file = fs.realpathSync.native(env.GITHUB_EVENT_PATH);
    const stat = fs.statSync(file);
    cwd = fs.realpathSync.native(cwd);
    if (contains(cwd, file) || !stat.isFile() || stat.size > 25 * 1024 * 1024) throw new Error();
    const { number, pull_request: pr } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const base = pr.base.sha;
    const head = pr.head.sha;
    if (!positive(number) || typeof base !== 'string' || typeof head !== 'string' || !sha.test(base) || !sha.test(head)) throw new Error();

    function check(current) {
      if (current.state !== 'open' || current.base.sha !== base || current.head.sha !== head ||
          (current.number !== undefined && current.number !== number) ||
          [current.base, current.head].some(side => side.repo.full_name !== repo || (side.repo.fork !== undefined && side.repo.fork !== false))) throw new Error();
    }
    check(pr);
    let body;
    try {
      body = report({ base, head, cwd }, artifactGitView(cwd));
    } finally {
      closeGitView();
    }

    const url = 'https://api.github.com/repos/' + repo + '/pulls/' + number;
    async function request(suffix = '', data) {
      const response = await fetchImpl(url + suffix, {
        method: data ? 'PUT' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error();
      return response.json();
    }
    check(await request());
    const payload = { type: 'generic', body, commit_oid: head };
    const saved = await request('/artifacts/' + name, payload);
    if (!positive(saved.number)) throw new Error();
    const { artifact } = await request('/artifacts/' + saved.number);
    if (artifact.name !== name || artifact.type !== payload.type ||
        artifact.body !== body || artifact.commit_oid !== head) throw new Error();
    check(await request());
    return 'verified';
  } catch {
    throw new Error('PR artifact publication or verification failed.');
  }
}
