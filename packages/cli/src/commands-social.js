/**
 * CLI Command: repokeel identity social
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * Writes assets/social-preview.svg (1280x640) and, when a local rasterizer exists, a PNG that it
 * checks against GitHub's limits. GitHub has no API for the social preview: the owner uploads it,
 * by hand or with the --upload-snippet browser snippet (commands-social-upload.js).
 * Exit 0 card written (PNG checked or rasterizer missing), 1 PNG failed the check.
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { detectProject } from '@repokeel/core';
import { extractTheme, renderSocialPreviewSvg, checkSocialPreviewPng, rasterizerCandidates, deriveProofSignals } from '@repokeel/identity';
import { c } from './colors.js';
import { cmdSocialUploadSnippet } from './commands-social-upload.js';

function ownerOf(remote) {
  const m = /github\.com[:/]([^/]+)\/[^/]+?(?:\.git)?$/.exec(remote || '');
  return m ? m[1] : '';
}

export async function cmdIdentitySocial(parsed, targetDir) {
  if (parsed.flags['upload-snippet']) return cmdSocialUploadSnippet(parsed, targetDir);
  const outDir = parsed.options.out ? path.resolve(parsed.options.out) : path.join(targetDir, 'assets');
  const evidence = await detectProject(targetDir);
  const name = evidence.name || path.basename(targetDir);
  const facts = deriveProofSignals(evidence).map((s) => s.value).slice(0, 3);
  const svg = renderSocialPreviewSvg({
    title: name,
    tagline: evidence.description || '',
    owner: ownerOf(evidence.gitRemote),
    facts,
    theme: extractTheme(evidence)
  });
  await fs.mkdir(outDir, { recursive: true });
  const svgPath = path.join(outDir, 'social-preview.svg');
  const pngPath = path.join(outDir, 'social-preview.png');
  await fs.writeFile(svgPath, svg, 'utf8');
  console.log(`${c.green}wrote${c.reset} ${path.relative(targetDir, svgPath) || svgPath} (1280x640)`);
  if (!evidence.description) console.log(`  ${c.yellow}no description found:${c.reset} the card shows only the name; add one to the manifest or README`);

  if (parsed.flags['no-png']) return 0;
  // A throwaway browser profile, so a headless browser never opens the user's own profile.
  const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), 'repokeel-raster-'));
  let failed = 0;
  try {
    for (const cand of rasterizerCandidates(svgPath, pngPath, profileDir)) {
      await fs.rm(pngPath, { force: true });
      try {
        execFileSync(cand.argv[0], cand.argv.slice(1), { stdio: 'pipe', timeout: 60000 });
      } catch {
        continue;
      }
      let buf;
      try { buf = await fs.readFile(pngPath); } catch { continue; }
      const res = checkSocialPreviewPng(buf);
      const dims = res.info ? `${res.info.width}x${res.info.height}, ${res.info.bytes} bytes` : 'unreadable';
      if (res.ok) {
        console.log(`${c.green}wrote${c.reset} ${path.relative(targetDir, pngPath)} via ${cand.tool} (${dims})`);
        console.log(`  Next: commit and push it, then upload it in Settings > Social preview, or run`);
        console.log(`  repokeel identity social --upload-snippet for a signed-in browser.`);
        return 0;
      }
      failed++;
      console.log(`${c.yellow}PNG from ${cand.tool} failed the check${c.reset} (${dims}): ${res.problems.join('; ')}; trying the next tool`);
    }
  } finally {
    await fs.rm(profileDir, { recursive: true, force: true });
  }
  await fs.rm(pngPath, { force: true });
  if (failed) {
    console.log(`${c.red}no PNG passed the check${c.reset}; convert ${path.relative(targetDir, svgPath)} to a 1280x640 PNG under 1 MB by hand.`);
    return 1;
  }
  console.log(`  ${c.yellow}no rasterizer found${c.reset} (rsvg-convert, magick, inkscape, a Chromium browser or sips).`);
  console.log(`  Convert ${path.relative(targetDir, svgPath)} to a 1280x640 PNG under 1 MB, then upload it in Settings > Social preview.`);
  return 0;
}
