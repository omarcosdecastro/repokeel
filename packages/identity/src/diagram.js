/**
 * @fileoverview RepoKeel Deterministic Pure SVG Architecture & Workflow Diagram Generator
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
 * Renders an accessible, GitHub-safe, pure SVG architecture diagram following the svg-diagram house style.
 * Uses exact layout arithmetic:
 * - Box heights: font-size * 3 (36px for 12px font)
 * - Optical baseline centering: y = box y + height / 2 + font-size * 0.35
 * - Notched arrowheads with markerUnits="userSpaceOnUse"
 * - Start clearance: 5px, Target clearance: 11px
 * - Light-background canvas fallback for dark-mode resilience
 * - CJK-safe system font stack
 *
 * @param {Object} [options]
 * @param {string} [options.title] Diagram title
 * @param {Array<{ id: string, label: string, items?: string[], type?: 'input' | 'process' | 'output' | 'ai' | 'warning' }>} [options.nodes]
 * @param {Array<{ from: string, to: string, label?: string }>} [options.edges]
 * @param {typeof DEFAULT_THEME} [options.theme]
 * @returns {string} Clean SVG markup
 */
export function renderArchitectureDiagramSvg(options = {}) {
  const title = options.title || 'System Architecture';
  const nodes = options.nodes || [
    { id: 'client', label: 'Client / Agent Surfaces', items: ['Claude Code', 'Codex', 'CLI'], type: 'input' },
    { id: 'engine', label: 'RepoKeel Governance Core', items: ['Auditor', 'Scorer', 'Detector'], type: 'process' },
    { id: 'artifacts', label: 'Verified Deliverables', items: ['README', 'SVG Identity', 'Workflows'], type: 'output' }
  ];

  // Editorial diagram design tokens adapted from cathrynlavery/diagram-design
  // Semantic color palettes from svg-diagram & diagram-design house styles
  const PALETTES = {
    input: { fill: '#dbeafe', stroke: '#3b82f6', text: '#1e40af', marker: 'arrow-blue' },
    process: { fill: '#fef3c7', stroke: '#f59e0b', text: '#b45309', marker: 'arrow-orange' },
    output: { fill: '#d1fae5', stroke: '#22c55e', text: '#166534', marker: 'arrow-green' },
    ai: { fill: '#f3e8ff', stroke: '#a855f7', text: '#6b21a8', marker: 'arrow-purple' },
    focal: { fill: '#ffedd5', stroke: '#ea580c', text: '#9a3412', marker: 'arrow-focal' },
    warning: { fill: '#fce7f3', stroke: '#ec4899', text: '#9d174d', marker: 'arrow-red' },
    default: { fill: '#f8fafc', stroke: '#94a3b8', text: '#1e293b', marker: 'arrow' }
  };

  const boxWidth = 240;
  const colSpacing = 60;
  const startX = 40;
  const startY = 80;
  const fontSize = 12;
  const lineHeight = 18;
  const titleFontSize = 16;

  // Compute node heights and positions
  const placedNodes = nodes.map((node, index) => {
    const itemCount = (node.items && node.items.length) || 0;
    const lines = 1 + (itemCount > 0 ? itemCount + 1 : 0);
    const height = Math.max(54, fontSize * 3 + (lines - 1) * lineHeight);
    const x = startX + index * (boxWidth + colSpacing);
    const y = startY;
    const palette = (node.focal === true || node.type === 'focal') ? PALETTES.focal : (PALETTES[node.type] || PALETTES.default);
    return { ...node, x, y, width: boxWidth, height, palette };
  });

  const maxHeight = Math.max(...placedNodes.map(n => n.height));
  const rawTotalWidth = startX * 2 + placedNodes.length * boxWidth + (placedNodes.length - 1) * colSpacing;
  const rawTotalHeight = startY + maxHeight + 40;
  // Canvas dimensions strictly divisible by 4 per diagram-design grid spec
  const totalWidth = Math.ceil(rawTotalWidth / 4) * 4;
  const totalHeight = Math.ceil(rawTotalHeight / 4) * 4;
  const contentCenterX = totalWidth / 2;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="100%" height="auto">\n`;
  svg += `  <style>\n`;
  svg += `    text { font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', system-ui, sans-serif; }\n`;
  svg += `  </style>\n`;

  // Defs: Notched arrow markers with userSpaceOnUse
  svg += `  <defs>\n`;
  svg += `    <marker id="arrow" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto" markerUnits="userSpaceOnUse">\n`;
  svg += `      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#64748b"/>\n`;
  svg += `    </marker>\n`;
  svg += `    <marker id="arrow-blue" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto" markerUnits="userSpaceOnUse">\n`;
  svg += `      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#3b82f6"/>\n`;
  svg += `    </marker>\n`;
  svg += `    <marker id="arrow-orange" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto" markerUnits="userSpaceOnUse">\n`;
  svg += `      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#f59e0b"/>\n`;
  svg += `    </marker>\n`;
  svg += `    <marker id="arrow-green" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto" markerUnits="userSpaceOnUse">\n`;
  svg += `      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#22c55e"/>\n`;
  svg += `    </marker>\n`;
  svg += `    <marker id="arrow-purple" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto" markerUnits="userSpaceOnUse">\n`;
  svg += `      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#a855f7"/>\n`;
  svg += `    </marker>\n`;
  svg += `    <marker id="arrow-focal" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto" markerUnits="userSpaceOnUse">\n`;
  svg += `      <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#bf4520"/>\n`;
  svg += `    </marker>\n`;
  svg += `  </defs>\n\n`;

  // Layer 1: Background canvas card (white fallback for GitHub dark theme resilience)
  svg += `  <!-- Canvas card fallback -->\n`;
  svg += `  <rect width="${totalWidth}" height="${totalHeight}" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>\n\n`;

  // Title: Centered on content center with font-size * 0.75 ascent
  const titleY = 24 + Math.round(titleFontSize * 0.75);
  svg += `  <!-- Title -->\n`;
  svg += `  <text x="${contentCenterX}" y="${titleY}" text-anchor="middle" font-size="${titleFontSize}" font-weight="bold" fill="#1e293b">${escapeXml(title)}</text>\n\n`;

  // Layer 2: Connectors between sequential nodes
  // Arithmetic: start = source.right + 5, end = target.left - 11
  svg += `  <!-- Connectors -->\n`;
  for (let i = 0; i < placedNodes.length - 1; i++) {
    const src = placedNodes[i];
    const tgt = placedNodes[i + 1];
    const startConnX = src.x + src.width + 5;
    const endConnX = tgt.x - 11;
    const connY = startY + 27; // Centered on the primary header box height (54/2)
    const isFocalConn = src.focal === true || src.type === 'focal' || tgt.focal === true || tgt.type === 'focal';
    const markerId = isFocalConn ? 'arrow-focal' : src.palette.marker;
    const strokeColor = isFocalConn ? '#bf4520' : src.palette.stroke;

    svg += `  <path d="M${startConnX},${connY} L${endConnX},${connY}" stroke="${strokeColor}" stroke-width="${isFocalConn ? '2' : '1.5'}" fill="none" marker-end="url(#${markerId})"/>\n`;
  }
  svg += `\n`;

  // Layer 3: Nodes & Text
  svg += `  <!-- Boxes & Typography -->\n`;
  for (const node of placedNodes) {
    // Outer box
    svg += `  <g id="node-${escapeXml(node.id)}">\n`;
    svg += `    <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="8" fill="${node.palette.fill}" stroke="${node.palette.stroke}" stroke-width="1.5"/>\n`;

    // Header label
    const labelY = node.y + 20;
    svg += `    <text x="${node.x + 16}" y="${labelY}" font-size="13" font-weight="bold" fill="${node.palette.text}">${escapeXml(node.label)}</text>\n`;

    // Divider line
    if (node.items && node.items.length > 0) {
      const divY = node.y + 30;
      svg += `    <line x1="${node.x + 16}" y1="${divY}" x2="${node.x + node.width - 16}" y2="${divY}" stroke="${node.palette.stroke}" stroke-width="0.75" opacity="0.4"/>\n`;

      // Child items with optical baseline centering
      node.items.forEach((item, idx) => {
        const itemY = node.y + 46 + idx * lineHeight + Math.round(fontSize * 0.35);
        svg += `    <circle cx="${node.x + 22}" cy="${itemY - 3}" r="2" fill="${node.palette.text}"/>\n`;
        svg += `    <text x="${node.x + 30}" y="${itemY}" font-size="11" fill="#334155">${escapeXml(item)}</text>\n`;
      });
    }
    svg += `  </g>\n`;
  }

  svg += `</svg>\n`;
  return svg;
}

/**
 * Editorial diagram design tokens adapted from cathrynlavery/diagram-design.
 * Establishes a calm, high-contrast palette without box shadows or rainbow clashing.
 */
export const EDITORIAL_DIAGRAM_TOKENS = {
  paper: '#f5f5f5',
  paper2: '#ececec',
  ink: '#2d3142',
  inkStrong: '#111111',
  muted: '#4f5d75',
  soft: '#5a6580',
  rule: 'rgba(45,49,66,0.12)',
  ruleSolid: '#bfc0c0',
  accent: '#bf4520',
  accentTint: 'rgba(191,69,32,0.08)',
  link: '#2e5aa8'
};

/**
 * Validates schematic cognitive density and accent limits per editorial design standards.
 * - Target density: 4/10 (maximum 9 nodes per diagram).
 * - Accent discipline: maximum 1–2 focal nodes in accent color.
 *
 * @param {Array<{ id: string, label: string, focal?: boolean, type?: string }>} [nodes=[]]
 * @returns {{ valid: boolean, nodeCount: number, focalCount: number, warnings: string[] }}
 */
export function validateDiagramDensity(nodes = []) {
  const warnings = [];
  const nodeCount = nodes.length;

  if (nodeCount > 9) {
    warnings.push(`Diagram node count (${nodeCount}) exceeds recommended target density of 9 nodes. Consider decomposing into overview and subsystem diagrams.`);
  }

  const focalCount = nodes.filter(n => n.focal === true || n.type === 'accent' || n.type === 'ai').length;
  if (focalCount > 2) {
    warnings.push(`Diagram focal accent count (${focalCount}) exceeds editorial limit (max 2 focal nodes). Excessive accents dilute signal.`);
  }

  return {
    valid: warnings.length === 0,
    nodeCount,
    focalCount,
    warnings
  };
}

/**
 * Renders an accessible, responsive HTML wrapper for an SVG diagram.
 * Preserves min-width on mobile viewports within an overflow-x auto container
 * to prevent text shrinkage below readable thresholds.
 *
 * @param {string} svg Raw SVG string
 * @param {Object} [options]
 * @param {number} [options.minWidth=960] Minimum readable viewport width in pixels
 * @returns {string} Responsive HTML container
 */
export function renderResponsiveDiagramHtml(svg, options = {}) {
  const minWidth = options.minWidth || 960;
  return `<div class="repokeel-diagram-container" style="width: 100%; overflow-x: auto;">\n` +
    svg.replace(/<svg\b([^>]*)>/i, (match, attrs) => {
      if (!attrs.includes('min-width')) {
        return `<svg ${attrs} style="min-width: ${minWidth}px; display: block;">`;
      }
      return match;
    }) +
    `\n</div>`;
}

