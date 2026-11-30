/**
 * @fileoverview Proof-strip signals and architecture nodes derived only from repository evidence.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * A static SVG cannot know whether CI passes, so it never says "Passing". A missing license is
 * never shown as MIT. When the evidence holds nothing to draw, these functions return an empty
 * list or null, and the caller skips the asset instead of inventing one.
 */

const SOURCE_DIRS = ['src', 'lib', 'app', 'apps', 'packages', 'pkg', 'internal', 'cmd', 'crates', 'server', 'client', 'web', 'api'];
const ENTRY_DIRS = ['bin', 'cli', 'cmd', 'scripts'];
const CHECK_DIRS = ['test', 'tests', '__tests__', 'spec', 'e2e'];

/**
 * @param {object} evidence ProjectEvidence from @repokeel/core detectProject
 * @param {string} [stage] governance stage chosen by the user
 * @returns {{label: string, value: string}[]}
 */
export function deriveProofSignals(evidence = {}, stage) {
  const signals = [];
  if (evidence.license?.type) signals.push({ label: 'License', value: evidence.license.type });
  if (evidence.version) signals.push({ label: 'Version', value: String(evidence.version) });
  if (evidence.hasWorkflows) {
    const n = (evidence.workflowFiles || []).length;
    signals.push({ label: 'Actions', value: n > 1 ? `${n} workflows` : 'workflow present' });
  }
  if (evidence.testPaths?.length) {
    signals.push({ label: 'Test directory', value: `${evidence.testPaths[0]}/` });
  } else if (evidence.hasTests && typeof evidence.scripts?.test === 'string' && evidence.scripts.test.trim()) {
    signals.push({ label: 'Test script', value: 'declared' });
  }
  if (stage) signals.push({ label: 'Target stage', value: String(stage).toUpperCase() });
  return signals;
}

/**
 * Alt text that says what the strip states, so a screen reader hears the facts, not "image".
 * @param {{label: string, value: string}[]} signals
 */
export function proofStripAlt(signals = []) {
  return signals.length ? signals.map((s) => `${s.label}: ${s.value}`).join(', ') : 'Project facts';
}

function shortList(items, max = 3) {
  if (items.length <= max) return items;
  return [...items.slice(0, max - 1), `+${items.length - (max - 1)} more`];
}

/**
 * Three architecture boxes drawn from real top-level folders and workspace packages.
 * @returns {{id: string, label: string, items: string[], type: string}[] | null} null when nothing is known
 */
export function deriveArchitectureNodes(evidence = {}, name = 'project') {
  const root = new Set(evidence.topDirs ?? evidence.structure?.rootFiles ?? []);
  const entry = ENTRY_DIRS.filter((d) => root.has(d)).map((d) => `${d}/`);
  const packages = (evidence.workspacePackages || []).map((p) => p.split('/').pop()).filter(Boolean);
  const code = packages.length ? packages : SOURCE_DIRS.filter((d) => root.has(d)).map((d) => `${d}/`);
  const checks = CHECK_DIRS.filter((d) => root.has(d)).map((d) => `${d}/`);
  if (evidence.hasWorkflows) checks.push('.github/workflows/');
  if (!code.length) return null;
  const nodes = [];
  if (entry.length) nodes.push({ id: 'entry', label: 'Entry points', items: shortList(entry), type: 'input' });
  nodes.push({ id: 'code', label: packages.length ? `${name} packages` : `${name} source`, items: shortList(code), type: 'process' });
  if (checks.length) nodes.push({ id: 'checks', label: 'Checks', items: shortList(checks), type: 'output' });
  return nodes;
}

/**
 * One sentence about the layout, built from the same evidence as the diagram.
 */
export function describeArchitecture(nodes) {
  if (!nodes) return null;
  const part = (id) => nodes.find((n) => n.id === id)?.items.join(', ');
  const bits = [];
  if (part('entry')) bits.push(`entry points live in ${part('entry')}`);
  bits.push(`the code lives in ${part('code')}`);
  if (part('checks')) bits.push(`check locations include ${part('checks')}`);
  const text = bits.join('; ');
  return text.charAt(0).toUpperCase() + text.slice(1) + '.';
}
