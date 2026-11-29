/**
 * @fileoverview RepoKeel Architecture JSON-IR Comparison & Composition Verification Engine
 * Adapted from tt-a1i/archify (commit 25cf370, MIT License)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Standard component types supported in Architecture JSON-IR.
 */
export const ARCHITECTURE_COMPONENT_TYPES = [
  'backend',
  'database',
  'cloud',
  'queue',
  'security',
  'external'
];

import { pointDistance, findSegmentIntersection, verifyArchitectureComposition } from './arch-verify.js';
export { pointDistance, findSegmentIntersection, verifyArchitectureComposition };

/**
 * Normalizes an architecture model from JSON string or object.
 * @param {Object|string} input 
 * @returns {Object}
 */
function normalizeModel(input) {
  const model = typeof input === 'string' ? JSON.parse(input) : (input || {});
  return {
    title: model.title || 'Untitled Architecture',
    description: model.description || '',
    components: Array.isArray(model.components) ? model.components : [],
    boundaries: Array.isArray(model.boundaries) ? model.boundaries : [],
    connections: Array.isArray(model.connections) ? model.connections : [],
    cards: Array.isArray(model.cards) ? model.cards : []
  };
}

/**
 * Deep comparison helper for arrays or primitives.
 * @param {*} a 
 * @param {*} b 
 * @returns {boolean}
 */
function isEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Compares two Architecture JSON-IR models (baseline vs proposed).
 * Detects component additions, removals, modifications, moves,
 * connection additions, removals, reroutes, and boundary modifications.
 * Classifies changes by impact category: semantic, topology, geometry, scope.
 *
 * @param {Object|string} baseInput Baseline architecture model
 * @param {Object|string} headInput Proposed/Head architecture model
 * @returns {Object} Structured comparison diff
 */
