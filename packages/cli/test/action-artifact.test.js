// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishPrArtifact } from '../../../action/pr-artifact.mjs';

test('publish a pinned report and reject an unverified write', async t => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'report-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const cwd = path.join(tmp, 'repo');
  fs.mkdirSync(cwd);
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
    GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1'
  } }).trim();
  git('init', '-q');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.org');
  git('commit', '--allow-empty', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(cwd, 'PRIVATE.md'), 'PRIVATE');
  git('add', '.');
  git('commit', '-qm', 'PRIVATE');
  const head = git('rev-parse', 'HEAD');
  const repo = { full_name: 'example/project', fork: false };
  const pr = { number: 7, state: 'open', head: { sha: head, repo }, base: { sha: base, repo } };
  const env = {
    GITHUB_REPOSITORY: repo.full_name, GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_API_URL: 'https://api.github.com', GITHUB_SERVER_URL: 'https://github.com',
    GITHUB_EVENT_PATH: path.join(tmp, 'event.json'), 'INPUT_GITHUB-TOKEN': 'PRIVATE',
    GITHUB_WORKSPACE: cwd
  };
  const event = { number: 7, pull_request: pr, repository: repo, action: 'opened' };
  const save = value => fs.writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify(value));
  save(event);
  const expected = execFileSync(process.execPath, [fileURLToPath(new URL('../bin/repokeel.js', import.meta.url)),
    'pr', 'artifact', '--base', base, '--head', head], { cwd, encoding: 'utf8' });
  const url = 'https://api.github.com/repos/example/project/pulls/7';
  const name = 'repokeel-action-diff';
  let writes, calls;
  async function attempt(mode, overrides = {}) {
    writes = calls = 0;
    let artifact;
    const fetchImpl = async (request, opts) => {
      calls++;
      assert.equal(opts.redirect, 'error');
      if (String(request) === url) {
        if (mode === 'stale' || (mode === 'race' && writes)) return Response.json({ ...pr, head: pr.base });
        return Response.json(pr);
      }
      if (opts.method === 'PUT') {
        assert.equal(String(request), url + '/artifacts/' + name);
        assert.doesNotMatch(opts.body, /PRIVATE/);
        writes++;
        if (mode === 'denied') return new Response('PRIVATE', { status: 403 });
        artifact = { ...JSON.parse(opts.body), name, number: 1 };
        assert.equal(artifact.type, 'generic');
        assert.equal(artifact.commit_oid, head);
        assert.equal(artifact.body, expected);
        return Response.json(artifact, { status: 201 });
      }
      assert.equal(String(request), url + '/artifacts/1');
      if (mode === 'text') artifact.body += '\n';
      if (mode === 'commit') artifact.commit_oid = base;
      return Response.json({ artifact });
    };
    return publishPrArtifact({ cwd, env: { ...env, ...overrides }, fetchImpl });
  }
  assert.equal(await attempt('ok'), 'verified');
  assert.equal(writes, 1);
  for (const mode of ['denied', 'race', 'text', 'commit', 'stale']) {
    await assert.rejects(attempt(mode));
    assert.equal(writes, mode === 'stale' ? 0 : 1);
  }
  for (const overrides of [{ GITHUB_EVENT_NAME: 'pull_request_target' }, { GITHUB_API_URL: 'https://example.invalid' }, { 'INPUT_GITHUB-TOKEN': '' }]) {
    await assert.rejects(attempt('ok', overrides));
    assert.equal(calls, 0);
  }
  save({ ...event, pull_request: { ...pr, head: { sha: head, repo: { full_name: 'fork/project', fork: true } } } });
  await assert.rejects(attempt('ok'));
  assert.equal(calls, 0);
});
