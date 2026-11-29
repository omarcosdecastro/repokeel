/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkGitHubAuth, getLocalTopics, getGitRemoteUrl } from '../src/github-bridge.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../../');

test('packages/lifecycle: checkGitHubAuth returns a structured auth status', () => {
  const status = checkGitHubAuth();
  assert.ok(typeof status.authenticated === 'boolean');
  assert.ok(['gh-cli', 'token', 'none'].includes(status.method));
  assert.ok(typeof status.details === 'string');
});

test('packages/lifecycle: getLocalTopics parses .github/topics.json', async () => {
  const topics = await getLocalTopics(rootDir);
  assert.ok(Array.isArray(topics));
  assert.ok(topics.includes('developer-tools'));
  assert.ok(topics.includes('repository-management'));
});

test('packages/lifecycle: getGitRemoteUrl handles absence of remote gracefully', () => {
  const url = getGitRemoteUrl(rootDir);
  // May be null or string depending on local git config, but should not throw
  assert.ok(url === null || typeof url === 'string');
});
