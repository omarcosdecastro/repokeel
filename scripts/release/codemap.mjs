// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { codemapFolder, readCodemapFile, deriveMismatches, renderCodemapHtml } from '../../packages/core/src/codemap.js';
import { repo, Stop } from './state.mjs';

// A lock can agree with an HTML page built using a private checkout label.
// Reconstruct the expected page with the publisher's pinned project identity.
export function verifyReleaseMap(root) {
  try {
    const dir = codemapFolder(root);
    const map = JSON.parse(readCodemapFile(dir, 'codemap.json'));
    const lock = JSON.parse(readCodemapFile(dir, 'codemap.lock'));
    const html = readCodemapFile(dir, 'codemap.html');
    const name = repo.split('/')[1];
    const { page } = renderCodemapHtml(map, deriveMismatches(map), lock, name);
    if (html.equals(Buffer.from(page))) return;
  } catch {
    // Parser and filesystem diagnostics may contain private inputs.
  }
  throw new Stop('Unexpected release codemap. Rebuild with the canonical project name.');
}
