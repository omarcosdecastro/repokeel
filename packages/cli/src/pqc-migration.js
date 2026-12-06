// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { applyPlan, PQC_PROFILES, readCheckedBytes } from '@repokeel/core';

const nginx = {
  ...PQC_PROFILES.nginx,
  allowed: new Set(['X25519', 'X448', 'prime256v1', 'secp256r1', 'secp384r1', 'secp521r1', 'P-256', 'P-384', 'P-521'])
};
const ssh = {
  ...PQC_PROFILES.openssh,
  allowed: new Set(['curve25519-sha256', 'curve25519-sha256@libssh.org', 'ecdh-sha2-nistp256',
    'ecdh-sha2-nistp384', 'ecdh-sha2-nistp521', 'diffie-hellman-group14-sha256',
    'diffie-hellman-group16-sha512', 'diffie-hellman-group18-sha512'])
};

function selectProfile(file) {
  if (!file || file.length > 1024 || !file.split('/').every(p => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(p))) return;
  if (/(^|\/)sshd_config$|(^|\/)sshd_config\.d\/[^/]+\.conf$/.test(file)) return ssh;
  if (/(^|\/)nginx\.conf$|(^|\/)nginx\/.+\.conf$/.test(file)) return nginx;
}

export async function migratePqc(root, file, expected) {
  const profile = selectProfile(file);
  if (!profile) throw new Error('Unsupported configuration path.');
  // Reject links at every level, even ones pointing elsewhere within the checkout.
  let current = root;
  for (const part of file.split('/')) {
    current = path.join(current, part);
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Linked path.');
  }
  const bytes = readCheckedBytes(root, file, 128 * 1024, true);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (expected && expected !== sha256) throw new Error('Stale preview.');
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const manual = { status: 'manual-review', file, reason: 'Expected one supported key exchange directive in a dedicated configuration fragment.' };
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(source) || /\r(?!\n)/.test(source)) return manual;
  const lines = source.split('\n');
  const active = lines.map((text, index) => ({ text, index })).filter(({ text }) => !/^[ \t]*(?:#.*)?\r?$/.test(text));
  if (active.length !== 1) return manual;
  const { text, index } = active[0];
  const pattern = profile === nginx
    ? /^([ \t]*ssl_ecdh_curve[ \t]+)([A-Za-z0-9:-]+)([ \t]*;[ \t]*(?:#.*)?\r?)$/
    : /^([ \t]*KexAlgorithms[ \t]+)(\^?[A-Za-z0-9@.,-]+)([ \t]*(?:[ \t]#.*)?\r?)$/i;
  const match = pattern.exec(text);
  if (!match) return manual;
  if (profile === ssh && match[2] === '^' + profile.hybrid + ',' + profile.secondHybrid) {
    return { status: 'already-configured', file, line: index + 1, policy: 'prefer-hybrid-with-inherited-defaults' };
  }
  const groups = match[2].split(profile.delimiter);
  const retired = g => profile === nginx && g === 'X25519Kyber768Draft00';
  if (!groups.every(g => g === profile.hybrid || profile.allowed.has(g) || retired(g))) return manual;
  if (groups[0] === profile.hybrid && !groups.some(retired)) return { status: 'already-configured', file, line: index + 1 };
  const after = [profile.hybrid, ...groups.filter(g => g !== profile.hybrid && !retired(g))].join(profile.delimiter);
  const preview = { status: 'planned', file, line: index + 1, directive: profile.directive, before: match[2], after, sha256 };
  if (!expected) return preview;
  const marker = fs.lstatSync(path.join(root, '.git'));
  if (!marker.isDirectory() && !marker.isFile()) throw new Error('Expected repository checkout.');
  lines[index] = match[1] + after + match[3];
  const update = { relativePath: file, content: lines.join('\n'), action: 'update', expectedSha256: expected };
  const result = await applyPlan({ files: [update] }, { rootDir: root, write: true });
  return { ...preview, status: 'applied', backup: path.relative(root, result.backups[0]) };
}