export function compareArchitecture(baseInput, headInput) {
  const base = normalizeModel(baseInput);
  const head = normalizeModel(headInput);

  const baseComponents = new Map(base.components.map(c => [c.id, c]));
  const headComponents = new Map(head.components.map(c => [c.id, c]));

  // 1. Component Differences
  const componentsAdded = [];
  const componentsRemoved = [];
  const componentsChanged = [];
  const componentsMoved = [];

  for (const [id, hComp] of headComponents.entries()) {
    if (!baseComponents.has(id)) {
      componentsAdded.push(hComp);
    } else {
      const bComp = baseComponents.get(id);
      const changes = {};

      // Check semantic fields
      if (bComp.label !== hComp.label) changes.label = { from: bComp.label, to: hComp.label };
      if (bComp.type !== hComp.type) changes.type = { from: bComp.type, to: hComp.type };
      if (bComp.sublabel !== hComp.sublabel) changes.sublabel = { from: bComp.sublabel, to: hComp.sublabel };
      if (bComp.tag !== hComp.tag) changes.tag = { from: bComp.tag, to: hComp.tag };
      if (!isEqual(bComp.sources, hComp.sources)) changes.sources = { from: bComp.sources, to: hComp.sources };

      if (Object.keys(changes).length > 0) {
        componentsChanged.push({ id, changes });
      }

      // Check geometric fields
      const posChanged = !isEqual(bComp.pos, hComp.pos);
      const sizeChanged = !isEqual(bComp.size, hComp.size);
      if (posChanged || sizeChanged) {
        componentsMoved.push({
          id,
          fromPos: bComp.pos,
          toPos: hComp.pos,
          fromSize: bComp.size,
          toSize: hComp.size,
          posChanged,
          sizeChanged
        });
      }
    }
  }

  for (const [id, bComp] of baseComponents.entries()) {
    if (!headComponents.has(id)) {
      componentsRemoved.push(bComp);
    }
  }

  // 2. Connection Differences
  const connKey = (c) => c.id || `${c.from}->${c.to}`;
  const baseConnMap = new Map(base.connections.map(c => [connKey(c), c]));
  const headConnMap = new Map(head.connections.map(c => [connKey(c), c]));

  const connectionsAdded = [];
  const connectionsRemoved = [];
  const connectionsChanged = [];
  const connectionsRerouted = [];

  for (const [key, hConn] of headConnMap.entries()) {
    if (!baseConnMap.has(key)) {
      connectionsAdded.push(hConn);
    } else {
      const bConn = baseConnMap.get(key);
      const changes = {};

      if (bConn.label !== hConn.label) changes.label = { from: bConn.label, to: hConn.label };
      if (bConn.variant !== hConn.variant) changes.variant = { from: bConn.variant, to: hConn.variant };

      if (Object.keys(changes).length > 0) {
        connectionsChanged.push({ id: key, changes });
      }

      const endpointsChanged = bConn.from !== hConn.from || bConn.to !== hConn.to;
      const sidesChanged = !isEqual(bConn.sides, hConn.sides);
      const viaChanged = !isEqual(bConn.via, hConn.via);

      if (endpointsChanged || sidesChanged || viaChanged) {
        connectionsRerouted.push({
          id: key,
          endpointsChanged,
          sidesChanged,
          viaChanged,
          from: { base: bConn.from, head: hConn.from },
          to: { base: bConn.to, head: hConn.to },
          fromSides: bConn.sides,
          toSides: hConn.sides,
          fromVia: bConn.via,
          toVia: hConn.via
        });
      }
    }
  }

  for (const [key, bConn] of baseConnMap.entries()) {
    if (!headConnMap.has(key)) {
      connectionsRemoved.push(bConn);
    }
  }

  // 3. Boundary Differences
  const baseBoundMap = new Map(base.boundaries.map(b => [b.id, b]));
  const headBoundMap = new Map(head.boundaries.map(b => [b.id, b]));

  const boundariesAdded = [];
  const boundariesRemoved = [];
  const boundariesChanged = [];

  for (const [id, hBound] of headBoundMap.entries()) {
    if (!baseBoundMap.has(id)) {
      boundariesAdded.push(hBound);
    } else {
      const bBound = baseBoundMap.get(id);
      const bWraps = new Set(bBound.wraps || []);
      const hWraps = new Set(hBound.wraps || []);

      const wrapsAdded = [...hWraps].filter(x => !bWraps.has(x));
      const wrapsRemoved = [...bWraps].filter(x => !hWraps.has(x));
      const labelChanged = bBound.label !== hBound.label;
      const typeChanged = bBound.type !== hBound.type;

      if (wrapsAdded.length > 0 || wrapsRemoved.length > 0 || labelChanged || typeChanged) {
        boundariesChanged.push({
          id,
          labelChanged,
          typeChanged,
          wrapsDiff: {
            added: wrapsAdded,
            removed: wrapsRemoved
          }
        });
      }
    }
  }

  for (const [id, bBound] of baseBoundMap.entries()) {
    if (!headBoundMap.has(id)) {
      boundariesRemoved.push(bBound);
    }
  }

  // 4. Change Classification
  const hasSemanticChanges = componentsChanged.some(c => c.changes.label || c.changes.type || c.changes.sublabel) ||
                             connectionsChanged.length > 0;

  const hasTopologyChanges = componentsAdded.length > 0 ||
                             componentsRemoved.length > 0 ||
                             connectionsAdded.length > 0 ||
                             connectionsRemoved.length > 0 ||
                             connectionsRerouted.some(c => c.endpointsChanged);

  const hasGeometryChanges = componentsMoved.length > 0 ||
                             connectionsRerouted.some(c => !c.endpointsChanged && (c.sidesChanged || c.viaChanged));

  const hasScopeChanges = boundariesAdded.length > 0 ||
                          boundariesRemoved.length > 0 ||
                          boundariesChanged.some(b => b.wrapsDiff.added.length > 0 || b.wrapsDiff.removed.length > 0);

  const totalChanges = componentsAdded.length +
                       componentsRemoved.length +
                       componentsChanged.length +
                       componentsMoved.length +
                       connectionsAdded.length +
                       connectionsRemoved.length +
                       connectionsChanged.length +
                       connectionsRerouted.length +
                       boundariesAdded.length +
                       boundariesRemoved.length +
                       boundariesChanged.length;

  return {
    components: {
      added: componentsAdded,
      removed: componentsRemoved,
      changed: componentsChanged,
      moved: componentsMoved
    },
    connections: {
      added: connectionsAdded,
      removed: connectionsRemoved,
      changed: connectionsChanged,
      rerouted: connectionsRerouted
    },
    boundaries: {
      added: boundariesAdded,
      removed: boundariesRemoved,
      changed: boundariesChanged
    },
    classification: {
      semantic: hasSemanticChanges,
      topology: hasTopologyChanges,
      geometry: hasGeometryChanges,
      scope: hasScopeChanges
    },
    summary: {
      totalChanges,
      componentsAdded: componentsAdded.length,
      componentsRemoved: componentsRemoved.length,
      componentsChanged: componentsChanged.length,
      componentsMoved: componentsMoved.length,
      connectionsAdded: connectionsAdded.length,
      connectionsRemoved: connectionsRemoved.length,
      connectionsChanged: connectionsChanged.length,
      connectionsRerouted: connectionsRerouted.length,
      boundariesAdded: boundariesAdded.length,
      boundariesRemoved: boundariesRemoved.length,
      boundariesChanged: boundariesChanged.length
    }
  };
}

/**
 * Formats an architecture comparison diff into human-readable Markdown.
 * @param {ReturnType<typeof compareArchitecture>} diff 
 * @param {Object} [options]
 * @returns {string}
 */
