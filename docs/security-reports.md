# Review security changes and scanner reports

## Triage an existing finding

Use this offline check to decide what a reviewer still needs. It classifies your assessment.
It cannot verify consent, prove an impact or submit a report.

Before any live work, confirm the owner, exact assets and revisions, exclusions, permitted methods,
time window and evidence retention rules. Stop if permission is unclear or an exclusion applies.
Review tool provenance, permissions and data destinations separately before running any scanner.

Keep the underlying evidence in an access-controlled location outside the checkout.
Save only these five fields in a UTF-8 JSON file named `case.json` there (16 KiB maximum).

```json
{
  "version": 1,
  "scope": "in-scope",
  "evidence": "independent",
  "impact": "demonstrated",
  "history": "similar"
}
```

```sh
repokeel security triage --path "${PRIVATE_DIR:?}" --file case.json --json
```

The example returns `supported`, `duplicate-risk` and `human-review`. A similar title cannot settle whether two reports share a cause.
The CLI always returns `authorized: false`. Exit 0 means a supported claim within the stated scope needs review.
Exit 1 covers other assessments. Exit 2 indicates invalid arguments or input.

| Field | Allowed values and decision |
| --- | --- |
| `scope` | Use `in-scope` only with explicit coverage. Use `out-of-scope` for exclusions, `unknown` for missing or placeholder scope and `conflict` for contradictory terms. These last three set `nextStep` to `stop`. |
| `evidence` | Use `reproduced` for a controlled observation or `independent` for corroborating evidence. A failed control or intermittent result stays `inconclusive`. Reserve `refuted` for positive counterevidence. |
| `impact` | Use `demonstrated` for an observed security consequence, `none` for an informational observation or `unknown` when impact needs evidence. A refutation with demonstrated impact is inconclusive. |
| `history` | Use `unknown` without history, `similar` for a possible match, `different` for a separate cause, `same-open` for a confirmed duplicate or `verified-return` for a regression. |

Compare the component, revision, root cause and consequence against the prior record.
Link a confirmed duplicate once and preserve both sets of evidence. Identical scanner files alone cannot establish a duplicate finding.
For a regression, document the verified fix and the affected later revision. A changelog alone is insufficient.

Keep preconditions, expected and observed behavior, the strongest alternative explanation, working controls,
impact, remediation and uncertainty in the private case record. Follow the project's private reporting policy
and obtain permission before sharing. Never paste raw reports, tokens or personal data into an issue.

## Compare committed workflow configurations

Use this native check when a pull request updates GitHub Actions. From the RepoKeel checkout, give the checker the target Git repository and two complete commit IDs. This example compares the latest commit with its first parent in a project with at least two commits.

```sh
project=../my-project
base=$(git -C "$project" rev-parse --verify 'HEAD^1^{commit}')
head=$(git -C "$project" rev-parse --verify 'HEAD^{commit}')
node bin/security-review.mjs --path "$project" --base "$base" --head "$head" --json
```

RepoKeel reads Git objects without running the proposed changes. It flags remote actions and container images with mutable references, plus explicit `write-all` permissions on workflows or jobs. It compares remote references as written. Inspect the private Git diff to locate a finding.

### Review a Claude Code Action step

A PR can keep the same pinned Action and still change who can trigger it or what appears in logs. RepoKeel checks these literal `with` inputs on steps that use `anthropics/claude-code-action@…`. It runs offline without a model or an API key.

| CLI rule | Setting | What to review |
| --- | --- | --- |
| `CLAUDE_ALL_BOTS` | `allowed_bots: '*'` | Limit triggers to bots you trust. |
| `CLAUDE_ALL_NON_WRITERS` | `allowed_non_write_users: '*'` | With an explicit GitHub token, this can skip the write-access check. Remove the wildcard. |
| `CLAUDE_FORK_PRS` | `allow_fork_prs: true` | Check whether fork contributions need this workflow and which credentials the event provides. |
| `CLAUDE_UNRESTRICTED_PRS` | `restrict_untrusted_prs: false` | Keep the default command restrictions for contributors without write access. |
| `CLAUDE_FULL_OUTPUT` | `show_full_output: true` | Full logs can contain sensitive tool output. Leave this off for routine reviews. |

