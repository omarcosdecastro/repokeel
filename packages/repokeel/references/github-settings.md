<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# GitHub Settings Check

`repokeel github check [--repo owner/name] [--stage S] [--json]` reads a repository's settings through
the GitHub API and prints a fix for each gap. It never changes a setting: you run the printed
`gh` command or open the Settings page.

## Unknown Is Not Off

GitHub hides some settings from anyone who is not an admin: secret scanning, push protection,
"delete branch on merge", and what classic branch protection enforces. The check lists these under
"not visible with this token" and never reports them as off. An HTTP 403 or 404 means unknown.

## What It Checks

| Area | Finding IDs | Stage | Fix |
|---|---|---|---|
| About box | `GH_NO_DESCRIPTION`, `GH_LONG_DESCRIPTION`, `GH_NO_TOPICS`, `GH_FEW_TOPICS`, `GH_NO_HOMEPAGE` | seed / public | `gh repo edit --description / --add-topic / --homepage` |
| License | `GH_NO_LICENSE` | seed | Add a LICENSE GitHub can detect (unmodified text) |
| Social preview | `GH_NO_SOCIAL_PREVIEW` | public | `repokeel identity social`, commit and push, then upload by hand or with `--upload-snippet` (no API) |
| Community files | `GH_COMMUNITY_GAPS` | public | `repokeel plan --stage community` |
| Security | `GH_NO_SECURITY_POLICY`, `GH_NO_PRIVATE_REPORTING`, `GH_SECRET_SCANNING_OFF`, `GH_PUSH_PROTECTION_OFF`, `GH_DEPENDABOT_UPDATES_OFF` | public | SECURITY.md; enable private vulnerability reporting |
| Default branch | `GH_NO_PR_RULE`, `GH_BRANCH_REWRITABLE`, `GH_NO_REQUIRED_CHECKS` | community / governed | A branch ruleset: require PR, block force-push and deletion, require CI |
| Releases | `GH_RELEASE_MUTABLE`, `GH_TAGS_UNPROTECTED` | public / governed | Enable release immutability; add a `v*` tag ruleset |
| Housekeeping | `GH_NO_DISCUSSIONS`, `GH_KEEP_MERGED_BRANCHES`, `GH_ARCHIVED`, `GH_IS_FORK` | community / public | `gh repo edit --enable-discussions / --delete-branch-on-merge` |

Exit code: 0 when no error, 1 with errors, 2 for bad input.

## Why These Matter

- **Description, topics, social preview**: they are what search results and link cards show before
  anyone opens the README.
- **Private vulnerability reporting and SECURITY.md**: without a private channel, a reporter may file
  a public issue and expose users.
- **Rulesets**: any user can read rulesets, so the check can see them. Classic protection shows only
  a `protected` flag; when it is set, the branch findings stay silent instead of guessing.
- **Immutable releases** (generally available since 2025-10-28): once published, a release's tag and
  assets cannot change, and GitHub records a release attestation you can check with
  `gh release verify`. Protect version tags with a tag ruleset as well.

## Uploading the Social Preview

GitHub has no API for this card, and "Upload an image" opens a native file dialog that browser
automation cannot reach. Do this only when the owner asks for the upload:

1. Run `repokeel identity social` in the target checkout. With a supported rasterizer it generates
   `social-preview.png` under `assets/`. Check the file size and dimensions, then open the PNG to inspect the crop.
2. Commit and push the PNG. The snippet fetches it from that commit, never from a branch.
3. `repokeel identity social --upload-snippet` checks the PNG is committed unchanged and on the remote,
   then prints a snippet with the commit SHA and the file's SHA-256.
4. The owner signs in to GitHub in the browser you control. Never type their password or a code.
5. On `https://github.com/<owner>/<repo>/settings`, run the snippet. It refuses any other page and any
   file whose hash differs, then hands the PNG to GitHub's own upload input.
6. Verify on the server, not the page: the GraphQL field `usesCustomOpenGraphImage` is `true`, and the
   `openGraphImageUrl` serves the same SHA-256 (the command prints both checks). Then `github check`.

The page markup can change. When the snippet reports no input, upload by hand in Settings > Social preview.

## Before You Change a Setting

Settings change what every contributor can do. They are one-way doors for a team: confirm with the
repository owner, then run the printed command yourself.

Sources (checked 2026-11-29): [immutable releases](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/immutable-releases),
[immutable releases GA](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/),
[about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets),
[private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/configuring-private-vulnerability-reporting-for-a-repository),
[social media preview](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview).
