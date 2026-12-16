<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Maintenance Floor

Use this guide after a change ships. Check the installation steps, examples and release notes against the current code.

## Core Rules

- Prefer truth over optimism. Remove stale claims before adding new polish.
- Fix docs drift in the same slice as the behavior change when possible.
- Required checks must protect real failure modes and stay explainable.
- Public or widely shared private repositories keep support and security paths explicit.

## The Floor

A maintained repository usually keeps:

- README and setup steps that match reality;
- explicit treatment of breaking changes and migrations (`repokeel release check` flags a major bump
  without them);
- release-facing notes for user-visible changes;
- current contributor, support and security paths;
- workflows and required checks that match the repository's actual risk profile;
- sane PR defaults and reviewer guidance where collaboration exists.

## Drift Sources To Inspect

README, installation, screenshots, compatibility matrix, changelog, roadmap, labels, issue and
PR templates, CODEOWNERS, community files, workflows, required checks, repository settings.

## Verify a Specific Rule

Skip this check for quick scores and application vulnerability testing.
Keep the target unchanged. This check grants no permission to run target
scripts, access the network or change settings.

1. Choose one rule whose failure matters. State the consequence and locate the decision in the responsible component by file or symbol.
2. Identify the trusted baseline and candidate revisions. Without permission to run checks, inspect the source and mark runtime behavior unverified. Otherwise, test both in isolation under the same conditions. Start each case with a fresh fixture. Change one input to turn an allowed case into an expected refusal.
3. Compare the outcome, reason and side effects with the rule. A crash or missing prerequisite cannot prove a refusal.
4. Mark each claim `confirmed`, `rejected` or `unverified`. Cite redacted evidence. List gaps, a regression check and how to roll back any proposed change. Claim independent review only if a separate reviewer checked the evidence.

For example, point a trusted RepoKeel CLI at an empty disposable directory
with `--path DIR`. Expect `repokeel audit` to report findings and exit 0.
`repokeel audit --strict` should report the same findings and exit 1 for
warnings or errors. `repokeel audit --strict=true` should reject the value
with a usage error (exit 2) and no scorecard. Check that the directory
stays empty after each case.

## GitHub Tooling

- Use `ghx` instead of `gh` for repeated read-heavy inspection when `ghx` is already installed.
- Use `gh` for auth, release operations and current-branch PR work.
- Use `gh auth refresh -s project` only when project operations are needed.
- Repository setting changes, releases and publishing need the user's approval.

## Adversarial Checks

- Leaving dead badges, stale screenshots or obsolete roadmap claims.
- Keeping required checks nobody can explain or repair.
- Treating community health files as optional cleanup forever.
