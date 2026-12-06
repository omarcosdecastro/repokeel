// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { readCheckedBytes } from '@repokeel/core';

const fields = {
  surface: ['domain', 'cloud', 'code', 'endpoint', 'network', 'firmware', 'archive'],
  role: ['key-exchange', 'key-wrap', 'signature', 'symmetric', 'unknown'],
  data: ['tax', 'health', 'customer', 'credentials', 'software', 'other', 'unknown'],
  lifetime: ['long', 'short', 'unknown'], exposure: ['internet', 'internal', 'offline', 'unknown'],
  owner: ['team', 'provider', 'vendor', 'unknown'],
  crypto: ['classical', 'hybrid', 'post-quantum', 'unknown'],
  basis: ['live-tested', 'provider-reported', 'source-only', 'unknown'],
  support: ['supported', 'ended', 'unknown'], vendorUpdate: ['required', 'none', 'unknown']
};
const allowed = new Set(['id', ...Object.keys(fields)]);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function triage(asset) {
  const confidentiality = ['key-exchange', 'key-wrap'].includes(asset.role);
  if (asset.support === 'ended' && asset.exposure === 'internet')
    return [0, 'Limit exposure and schedule replacement of the unsupported asset.'];
  if (confidentiality && asset.crypto === 'classical' && asset.lifetime === 'long' && asset.exposure === 'internet')
    return [1, asset.basis === 'live-tested' ? 'Plan a staging migration for long-lived confidential data.' : 'Confirm the active key protection for long-lived confidential data.'];
  if (asset.support === 'ended') return [2, 'Review replacement and recovery with the device or service owner.'];
  if (asset.vendorUpdate === 'required') return [2, 'Request the vendor update, supported versions and interoperability evidence.'];
  if (asset.role === 'signature' && asset.crypto === 'classical' && asset.lifetime === 'long')
    return [2, 'Plan verifier upgrades and test existing signed records before switching signers.'];
  if (asset.owner === 'unknown') return [3, 'Identify the owner of this cryptographic operation.'];
  if (asset.role === 'symmetric' && !asset.needsChecking)
    return [5, 'Record the key-wrapping or exchange dependency as a separate asset if applicable.'];
  if (asset.needsChecking) return [3, 'Resolve the unknown fields and obtain dated evidence for this operation.'];
  if (asset.crypto === 'classical' && asset.role !== 'symmetric') return [4, 'Assess a compatible migration with the responsible owner.'];
  return [5, 'Recheck the recorded evidence when the provider, peer or configuration changes.'];
}

export function prioritizePqc(root, file) {
  if (!file?.trim() || !file.toLowerCase().endsWith('.json')) throw new Error('Missing assessment.');
  const data = readCheckedBytes(root, file, 64 * 1024, true);
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
  if (!record(input) || Object.keys(input).some(k => !['version', 'assets'].includes(k)) ||
      input.version !== 1 || !Array.isArray(input.assets) || input.assets.length > 128) throw new Error('Invalid assessment.');
  const ids = new Set();
  const assets = input.assets.map(row => {
    if (!record(row) || Object.keys(row).some(k => !allowed.has(k)) || typeof row.id !== 'string' ||
        !/^[a-z][a-z0-9-]{0,39}$/.test(row.id) || ids.has(row.id)) throw new Error('Invalid asset.');
    ids.add(row.id);
    const asset = { id: row.id };
    for (const [field, choices] of Object.entries(fields)) {
      const value = Object.hasOwn(row, field) ? row[field] : 'unknown';
      if (!choices.includes(value)) throw new Error('Invalid field.');
      asset[field] = value;
    }
    asset.needsChecking = Object.values(asset).includes('unknown') || asset.basis === 'source-only';
    const [priority, action] = triage(asset);
    return { ...asset, priority, action };
  });
  const exposureOrder = ['internet', 'unknown', 'internal', 'offline'];
  const lifetimeOrder = ['long', 'unknown', 'short'];
  assets.sort((a, b) => a.priority - b.priority ||
    exposureOrder.indexOf(a.exposure) - exposureOrder.indexOf(b.exposure) ||
    lifetimeOrder.indexOf(a.lifetime) - lifetimeOrder.indexOf(b.lifetime) || a.id.localeCompare(b.id, 'en'));
  return {
    status: assets.length ? 'reported' : 'no-input', scope: 'owner-supplied observations', assets,
    thisWeek: assets.filter(a => a.priority < 5).slice(0, 5).map(({ id, action }) => ({ id, action })),
    vendorUpdates: assets.filter(a => a.vendorUpdate === 'required').map(a => a.id),
    needsChecking: assets.filter(a => a.needsChecking).map(a => a.id)
  };
}

export function formatPriorities(report) {
  return [
    'Owner-supplied observations · ' + report.status,
    '| Asset | Surface | Operation | Exposure | Data | Lifetime | Owner | Evidence |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...report.assets.map(a => '| ' + [a.id, a.surface, a.role, a.exposure, a.data, a.lifetime, a.owner,
      a.crypto + ' (' + a.basis + ')'].join(' | ') + ' |'),
    '', 'Actions for this week', ...report.thisWeek.map(({ id, action }, i) => (i + 1) + '. ' + id + ' — ' + action),
    'Reported vendor updates: ' + (report.vendorUpdates.join(', ') || 'none recorded'),
    'Needs checking: ' + (report.needsChecking.join(', ') || 'none recorded')
  ].join('\n');
}
