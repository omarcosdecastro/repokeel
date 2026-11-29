/**
 * @fileoverview Codemap Deterministic Layout Engine
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Computes deterministic longest-path layering with barycenter crossing reduction.
 * 
 * @param {object} data codemap.json
 * @returns {object} Layout object with columns, bands, crossings, and crossings_before
 */
export function computeCodemapLayout(data) {
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
  const ids = nodes.map(n => n.id);
  const edges = (data?.edges || []).filter(e => e && e.from && e.to).map(e => [e.from, e.to]);

  // Declared or inferred boundaries
  const declared = (data?.boundaries || []).filter(b => b && b.id);
  const seenBoundaries = new Set(declared.map(b => b.id));
  for (const n of nodes) {
    const b = n.boundary || 'system';
    if (!seenBoundaries.has(b)) {
      declared.push({ id: b, label: b });
      seenBoundaries.add(b);
    }
  }
  const usedBoundaries = new Set(nodes.map(n => n.boundary || 'system'));
  const activeBoundaries = declared.filter(b => usedBoundaries.has(b.id));

  // Adjacency graph
  const adj = {};
  for (const id of ids) adj[id] = [];
  for (const [a, b] of edges) {
    if (adj[a] && adj[b] && a !== b) adj[a].push(b);
  }

  // DFS to identify back edges for cycles
  const state = {};
  const backEdges = new Set();

  function dfs(u) {
    const stack = [[u, [...(adj[u] || [])].sort()]];
    state[u] = 1; // visiting
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const node = top[0];
      const neighbors = top[1];
      if (neighbors.length === 0) {
        state[node] = 2; // visited
        stack.pop();
      } else {
        const next = neighbors.shift();
        if (state[next] === 1) {
          backEdges.add(`${node}->${next}`);
        } else if (!state[next]) {
          state[next] = 1;
          stack.push([next, [...(adj[next] || [])].sort()]);
        }
      }
    }
  }

  for (const id of [...ids].sort()) {
    if (!state[id]) dfs(id);
  }

  // Longest-path layering
  const lvl = {};
  for (const id of ids) lvl[id] = 0;
  for (let step = 0; step < ids.length; step++) {
    let changed = false;
    for (const a of Object.keys(adj).sort()) {
      for (const b of adj[a]) {
        if (!backEdges.has(`${a}->${b}`) && lvl[b] < lvl[a] + 1) {
          lvl[b] = lvl[a] + 1;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  // Group columns per boundary band
  const cols = [];
  const bands = [];

  for (const b of activeBoundaries) {
    const members = nodes.filter(n => (n.boundary || 'system') === b.id).map(n => n.id);
    const steps = [...new Set(members.map(m => lvl[m]))].sort((x, y) => x - y);
    const start = cols.length;
    for (const s of steps) {
      cols.push(members.filter(m => lvl[m] === s).sort());
    }
    bands.push({
      id: b.id,
      label: b.label || b.id,
      note: b.note || '',
      first: start,
      last: cols.length - 1
    });
  }

  // Helper: count crossings between columns
  function countCrossings(columns) {
    const pos = {};
    columns.forEach((col, c) => {
      col.forEach((n, r) => {
        pos[n] = [c, r];
      });
    });

    const segments = [];
    for (const [a, b] of edges) {
      if (pos[a] && pos[b] && pos[a][0] !== pos[b][0]) {
        const [pa, pb] = pos[a][0] < pos[b][0] ? [pos[a], pos[b]] : [pos[b], pos[a]];
        segments.push([pa[0], pa[1], pb[0], pb[1]]);
      }
    }

    let xCount = 0;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      for (let j = i + 1; j < segments.length; j++) {
        const t = segments[j];
        if (s[0] === t[0] && s[2] === t[2] && (s[1] - t[1]) * (s[3] - t[3]) < 0) {
          xCount++;
        }
      }
    }
    return xCount;
  }

  // Barycenter heuristic crossing reduction sweeps
  const neighbours = {};
  for (const id of ids) neighbours[id] = [];
  for (const [a, b] of edges) {
    if (neighbours[a] && neighbours[b]) {
      neighbours[a].push(b);
      neighbours[b].push(a);
    }
  }

  let best = cols.map(c => [...c]);
  let bestX = countCrossings(cols);
  const crossingsBefore = bestX;

  const SWEEPS = 12;
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    const order = sweep % 2 === 0
      ? Array.from({ length: cols.length }, (_, i) => i)
      : Array.from({ length: cols.length }, (_, i) => cols.length - 1 - i);

    for (const c of order) {
      const rank = {};
      cols.forEach(col => col.forEach((n, r) => { rank[n] = r; }));

      cols[c].sort((nodeA, nodeB) => {
        const nearA = neighbours[nodeA].filter(m => !cols[c].includes(m)).map(m => rank[m]);
        const nearB = neighbours[nodeB].filter(m => !cols[c].includes(m)).map(m => rank[m]);
        const avgA = nearA.length > 0 ? (nearA.reduce((s, v) => s + v, 0) / nearA.length) : (rank[nodeA] ?? 0);
        const avgB = nearB.length > 0 ? (nearB.reduce((s, v) => s + v, 0) / nearB.length) : (rank[nodeB] ?? 0);
        if (avgA !== avgB) return avgA - avgB;
        return nodeA.localeCompare(nodeB);
      });
    }

    const currentX = countCrossings(cols);
    if (currentX < bestX) {
      best = cols.map(c => [...c]);
      bestX = currentX;
    }
  }

  return {
    columns: best,
    bands,
    crossings: bestX,
    crossings_before: crossingsBefore
  };
}
