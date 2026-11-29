/**
 * @fileoverview RepoKeel Jargon Filter & Buzzword Detector
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Common marketing jargon and concrete technical alternatives.
 */
export const JARGON_MAP = [
  { pattern: /\bblazing\s+fast\b/gi, suggestion: 'high-performance / low-latency' },
  { pattern: /\bgame[\s-]changing\b/gi, suggestion: 'high-impact' },
  { pattern: /\brevolutionary\b/gi, suggestion: 'architected from first principles' },
  { pattern: /\bseamless(ly)?\b/gi, suggestion: 'integrated / automated' },
  { pattern: /\bnext[\s-]gen(eration)?\b/gi, suggestion: 'modern' },
  { pattern: /\bmagic(al)?\b/gi, suggestion: 'deterministic' },
  { pattern: /\bsuper\s+easy\b/gi, suggestion: 'single-step' },
  { pattern: /\bunparalleled\b/gi, suggestion: 'comprehensive' },
  { pattern: /\bbest[\s-]in[\s-]class\b/gi, suggestion: 'verified' },
  { pattern: /\bAI[\s-]powered\b/gi, suggestion: 'LLM-assisted' }
];

/**
 * Detects jargon instances in the provided text.
 * @param {string} content 
 * @returns {Array<{ match: string, suggestion: string, index: number }>}
 */
export function detectJargon(content) {
  const detections = [];
  for (const entry of JARGON_MAP) {
    const regex = new RegExp(entry.pattern.source, entry.pattern.flags);
    let match;
    while ((match = regex.exec(content)) !== null) {
      detections.push({
        match: match[0],
        suggestion: entry.suggestion,
        index: match.index
      });
    }
  }
  return detections;
}

/**
 * Automatically replaces identified jargon with clear technical alternatives.
 * @param {string} content 
 * @returns {string}
 */
export function filterJargon(content) {
  let cleaned = content;
  for (const entry of JARGON_MAP) {
    cleaned = cleaned.replace(entry.pattern, entry.suggestion);
  }
  return cleaned;
}
