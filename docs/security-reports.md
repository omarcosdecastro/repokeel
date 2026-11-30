# Review an existing security report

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

Claude Security documents a separate triage step for existing SARIF reports and recommends reviewing rejected findings. An empirical study of project-scale detection found both missed issues and false positives in the tools and projects evaluated. These observations motivate human review of ambiguous cases. [Anthropic documentation](https://code.claude.com/docs/en/claude-security) · [Project-scale study](https://arxiv.org/abs/2601.19239)

## Report a concern about RepoKeel

Use the reporting route in the [security policy](../SECURITY.md). Keep the affected version, observed behavior and evidence together. Remove credentials and unrelated personal information before sending a report. [GitHub private reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository) · [OpenSSF maintainer guide](https://oss-vulnerability-guide.openssf.org/maintainer-guide.html)