export function formatArchitectureDiff(diff, options = {}) {
  const lines = [];
  lines.push(`## Architecture Drift Report`);
  lines.push(`\n**Total Changes:** ${diff.summary.totalChanges}`);

  const activeCategories = [];
  if (diff.classification.topology) activeCategories.push('Topology');
  if (diff.classification.semantic) activeCategories.push('Semantic');
  if (diff.classification.scope) activeCategories.push('Scope');
  if (diff.classification.geometry) activeCategories.push('Geometry');

  lines.push(`**Impact Categories:** ${activeCategories.length > 0 ? activeCategories.join(', ') : 'None'}`);

  if (diff.summary.totalChanges === 0) {
    lines.push(`\n*Zero architectural drift detected between baseline and head.*`);
    return lines.join('\n');
  }

  // Components breakdown
  if (diff.summary.componentsAdded > 0 || diff.summary.componentsRemoved > 0 || diff.summary.componentsChanged > 0 || diff.summary.componentsMoved > 0) {
    lines.push(`\n### Components`);
    for (const c of diff.components.added) {
      lines.push(`- **+ [ADDED]** \`${c.id}\` (${c.type || 'component'}): "${c.label}"`);
    }
    for (const c of diff.components.removed) {
      lines.push(`- **- [REMOVED]** \`${c.id}\` ("${c.label}")`);
    }
    for (const c of diff.components.changed) {
      const keys = Object.keys(c.changes).map(k => `${k}: ${c.changes[k].from} → ${c.changes[k].to}`).join('; ');
      lines.push(`- **Δ [CHANGED]** \`${c.id}\`: ${keys}`);
    }
    for (const c of diff.components.moved) {
      lines.push(`- **↔ [MOVED]** \`${c.id}\`: pos [${c.fromPos || '?'}] → [${c.toPos || '?'}]`);
    }
  }

  // Connections breakdown
  if (diff.summary.connectionsAdded > 0 || diff.summary.connectionsRemoved > 0 || diff.summary.connectionsChanged > 0 || diff.summary.connectionsRerouted > 0) {
    lines.push(`\n### Connections`);
    for (const c of diff.connections.added) {
      lines.push(`- **+ [ADDED]** \`${c.id || `${c.from}->${c.to}`}\`: \`${c.from}\` → \`${c.to}\` ${c.label ? `("${c.label}")` : ''}`);
    }
    for (const c of diff.connections.removed) {
      lines.push(`- **- [REMOVED]** \`${c.id || `${c.from}->${c.to}`}\`: \`${c.from}\` → \`${c.to}\``);
    }
    for (const c of diff.connections.changed) {
      lines.push(`- **Δ [CHANGED]** \`${c.id}\``);
    }
    for (const c of diff.connections.rerouted) {
      lines.push(`- **↻ [REROUTED]** \`${c.id}\`: \`${c.from.base}\`→\`${c.to.base}\` to \`${c.from.head}\`→\`${c.to.head}\``);
    }
  }

  // Boundaries breakdown
  if (diff.summary.boundariesAdded > 0 || diff.summary.boundariesRemoved > 0 || diff.summary.boundariesChanged > 0) {
    lines.push(`\n### Boundaries`);
    for (const b of diff.boundaries.added) {
      lines.push(`- **+ [ADDED]** \`${b.id}\` ("${b.label}") wraps [${(b.wraps || []).join(', ')}]`);
    }
    for (const b of diff.boundaries.removed) {
      lines.push(`- **- [REMOVED]** \`${b.id}\``);
    }
    for (const b of diff.boundaries.changed) {
      const added = b.wrapsDiff.added.length > 0 ? `added [${b.wrapsDiff.added.join(', ')}]` : '';
      const removed = b.wrapsDiff.removed.length > 0 ? `removed [${b.wrapsDiff.removed.join(', ')}]` : '';
      lines.push(`- **Δ [CHANGED]** \`${b.id}\`: ${[added, removed].filter(Boolean).join(', ')}`);
    }
  }

  return lines.join('\n');
}

/**
 * Extracts line segments for a connection given component positions.
 * @param {Object} conn 
 * @param {Map<string, Object>} compMap 
 * @returns {Array<[[number, number], [number, number]]>}
 */
function extractConnectionSegments(conn, compMap) {
  const fromComp = compMap.get(conn.from);
  const toComp = compMap.get(conn.to);

  if (!fromComp || !toComp || !fromComp.pos || !toComp.pos) {
    return [];
  }

  // Approximate center or side anchor points
  const fWidth = (fromComp.size && fromComp.size[0]) || 120;
  const fHeight = (fromComp.size && fromComp.size[1]) || 60;
  const tWidth = (toComp.size && toComp.size[0]) || 120;
  const tHeight = (toComp.size && toComp.size[1]) || 60;

  const startPt = [fromComp.pos[0] + fWidth / 2, fromComp.pos[1] + fHeight / 2];
  const endPt = [toComp.pos[0] + tWidth / 2, toComp.pos[1] + tHeight / 2];

  const waypoints = [startPt];
  if (Array.isArray(conn.via)) {
    for (const pt of conn.via) {
      if (Array.isArray(pt) && pt.length === 2) {
        waypoints.push(pt);
      }
    }
  }
  waypoints.push(endPt);

  const segments = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    segments.push([waypoints[i], waypoints[i + 1]]);
  }

  return segments;
}
