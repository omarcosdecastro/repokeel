<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# Shareable Repository: Layout, Agent Files and Supply Chain

Author: Marcos de Castro

X/Twitter: @oMarcosdeCastro

Checked on 2026-11-29 against `github/docs` at commit `6dd875c27b0a1262bb71679e979059c80ff8de72` and the
llmstxt.org spec.

## Layout

```text
repo/
├── README.md                        # first screen: title, one sentence, one visual, quick start
├── README.<lang>.md                 # optional translations of README.md (pt-BR, fr, es, de, zh-CN, ja, ko)
├── LICENSE                          # the author's choice; RepoKeel never picks one
├── AGENTS.md                        # short: identity, commands, layout, a few rules
├── llms.txt                         # optional map for AI readers (llmstxt.org)
├── .github/
│   ├── copilot-instructions.md      # Copilot-only notes; points to AGENTS.md
│   ├── workflows/ci.yml             # every action pinned to a full commit SHA
│   ├── ISSUE_TEMPLATE/ ...
│   └── pull_request_template.md
├── CODEOWNERS
├── docs/                            # detail that README links to
└── .gitignore                       # private files, machine state, local agent context
```

## Agent Files

Run `repokeel agents inventory --json` to see the supported files and their sizes. Treat the result as a file inventory. An assistant may load a different set. Use `repokeel agents check --strict` in CI for checks that RepoKeel can enforce. Keep authorization and other decisions that need judgment in short instructions.