For example, removing full output and allowing all bots in the same job yields one removed finding and one introduced finding. The total stays the same. Strict mode still fails.

The CLI reports counts for each observed setting. It compares occurrences by file, job and rule. Composite actions use the file and rule. The GitHub Action returns only totals. Neither output includes prompt text or input values.

These checks describe configuration. They cannot determine who actually invoked Claude, which permissions took effect or whether runner debugging enabled extra logging. They exclude other actions and subpaths such as `agent-approval-check`. Compare your pinned version with [Anthropic’s input definitions](https://github.com/anthropics/claude-code-action/blob/bbf0250c9672175517039bce8e01e0ec1dfc7b23/action.yml) and [security guidance](https://github.com/anthropics/claude-code-action/blob/bbf0250c9672175517039bce8e01e0ec1dfc7b23/docs/security.md).

### Interpret the result

With `--strict`, newly observed findings exit with code 1. Invalid input or an incomplete comparison exits with code 2. For example, an expression in a tracked Claude input needs manual review. The reader does not evaluate it.

The comparison supports literal block mappings in workflow files directly under `.github/workflows/` and in `action.yml` or `action.yaml` manifests. Use a workflow validator to check YAML syntax and the GitHub Actions schema. A `compared` result covers recognized bindings only.

Use a Git checkout with its own object store. Linked worktrees and object alternates are unsupported. Each commit can contain up to 256 selected manifests. Each manifest can be up to 256 KiB, with a combined limit of 4 MiB across both snapshots. Unsupported bindings, unavailable objects and reads beyond these limits produce an incomplete result.

[GitHub Actions integration](github-audit.md#review-security-changes-in-pull-requests) · [GitHub guidance on secure use](https://docs.github.com/en/actions/reference/security/secure-use)

Rivetmark compares a saved baseline with a later observation. RepoKeel applies that design principle to two committed revisions, using its own rules and output format. [Rivetmark baseline implementation](https://github.com/omarcosdecastro/rivetmark/blob/d7fe33fca5ce372020f3289d96e55ef6acf341a0/rivetmark/baseline.py)

## Scan GitHub Actions with CodeQL

The [Actions security workflow](../.github/workflows/actions-security.yml) scans workflows and action definitions on pull requests, pushes to `main` and manual runs. It uses the [GitHub Actions query pack](https://github.com/github/codeql/tree/main/actions/ql/src). The existing JavaScript and TypeScript job covers application code, including JavaScript used by actions.

| Check | Reviewed set | Passing summary |
| --- | --- | --- |
| CodeQL Actions | Empty. Any finding requires review. | `Reviewed Actions finding identities: match` |
| CodeQL JavaScript and TypeScript | Existing application baseline | `Reviewed finding identities: match` |

The Actions baseline lives in the workflow. It cannot fall back to report-only mode when a variable is missing. Only a complete CodeQL run with the Actions query pack and zero results passes. A different result set produces `mismatch`. Missing or invalid evidence produces `inconclusive`. Both fail. A runner or initialization failure can stop the job before a verdict.

To use this check in another repository, review the pinned actions and reader, then copy the workflow. Require **CodeQL Actions** alongside the existing application check in branch rules after the first successful run. Keep both checks and protect changes to their workflow files. A workflow file alone does not configure branch protection.

Review unexpected findings privately. Fix the cause and rerun the check. Keep debug logging disabled and keep reports and databases on the runner. The JavaScript baseline variable and CLI candidate digests do not apply to Actions.

## Scan JavaScript or TypeScript with CodeQL

GitHub CodeQL can examine application source for patterns that need security review. RepoKeel supplies the workflow and summarizes the resulting SARIF report. The native workflow-configuration checks above run independently of CodeQL.

To enable the same job in an eligible project, copy the [application security workflow](../.github/workflows/application-security.yml) into its workflows directory. It runs on pull requests, pushes to main and manual dispatch. It disables Code Scanning result uploads, database uploads and the configured caches. The raw report stays on the runner. The job summary and log publish aggregate counts and the baseline verdict; normal GitHub Actions logs and service status are still visible according to the repository settings.

In RepoKeel, a successful run must match the two reviewed findings by rule, repository-relative file and CodeQL location fingerprints. The check accepts a change in result order. A replacement, duplicate, missing record or unreadable report fails the job. The log and job summary show the verdict without printing individual findings.

To review a mismatch, reproduce the scan privately on the same revision and compare each finding with the reviewed code. If the change is intended, review the matcher update and pin the workflow reader to the reviewed commit. The workflow never learns new findings from a PR scan. Copies in other repositories report counts by default and can enforce their own reviewed set. For a different scanner or language, use the existing-report procedure below.

The integration runs on a GitHub-hosted runner and uses the JavaScript/TypeScript analyzer without a build step. This public MIT-licensed repository fits the open-source use case in the CodeQL CLI terms. For another repository, check GitHub Code Security availability and the terms that apply to your organization before enabling the workflow. CodeQL has its own license. [GitHub code scanning](https://docs.github.com/en/code-security/concepts/code-scanning/codeql/code-scanning-with-codeql) · [CodeQL CLI terms](https://github.com/github/codeql-cli-binaries/blob/main/LICENSE.md)

### Update the public analysis workflow pin

1. Merge the reviewed reusable workflow into RepoKeel’s `main`. Record the full SHA of the resulting commit on `main`. A squash merge creates a new SHA.
2. In a second pull request, update `jobs.scan.uses` in the application security workflow to that SHA. CI verifies that the public workflow pin is reachable from RepoKeel’s `main`. After this update merges, downstream projects can copy the caller from `main` or update only their `uses` line and preserve their baseline settings.

### Require your own reviewed CodeQL baseline in CI

For JavaScript/TypeScript projects, opt in with `security summarize --baseline FILE`. The gate accepts a single complete inline CodeQL run. It resolves ungrouped `js/` rules and grouped rules from `codeql/javascript-queries`. Configure the scanner language, suite, version and source revision in trusted CI. The report alone cannot establish scan coverage, particularly when it has no findings.

Generate a candidate privately from a known base scan. Inspect the raw findings and the affected code with an independent reviewer. Keep both the candidate and the accepted file private. The command reads the report and prints only the schema and digests. It does not write or approve a baseline.

```sh
umask 077
repokeel security summarize --path "$private_dir" --file base.sarif --candidate-digests > "$private_dir/candidate.json"
```

The JSON object has exactly two fields. `schema` must equal `repokeel-codeql-js-baseline-v1`. Each entry in `digests` is the lowercase SHA-256 of the UTF-8 JSON array `[ruleId, relativeFileURI, primaryLocationLineHash, primaryLocationStartColumnFingerprint]`, serialized without whitespace. Order is immaterial. Repeated identities retain their multiplicity. Use `{"schema":"repokeel-codeql-js-baseline-v1","digests":[]}` to require zero findings. Digests can be compared against guessed identities. Store the accepted file in a protected private repository or equivalent private, versioned storage.

After the existing CodeQL analysis step, run the following in a trusted CI job. Provision `REPOKEEL_CLI` as the absolute path to the installed CLI from an independently reviewed, full commit SHA that includes this feature. Provision `POLICY_CHECKOUT` as a separate checkout of your private policy repository at the approved, immutable base revision. Use read-only access for that checkout. The analyzed pull request must not control either revision, the job definition, or the comparison directory.

```sh
set -eu
umask 077
private_dir=$(mktemp -d)
trap 'rm -rf "$private_dir"' EXIT
cp "$RUNNER_TEMP/repokeel-codeql-results/javascript.sarif" "$private_dir/current.sarif"
cp "$POLICY_CHECKOUT/reviewed-codeql.json" "$private_dir/reviewed.json"
node "$REPOKEEL_CLI" security summarize --path "$private_dir" \
  --file current.sarif --baseline reviewed.json
```

Make the job a required check. Its public output contains aggregate counts, the report digest and the comparison verdict. Keep raw reports and baselines out of uploaded artifacts and logs. Exit 0 means an exact match. Exit 1 means an identity was added, removed, replaced or its count changed. Exit 2 means the check could not validate the input. Investigate changes privately. Update the accepted baseline through independent review. Never generate an accepted baseline in a PR job. A matching scan does not approve a PR.

### Enable the check in a copied GitHub workflow

After reviewing the baseline privately, compute its set digest with Node.js:

```sh
node --input-type=module - "$private_dir/reviewed.json" <<'JS'
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const { schema, digests } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const reviewed = JSON.stringify({ schema, digests: digests.sort() });
console.log(createHash('sha256').update(reviewed).digest('hex'));
JS
```

1. Copy the [application security workflow](../.github/workflows/application-security.yml). It calls the analysis workflow by full commit SHA. Review that revision when you adopt or update it.
2. Set the repository Actions variable `REPOKEEL_CODEQL_BASELINE_SHA256` to the printed digest. Use exactly 64 lowercase hexadecimal characters. The caller passes the variable through a reusable workflow secret. Keep the reviewed file private.
3. In the copied workflow, change `require-reviewed-baseline: false` to `require-reviewed-baseline: true`. Commit this setting to the protected workflow. The check then fails if the variable is cleared. With the default `false`, downstream projects get counts when the variable is unset and an enforced comparison when it is set. RepoKeel itself always enforces its built-in reviewed set.
4. Restrict changes to the caller, the checked revision of the reusable workflow, and the Actions variable. Require the terminal check named `CodeQL JavaScript and TypeScript` for the protected branch. Confirm the required check comes from GitHub Actions and appears for the current revision.

### Diagnose a copied workflow check

| Observation | What to verify |
| --- | --- |
| Configuration error before checkout | Check the tracked boolean and the repository variable. A malformed nonempty digest fails in both modes. A missing digest fails in required downstream mode. |
| Missing or skipped job | Check the event, branch filters, workflow eligibility and Actions policy. The terminal check accepts only a successful analysis job. If the caller never runs, require its check and keep the change pending. |
| Green check on an earlier commit | Compare the current PR head and the analysis checkout recorded by GitHub. A PR can analyze a test merge commit. Verify the new head with its current base before using the result. |
| Partial report, failed invocation or unexpected coverage | Inspect the scanner setup, source root, language, query suite, analyzed revision and invocation status. Zero results alone cannot establish coverage. |
| Reviewed identities mismatch | Reproduce the scan privately on the same revision with matching scanner settings. Compare identities and multiplicity before changing the protected baseline. |

### Inspect findings from a hosted run

Use a clean checkout of the revision in the analysis log. On a pull request, GitHub normally analyzes a test merge commit. Match the CodeQL bundle, query pack and suite from that run. The following commands use the bundle's default JavaScript security suite. Run them from the checkout in a POSIX shell with the CodeQL CLI on your path.

```sh
review=$(mktemp -d)
git rev-parse HEAD > "$review/revision.txt"
codeql database create "$review/db" --language=javascript-typescript --build-mode=none --source-root=.
codeql database analyze "$review/db" codeql/javascript-queries:codeql-suites/javascript-code-scanning.qls \
  --format=sarifv2.1.0 --output="$review/findings.sarif"
```

Open `findings.sarif` privately to inspect the rule, file and line. To decide what a change introduced, repeat the scan on the base revision with the same settings. Match the findings to the affected code. Subtracting the two totals can hide a new finding when another one disappears. The temporary directory contains source material and the raw report. [CodeQL CLI bundles](https://github.com/github/codeql-action/releases) · [Analyzing a CodeQL database](https://docs.github.com/en/code-security/codeql-cli/getting-started-with-the-codeql-cli/analyzing-your-code-with-codeql-queries)

## Review an existing security report

Use RepoKeel when a scanner has already produced a SARIF 2.1.0 file and you want to see what it reported. SARIF is a format for exchanging analysis results. The report can contain source snippets, private paths and reviewer comments. Keep the original in a private directory.

## Read the report

From the [RepoKeel checkout](../README.md#use-repokeel-on-your-project), point `--path` at the directory holding the private report. The file name is relative to that directory.

```sh
pnpm --silent repokeel security summarize --path ../private-reports --file audit.sarif --json
```

The command reads the file locally. It prints aggregate counts and a digest of the input. Two people with the same digest can check that they reviewed the same bytes. Record the scanner version, configuration and scanned commit separately. The scheduled GitHub Action runs the repository audit. Invoke this summary command separately where you keep the report.

| Status | Exit | How to read the summary |
| --- | ---: | --- |
| `reported` | 0 | The supported fields contain explicit run evidence with no detected execution gap. Findings can still be present. |
| `partial` | 1 | Review the counters for missing result lists, invocation evidence, converter failures or notifications before relying on the counts. |
| `invalid` | 2 | Check the arguments and file. A readable inline SARIF 2.1.0 UTF-8 JSON document of up to 8 MiB is required. Externalized report data is unsupported. |

`localAnalysis: NOT_RUN` means RepoKeel read the report without running the scanner. The counts describe records as submitted. A `pass`, a pending suppression and a confirmed correction have different meanings. Omitted levels are counted separately. Aggregates can still be sensitive when combined with other information.

When a run declares a conversion, RepoKeel reports the converter invocation separately. A missing converter invocation, unknown or failed execution, error notification, or notification without an explicit level makes the summary partial. When conversion metadata is absent, the converter count is zero and conversion history is unknown.

Read the result counts alongside the invocation information. An explicit empty result list and a run that failed before producing a result list describe different situations. A suppression record can describe a pending request, an acceptance or a rejection. A person still needs to determine whether the finding applies to the selected revision. [OASIS SARIF 2.1.0](https://docs.oasis-open.org/sarif/sarif/v2.1.0/os/sarif-v2.1.0-os.html)

## Try it with a synthetic report

Save this example as `audit.sarif` in your private reports directory and run the command above.

```json
{
  "version": "2.1.0",
  "runs": [{
    "tool": { "driver": { "name": "Example" } },
    "invocations": [{ "executionSuccessful": true }],
    "results": []
  }]
}
```

The summary shows `status: reported` and zero result records. Change `true` to `false` and run the command again. It exits with code 1 and shows `status: partial`. Nothing about the project code changed between these two reports.

## Make a triage decision

1. Identify the report, scanner version, configuration and target revision. A new detector can change the counts even when the project code is identical.
2. Open the relevant source privately. Record the evidence that supports or contradicts the finding. Keep an inconclusive finding open if the report lacks context.
3. Review a proposed correction on its own diff. Run the relevant project checks on the exact commit. Record any checks that were skipped.
4. Use the project's private reporting route for sensitive evidence. Before a public push, use [the sharing check](using-repokeel.md#check-files-before-a-public-push). It inspects working files, the Git index and HEAD. It warns about SARIF filenames and artifacts under recognized timestamped Claude Security report directories. Ignored, untracked files are outside this inventory. Custom report names and older commits need separate review.

Cloudflare's security-audit-skill stores its reports outside the audited repository by default. The sharing check warns when a selected Git path contains a file under `security-audit-skill/<target>/run-<N>/`. The warning gives the count and snapshot sources and omits report paths and text. [Cloudflare's documented output layout](https://github.com/cloudflare/security-audit-skill/blob/c1c8a8c1471069fb0e188eeaff69b8e8db6564a8/skills/security-audit/SKILL.md#L51)

Claude Security documents a separate triage step for existing SARIF reports and recommends reviewing rejected findings. An empirical study of project-scale detection found both missed issues and false positives in the tools and projects evaluated. These observations motivate human review of ambiguous cases. [Anthropic documentation](https://code.claude.com/docs/en/claude-security) · [Project-scale study](https://arxiv.org/abs/2601.19239)

## Review access to individual records

A `compared` workflow result describes workflow configuration. A `reported` SARIF summary describes the scanner records supplied to RepoKeel. For applications with private or team records, review object-level authorization in the application code.

1. For each changed operation, identify how the server establishes the caller’s identity, which permission the action requires, and whether it applies to the specific record. Check the record’s workspace scope and any documented policy for shared records or administrator access.
2. Trace the decision to the handler, query or backing policy that enforces it.
3. Use the project’s test suite with synthetic callers and records. Verify that permitted operations succeed and denied operations leave data undisclosed and unchanged.

Keep the reviewed commit, enforcement locations, policy references, and test cases and outcomes in the private review record. Mark unresolved paths as unverified. [OWASP prevention guidance](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/#how-to-prevent)

## Record scanner coverage

Use a coverage plan when a pipeline expects one or more scanners. The trusted caller defines the expected scanners and records their outcomes. Run the reader against an existing private directory.

```sh
pnpm --silent repokeel security coverage --path "$private_dir" --file scan-plan.json --json
```

The version 1 plan is a UTF-8 JSON object with `version` and `scanners`. List each expected scanner once. Use a public ID up to 32 characters. Start with a lowercase ASCII letter and continue with lowercase ASCII letters, digits or hyphens.

```json
{
  "version": 1,
  "scanners": [
    { "id": "source-scan", "report": "reports/source.sarif", "driver": "Example Scanner" },
    { "id": "dependency-scan", "status": "no-input" },
    { "id": "configuration-scan", "status": "failed" },
    { "id": "image-scan" }
  ]
}
```

Use a report path relative to the plan. The plan and reports must stay inside the selected directory. Use regular files and slash-separated paths without traversal segments. The reader accepts up to 32 scanners, a 64 KiB plan, 8 MiB per report and 16 MiB of report reads in total. It reads reports in plan order.

| State | Evidence |
| --- | --- |
| `ran` | Inline SARIF 2.1.0 confirms successful invocations and includes result lists. Every run uses the expected driver name. Empty result lists qualify. |
| `no-input` | The caller records this after it confirms the scanner has no eligible input. |
| `failed` | The caller records a failure, including when the scanner produced no report. A matching report can also show a failed scanner invocation or an explicit scanner configuration or execution error. |
| `incomplete` | The row has only an ID, or the report is unusable, has mismatched drivers or lacks complete invocation and result evidence. |

The CLI exits 0 for `complete` when at least one scanner ran and every other scanner ran or has a no-input receipt. It exits 1 for `incomplete`, including plans where every scanner has no input. It exits 2 for invalid arguments or an invalid or inaccessible plan. Output contains the overall status, public scanner IDs and fixed state and reason codes. Coverage describes the supplied execution evidence. Keep scan scope, tool configuration and source revision in the trusted workflow. [GitHub Action option](github-audit.md#record-scanner-coverage-on-the-runner)

If two or more `ran` rows have byte-identical reports, the CLI lists their public IDs in plan order. JSON output includes `repeatedReports` only when a match exists. Each inner array groups IDs with matching reports, for example `"repeatedReports": [["source-a", "source-b"]]`. A copy under a different filename still matches. Even a trailing newline changes the bytes.

Check that each scanner ID points to the intended report. Independent scans can produce identical reports, especially with empty result lists. The notice leaves coverage status and exit codes unchanged. Each read still counts toward the 16 MiB limit.

### Can a complete scan still have findings?

Yes. A scanner can report a finding and finish successfully. For example, [Semgrep scan](https://docs.semgrep.dev/customize-semgrep-ce) exits 0 by default in that case. RepoKeel can show `ran` and `complete` for both an empty list and a list with findings. Apply your findings policy separately before approving a release.

If a scanner shows `partial-report`, [summarize the report privately](#read-the-report). Check each run for invocation evidence and a results list. Review notifications and any conversion failures. If the exporter omits execution details, keep coverage incomplete. Never add a success flag by hand or mark the scanner `no-input` to clear the check.

Keep runtime monitoring separate. A quiet period in Wazuh or Falco cannot confirm that a scanner checked a particular commit.

## Report a concern about RepoKeel

Use the reporting route in the [security policy](../SECURITY.md). Keep the affected version, observed behavior and evidence together. Remove credentials and unrelated personal information before sending a report. [GitHub private reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository) · [OpenSSF maintainer guide](https://oss-vulnerability-guide.openssf.org/maintainer-guide.html)
