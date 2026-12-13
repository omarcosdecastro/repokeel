<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->

# Add RepoKeel to a project

Pin RepoKeel in your project to share the same CLI and agent skill with your team. You need Git and Node.js 20 or later.

## Pin the checkout

From your project root, choose a reviewed full commit SHA from the [public RepoKeel repository](https://github.com/omarcosdecastro/repokeel/commits/main/). Use a commit that includes this guide and the project installer.

```sh
REPOKEEL_SHA='replace-with-the-reviewed-full-commit-sha'
if printf '%s\n' "$REPOKEEL_SHA" | grep -Eq '^[0-9a-f]{40}$'; then
  git clone --no-checkout https://github.com/omarcosdecastro/repokeel.git tools/repokeel &&
  git -C tools/repokeel switch --detach "$REPOKEEL_SHA" &&
  git submodule add https://github.com/omarcosdecastro/repokeel.git tools/repokeel &&
  git submodule absorbgitdirs -- tools/repokeel &&
  git diff --cached --submodule=log
else
  printf '%s\n' 'Set REPOKEEL_SHA to a reviewed full commit SHA.' >&2
  false
fi
```

The commands stage the submodule only after Git checks out your reviewed commit. If the checkout fails, inspect the untracked `tools/repokeel` clone before retrying. Git records the exact commit in your project. The installer checks the checkout's location and relies on you to choose the commit. After the pin is committed, teammates can initialize it in an existing clone with `git submodule update --init -- tools/repokeel`. When reviewing a pull request, use the trusted base branch's pinned RepoKeel checkout and instructions.

After committing the pin, run `repokeel share check --path . --strict`. The parent commit, the staged gitlink and the submodule's own HEAD must agree. The check reads local data only. It never initializes or updates a submodule.

If the check reports incomplete coverage, compare these three entries before changing the checkout.

```sh
git ls-tree HEAD -- tools/repokeel
git ls-files --stage -- tools/repokeel
git -C tools/repokeel rev-parse --verify HEAD
```

The first two lines must show mode `160000` and the same commit as the third. Run the last command only inside a trusted, initialized submodule. Otherwise Git may report the parent commit. See [sharing limits](../packages/repokeel/references/shareable-repo.md) for unsupported layouts.

## Preview and install the project skill

Run both commands from the project root. Review the planned paths before running the second command.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path . --yes
```

The default, `--host both`, prepares the shared entry and the Claude Code entry. Use `--host shared` for one shared file or pick a host from the table. Add `--host all` to preview all five destinations. Review and commit the entries you want to share with your team. The paths below are relative to the project root.

| `--host` | Skill file | Where to look |
| --- | --- | --- |
| `shared`, `codex`, `antigravity`, `gemini` | `.agents/skills/repokeel-project/SKILL.md` | Select the skill in [Codex](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills). Run `/skills` in [Antigravity CLI](https://antigravity.google/docs/customization-discovery?tab=cli#antigravity-cli) or open Customizations in the app. Run `/skills list` in [Gemini CLI](https://geminicli.com/docs/cli/skills/#discovery-tiers). |
| `opencode`, `hermes`, `openclaw` | Same shared file | Ask [OpenCode](https://opencode.ai/docs/skills/) to use the skill. For [Hermes Agent](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills#project-local-skills), review the repository, then run `hermes skills trust` and `hermes skills list` from its root. On older releases without project trust, configure only the approved directory as an [external skill directory](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills#external-skill-directories) in the chosen profile. For [OpenClaw](https://docs.openclaw.ai/tools/skills#loading-order), select the repository root as the workspace. |
| `claude` | `.claude/skills/repokeel-project/SKILL.md` | In a fresh [Claude Code](https://code.claude.com/docs/en/skills#choose-where-skills-load) session, invoke `/repokeel-project`. |
| `cursor` | `.cursor/skills/repokeel-project/SKILL.md` | Find the skill in [Cursor](https://cursor.com/docs/skills) under the repository's skills or the Agent's slash menu. |
| `grok` | `.grok/skills/repokeel-project/SKILL.md` | From the checkout, select `/repokeel-project` in [Grok Build](https://docs.x.ai/build/features/skills-plugins-marketplaces#skills). |
| `copilot` | `.github/skills/repokeel-project/SKILL.md` | Use [Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills) or [VS Code](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference#skill-locations). In the CLI, use `/skills get repokeel-project` to verify the loaded file. |

Some hosts recognize more than one location. Install one entry when your team uses a single host. If multiple entries apply, check which `repokeel-project` path your host selected. Workspace trust, permissions and customized search paths remain under the host's control. Each entry points to the same pinned skill and CLI.

The installer works offline with Node.js. It preserves existing files and refuses symlinked source and destination paths inside the project. If the preview reports a conflict, review the existing destination before retrying. If the installer detects a destination path change during installation, it reports an error and keeps any files already published. The host files use relative paths. The installer leaves `AGENTS.md` and `CLAUDE.md` alone.

## Share optional repository instructions

To tell agents when to use RepoKeel, add this short block to your existing project-root `AGENTS.md`.

```md
## RepoKeel

Use the pinned skill at `tools/repokeel/packages/repokeel/SKILL.md` to audit or update repository-facing files.
Run read-only checks from the project root. Preview changes and follow this project's approval rules.
```

Claude Code v2.1.277 and later support direct `AGENTS.md` loading. When that support is available, the default loads `AGENTS.md` if `CLAUDE.md`, `.claude/CLAUDE.md`, and `CLAUDE.local.md` are absent from the working directory and its ancestors. [Claude Code project instructions](https://code.claude.com/docs/en/memory#when-claude-code-reads-agents-md)

To share instructions through a root `CLAUDE.md`, add `@AGENTS.md` on its own line. From `.claude/CLAUDE.md`, use `@../AGENTS.md`. Claude loads the shared file once. [Claude Code imports](https://code.claude.com/docs/en/memory#share-one-file-with-other-coding-tools)

## Run RepoKeel from the same checkout

The standalone README check runs with Node.js alone.

```sh
node tools/repokeel/bin/readme-check.mjs --path .
```

For the full CLI, install the pinned checkout's workspace dependencies with pnpm. Then run the audit from your project root.

```sh
(cd tools/repokeel && pnpm install --frozen-lockfile)
node tools/repokeel/packages/cli/bin/repokeel.js audit --path .
```

The checkout's CLI also accepts `skill install --scope project --path .` with the same options as the standalone installer. See [common RepoKeel tasks](using-repokeel.md) for more examples.

## Check instructions in CI

If you already run the full CLI from a pinned checkout, add this command to your existing CI after installing its dependencies.

```sh
node tools/repokeel/packages/cli/bin/repokeel.js agents check --path . --strict
```

The strict check fails if a selected `SKILL.md` is unreadable or a reference guide links to a missing bundled file. Add `--json` to [review link coverage](using-repokeel.md#check-a-skills-linked-files) before making the check required. Use [the inventory](using-repokeel.md#audit-agent-instructions) to review paths and sizes without editing the project.

New scaffolds use short instructions built from the project's own commands. Keep existing instructions during integration. Put repeatable checks in the project's test or lint suite so they run without an assistant.

## Review changes from Pages CMS

If your team already uses Pages CMS, select an editorial branch in the editor. Each save commits to the selected branch. Protect the publishing branch in GitHub. Require a pull request, approval, and the relevant status checks before merging. Apply those requirements to the Pages CMS GitHub App too. Deploy only from the protected publishing branch. [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)

This example lets editors change the body of an existing `docs/editor-note.md` that uses YAML front matter. Merge these entries into your existing `.pages.yml` and keep the other content entries and settings. In this document format, `settings.content.merge: true` preserves existing front matter values that the form does not expose. A save can still change formatting, so review the actual Git diff. [Pages CMS content formats](https://github.com/hunvreus/pagescms/blob/ece554914e9ecb3b70263cd84bf78448ed738b87/docs/public/configuration/content/formats.md) · [Pages CMS merge setting](https://github.com/hunvreus/pagescms/blob/ece554914e9ecb3b70263cd84bf78448ed738b87/docs/public/configuration/settings.md#content-merging)

```yaml
content:
  - name: editor-note
    label: Editor note
    type: file
    path: docs/editor-note.md
    format: yaml-frontmatter
    operations: false
    fields:
      - name: body
        label: Body
        type: rich-text
        options:
          media: false
settings:
  content:
    merge: true
```

Run the following from a clean checkout of the editorial branch. Set `BASE` to the reviewed pull request base ref or SHA. Set `REPOKEEL_CLI` to the CLI script in a separate, trusted RepoKeel checkout pinned to a reviewed commit. The gate requires exactly one change, a modification to the existing `docs/editor-note.md`.

If the site tracks submodules, verify their [pins and checkouts](#pin-the-checkout) before running the gate.

```sh
changed=$(git diff --name-status --no-renames "${BASE:?}...HEAD" --) &&
[ "$changed" = "$(printf 'M\tdocs/editor-note.md')" ] &&
node "${REPOKEEL_CLI:?}" share check --path . --strict
```

Review the full pull request diff, including the front matter. Run the project's usual site build and review the rendered page before approving the pull request.

## Hand off a review to a bot or cloud assistant

A managed assistant needs access to the repository and the revision you want reviewed. Give it only the repository access needed for the review. For a recurring workflow, run the [read-only GitHub Action](github-audit.md) and give the assistant a link to the run and the expected commit SHA. Use this request in chat or save it through the assistant's own skill feature.

> Review this repository at <commit SHA>. If an approved checkout and shell are available, run the pinned RepoKeel audit in read-only mode and report up to three findings with their file paths. Otherwise, use the linked GitHub Actions run and confirm its commit before summarizing. State which checks ran and which were unavailable. Leave file edits, comments, commits, and pull requests for my approval.

| Assistant | Use RepoKeel through |
| --- | --- |
| [Grok Bot](https://docs.grok.com/grok-bot/skills-routines-and-automations) | Start with the request in chat and a link to the run. After a successful review, you can save the workflow as a private Bot skill. Grok Build uses the project entry shown above. |
| [Claude Duet](https://claude.com/resources/articles/claude-duet) | Share the run link through an authorized connection or provide a redacted summary. You can keep the request in a Claude account skill that Duet can access. Claude Code uses the project entry shown above. |
| [ChatGPT dots](https://learn.chatgpt.com/docs/dots/computers-and-apps) | Ask the dot to use a configured Codex cloud environment for the checkout, or give it an authorized GitHub Actions run. A personal skill requires a connected computer. |
| [Meta Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/) | Share a GitHub Actions run it can read, or paste a redacted summary. The workflow needs only the documented result and commit SHA for review. |
| [Hermes Agent in messaging mode](https://hermes-agent.nousresearch.com/docs/user-guide/git-worktrees) | Point the gateway's working directory at the approved checkout in an isolated profile, review its trust settings, and verify the skill in that context. A messaging channel alone does not select a repository. |
