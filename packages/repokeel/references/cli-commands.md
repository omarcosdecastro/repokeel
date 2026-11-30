<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# RepoKeel CLI Commands

Run `repokeel help` for the live list. Every command takes `--path DIR` (default: the current
directory). A `--help` or `-h` flag prints help and never runs a command that writes; `pr`,
`deps` and `release` print their own help. Use `--key=value` for a value that starts with `-`.

## Build

| Command | Writes? | Purpose |
|---|---|---|
| `init [--preset P] [--stage S]` | yes | Scaffold repository architecture (English default) |
| `audit [--json] [--stage S]` | no | Score the 6 layers and list findings |
| `score` | no | Quick 0-100 breakdown |
| `plan [--preset P] [--stage S] [--license MIT] [--agents full]` | no | Show planned changes; existing governance files show as KEEP |
| `apply --preview` / `apply --write` | preview: `.repokeel/preview/` only | Stage, then apply. Write keeps existing governance files and backs up replaced files to `.repokeel/backup/` |
| `identity [--out DIR] [--extras]` | yes | SVG hero; proof strip and architecture only from evidence |
| `identity social [--no-png]` | yes | 1280x640 social preview card (SVG, plus a checked PNG when a rasterizer exists) |
| `identity social --upload-snippet [--file F]` | no | After the PNG is committed and pushed: a browser snippet for the owner's signed-in Settings page, pinned to the commit and the file's SHA-256, plus the server-side checks |
| `readme check [--file F] [--lang L] [--strict]` | no | Plain language, alt text, first screen, badge walls, wide tables, heavy images, code blocks without a language, alerts GitHub will not render, broken table-of-contents anchors, README front matter |
| `map [--write] [--out FILE]` | with `--write` | Grounded repo map: Start Here, Main Flow, Ignore First |
| `geo [--write] [--force]` | with `--write` (keeps an existing `llms.txt` unless `--force`) | `llms.txt` from the repository's own docs, plus recommended GitHub topics |
| `geo check` | no | `llms.txt` against llmstxt.org: H1, summary, H2 sections that are link lists, links that exist |
| `i18n list` / `i18n add LANG... \| --recommended [--force]` | `add` writes | Scaffold `README.<lang>.md` from the English README, marked not translated yet; updates every switcher |
| `i18n stamp LANG... \| --all` | yes | Record that a translation matches the current README.md; refuses an untranslated or English file (exit 1) |
| `i18n sync` | yes | Rewrite the HTML language switcher in every README |
| `i18n check [--strict] [--json]` | no | Pending, stale, unmarked or unlinked translations; README.md not in English |
| `launch [--write]` | with `--write` | Multi-channel launch playbook |

## Maintain

| Command | Writes? | Purpose |
|---|---|---|
| `docs sync [--write]` | with `--write` | Move bloated README sections into `docs/` |
| `codemap status / build / validate / stale / infer` | `build`, `infer --write` | Evidence-checked codemap and vocabulary drift |
| `compare arch BASE HEAD` | no | Architecture drift, topology and scope between two models |
| `deps check / config / status` | `config --write` | Pin safety, loose ranges, monorepo drift, bot configs |
| `github status` | no | GitHub CLI and token authentication |
| `github check [--repo o/r] [--stage S]` | no | About box, social preview, license, security reporting, rulesets, release immutability |
| `brief [--write] [--no-gh] [--since D]` | `--write`: `.repokeel/briefs/` (self-ignoring) | At most 3 priorities from git and GitHub state |
| `brief check` | no | Morning check: saved priorities done, still open, new risks |

## Contribute

| Command | Writes? | Purpose |
|---|---|---|
| `contrib check --repo o/r [--issue N] [--no-ai] [--body-out F]` | `--body-out` only | Read the rules, AI policy and label gates; find duplicate PRs; check fork sync; draft the PR body |

## Ship

| Command | Writes? | Purpose |
|---|---|---|
| `release check [--stage S] [--strict] [--json]` | no | Version vs CHANGELOG, migration notes on major bumps, tags, pending changesets |
| `pr risk [--base B] [--files a,b] [--one-way/--two-way]` | no | Five-dimension weighted merge risk |
| `pr format` | no | Standard PR description markdown |
| `pr approve --input F [--mode observe/approve]` | no (prints a decision; posts nothing) | Fail-closed auto-approval policy: `label`, `review-approve` or `none` |
| `pr calibrate --log F` | no | Compare shadow decisions with human reviews before promotion |
| `pr next --pr N / --input F` | no | One PR follow-up iteration: the single next action; never merges |
| `commit check [--message-file F / --range A..B] [--conventional] [--signoff]` | no | Commit messages: Git shape, Conventional Commits, DCO, trailers |
| `commit hook [--write]` | `--write`: a new `commit-msg` hook only | Run `commit check` before Git records each commit |

## Guard

| Command | Writes? | Purpose |
|---|---|---|
| `preflight [--json] [--stage S]` | no | 5 Universal Hard Gates plus the Conversion Psychology Index |
| `share check [--strict] [--json]` | no | Before the first push: README, translations, agent files and SKILL.md, `llms.txt`, supply chain and invisible characters, private files, home-folder paths, secrets and private terms (`--private-terms FILE`, `.git/info/repokeel-private-terms`, `$XDG_CONFIG_HOME/repokeel/private-terms.txt`) in the files git would push |
| `agents check [--strict]` | no | `AGENTS.md` under 100 lines and 32 KiB, with commands, no machine paths; Copilot file does not repeat it; every `SKILL.md` follows the Agent Skills specification |
| `supply check [--strict]` | no | Actions pinned to a full commit SHA, no `curl \| sh`, no raw URLs on a branch, no unpinned `npx` in docs, no pnpm version in both `pnpm/action-setup` and `packageManager`, no invisible characters (bidi overrides, tag characters) in any text file |
| `gate status / enable / disable / pass / check` | `enable`, `disable`, `pass` (local git config and a pass file in `.git/`) | Verification stop gate and comprehension gate (needs a git repository) |
| `skill install [--yes]` | with `--yes` | Link the skill into each installed AI tool (`.claude`, `.codex`, `.cursor`, `.agents`, `.gemini`); prints the plan without `--yes` |

## Exit Codes

- `pr next`: 0 for `stop`, `wait` or `ready`; 1 when the agent has an action; 2 for bad input.
- `release check`: 0 clean or warnings only; 1 errors, or warnings with `--strict`; 2 usage error.
- `deps check --strict`: 1 when safety issues or drift exist.
- `github check`: 0 no errors; 1 errors; 2 usage error.
- `contrib check`: 0 for `go` or `ask-first`; 1 for `stop`; 2 usage error.
- `commit check`, `readme check`: 0 clean; 1 errors, or warnings with `--strict`; 2 usage error.
- `brief`, `brief check`: 0; 2 outside a git work tree.
