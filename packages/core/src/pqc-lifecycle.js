// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro

export const PQC_PLAN_PATH = 'docs/pqc-migration.md';

function applicationEvidence(evidence, preset) {
  if (preset === 'app') return 'application preset';
  // These root files describe an application entry point or a deployment target.
  return evidence.structure?.rootFiles?.find(file =>
    /^(?:index\.html|Dockerfile|compose\.ya?ml|docker-compose\.ya?ml|Chart\.yaml|AndroidManifest\.xml|manage\.py|Procfile|fly\.toml|vercel\.json|netlify\.toml|next\.config\.(?:ts|mjs|js))$/.test(file)
  );
}

function coverageText(report) {
  const { filesScanned, partial } = report.coverage;
  const count = `Scanned ${filesScanned} eligible ${filesScanned === 1 ? 'file' : 'files'}`;
  return partial ? `${count}. Coverage is partial. Inspect skipped inputs in the inventory.` : `${count} within the scanner's file and rule scope.`;
}

const statusText = {
  'review-needed': 'Review the observed classical, classical-first or legacy use and any PQC disabling overrides.',
  'signals-found': 'The source inventory includes post-quantum or hybrid algorithms.',
  'no-signals': 'No supported algorithm patterns matched.',
  'inconclusive': 'The scanner could not establish complete coverage of its eligible inputs.'
};

export function auditPqc(evidence, preset) {
  const report = evidence.pqc;
  if (!report) return [];
  const { status } = report;
  if (status === 'no-signals' && !report.coverage.partial && !applicationEvidence(evidence, preset)) return [];
  return [{
    id: `LIFECYCLE_PQC_${status.replaceAll('-', '_').toUpperCase()}`,
    layer: 'lifecycle',
    severity: 'info',
    title: 'Post-quantum cryptography inventory',
    message: `${statusText[status]} ${coverageText(report)} Deployed algorithms and provider-managed TLS remain unverified.`,
    fixHint: 'Run `repokeel pqc check`. Confirm the endpoint owner and active configuration before planning a migration.',
    autoFixable: false
  }];
}

export function planPqc(evidence, preset, profile) {
  const app = applicationEvidence(evidence, preset);
  const keep = evidence.docFiles?.includes('pqc-migration.md');
  const report = evidence.pqc;
  if (!report || (!app && !profile && !keep && !report.coverage.partial && !report.findings.length)) return null;
  // The generated document can be published. Keep file locations in the local inventory.
  const counts = new Map();
  for (const { kind, algorithm, classification } of report.findings) {
    const group = `${kind} · ${algorithm} (${classification})`;
    counts.set(group, (counts.get(group) || 0) + 1);
  }
  const inventory = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([label, count]) => `- ${label} — ${count}`);
  const transport = report.findings.some(({ kind }) => kind === 'tls-group' || kind === 'ssh-kex');
  const content = [
    '# Post-quantum cryptography migration plan', '',
    ...(app ? [`Planning context: ${app}.`, ''] : []),
    ...(profile ? [`Review the selected starter fragment at \`${profile.relativePath}\`. Test its effective configuration in staging before deployment.`, ''] : []),
    '## Repository inventory', '',
    `Status ${report.status}. ${statusText[report.status]} ${coverageText(report)}`, '',
    ...inventory, ...(inventory.length ? [''] : []),
    'Refresh the snapshot with `repokeel pqc check`. Confirm which references are active and identify their owners. Record the commit and review date.', '',
    '## Decisions by cryptographic role', '',
    '- **Transport and key exchange.** Locate each TLS endpoint and SSH connection. For a CDN, load balancer or managed service, record who terminates the connection. Provider settings and negotiated groups are unknown until verified. Prioritize data that must remain confidential for years. Verify the negotiated exchange on each hop. Ask the provider about a protocol-supported hybrid group using ML-KEM. [NIST FIPS 203](https://csrc.nist.gov/pubs/fips/203/final)',
    '- **Signing and verification.** Inventory the producers and consumers of certificates, tokens, software signatures and long-lived signed records. Record key lifetimes and verifier upgrade constraints. Evaluate ML-DSA or SLH-DSA where the signing format and all required verifiers support them. [NIST FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) · [NIST FIPS 205](https://csrc.nist.gov/pubs/fips/205/final)',
    '- **Key management.** Identify the owner, key purpose, library or managed provider, supported algorithms and replacement schedule. Version envelopes with an algorithm identifier. Allowlist supported readers, retain historical decryptors, and verify restoration before switching writers. Record deployment evidence and key references in a private inventory. Use aggregate counts in shared reports.', '',
    ...(transport ? ['For an explicit NGINX `ssl_ecdh_curve` or OpenSSH server `KexAlgorithms` list, preview a candidate with `repokeel pqc migrate --file <relative-path>`. Review provider support and client compatibility before a staging trial.', ''] : []),
    'Use `repokeel pqc prioritize --file ASSESSMENT.json` to rank private owner-supplied observations by exposure, operation and protection lifetime. Keep the assessment outside the shared plan.', '',
    '## Pilot, evidence and rollback', '',
    '1. Assign an owner and a review date to each applicable role. Mark delegated services, unsupported inputs and unverified settings as unknown.',
    '2. Confirm provider and client support for the proposed algorithm. Test a supported hybrid key exchange in staging or test signature creation and verification with each required verifier.',
    '3. Record the tested versions, negotiated groups or verification results, compatibility failures and latency or size changes. Verify that required clients still work and that unexpected fallback is detectable.',
    '4. Save the previous configuration and identify the rollback owner. Rehearse restoration in staging. For signing changes, verify historical signatures after rollback.',
    '5. Obtain owner approval for rollout. After rollout, record dated evidence from the deployed environment and revisit every unknown.', ''
  ].join('\n');
  return {
    relativePath: PQC_PLAN_PATH, content, action: keep ? 'noop' : 'create',
    reason: keep ? 'Keep the existing cryptography migration plan' : 'Plan cryptography migration from repository evidence and unresolved deployment questions'
  };
}
