/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { collectGithubSettings, checkGithubSettings, unknownSettings } from '../src/github-settings.js';
import { parseRepoSlug, untrustedText, stripUnsafe } from '../src/gh-runner.js';

const ok = (data) => ({ ok: true, data, status: 'ok' });
const no = (status) => ({ ok: false, status, error: status });

function fakeRun(table) {
  const calls = [];
  const run = (args) => {
    calls.push(args.join(' '));
    for (const [needle, res] of table) if (args.join(' ').includes(needle)) return res;
    return no('not-found');
  };
  return { run, calls };
}

const goodRepo = {
  description: 'Lints commit messages for small teams.', homepage: 'https://example.com', topics: ['git', 'cli', 'lint'],
  license: { spdx_id: 'MIT' }, default_branch: 'main', has_discussions: true, delete_branch_on_merge: true, archived: false, fork: false,
  security_and_analysis: { secret_scanning: { status: 'enabled' }, secret_scanning_push_protection: { status: 'enabled' } }
};
const ids = (f) => f.map((x) => x.id).sort();

test('gh-runner: parseRepoSlug accepts slugs, URLs and remotes; rejects junk', () => {
  assert.strictEqual(parseRepoSlug('cli/cli'), 'cli/cli');
  assert.strictEqual(parseRepoSlug('https://github.com/cli/cli.git'), 'cli/cli');
  assert.strictEqual(parseRepoSlug('git@github.com:owner/my.repo.git'), 'owner/my.repo');
  assert.strictEqual(parseRepoSlug('https://github.com/a/b/pull/3'), 'a/b');
  for (const bad of ['', 'nope', 'a/../b', '-x/y', 'a/b c', 'x'.repeat(301)]) assert.strictEqual(parseRepoSlug(bad), null, bad);
});

test('gh-runner: untrustedText strips bidi and control characters and caps length', () => {
  assert.strictEqual(untrustedText('fix\u202e evil\u0007 title'), 'fix evil title');
  assert.strictEqual(untrustedText('a'.repeat(10), 5), 'aaaa\u2026');
  assert.strictEqual(stripUnsafe('line1\nline2\u200b\t!'), 'line1\nline2\t!');
});

test('github-settings: a well-kept repository has no findings', () => {
  const { run } = fakeRun([
    ['graphql', ok({ data: { repository: { usesCustomOpenGraphImage: true, isSecurityPolicyEnabled: true } } })],
    ['community/profile', ok({ health_percentage: 100, files: { readme: {}, contributing: {}, code_of_conduct: {}, issue_template: {}, pull_request_template: {} } })],
    ['private-vulnerability-reporting', ok({ enabled: true })],
    ['rules/branches', ok([{ type: 'pull_request' }, { type: 'non_fast_forward' }, { type: 'required_status_checks' }])],
    ['branches/main', ok({ protected: true })],
    ['rulesets', ok([{ target: 'tag', enforcement: 'active' }])],
    ['releases', ok([{ tag_name: 'v1.0.0', immutable: true, draft: false }])],
    ['repos/o/r', ok(goodRepo)]
  ]);
  const facts = collectGithubSettings('o/r', run);
  assert.deepStrictEqual(checkGithubSettings(facts, { stage: 'governed' }), []);
});

test('github-settings: gaps become findings with a fix; stage filters the strict ones', () => {
  const repo = { ...goodRepo, description: '', topics: [], homepage: null, license: null, has_discussions: false, delete_branch_on_merge: false };
  const { run } = fakeRun([
    ['graphql', ok({ data: { repository: { usesCustomOpenGraphImage: false, isSecurityPolicyEnabled: false } } })],
    ['private-vulnerability-reporting', ok({ enabled: false })],
    ['rules/branches', ok([])],
    ['branches/main', ok({ protected: false })],
    ['rulesets', ok([])],
    ['releases', ok([{ tag_name: 'v1.0.0', immutable: false, draft: false }])],
    ['repos/o/r', ok(repo)]
  ]);
  const facts = collectGithubSettings('o/r', run);
  const pub = checkGithubSettings(facts, { stage: 'public' });
  assert.deepStrictEqual(ids(pub), ['GH_KEEP_MERGED_BRANCHES', 'GH_NO_DESCRIPTION', 'GH_NO_HOMEPAGE', 'GH_NO_LICENSE', 'GH_NO_PRIVATE_REPORTING', 'GH_NO_SECURITY_POLICY', 'GH_NO_SOCIAL_PREVIEW', 'GH_NO_TOPICS', 'GH_RELEASE_MUTABLE']);
  assert.ok(pub.every((f) => f.fix && f.message));
  const gov = ids(checkGithubSettings(facts, { stage: 'governed' }));
  for (const id of ['GH_NO_PR_RULE', 'GH_BRANCH_REWRITABLE', 'GH_NO_REQUIRED_CHECKS', 'GH_TAGS_UNPROTECTED', 'GH_NO_DISCUSSIONS']) assert.ok(gov.includes(id), id);
  // Seed stage keeps only errors.
  assert.deepStrictEqual(ids(checkGithubSettings(facts, { stage: 'seed' })).filter((i) => !['GH_NO_DESCRIPTION', 'GH_NO_LICENSE'].includes(i)), ['GH_NO_TOPICS']);
});

test('github-settings: hidden is unknown, never off', () => {
  const repo = { ...goodRepo, security_and_analysis: null, delete_branch_on_merge: null };
  const { run } = fakeRun([
    ['private-vulnerability-reporting', no('forbidden')],
    ['rules/branches', ok([])],
    ['branches/main', ok({ protected: true })],
    ['repos/o/r', ok(repo)]
  ]);
  const facts = collectGithubSettings('o/r', run);
  const found = ids(checkGithubSettings(facts, { stage: 'governed' }));
  for (const id of ['GH_NO_PRIVATE_REPORTING', 'GH_SECRET_SCANNING_OFF', 'GH_KEEP_MERGED_BRANCHES', 'GH_NO_PR_RULE', 'GH_NO_REQUIRED_CHECKS', 'GH_NO_SOCIAL_PREVIEW']) {
    assert.ok(!found.includes(id), `${id} must not fire on hidden data`);
  }
  const unknown = unknownSettings(facts).join(' | ');
  assert.match(unknown, /secret scanning/);
  assert.match(unknown, /private vulnerability reporting/);
  assert.match(unknown, /classic protection/);
});

test('github-settings: an unreadable repository is one error, and no other call is made', () => {
  const { run, calls } = fakeRun([]);
  const facts = collectGithubSettings('o/r', run);
  assert.deepStrictEqual(ids(checkGithubSettings(facts)), ['GH_REPO_UNREADABLE']);
  assert.strictEqual(calls.length, 1);
});
