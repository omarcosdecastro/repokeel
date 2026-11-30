/**
 * @fileoverview RepoKeel Deterministic Proof-Strip SVG Generator
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { DEFAULT_THEME } from './theme.js';

/**
 * Escapes XML/SVG special characters.
 * @param {string} str 
 * @returns {string}
 */
function escapeXml(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * @typedef {Object} VerifiedSignal
 * @property {string} label e.g. "License"
 * @property {string} value e.g. "MIT"
 * @property {boolean} [verified=true]
 */

/**
 * Renders a verified proof strip SVG containing up to 5 verified signals.
 * @param {VerifiedSignal[]} signals
 * @param {typeof DEFAULT_THEME} [theme]
 * @returns {string} Clean SVG markup
 */
export function renderProofStripSvg(signals = [], theme = DEFAULT_THEME) {
  const activeSignals = signals.filter((signal) => signal.verified !== false).slice(0, 5);
  const title = activeSignals.map((signal) => `${signal.label}: ${signal.value}`).join(', ');
  const totalWidth = 960;
  const pillWidth = Math.floor((totalWidth - (activeSignals.length - 1) * 12) / Math.max(1, activeSignals.length));

  const pills = activeSignals.map((sig, index) => {
    const x = index * (pillWidth + 12);
    const label = escapeXml(sig.label.toUpperCase());
    const val = escapeXml(sig.value);

    return `  <g transform="translate(${x}, 4)">
    <rect width="${pillWidth}" height="40" rx="8" fill="${theme.surface}" stroke="${theme.borderHighlight}" stroke-width="1"/>
    <!-- Checkmark Icon -->
    <circle cx="20" cy="20" r="8" fill="${theme.accentGlow}"/>
    <path d="M 16 20 L 19 23 L 24 17" fill="none" stroke="${theme.accentGreen}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="36" y="17" font-family="${theme.fontMono}" font-size="9.5" font-weight="600" fill="${theme.textSecondary}" letter-spacing="0.5">${label}</text>
    <text x="36" y="30" font-family="${theme.fontDisplay}" font-size="12" font-weight="600" fill="${theme.textPrimary}">${val}</text>
  </g>`;
  }).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} 48" width="100%" height="auto" role="img" aria-labelledby="facts">
  <title id="facts">${escapeXml(title || 'Repository facts')}</title>
  <rect width="100%" height="100%" rx="8" fill="${theme.bg}" fill-opacity="0.5"/>
${pills}
</svg>
`;
}
