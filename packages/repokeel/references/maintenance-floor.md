<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Maintenance Floor

Absorbed from `github-repository-maintainer` 1.1.0. Use it in the Maintain lane after a change
has shipped. Maintenance means more than code changes: the repository must keep telling the truth.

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

## GitHub Tooling

- Use `ghx` instead of `gh` for repeated read-heavy inspection when `ghx` is already installed.
- Use `gh` for auth, release operations and current-branch PR work.
- Use `gh auth refresh -s project` only when project operations are needed.
- Repository setting changes, releases and publishing need the user's approval.

## Adversarial Checks

- Leaving dead badges, stale screenshots or obsolete roadmap claims.
- Keeping required checks nobody can explain or repair.
- Treating community health files as optional cleanup forever.
