/**
 * @fileoverview Browser snippet that uploads a committed social preview card.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * GitHub has no API for the social preview, and "Upload an image" opens a native file dialog that
 * browser automation cannot reach. The snippet runs on the repository's Settings page, in a browser
 * where the owner is already signed in. It fetches the PNG from the pushed commit, refuses it unless
 * its SHA-256 matches the local file, and hands it to GitHub's own upload input. It never reads or
 * types credentials. Verify afterwards with the GraphQL fields in SOCIAL_UPLOAD_VERIFY_QUERY.
 */

const OWNER_OR_REPO = /^[A-Za-z0-9_.-]{1,100}$/;
const SHA1_HEX = /^[0-9a-f]{40}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
// Spaces are fine (the URL encodes each segment); quotes, backslashes and ".." never reach the snippet.
const SAFE_PATH = /^(?![/ ])(?!.*\.\.)[A-Za-z0-9_. /-]{1,300}\.png$/;

/** GraphQL query that proves the upload: the flag and the URL of the image GitHub now serves. */
export const SOCIAL_UPLOAD_VERIFY_QUERY =
  'query($owner:String!,$name:String!){repository(owner:$owner,name:$name){usesCustomOpenGraphImage openGraphImageUrl}}';

/**
 * @param {{owner: string, repo: string, commit: string, file: string, sha256: string}} opts
 * @returns {string} JavaScript for the Settings page console or a browser automation tool
 * @throws {Error} when any value is malformed, so nothing untrusted reaches the snippet text
 */
export function renderSocialUploadSnippet(opts = {}) {
  const { owner, repo, commit, file, sha256 } = opts;
  const bad = [];
  if (!OWNER_OR_REPO.test(owner || '')) bad.push('owner');
  if (!OWNER_OR_REPO.test(repo || '') || /^\.+$/.test(repo || '')) bad.push('repo');
  if (!SHA1_HEX.test(commit || '')) bad.push('commit (40 lowercase hex)');
  if (!SAFE_PATH.test(file || '')) bad.push('file (relative .png path)');
  if (!SHA256_HEX.test(sha256 || '')) bad.push('sha256 (64 lowercase hex)');
  if (bad.length) throw new Error(`invalid ${bad.join(', ')}`);
  const url = `https://raw.githubusercontent.com/${owner}/${repo}/${commit}/${file.split('/').map(encodeURIComponent).join('/')}`;
  return `// Run on https://github.com/${owner}/${repo}/settings while signed in as an admin.
(async () => {
  if (location.host !== 'github.com' || location.pathname !== '/${owner}/${repo}/settings') {
    return 'open https://github.com/${owner}/${repo}/settings first';
  }
  const input = document.getElementById('repo-image-file-input');
  if (!input) return 'no social preview input: the page changed or you are not an admin';
  const res = await fetch('${url}');
  if (!res.ok) return 'fetch failed: HTTP ' + res.status + ' (push the commit first)';
  const buf = await res.arrayBuffer();
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== '${sha256}') return 'refused: the pushed file is not the local one (' + hex + ')';
  const dt = new DataTransfer();
  dt.items.add(new File([buf], '${file.split('/').pop()}', { type: 'image/png' }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return 'handed to GitHub: ' + buf.byteLength + ' bytes, sha256 ' + hex;
})();
`;
}
