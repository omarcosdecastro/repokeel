/**
 * @fileoverview Architecture Composition Quality Verifier
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Geometric helper: computes 2D distance between two points.
 * @param {[number, number]} p1 
 * @param {[number, number]} p2 
 * @returns {number}
 */
export function pointDistance(p1, p2) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Geometric helper: counter-clockwise orientation check for 3 points.
 * @param {[number, number]} a 
 * @param {[number, number]} b 
 * @param {[number, number]} c 
 * @returns {number} Positive if counter-clockwise, negative if clockwise, 0 if collinear.
 */
export function ccw(a, b, c) {
  return (c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/**
 * Checks if two line segments (p1-p2 and p3-p4) strictly intersect in their interiors.
 * Excludes shared endpoints.
 * @param {[number, number]} p1 
 * @param {[number, number]} p2 
 * @param {[number, number]} p3 
 * @param {[number, number]} p4 
 * @returns {{ intersects: boolean, point?: [number, number] }}
 */
export function findSegmentIntersection(p1, p2, p3, p4) {
  // Shared endpoints do not count as crossing
  if (
    (p1[0] === p3[0] && p1[1] === p3[1]) ||
    (p1[0] === p4[0] && p1[1] === p4[1]) ||
    (p2[0] === p3[0] && p2[1] === p3[1]) ||
    (p2[0] === p4[0] && p2[1] === p4[1])
  ) {
    return { intersects: false };
  }

  const d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
  if (Math.abs(d) < 1e-9) {
    return { intersects: false }; // Parallel or collinear
  }

  const t = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / d;
  const u = -((p1[0] - p2[0]) * (p1[1] - p3[1]) - (p1[1] - p2[1]) * (p1[0] - p3[0])) / d;

  // Strict interior intersection with a small epsilon
  const eps = 1e-4;
  if (t > eps && t < 1 - eps && u > eps && u < 1 - eps) {
    const ix = p1[0] + t * (p2[0] - p1[0]);
    const iy = p1[1] + t * (p2[1] - p1[1]);
    return {
      intersects: true,
      point: [Number(ix.toFixed(2)), Number(iy.toFixed(2))]
    };
  }

  return { intersects: false };
}

function extractConnectionSegments(conn, compMap) {
  const points = [];
  const fromComp = compMap.get(conn.from);
  const toComp = compMap.get(conn.to);

  if (conn.start) {
    points.push(conn.start);
  } else if (fromComp && fromComp.pos && fromComp.size) {
    points.push([fromComp.pos[0] + fromComp.size[0] / 2, fromComp.pos[1] + fromComp.size[1] / 2]);
  } else {
    points.push([0, 0]);
  }

  if (Array.isArray(conn.via)) {
    for (const v of conn.via) {
      if (Array.isArray(v) && v.length >= 2) points.push([v[0], v[1]]);
    }
  }

  if (conn.end) {
    points.push(conn.end);
  } else if (toComp && toComp.pos && toComp.size) {
    points.push([toComp.pos[0] + toComp.size[0] / 2, toComp.pos[1] + toComp.size[1] / 2]);
  } else {
    points.push([100, 100]);
  }

  const segments = [];
  for (let i = 0; i < points.length - 1; i++) {
    segments.push([points[i], points[i + 1]]);
  }
  return segments;
}

function normalizeModel(input) {
  if (typeof input === 'string') {
    return JSON.parse(input);
  }
  return input;
}

/**
 * Audits an architecture diagram model for layout and composition quality.
 *
 * Invariants checked:
 * - Relationship Crossings: flags intersecting connections.
 * - Maximum Bends: recommends <= 2 bends per connection.
 * - Minimum Segment Length: recommends >= 16px to prevent arrowhead collisions.
 * - Boundary Containment: verifies wrapped component IDs and box containment.
 * - Grounded Source Citations: verifies non-external components cite code sources.
 *
 * @param {Object|string} modelInput Architecture model
 * @returns {Object} Quality audit result
 */
export function verifyArchitectureComposition(modelInput) {
  const model = normalizeModel(modelInput);
  const findings = [];
  const compMap = new Map((model.components || []).map(c => [c.id, c]));

  // 1. Connection segments & relationship crossings
  const connSegmentsMap = new Map();
  let maxBends = 0;

  for (const conn of (model.connections || [])) {
    const connId = conn.id || `${conn.from}->${conn.to}`;
    const bends = Array.isArray(conn.via) ? conn.via.length : 0;
    if (bends > maxBends) maxBends = bends;

    // Check bend count invariant (Archify recommends <= 2 bends)
    if (bends > 2) {
      findings.push({
        rule: 'MAX_BENDS_EXCEEDED',
        severity: 'warning',
        message: `Connection '${connId}' has ${bends} bends (maximum recommended is 2).`,
        details: { connectionId: connId, bends }
      });
    }

    const segments = extractConnectionSegments(conn, compMap);
    connSegmentsMap.set(connId, segments);

    // Check minimum segment length invariant (>= 16px)
    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const seg = segments[sIdx];
      const dist = pointDistance(seg[0], seg[1]);
      if (dist < 16) {
        findings.push({
          rule: 'MINIMUM_SEGMENT_LENGTH',
          severity: 'warning',
          message: `Connection '${connId}' segment ${sIdx + 1} is ${dist.toFixed(1)}px (< 16px minimum). Arrowhead collision risk.`,
          details: { connectionId: connId, segmentIndex: sIdx, length: dist }
        });
      }
    }
  }

  // Cross-connection intersection checks
  const connIds = Array.from(connSegmentsMap.keys());
  let crossingsCount = 0;

  for (let i = 0; i < connIds.length; i++) {
    for (let j = i + 1; j < connIds.length; j++) {
      const idA = connIds[i];
      const idB = connIds[j];
      const segsA = connSegmentsMap.get(idA);
      const segsB = connSegmentsMap.get(idB);

      for (const sA of segsA) {
        for (const sB of segsB) {
          const res = findSegmentIntersection(sA[0], sA[1], sB[0], sB[1]);
          if (res.intersects) {
            crossingsCount++;
            findings.push({
              rule: 'RELATIONSHIP_CROSSING',
              severity: 'warning',
              message: `Connection '${idA}' crosses connection '${idB}' at [${res.point[0]}, ${res.point[1]}].`,
              details: { connectionA: idA, connectionB: idB, point: res.point }
            });
          }
        }
      }
    }
  }

  // 2. Boundary Integrity & Containment
  for (const b of (model.boundaries || [])) {
    const wraps = b.wraps || [];
    for (const wrappedId of wraps) {
      const c = compMap.get(wrappedId);
      if (!c) {
        findings.push({
          rule: 'MISSING_WRAPPED_COMPONENT',
          severity: 'error',
          message: `Boundary '${b.id}' references non-existent wrapped component '${wrappedId}'.`,
          details: { boundaryId: b.id, componentId: wrappedId }
        });
      } else if (b.pos && b.size && c.pos && c.size) {
        // Geometric containment check
        const bX1 = b.pos[0];
        const bY1 = b.pos[1];
        const bX2 = bX1 + b.size[0];
        const bY2 = bY1 + b.size[1];

        const cX1 = c.pos[0];
        const cY1 = c.pos[1];
        const cX2 = cX1 + c.size[0];
        const cY2 = cY1 + c.size[1];

        if (cX1 < bX1 || cY1 < bY1 || cX2 > bX2 || cY2 > bY2) {
          findings.push({
            rule: 'BOUNDARY_OVERFLOW',
            severity: 'warning',
            message: `Component '${c.id}' extends outside boundary '${b.id}'.`,
            details: { boundaryId: b.id, componentId: c.id }
          });
        }
      }
    }
  }

  // 3. Grounded Source Evidence Check
  let groundedComponentsCount = 0;
  for (const c of (model.components || [])) {
    if (c.type === 'external') continue;

    const hasSources = Array.isArray(c.sources) && c.sources.length > 0 &&
                       c.sources.every(s => typeof s.path === 'string' && s.path.length > 0);

    if (hasSources) {
      groundedComponentsCount++;
    } else {
      findings.push({
        rule: 'UNGROUNDED_COMPONENT',
        severity: 'info',
        message: `Component '${c.id}' does not cite codebase sources ('sources' property).`,
        details: { componentId: c.id }
      });
    }
  }

  // Calculate composite composition quality score (0 to 100)
  let score = 100;
  for (const f of findings) {
    if (f.severity === 'error') score -= 25;
    else if (f.severity === 'warning') score -= 10;
    else if (f.severity === 'info') score -= 2;
  }
  score = Math.max(0, Math.min(100, score));

  return {
    valid: findings.filter(f => f.severity === 'error').length === 0,
    score,
    findings,
    metrics: {
      totalComponents: (model.components || []).length,
      totalConnections: (model.connections || []).length,
      totalBoundaries: (model.boundaries || []).length,
      crossingsCount,
      maxBends,
      groundedComponentsCount
    }
  };
}
