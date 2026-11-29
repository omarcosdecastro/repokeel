/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  compareArchitecture,
  formatArchitectureDiff,
  verifyArchitectureComposition,
  findSegmentIntersection,
  pointDistance
} from '../src/arch-compare.js';

test('packages/core: pointDistance and findSegmentIntersection geometric primitives', () => {
  const d = pointDistance([0, 0], [3, 4]);
  assert.strictEqual(d, 5);

  // Crossing segments: (0,0)-(10,10) and (0,10)-(10,0)
  const cross = findSegmentIntersection([0, 0], [10, 10], [0, 10], [10, 0]);
  assert.strictEqual(cross.intersects, true);
  assert.deepStrictEqual(cross.point, [5, 5]);

  // Non-crossing parallel segments
  const parallel = findSegmentIntersection([0, 0], [10, 0], [0, 5], [10, 5]);
  assert.strictEqual(parallel.intersects, false);

  // Shared endpoint does not count as a crossing
  const shared = findSegmentIntersection([0, 0], [10, 10], [10, 10], [20, 10]);
  assert.strictEqual(shared.intersects, false);
});

test('packages/core: compareArchitecture detects component additions, removals, changes, and moves', () => {
  const base = {
    title: 'V1 Architecture',
    components: [
      { id: 'gateway', label: 'API Gateway', type: 'cloud', pos: [100, 100], size: [160, 60] },
      { id: 'legacy-auth', label: 'Auth V1', type: 'backend', pos: [300, 100], size: [160, 60] }
    ],
    connections: [
      { id: 'c1', from: 'gateway', to: 'legacy-auth' }
    ]
  };

  const head = {
    title: 'V2 Architecture',
    components: [
      { id: 'gateway', label: 'API Gateway Edge', type: 'cloud', pos: [120, 100], size: [160, 60], tag: 'v2' },
      { id: 'new-auth', label: 'Modern Auth', type: 'backend', pos: [320, 100], size: [160, 60] }
    ],
    connections: [
      { id: 'c1', from: 'gateway', to: 'new-auth' }
    ]
  };

  const diff = compareArchitecture(base, head);

  assert.strictEqual(diff.summary.componentsAdded, 1);
  assert.strictEqual(diff.components.added[0].id, 'new-auth');

  assert.strictEqual(diff.summary.componentsRemoved, 1);
  assert.strictEqual(diff.components.removed[0].id, 'legacy-auth');

  assert.strictEqual(diff.summary.componentsChanged, 1);
  assert.strictEqual(diff.components.changed[0].id, 'gateway');

  assert.strictEqual(diff.summary.componentsMoved, 1);
  assert.strictEqual(diff.components.moved[0].id, 'gateway');

  assert.strictEqual(diff.summary.connectionsRerouted, 1);
  assert.strictEqual(diff.connections.rerouted[0].endpointsChanged, true);

  assert.strictEqual(diff.classification.topology, true);
  assert.strictEqual(diff.classification.semantic, true);
  assert.strictEqual(diff.classification.geometry, true);

  const md = formatArchitectureDiff(diff);
  assert.ok(md.includes('## Architecture Drift Report'));
  assert.ok(md.includes('+ [ADDED]** `new-auth`'));
  assert.ok(md.includes('- [REMOVED]** `legacy-auth`'));
});

test('packages/core: compareArchitecture tracks boundary member changes', () => {
  const base = {
    boundaries: [
      { id: 'vpc', label: 'Private VPC', wraps: ['srv1', 'db1'] }
    ]
  };

  const head = {
    boundaries: [
      { id: 'vpc', label: 'Private VPC', wraps: ['srv1', 'db1', 'redis1'] }
    ]
  };

  const diff = compareArchitecture(base, head);
  assert.strictEqual(diff.summary.boundariesChanged, 1);
  assert.strictEqual(diff.classification.scope, true);
  assert.deepStrictEqual(diff.boundaries.changed[0].wrapsDiff.added, ['redis1']);
});

test('packages/core: verifyArchitectureComposition detects crossings, max bends, and boundary flaws', () => {
  const flawedModel = {
    components: [
      { id: 'c1', pos: [0, 0], size: [50, 50], type: 'backend' },
      { id: 'c2', pos: [200, 200], size: [50, 50], type: 'backend' },
      { id: 'c3', pos: [0, 200], size: [50, 50], type: 'backend' },
      { id: 'c4', pos: [200, 0], size: [50, 50], type: 'backend' }
    ],
    boundaries: [
      { id: 'b1', label: 'Zone 1', pos: [0, 0], size: [100, 100], wraps: ['non-existent-comp'] }
    ],
    connections: [
      // c1 -> c2 crossing c3 -> c4
      { id: 'conn-diag-1', from: 'c1', to: 'c2' },
      { id: 'conn-diag-2', from: 'c3', to: 'c4' },
      // Connection with excessive bends (> 2)
      { id: 'conn-bends', from: 'c1', to: 'c4', via: [[20, 20], [30, 30], [40, 40]] }
    ]
  };

  const result = flawedModel;
  const audit = verifyArchitectureComposition(flawedModel);

  assert.strictEqual(audit.valid, false, 'Should be invalid due to missing wrapped component');
  assert.ok(audit.findings.some(f => f.rule === 'RELATIONSHIP_CROSSING'));
  assert.ok(audit.findings.some(f => f.rule === 'MAX_BENDS_EXCEEDED'));
  assert.ok(audit.findings.some(f => f.rule === 'MISSING_WRAPPED_COMPONENT'));
  assert.ok(audit.score < 100);
});

test('packages/core: verifyArchitectureComposition approves clean grounded model', () => {
  const cleanModel = {
    title: 'Clean Tiered Architecture',
    components: [
      {
        id: 'gateway',
        label: 'Gateway',
        type: 'cloud',
        pos: [50, 100],
        size: [140, 60],
        sources: [{ path: 'packages/cli/src/index.js', lines: [1, 20] }]
      },
      {
        id: 'core-engine',
        label: 'Core Engine',
        type: 'backend',
        pos: [250, 100],
        size: [140, 60],
        sources: [{ path: 'packages/core/src/index.js', lines: [1, 15] }]
      }
    ],
    connections: [
      { id: 'req-flow', from: 'gateway', to: 'core-engine', label: 'RPC' }
    ],
    boundaries: [
      { id: 'internal-cluster', label: 'Internal Cluster', pos: [20, 50], size: [420, 150], wraps: ['gateway', 'core-engine'] }
    ]
  };

  const audit = verifyArchitectureComposition(cleanModel);
  assert.strictEqual(audit.valid, true);
  assert.strictEqual(audit.score, 100);
  assert.strictEqual(audit.metrics.crossingsCount, 0);
  assert.strictEqual(audit.metrics.groundedComponentsCount, 2);
});
