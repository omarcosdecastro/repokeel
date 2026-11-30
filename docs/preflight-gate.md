# RepoKeel local preflight checks

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro

`repokeel preflight` runs five local checks and checks required governance files for the selected stage and preset. It also reports advisory README presentation signals.

A local pass does not authorize publication. It does not prove security, legal suitability, current CI results, package availability, or release readiness. The command does not run the target project's tests or publish anything.

## Local checks

| Stable gate ID | What the implementation checks | Important limits |
| --- | --- | --- |
| `HG_SECRETS` | Configured credential patterns in scanned files; active `.env` and `.env.local` files. | Scans skip `.git`, `node_modules`, `.pnpm-store`, `dist`, `build`, `fixtures`, `.repokeel`, selected binary extensions, and files over 1 MB. A clean scan does not establish the absence of secrets. Active environment files are flagged even when ignored by Git. |
| `HG_CLEAN_TREE` | Root `.DS_Store`, `Thumbs.db`, and non-hidden `.log` files. | The implementation does not run `git status`, inspect Git history, or interpret Git ignore rules for these files. This gate is not a clean-working-tree guarantee. |
| `HG_LICENSE` | Presence of a recognized license file detected by the repository detector. | It does not parse license terms, require an OSI-approved license, or validate legal suitability. The author chooses the license. |
| `HG_EVIDENCE_TRUTH` | Error-level signal findings from the repository auditor, including recognized badges and `repo://` references. | Local file evidence does not prove live workflow success or registry availability. Unrecognized claims are not comprehensively verified. |
| `HG_LINK_INTEGRITY` | Relative Markdown links detected in the selected README, with supported file and heading-anchor checks. | External URLs are not fetched. This is not a complete Markdown/HTML link validator. |

Error-level governance findings also block the result. Other audit findings do not automatically become preflight blockers. Run `audit` for the broader report.

## Advisory README presentation signals

These deterministic heuristics describe presentation elements found in the README. They do not measure writing quality, forecast stars or adoption, or establish conversion rates. There is no validated decision-time guarantee.

| Legacy JSON criterion | Maximum | Observable signal |
| --- | --- | --- |
| `aboveTheFold` | 25 | One detected H1 (8), plus a visible opening description before the next section within the first 40 lines (17). Markdown ATX, setext, and single-line HTML headings are recognized. No hero image or blockquote is required. |
| `quickStart` | 25 | A canonical Quick Start section in any of the eight supported README languages, or Getting Started (15), plus a closed, nonempty shell fence inside that section (10). Comment-only shell fences do not count. Commands are not executed or proven runnable. |
| `credibility` | 20 | A canonical architecture or how-it-works section with content (10), plus a canonical status section, or a limitations, support, or compatibility section with content (10). Section presence does not establish that its statements are true. |
| `starEngagement` | 15 | A useful labeled inline Markdown link to documentation, an example, contributions, discussions, or issues (15); otherwise 5. A detected broken local target does not count. An explicit repository bookmark invitation can also count but is optional. Quick Start alone and ordinary words such as “start” do not count. External targets are not checked live. |
| `scannability` | 15 | At least two sections with content (8), plus visible content without recognized placeholders (7). There is no required word count. |

The implementation reuses the core GFM fence and comment scanner. Fenced examples, HTML comments, inline code, and indented code do not supply prose or links. Initial YAML front matter does not supply the opening description. Markdown links inside raw HTML blocks do not count as rendered links. These checks are heuristics, not a complete rendered-page analysis; validate the page on GitHub too.

For compatibility, the public function remains `evaluateConversionPsychology(evidence)`, and JSON retains `conversionIndex.score`, `conversionIndex.criteria`, and the five legacy criterion keys. Scores remain numbers from 0 to 100. Criterion maxima remain 25, 25, 20, 15, and 15. The legacy names do not imply psychological or predictive validation.

Scores below 75 add an advisory recommendation outside the `seed` stage. The presentation score never changes the verdict. A concise README can earn full presentation points without a hero, a star request, or a word-count target.

## Verdicts and exit codes

The current implementation emits exactly two verdicts:

1. `APPROVED_FOR_PUBLISH` (exit 0): the five local checks and checked governance requirements passed. This legacy identifier means a local check pass, not permission to publish.
2. `BLOCKED` (exit 1): at least one local check or error-level governance requirement failed. The report lists blockers. Inspect the evidence and resolve each cause.

`DEFERRED` is not currently emitted. Presentation recommendations are advisory in both human-readable and JSON output. Run project tests, inspect actual CI results, review license terms, and complete release-specific checks separately.

## Run inside a RepoKeel checkout

These commands use the checked-out CLI. They do not require an npm registry release:

```sh
pnpm install --frozen-lockfile
pnpm test
node ./packages/cli/bin/repokeel.js preflight --stage public
node ./packages/cli/bin/repokeel.js preflight --stage public --json
```

Use `pnpm install --offline --frozen-lockfile` when the required package contents are already available locally. Preflight reports the current checkout's actual blockers; the example does not promise a pass.

## Audit a different repository

Install the workspace dependencies in the RepoKeel checkout first. Then pass the target repository path explicitly:

```sh
REPOKEEL_ROOT=/absolute/path/to/repokeel
node "$REPOKEEL_ROOT/packages/cli/bin/repokeel.js" audit --path /absolute/path/to/target --stage public
node "$REPOKEEL_ROOT/packages/cli/bin/repokeel.js" preflight --path /absolute/path/to/target --stage public --json
```

The dependency installation and `pnpm test` above verify RepoKeel, not the target project. Run the target project's documented checks from its own checkout separately. A downstream CI job must also make a reviewed RepoKeel checkout and its workspace dependencies available; this recipe does not assume a published `@repokeel/cli` package.

For supported changes, inspect `repokeel plan` and `.repokeel/preview/` from `repokeel apply --preview` before `repokeel apply --write`. Generated files do not repair leaked credentials or verify external release evidence.
