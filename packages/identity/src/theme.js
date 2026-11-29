/**
 * @fileoverview RepoKeel Theme & Palette System
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

export const DEFAULT_THEME = {
  bg: '#090d16',
  surface: '#0f172a',
  border: '#1e293b',
  borderHighlight: '#334155',
  textPrimary: '#f8fafc',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',
  accent: '#0ea5e9', // RepoKeel Azure
  accentGlow: 'rgba(14, 165, 233, 0.15)',
  accentGreen: '#10b981',
  fontDisplay: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif",
  fontMono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
};

/**
 * Extracts or derives a theme based on project evidence.
 * @param {import('@repokeel/core').ProjectEvidence} [evidence]
 * @returns {typeof DEFAULT_THEME}
 */
export function extractTheme(evidence) {
  // Can derive accent from manifest or package name
  const theme = { ...DEFAULT_THEME };
  if (evidence && evidence.manifestType === 'rust') {
    theme.accent = '#f97316'; // Rust orange
    theme.accentGlow = 'rgba(249, 115, 22, 0.15)';
  } else if (evidence && evidence.manifestType === 'go') {
    theme.accent = '#00add8'; // Go cyan
    theme.accentGlow = 'rgba(0, 173, 216, 0.15)';
  } else if (evidence && evidence.manifestType === 'python') {
    theme.accent = '#3b82f6'; // Python blue
    theme.accentGlow = 'rgba(59, 130, 246, 0.15)';
  }
  return theme;
}
