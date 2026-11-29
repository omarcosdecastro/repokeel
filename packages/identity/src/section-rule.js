/**
 * @fileoverview RepoKeel Reusable Section Rule SVG Generator
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { DEFAULT_THEME } from './theme.js';

/**
 * Generates an elegant SVG horizontal rule divider.
 * @param {typeof DEFAULT_THEME} [theme]
 * @returns {string} SVG markup
 */
export function renderSectionRuleSvg(theme = DEFAULT_THEME) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 4" width="100%" height="4">
  <defs>
    <linearGradient id="ruleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.border}" stop-opacity="0.1"/>
      <stop offset="15%" stop-color="${theme.accent}" stop-opacity="0.8"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.9"/>
      <stop offset="85%" stop-color="${theme.accent}" stop-opacity="0.8"/>
      <stop offset="100%" stop-color="${theme.border}" stop-opacity="0.1"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="2" y="1" rx="1" fill="url(#ruleGrad)"/>
</svg>
`;
}
