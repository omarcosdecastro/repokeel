# Post-quantum migration

Use the repository inventory to locate work, then verify the deployed system with its owner. A TLS connection, a certificate, a signed update and an encrypted backup can depend on four different implementations.

## What RepoKeel does

`repokeel audit` includes a bounded static inventory by default. The root GitHub Action reports its status and coverage in the job summary. `repokeel pqc check --json` adds repository-relative locations and recognized algorithm names for local review. Keep this detailed report with the project owner. The scan reads eligible working-tree files, including untracked files. Its rules cover selected Node and Web Crypto, Java JCA, Python and Go calls, plus TLS and SSH configuration. It skips hidden paths, generated dependencies, documentation, fixtures and common private-file locations. Literal Go TLS opt-outs in simple Dockerfile ENV or go.mod godebug lines are review candidates. Check the deployed Go version and test removal on maintained clients. [Go TLS changes](https://go.dev/doc/go1.24#crypto/tls)

Dynamic dispatch, remote endpoints, trust stores, binaries, transitive dependencies and provider-managed settings require separate evidence.

| Inventory result | Interpretation |
| --- | --- |
| `review-needed` | A recognized classical or obsolete declaration needs review in context. Identify what uses it. |
| `signals-found` | The inventory observed PQ or hybrid signals. Check both peers and the negotiated result. Classical alternatives can still be available. |
| `no-signals` | No supported rule matched within the inspected scope. Record delegated crypto or establish that the role does not apply. |
| `inconclusive` | Coverage gaps prevented a conclusion and there are no positive observations. Inspect the skipped counters. |

Check `coverage.partial` even when matches exist. Use `pqc check --strict` for a project that requires positive source evidence. It exits 1 for missing signals, unresolved coverage or findings requiring review. A successful strict check establishes only this static criterion. A generic repository audit keeps this inventory advisory.

`init` and `plan` propose `docs/pqc-migration.md` for applicable projects. Use the same preset and stage when previewing or writing the plan. Newly generated agent instructions point to it. Existing plans remain under maintainer control. The plan records aggregate observations. Keep endpoint names, key identifiers, internal paths and deployment receipts in a restricted inventory.

## Start a project with a known termination point

Choose the service you control. For NGINX, use `repokeel init --preset app --pqc-target nginx` and preview with `repokeel apply --preset app --pqc-target nginx --preview`. After review, repeat with `--write`. The starter fragment is `deploy/nginx/repokeel-groups.conf`. For OpenSSH, select `--pqc-target openssh` to create `deploy/sshd_config.d/40-repokeel-kex.conf`. The NGINX profile includes explicit classical alternatives. The OpenSSH profile prepends two hybrid exchanges to the installed defaults. Review those choices against your policy. Include the fragment in the staging service, then verify it. Generation preserves an existing fragment.

## Migrate a configuration fragment

For a checkout with a dedicated NGINX groups fragment or OpenSSH server KEX fragment:

```sh
repokeel pqc migrate --file nginx/tls-groups.conf --json
repokeel pqc migrate --file sshd_config.d/40-kex.conf --json
```

The preview reports the original list, proposed list, line and SHA-256 of the input. NGINX candidates put `X25519MLKEM768` first in an explicit supported `ssl_ecdh_curve` list and replace the retired `X25519Kyber768Draft00` spelling with the standardized group. OpenSSH candidates prepend `mlkem768x25519-sha256` to a supported `KexAlgorithms` list. Both retain the configured classical alternatives. Prefer maintained provider defaults when they already negotiate the required group. An absent list does not call for generating an override.

Review the actual server build, both peers, and fallback policy. In the checkout, repeat the command with `--write --expect-sha256 <digest-from-preview>` to apply the reviewed change. RepoKeel rechecks the input and saves the original under `.repokeel/backup/`. Keep that directory private. Restore the saved file to undo the change. The command edits the selected fragment only. Deployment and reload remain with the service owner.

The supported input is UTF-8, at most 128 KiB, with one active directive plus optional comments and blank lines. Use `nginx.conf` or a `.conf` under an `nginx/` directory, and `sshd_config` or a file in `sshd_config.d/`. Multi-directive configurations, system crypto policies, modifiers and unrecognized groups go to manual review. Invalid inputs and stale writes exit 2. Manual review exits 1. Check backup, effective configuration and service recovery before rollout.

## Verify the OpenSSH preference

The generated server fragment contains this preference. On a client, the same directive can be scoped to the intended host in its configuration.

```sshconfig
KexAlgorithms ^mlkem768x25519-sha256,sntrup761x25519-sha512@openssh.com
```

Confirm both algorithm names with `ssh -Q kex` on the intended client. Inspect the effective configuration with `ssh -G yourserver` and `sshd -T` on the server, including matching conditions if applicable. The caret prepends supported names to the defaults. It permits classical fallback and requires a version that recognizes both names. SNTRUP and ML-KEM are distinct algorithms. Apply the deployment's provider and compliance requirements. [OpenSSH client configuration](https://man.openbsd.org/ssh_config#KexAlgorithms) · [OpenSSH server configuration](https://man.openbsd.org/sshd_config#KexAlgorithms)

On an authorized server with a trusted host key and a shell account, check a **fresh connection**. In Bash or Zsh:

```sh
set -o pipefail
ssh -S none -o BatchMode=yes -o StrictHostKeyChecking=yes -v yourserver true 2>&1 | grep -F 'debug1: kex: algorithm:'
```

Read the negotiated name and the pipeline exit status. A successful session can negotiate a classical fallback. A failed login can still print a KEX line. With jump hosts, attribute the result to the correct hop. For a staging acceptance test, repeat with one allowed group at a time using `-o KexAlgorithms=mlkem768x25519-sha256` or the SNTRUP name. The ML-KEM/X25519 exchange is specified in [RFC 10042](https://www.rfc-editor.org/rfc/rfc10042.html). The static inventory can see the prefixed names but reports partial coverage for inherited defaults.

## Choose the mechanism by role

| Surface | Migration decision | Evidence to collect privately |
| --- | --- | --- |
| Website, CDN, proxy, API or service mesh | Inventory client-to-edge, edge-to-origin and internal mTLS separately. Pilot a standard TLS 1.3 hybrid group on each applicable hop. | Negotiated group, peer authentication, certificate chain, fallback frequency, handshake errors, latency and size on representative clients. |
| SSH servers, Git transport and automation | Review effective client and server KEX lists. OpenSSH 9.9 introduced ML-KEM/X25519 and 10.0 prefers it by default. Review host and user signatures separately. | Effective server configuration, negotiated exchange, client compatibility, recovery access. |
| Mobile, desktop, SDK or end-to-end protocol | Inventory OS versions, bundled providers, certificate pinning, protocol versioning and who can upgrade each peer. Use a maintained protocol implementation. | Oldest supported device, mixed-version rollout, authenticated negotiation, offline behavior and an upgrade path. |
| KMS, storage, database, archive or backup | Identify where keys are established, wrapped and recovered. Prioritize confidential data with a long retention period. Version the envelope and stage rewrapping or re-encryption with a restore test. | Provider and module support for the exact operation, test restoration of historical ciphertext and retained decryption keys. |
| PKI, tokens, package signing, firmware and secure boot | Inventory signers, verifiers, certificate formats, HSMs, trust anchors and device update paths. Upgrade verifiers before changing what signers emit. | Positive, tampered and historical signature cases, size limits and rollback behavior. A hybrid TLS exchange does not test signatures. |
| Static or documentation-only project | Identify the hosting or distribution service and the owner of transport and release signing. | Provider evidence or a reason the role does not apply. |

FIPS 203 specifies ML-KEM for key establishment. Use it in an authenticated protocol that derives keys for symmetric encryption. FIPS 204 specifies ML-DSA for signatures. FIPS 205 specifies SLH-DSA, a stateless hash-based signature alternative with different size and performance costs. Choose parameter sets through the relevant protocol, security policy and provider. Review bulk encryption, hash functions, password hashing and MACs according to their own security requirements. Replacing a checksum with a KEM would change its function. Consult the standards' errata and the actual provider's validation record when assurance requirements apply. [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) · [FIPS 205](https://csrc.nist.gov/pubs/fips/205/final) · [NIST SP 800-227](https://csrc.nist.gov/pubs/sp/800/227/final)

RFC 10024 defines three hybrid TLS 1.3 groups, including X25519MLKEM768. OpenSSL 3.5 enabled hybrid groups by default. A custom groups list, deployed module or older peer can change the result. Confirm the TLS library linked into the service. For X.509, RFC 9881 specifies identifiers for ML-DSA. Deployment also depends on the CA, relying parties and platform trust policies. [RFC 10024](https://www.rfc-editor.org/rfc/rfc10024.html) · [OpenSSL 3.5](https://openssl-library.org/news/openssl-3.5-notes/) · [NGINX TLS module](https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_ecdh_curve) · [OpenSSH PQ guidance](https://www.openssh.org/pq.html) · [RFC 9881](https://www.rfc-editor.org/rfc/rfc9881.html)

## Verify a pilot and record its limits

1. Identify which operation protects which asset, its secrecy or verification lifetime, the owner of each peer, and how long upgrades take. Unknowns belong in the migration plan. For a formal cryptographic bill of materials, use a supported CBOM schema and include dependencies and external services. [NCCoE migration project](https://www.nccoe.nist.gov/applied-cryptography/migration-to-pqc) · [CycloneDX CBOM](https://cyclonedx.org/capabilities/cbom/)
2. Check the actual configuration in staging. For NGINX run its native configuration test. For SSH inspect the effective server configuration with representative match conditions. Keep a recovery connection available during an SSH rollout.
3. On an authorized staging fixture, require TLS 1.3, force the candidate group, verify the certificate and hostname, and record the negotiated group. Repeat with the oldest supported client and with ordinary unforced client settings. An allowed classical fallback and a required hybrid-only policy need different acceptance tests.
4. Check each provider-managed hop separately. For example, Cloudflare documents origin key agreement policies and AWS KMS documents how to verify a specific hybrid TLS API call. Assess data already collected under older cryptography separately. [Cloudflare origin key exchange](https://developers.cloudflare.com/ssl/origin-configuration/automatic-key-exchange/) · [AWS KMS PQ TLS](https://docs.aws.amazon.com/kms/latest/developerguide/pqtls.html)
5. Roll out gradually, monitor negotiation and failures, and rehearse rollback. Revalidate after a configuration, key format, provider build, certificate, OS or client change. Keep older verification keys and necessary decryptors until retention and recovery requirements are satisfied.

Standards reviewed December 2026. NIST IR 8547 describes the transition away from vulnerable public-key standards. UK NCSC planning milestones are 2028 for discovery and planning, 2031 for priority migrations, and 2035 for broad completion. Apply deadlines appropriate to the system and its jurisdiction. NIST also tracks Falcon and HQC standardization. A candidate or draft identifier needs an explicit interoperability decision before deployment. [NIST IR 8547](https://csrc.nist.gov/pubs/ir/8547/final) · [NCSC timelines](https://www.ncsc.gov.uk/guidance/pqc-migration-timelines) · [NIST PQC status](https://csrc.nist.gov/projects/post-quantum-cryptography)

## Assess assets outside the checkout

Someone who records traffic protected with vulnerable public-key agreement could potentially recover it if a sufficiently capable quantum computer becomes available. The contents, date of any capture and future decryption capability are unknown. Changing a password or rotating a key can protect future use. Revoke active sessions separately when the service requires it. It cannot change ciphertext or personal information already copied. A signature determines what a verifier trusts. Changing that signature algorithm does not retroactively encrypt a record. [NSA guidance, December 2026](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/) · [CISA, NSA and NIST migration guidance](https://www.cisa.gov/sites/default/files/2023-08/Quantum-Readiness%20-%20Migration%20to%20Post-Quantum%20Cryptography_508c.pdf)

Use owner-supplied observations. When helping an owner collect evidence, show the exact command, destination and expected output before an active test. Record only what the owner shares. Keep credentials, private keys, recovery codes, certificate bodies, customer files and packet captures out of the assessment.

| Surface | What to check |
| --- | --- |
| Domains | Record TLS version and negotiated group for both a normal client and a forced hybrid test. Separately record certificate key type, signature algorithm, issuer, expiry and trust validation. A compatible test client proves one connection. |
| Cloud accounts | Check KMS key usage, SSO token signing, DKIM, update signing, password-manager recovery, backups and restore tests. Record each provider and verifier separately. Request provider evidence for internal operations. |
| Code | Use source locations from `pqc check`. Verify call sites, algorithm identifiers such as secp256k1, token verification, dependencies, provider versions and who controls upgrades. Use the existing sharing check for secret findings. Identify a location without reproducing a value. |
| Laptops | From explicitly shared settings, distinguish SSH identity keys and host signatures from negotiated KEX. Review GPG use, added trust roots, VPN protocol and inbound services with the owner. |
| Home or office network | Start with the router's owner-provided device list. Confirm identities, enabled services and remote access in device settings. Mark unrecognized devices as unknown. A device name alone cannot establish exposure. |
| Firmware | Record model, installed version and vendor support status privately with a dated vendor source. Ask the vendor which update signature formats the installed bootloader accepts, how trust anchors change, and how older devices recover. |
| Historical information | Classify medical, tax, customer and credential data by confidentiality lifetime. Record evidence of exposure separately from a plausible exposure. Treat archived signed records according to their verification lifetime. |

### Prioritize up to five actions

Create a private JSON file in the selected assessment directory. Use aliases for assets. Separate multiple operations on the same system into different rows. Run `repokeel pqc prioritize --file assessment.json` for a table, or add `--json` for machine output. The command reads only the supplied file and makes no network requests.

```json
{
  "version": 1,
  "assets": [
    {"id":"edge-a","surface":"domain","role":"key-exchange","data":"tax","exposure":"internet","lifetime":"long","owner":"team","crypto":"classical","basis":"live-tested","support":"supported","vendorUpdate":"none"},
    {"id":"mail-signing","surface":"cloud","role":"signature","owner":"provider"},
    {"id":"update-verifier","surface":"firmware","role":"signature","vendorUpdate":"required","owner":"vendor"}
  ]
}
```

Each row requires a unique lowercase alias (letters, digits and hyphens, beginning with a letter, up to 40 characters) and a surface. Omitted optional values mean `unknown`. Limit the file to 64 KiB and 128 rows. The accepted values are:

| Field | Choices |
| --- | --- |
| surface | domain, cloud, code, endpoint, network, firmware, archive |
| role | key-exchange, key-wrap, signature, symmetric, unknown |
| data | tax, health, customer, credentials, software, other, unknown |
| exposure / lifetime | internet, internal, offline, unknown / long, short, unknown |
| owner / support | team, provider, vendor, unknown / supported, ended, unknown |
| crypto / basis | classical, hybrid, post-quantum, unknown / live-tested, provider-reported, source-only, unknown |
| vendorUpdate | required, none, unknown |

Classify the lifetime against retention requirements and migration lead time. Keep exact dates in the private source record. The order is a planning heuristic. It first surfaces unsupported internet-facing assets, then long-lived confidential information with reported classical public-key protection on an exposed path. Long-lived signature verification has its own action. Unknowns stay visible, including outside the five suggested actions. A confirmed vendor dependency has a separate list. The output repeats the supplied evidence basis. An empty assessment returns `no-input` and exit 1. Within a priority group, internet exposure and long protection lifetimes come first. Malformed input returns exit 2.

## Design references

The source-location and coverage fields draw on the distinction between evidence and a finding in [Archify](https://github.com/tt-a1i/archify/blob/a6bc02e150bc12c9394433d16fb063d03a046769/archify/modules/code-analysis/schemas/findings.schema.json). Byte-level change detection matters when an API retains the same shape, as illustrated by [Understand-Anything](https://github.com/Egonex-AI/Understand-Anything/blob/b232f356446295e4eaa05b9b285e08ce5cd5e8a0/understand-anything-plugin/packages/core/src/fingerprint.ts). The shared summary uses a small set of public fields, a principle also present in [Context Engineering](https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering/blob/9f062cad10b9d2d46c0aa4206b025be6bb5a85b1/governance/export-policy.schema.json). The migration questions about data lifetime, peer ownership and interoperability were informed by [quantum-safe](https://github.com/DrCintas/quantum-safe/blob/05c801920dbdb35d419b18c913cd34819fed18fd/skills/quantum-safe/references/inventory.md).
