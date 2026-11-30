/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSocialUploadSnippet, SOCIAL_UPLOAD_VERIFY_QUERY } from '../src/social-upload.js';

const OK = { owner: 'octo-org', repo: 'my.repo', commit: 'a'.repeat(40), file: 'assets/social preview.png', sha256: 'b'.repeat(64) };

test('social upload snippet: pinned commit, hash gate, own page only, no credentials', () => {
  const js = renderSocialUploadSnippet(OK);
  assert.ok(js.includes(`https://raw.githubusercontent.com/octo-org/my.repo/${'a'.repeat(40)}/assets/social%20preview.png`), 'commit SHA, never a branch');
  assert.ok(js.includes(`hex !== '${'b'.repeat(64)}'`), 'refuses a file that is not the local one');
  assert.ok(js.includes("location.pathname !== '/octo-org/my.repo/settings'"));
  assert.ok(js.includes("getElementById('repo-image-file-input')"));
  assert.ok(!/password|cookie|token|localStorage/i.test(js));
  assert.doesNotThrow(() => new Function(js), 'the snippet is valid JavaScript');
  assert.match(SOCIAL_UPLOAD_VERIFY_QUERY, /usesCustomOpenGraphImage openGraphImageUrl/);
});

test('social upload snippet: malformed or hostile input never reaches the snippet text', () => {
  const cases = {
    owner: ["x');alert(1);//", '', 'a/b'],
    repo: ['..', "r'", 'x'.repeat(101)],
    commit: ['main', 'A'.repeat(40), 'a'.repeat(39)],
    file: ['/etc/x.png', '../x.png', 'a.svg', "a'.png", 'a/../b.png'],
    sha256: ['', 'g'.repeat(64), 'b'.repeat(63)]
  };
  for (const [key, values] of Object.entries(cases)) {
    for (const v of values) assert.throws(() => renderSocialUploadSnippet({ ...OK, [key]: v }), new RegExp(`invalid ${key}`), `${key}=${v}`);
  }
  assert.throws(() => renderSocialUploadSnippet(), /invalid owner, repo, commit/);
});
