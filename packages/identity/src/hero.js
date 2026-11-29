/**
 * @fileoverview RepoKeel Deterministic Hero SVG Generator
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
 * Generates an editable, GitHub-safe SVG Hero banner.
 * @param {Object} options
 * @param {string} options.title Project Name
 * @param {string} [options.tagline] Tagline or one-liner
 * @param {string} [options.domainBadge] Domain pill badge
 * @param {string} [options.footer] Bottom line; defaults to the project title. Never RepoKeel's own branding.
 * @param {typeof DEFAULT_THEME} [options.theme]
 * @returns {string} Clean SVG markup
 */
export function renderHeroSvg(options) {
  const title = escapeXml(options.title || 'PROJECT');
  const tagline = escapeXml(options.tagline || '');
  const badge = escapeXml(options.domainBadge || 'REPOSITORY');
  const footer = escapeXml((options.footer ?? options.title ?? '').toUpperCase());
  const theme = options.theme || DEFAULT_THEME;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320" width="100%" height="auto" role="img" aria-label="${title}${tagline ? ': ' + tagline : ''}">
  <title>${title}${tagline ? ' — ' + tagline : ''}</title>
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bg}"/>
      <stop offset="100%" stop-color="${theme.surface}"/>
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.accent}"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
    <pattern id="subtleGrid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${theme.border}" stroke-width="0.75" opacity="0.6"/>
    </pattern>
  </defs>

  <!-- Container -->
  <rect width="1200" height="320" rx="16" fill="url(#bgGrad)"/>
  <rect width="1200" height="320" rx="16" fill="url(#subtleGrid)"/>
  <rect x="1" y="1" width="1198" height="318" rx="15" fill="none" stroke="${theme.borderHighlight}" stroke-width="1.5"/>

  <!-- Top Accent Bar -->
  <rect x="40" y="36" width="60" height="4" rx="2" fill="url(#accentGrad)"/>

  <!-- Domain Badge -->
  <g transform="translate(120, 26)">
    <rect width="240" height="24" rx="12" fill="${theme.surface}" stroke="${theme.borderHighlight}" stroke-width="1"/>
    <circle cx="14" cy="12" r="4" fill="${theme.accent}"/>
    <text x="26" y="16" font-family="${theme.fontMono}" font-size="11" font-weight="600" fill="${theme.textSecondary}" letter-spacing="1">${badge}</text>
  </g>

  <!-- Geometric Mark (Emblem) -->
  <g transform="translate(1040, 80)" opacity="0.85">
    <path d="M 0 0 L 80 40 L 0 160 L -40 80 Z" fill="none" stroke="${theme.accent}" stroke-width="2"/>
    <path d="M 0 40 L 40 60 L 0 120 L -20 80 Z" fill="${theme.accentGlow}" stroke="${theme.borderHighlight}" stroke-width="1"/>
    <circle cx="0" cy="40" r="3" fill="${theme.accent}"/>
    <circle cx="80" cy="40" r="3" fill="${theme.accent}"/>
    <circle cx="0" cy="160" r="3" fill="${theme.accent}"/>
  </g>

  <!-- Title & Tagline -->
  <text x="60" y="145" font-family="${theme.fontDisplay}" font-size="52" font-weight="800" fill="${theme.textPrimary}" letter-spacing="-1">${title}</text>
  <text x="60" y="200" font-family="${theme.fontDisplay}" font-size="20" font-weight="400" fill="${theme.textSecondary}">${tagline}</text>

  <!-- Bottom Details -->
  <line x1="60" y1="250" x2="980" y2="250" stroke="${theme.border}" stroke-width="1"/>
  <text x="60" y="280" font-family="${theme.fontMono}" font-size="12" fill="${theme.textMuted}">${footer}</text>
</svg>
`;
}