| File | Who reads it | Rule |
|---|---|---|
| `AGENTS.md` | Codex, Copilot, Cursor, Gemini CLI, OpenCode and others | Under 100 lines (RepoKeel's limit) and under 32 KiB (Codex stops reading there by default). Exact commands in a `bash` block. Repository-relative paths only. |
| `.github/copilot-instructions.md` | Copilot | Copilot also loads `AGENTS.md`, so repeat nothing from it. Keep only Copilot-specific notes. |
| `CLAUDE.md`, `GEMINI.md` | one host each | Prefer one line that points to `AGENTS.md`; never a second copy of the rules. |

Copilot lists `.github/copilot-instructions.md` (repository-wide) and `AGENTS.md` (agent instructions)
as separate sources that both apply: [custom instructions](https://github.com/github/docs/blob/6dd875c27b0a1262bb71679e979059c80ff8de72/content/copilot/concepts/prompting-and-context/custom-instructions.md),
[customization cheat sheet](https://github.com/github/docs/blob/6dd875c27b0a1262bb71679e979059c80ff8de72/content/copilot/reference/customization-cheat-sheet.md).

`repokeel apply` writes the short `AGENTS.md` from evidence: `package.json` scripts, the package manager,
Makefile targets, top-level folders, and the standard commands of the manifests at the root
(`Package.swift`, an Xcode project, `Cargo.toml`, `go.mod`, `uv.lock` with `pyproject.toml` and pytest, `Gemfile`). An Xcode
project gets `xcodebuild -list`, never a guessed scheme. What it cannot know is a marked `TODO`.

### Agent Skills (`SKILL.md`)

From the [Agent Skills specification](https://agentskills.io/specification), checked 2026-11-29, which
`agents check` applies to every pushed `SKILL.md`:

- `name`: 1-64 characters, lowercase letters, digits and hyphens, no leading, trailing or double hyphen,
  and equal to the folder name.
- `description`: required, 1-1024 characters; say what the skill does and when to use it.
- `compatibility`: optional, at most 500 characters.
- Keep the body under 500 lines; move detail into `references/`, one level deep.
- RepoKeel adds two portability rules: no tabs in the YAML, and quote any value that holds `: ` or ` #`,
  because lenient hosts accept those values and strict YAML parsers drop the skill.

## GitHub Markdown

- **Alerts**: `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`. GitHub's guide: use them only
  when crucial, "one or two per article", never back to back, never nested inside other elements
  ([basic writing and formatting syntax](https://github.com/github/docs/blob/6dd875c27b0a1262bb71679e979059c80ff8de72/content/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax.md)).
- **Code blocks**: name the language after the fence (`bash`, `json`, `yaml`, `text`).
- **Table of contents**: GitHub already shows an outline menu for every rendered Markdown file. A hand
  TOC helps only in long pages; when present, every `#anchor` must match a heading. GitHub keeps accents
  (`## Início rápido` gives `#início-rápido`) and numbers repeats (`#usage-1`).
- **Front matter**: GitHub renders a YAML block at the top of a Markdown file as a table. That suits
  `SKILL.md`; in a README it puts metadata above the title, so RepoKeel flags it.
- **HTML blocks**: Markdown directly inside `<div>` or `<p>` stays literal until a blank line, so
  a `<div align="center">` line followed by bold text and a Markdown link shows the asterisks and
  brackets (checked with GitHub's Markdown API on 2026-11-29). Write the inside in HTML, or leave
  blank lines around it.

## Languages

- `README.md` is in English. It reaches the most readers, GitHub search and AI tools, and it is the
  source every translation follows. `readme check` warns when README.md reads as another language.
- Translations are optional files beside it: `README.pt-BR.md`, `README.fr.md`, `README.es.md`,
  `README.de.md`, `README.zh-CN.md` (Simplified Chinese, the script of the largest Chinese-reading
  developer community), `README.ja.md`, `README.ko.md`.
- Each translation starts with a marker that records the SHA-256 of the English text it translates, and
  a note in its own language: if the two differ, the English README is correct.
- One HTML switcher, between `<!-- repokeel:langs -->` markers, links every README. `repokeel i18n sync`
  rewrites it in all files; changing it never makes a translation look stale.
- `repokeel i18n add` writes the English text under a "not translated yet" notice. `share check` fails on
  it, and `i18n stamp` refuses it, so an English copy never ships labeled as a translation.
- RepoKeel does not translate. A person or an agent does, keeping code, commands and links unchanged.

## Invisible Characters

`supply check` reads every pushed text file, code included, for characters a reviewer cannot see:

| Characters | Risk | Severity |
|---|---|---|
| Bidirectional overrides (U+202A-202E, U+2066-2069) | code displays one way and runs another (Trojan Source, CVE-2021-42574) | error |
| Tag characters (U+E0000-E007F) | hidden text an AI agent reads in `AGENTS.md` or a skill | error |
| Supplementary variation selectors (U+E0100-E01EF) | hidden payloads; legitimate after a CJK ideograph | error |
| Zero-width and direction marks, mid-file BOM, Hangul fillers | look-alike names, hidden splits | warning |

Legitimate uses pass: a leading BOM, joiners inside emoji or non-Latin words, subdivision flags, and
ideographic variation sequences.

## Supply Chain

- Pin every action to a full-length commit SHA and keep the version as a comment:
  `uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`. GitHub calls this the only
  way to use an action as an immutable release ([secure use reference](https://github.com/github/docs/blob/6dd875c27b0a1262bb71679e979059c80ff8de72/content/actions/reference/security/secure-use.md)).
  Let Dependabot or Renovate bump the SHA.
- Pin remote code the same way: a `raw.githubusercontent.com/<owner>/<repo>/<sha>/...` URL, never `main`.
- No `curl ... | sh` in install steps: download, read, verify a checksum, then run.
- No unpinned `npx <package>` in docs. A name nobody has published yet can be registered by anyone.
- Name the pnpm version in one place. When `package.json` has `"packageManager": "pnpm@x.y.z"`, leave
  out the `with: version` input of `pnpm/action-setup`: v4 stops the job when the two differ
  (`SC_PNPM_VERSION_DUP`). Local tests never see this; only the first CI run does.

## llms.txt

Order from [llmstxt.org](https://llmstxt.org/): an H1 (the only required part), a `>` summary, free
detail (paragraphs, lists, code, H3 and below), then H2 sections that hold only link lists: each item
is a dash, a Markdown link, then optional `: notes`. A section named `Optional` holds what a short context may skip.
`repokeel geo` lists only files that exist and adds `llms-full.txt` only when it exists.

## Before the First Push

1. Run `repokeel share check --strict`. Resolve errors and warnings. Review the reported binary assets.
2. `.gitignore` covers tool state (`.repokeel/`, `.claude/settings.local.json`, `.aider*`), editor
   folders, `.env` files and build output. Patterns only your machine needs (a local launcher, a private
   notes folder) go in `.git/info/exclude`, which git reads but never pushes.
3. List private names, including hostnames and tool names, one per line in
   `info/repokeel-private-terms` under the directory printed by `git rev-parse --git-common-dir`.
   Linked worktrees share this list. For all your repositories, use
   `$XDG_CONFIG_HOME/repokeel/private-terms.txt` (default `~/.config/repokeel/private-terms.txt`).
   An additional `--private-terms <file>` is relative to the selected `--path`.
   Keep lists outside published files. Each list must be UTF-8 text of at most 1 MiB.
   Matching ignores case, blank lines, comments starting with `#`, and terms shorter than three characters.
4. Commits use the GitHub no-reply e-mail when the author's address is private.
5. Confirm the destination, visibility and scope before repository creation. Review the files and history of the exact commit before sending it.

## Verify a push plan

Use `share push-check` for a single branch update to a named GitHub.com HTTPS remote. Confirm the checkout, URL, branch ref and full commit with the person authorizing the push. Review the complete reachable history, including files that were deleted from the latest tree. When the branch has a reviewed published ancestor, use the same commit in [the unpublished-history check](../../../docs/using-repokeel.md#check-unpublished-commits).

Run this Bash example from the RepoKeel checkout. Set `REPO` to the physical, absolute path of the target checkout root. Set `PUSH_REMOTE`, `PUSH_URL`, `PUSH_COMMIT` and `PUSH_REF` from the reviewed plan. The URL has no credentials or query string. The ref starts with `refs/heads/`.

```bash
push_argv=(git -C "${REPO:?}" push --no-follow-tags --recurse-submodules=no
  -- "${PUSH_REMOTE:?}" "${PUSH_COMMIT:?}^{commit}:${PUSH_REF:?}")
node packages/cli/bin/repokeel.js share push-check --path "$REPO" \
  --remote "$PUSH_REMOTE" --expect-url "${PUSH_URL:?}" \
  --expect-commit "$PUSH_COMMIT" --expect-ref "$PUSH_REF" --json -- "${push_argv[@]}"
```

| Verdict | Exit | Evidence |
| --- | --- | --- |
| `match` | 0 | The literal arguments matched. Git resolved one matching push URL and found the commit's reachable objects locally. |
| `blocked` | 1 | The input, destination or effective settings fell outside the supported scope. |
| `inconclusive` | 2 | RepoKeel lacked complete local Git evidence. |

Proceed only after `match` and separate authorization for the action. The `planSha256` identifies the checked URL and arguments. Rerun the check if the checkout, arguments, Git executable, environment or effective config changes.

Git resolves the effective push URL, including rewrites and configured push URLs. The check reads local config and objects. Review hooks, credential helpers, Git LFS, server redirects, account permissions and branch rules separately. An SSH or enterprise remote, a tag push or a tool that selects its own push arguments needs its own review. Keep the receipt private. [Git remote reference](https://git-scm.com/docs/git-remote#get-url) · [Git push reference](https://git-scm.com/docs/git-push)

## Limits

- The offline credential scan recognizes Grafana service account token shapes and literal
  `signoz-ingestion-key` assignments. It checks Basic and Bearer credentials in single-line
  `OTEL_EXPORTER_OTLP_HEADERS` assignments and their traces, metrics and logs variants.
  Header values must have 16 to 4,096 token characters before optional padding. The scan accepts
  `%20` after the scheme and `%2B`, `%2F` and `%3D` in credentials. It looks past up to 32 preceding
  pairs with names up to 128 characters and values up to 2,048 characters. It skips common
  placeholders and environment references. It does not expand variables or verify credentials.
- Pattern checks read text. They do not prove an action is safe, only that it cannot change silently.
- The privacy check starts at the Git root. It checks paths and distinct file versions in the current
  `HEAD` tree, the index, and the working tree. It includes untracked files eligible for addition.
  Ignored untracked files stay outside the check. Symlink checks inspect the stored destination string.
  For recognized raw security artifacts it reports unique paths and their observed source sets in aggregate.
  Findings from these artifacts retain their check ID and severity while omitting report-derived detail.
  The other content and supply-chain validators use the selected working files.
- Both text and JSON reports redact detected credentials, configured private terms and home paths
  in findings. An error exits 1 in either mode. Examples include a missing explicit list, an unreadable
  tracked file, a private name, a home path and a possible credential.
- Text checks support UTF-8, including SVG. For recognized PNG, JPEG, GIF, WebP, ICO, PDF, ZIP, gzip
  and WOFF files up to 1 MiB, `SHARE_BINARY_CONTENT` records the path, format and version count
  unless the file is a recognized raw security artifact.
  The privacy check searches their raw bytes for visible text. Review pixels, archives, embedded
  objects and compressed metadata separately.
- The privacy check scans Git LFS pointer text. It also checks whether the regular file it scanned
  at the same working-tree path matches the pointer's byte count and SHA-256 digest.
  An unmatched, malformed or extended pointer triggers `SHARE_SCAN_INCOMPLETE`. Review the
  corresponding payload separately. RepoKeel does not download files or read the LFS cache.
- For a first-level submodule, the parent HEAD and index must record the same commit as the
  child HEAD. RepoKeel checks the pinned tree, index and eligible working files with the parent's
  privacy rules and any child list in `info/repokeel-private-terms`. Only unchanged, pinned
  `.gitignore` files can exclude untracked child files. The working files also receive the
  supply-chain, agent and llms.txt checks. README and license checks apply to the parent.
  The check does not fetch missing objects or initialize a checkout.
- Use Git's standard layout with child metadata under `modules/<path>` in the parent's Git
  directory. Missing, redirected, divergent and nested submodules leave coverage incomplete.
  The scan allows up to 16 first-level modules, 6,000 selected child paths in total and 100,000
  object-store entries. Each child inventory also has a 6,000-path limit before ignore rules.
  Exceeding a limit fails `--strict`.
- Unknown binary content, unsupported encodings and files larger than 1 MiB produce a
  coverage warning. Warnings exit 1 with `--strict`. The scan reads live files and Git objects.
  Rerun it after changes to the checkout, index or ref.
- Earlier commits, commit messages, author metadata, other refs and remote state
  require separate review. Rotate exposed credentials and review history before publication.
