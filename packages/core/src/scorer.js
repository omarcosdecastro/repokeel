/**
 * @fileoverview RepoKeel Core Scorecard Calculator
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Weights assigned to each layer for the composite score.
 * @type {Record<import('./types.js').LayerId, { weight: number, name: string }>}
 */
export const LAYER_CONFIG = {
  identity: { weight: 0.15, name: 'Identity' },
  content: { weight: 0.20, name: 'Content' },
  signal: { weight: 0.15, name: 'Signal & Trust' },
  governance: { weight: 0.20, name: 'Governance' },
  architecture: { weight: 0.15, name: 'Architecture' },
  lifecycle: { weight: 0.15, name: 'Lifecycle' }
};

/**
 * Calculate layer and total scores based on findings.
 * @param {import('./types.js').AuditFinding[]} findings 
 * @param {import('./types.js').Stage} [stage='public'] 
 * @returns {import('./types.js').Scorecard}
 */
export function scoreRepository(findings, stage = 'public') {
  /** @type {Record<import('./types.js').LayerId, import('./types.js').LayerScore>} */
  const layers = {
    identity: { layer: 'identity', name: LAYER_CONFIG.identity.name, score: 100, maxScore: 100, findings: [] },
    content: { layer: 'content', name: LAYER_CONFIG.content.name, score: 100, maxScore: 100, findings: [] },
    signal: { layer: 'signal', name: LAYER_CONFIG.signal.name, score: 100, maxScore: 100, findings: [] },
    governance: { layer: 'governance', name: LAYER_CONFIG.governance.name, score: 100, maxScore: 100, findings: [] },
    architecture: { layer: 'architecture', name: LAYER_CONFIG.architecture.name, score: 100, maxScore: 100, findings: [] },
    lifecycle: { layer: 'lifecycle', name: LAYER_CONFIG.lifecycle.name, score: 100, maxScore: 100, findings: [] }
  };

  // Group findings and subtract penalties
  for (const finding of findings) {
    if (layers[finding.layer]) {
      layers[finding.layer].findings.push(finding);

      let penalty = 0;
      if (finding.severity === 'error') penalty = 25;
      else if (finding.severity === 'warning') penalty = 10;
      else if (finding.severity === 'info') penalty = 2;

      layers[finding.layer].score = Math.max(0, layers[finding.layer].score - penalty);
    }
  }

  // Calculate composite weighted total score
  let weightedSum = 0;
  for (const [layerId, config] of Object.entries(LAYER_CONFIG)) {
    weightedSum += (layers[layerId].score * config.weight);
  }

  const totalScore = Math.round(weightedSum);

  return {
    totalScore,
    stage,
    layers,
    findings,
    timestamp: new Date().toISOString()
  };
}
