/**
 * @fileoverview Social preview card (Open Graph image) for GitHub's "Social preview" setting.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * GitHub shows this card when a repository link is shared. GitHub's docs ask for a PNG, JPG or
 * GIF under 1 MB, at least 640x320 and best at 1280x640, with a solid background because many
 * platforms render it on dark mode. GitHub has no API to upload it: a person uploads it in
 * Settings > Social preview. This module draws the SVG source and checks the PNG that a local
 * rasterizer produced; it never claims an upload happened.
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_THEME } from './theme.js';

export const SOCIAL_PREVIEW = { width: 1280, height: 640, maxBytes: 1024 * 1024 };

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Greedy word wrap by character budget; the last kept line ends with an ellipsis when text is cut. */
export function wrapText(text, maxChars, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length <= maxChars) { line = next; continue; }
    if (line) lines.push(line);
    line = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
    if (lines.length === maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  const used = lines.join(' ').replace(/…$/, '').split(/\s+/).filter(Boolean).length;
  if (used < words.length && lines.length) lines[lines.length - 1] = lines[lines.length - 1].replace(/[.,;:]?$/, '…');
  return lines;
}

/**
 * @param {{title: string, tagline?: string, owner?: string, facts?: string[], theme?: object}} options
 * @returns {string} SVG, 1280x640, solid background, text inside a 80 px safe margin
 */
export function renderSocialPreviewSvg(options = {}) {
  const theme = options.theme || DEFAULT_THEME;
  const { width: W, height: H } = SOCIAL_PREVIEW;
  const title = String(options.title || 'project');
  const titleSize = Math.max(56, Math.min(112, Math.floor(1120 / Math.max(1, title.length * 0.58))));
  // Three lines: two cut a one-sentence pitch before its point ("...so the CI state only what the code proves").
  const tagLines = wrapText(options.tagline, 46, 3);
  const facts = (options.facts || []).filter(Boolean).slice(0, 4);
  const owner = options.owner ? `${options.owner} / ` : '';
  const tagSvg = tagLines.map((l, i) =>
    `<text x="80" y="${330 + i * 50}" font-family="${theme.fontDisplay}" font-size="38" fill="${theme.textSecondary}">${esc(l)}</text>`).join('\n  ');
  let x = 80;
  const pills = facts.map((f) => {
    const w = Math.round(String(f).length * 13 + 40);
    const out = `<g transform="translate(${x}, 500)"><rect width="${w}" height="52" rx="26" fill="${theme.surface}" stroke="${theme.borderHighlight}" stroke-width="2"/><text x="${w / 2}" y="34" text-anchor="middle" font-family="${theme.fontMono}" font-size="22" fill="${theme.textPrimary}">${esc(f)}</text></g>`;
    x += w + 16;
    return x > W - 80 ? '' : out;
  }).join('\n  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}${tagLines.length ? ': ' + esc(tagLines.join(' ')) : ''}">
  <rect width="${W}" height="${H}" fill="${theme.bg}"/>
  <rect x="0" y="0" width="${W}" height="10" fill="${theme.accent}"/>
  <text x="80" y="140" font-family="${theme.fontMono}" font-size="28" fill="${theme.textMuted}">${esc(owner)}</text>
  <text x="80" y="250" font-family="${theme.fontDisplay}" font-size="${titleSize}" font-weight="800" fill="${theme.textPrimary}">${esc(title)}</text>
  ${tagSvg}
  ${pills}
</svg>
`;
}

/**
 * Reads width and height from a PNG header. Returns null for anything that is not a PNG.
 * @param {Uint8Array} buf
 */
export function pngInfo(buf) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!buf || buf.length < 24 || sig.some((b, i) => buf[i] !== b)) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (String.fromCharCode(...buf.slice(12, 16)) !== 'IHDR') return null;
  return { width: view.getUint32(16), height: view.getUint32(20), bytes: buf.length };
}

/**
 * Checks a rasterized card against GitHub's limits.
 * @returns {{ok: boolean, problems: string[], info: object|null}}
 */
export function checkSocialPreviewPng(buf) {
  const info = pngInfo(buf);
  const problems = [];
  if (!info) return { ok: false, problems: ['not a PNG file'], info };
  if (info.bytes >= SOCIAL_PREVIEW.maxBytes) problems.push(`file is ${info.bytes} bytes; GitHub needs under 1 MB`);
  if (info.width < 640 || info.height < 320) problems.push(`${info.width}x${info.height} is below GitHub's 640x320 minimum`);
  if (Math.abs(info.width / info.height - 2) > 0.02) problems.push(`${info.width}x${info.height} is not 2:1; GitHub crops it`);
  return { ok: problems.length === 0, problems, info };
}

const CHROMIUM_BINARIES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'
];

/**
 * Rasterizers tried in order. Each entry is argv only, never a shell string.
 * A headless Chromium browser renders the fonts and weights the SVG names; `sips` (macOS) keeps the
 * size but falls back to a plain font. `qlmanage` is left out: it makes a square, zoomed thumbnail.
 * @param {string} svgPath
 * @param {string} pngPath
 * @param {string} profileDir empty throwaway folder for the browser profile, never the user's own
 */
export function rasterizerCandidates(svgPath, pngPath, profileDir) {
  const svgUrl = pathToFileURL(svgPath).href;
  return [
    { tool: 'rsvg-convert', argv: ['rsvg-convert', '-w', '1280', '-h', '640', '-o', pngPath, svgPath] },
    { tool: 'magick', argv: ['magick', '-background', 'none', '-density', '96', svgPath, '-resize', '1280x640!', pngPath] },
    { tool: 'inkscape', argv: ['inkscape', svgPath, '--export-type=png', `--export-filename=${pngPath}`, '-w', '1280', '-h', '640'] },
    ...CHROMIUM_BINARIES.map((bin) => ({
      tool: path.basename(bin),
      argv: [bin, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
        '--disable-extensions', '--force-device-scale-factor=1', `--user-data-dir=${profileDir}`,
        '--window-size=1280,640', `--screenshot=${pngPath}`, svgUrl]
    })),
    { tool: 'sips', argv: ['sips', '-s', 'format', 'png', svgPath, '--out', pngPath] }
  ];
}
