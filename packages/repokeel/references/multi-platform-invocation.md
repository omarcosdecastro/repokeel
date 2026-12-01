<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# Use RepoKeel with an agent

The portable skill lives in `packages/repokeel/` in this repository. Its `SKILL.md` links to the references for each task. The CLI can also run directly from the checkout.

## Share the skill with a project

Follow the [project integration guide](../../../docs/project-integration.md) to pin RepoKeel at `tools/repokeel`. From the project root, preview the shared and Claude Code entries, or select a host from the guide.

```sh
node tools/repokeel/packages/repokeel/scripts/install-skill.js --scope project --path .
```

Select one host with `--host codex` or `--host claude`. Add `--yes` after reviewing the preview. The generated `repokeel-project` entries point to the same pinned skill.

## Install for your own tools

1. Install the workspace dependencies as described in the project README.
2. Run `node packages/cli/bin/repokeel.js skill install` to see the destinations the installer recognizes on your system. The preview lists destinations without writing them.
3. If the plan matches the tools you use, run `node packages/cli/bin/repokeel.js skill install --yes`. Check your agent's list of skills after reloading it.
4. To try an audit without installing the skill, run `node packages/cli/bin/repokeel.js audit --path examples/demo-lib --json` from the checkout.

If your host supports another installation layout, use its documented skill-import mechanism and select the packaged skill directory. The installer can confirm a filesystem link. Test a named task in your host to confirm the host actually loaded the skill.
