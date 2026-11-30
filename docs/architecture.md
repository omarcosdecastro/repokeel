<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel Architecture Specification

RepoKeel reads project files, produces a six-part audit and generates previewable changes.

## Package Decomposition

```text
packages/
├── cli/          # Executable 'repokeel' binary and terminal interface
├── core/         # Detection, audit engine, scorecard calculator, planner, applier
├── content/      # 12-section README contract, markdown assembler, jargon filter
├── governance/   # File matrix by stage (seed -> public -> community -> governed)
├── identity/     # Pure SVG hero, proof-strip, and section-rule generators
├── lifecycle/    # GitHub Actions workflows, Renovate, Changesets configs
├── presets/      # Blueprint configurations (seed, library, app, monorepo, profile, docs)
└── repokeel/        # Agent SKILL.md and operational recipes
```

## Architectural Principles

### 1. Zero Heavy Web Frameworks in v0
The CLI runs Node.js ES modules. Its core packages use the standard library and workspace packages. Run `pnpm test` to measure the suite on the current checkout.

### 2. The 6-Layer Architecture
- **Layer A · Identity**: SVG hero + verified proof-strip. Separates visual assets from searchable text.
- **Layer B · Content**: Hub model. Canonical 12-section contract. Quick start <= 5 commands.
- **Layer C · Signal & Trust**: Zero unbacked badges. Badges must map to verified files (workflows, tests, registries).
- **Layer D · Governance**: Stage-escalated file matrix derived from CNCF, Microsoft, and IBM standards.
- **Layer E · Architecture**: Strict separation of source, tests, and documentation. Zero root directory clutter.
- **Layer F · Lifecycle**: Automated verification (CI), Renovate grouping, Changesets for honest changelogs.

### 3. Adapt over Adopt
We reject blind third-party dependencies, telemetry-heavy tools, or remote badges that fail when external services go down. We extract reusable structural invariants and execute them locally and deterministically.

### 4. Agents as First-Class Citizens
Agents can read the repository rules in `AGENTS.md` and select a task from the [portable skill](../packages/repokeel/SKILL.md). `apply --preview` stages drafts. Commands such as `identity` write files directly. The [CLI reference](../packages/repokeel/references/cli-commands.md) lists write behavior by command.

### 5. Grounded Architecture Inquiry Standard (`poteto/how` Alignment)
When documenting, reviewing, or explaining repository architecture across complex subsystems:
- **Explorer Phase**: Parallel exploration along 2–4 distinct structural angles (entry points, call graphs, external boundaries, and failure modes). Forbids premature or ungrounded conclusions.
- **Critic Phase**: Independent rubric-based evaluation checking coupling, cohesion, boundary enforcement, failure modes, and verification against real code symbols.
- **Explainer Phase**: Senior-engineer mental model synthesis structuring documentation around core concepts, invariants, data flow, and trade-offs rather than raw file dumps.

## Repository context for coding agents

Generate instructions from commands a maintainer can verify. Put project-specific constraints next to the action they affect. Link to a detailed reference when a task needs it. Keep `llms.txt` as a discovery index and `AGENTS.md` as operating guidance.

Gloaguen et al. observed higher average inference cost with repository context files and no general improvement in issue resolution. Khatri tested 17 tasks from three repositories and found no measurable correctness difference between context strategies for the two agents studied. These results motivate a compact default. Neither experiment measured RepoKeel. [Gloaguen et al., revision 3, September 2026](https://arxiv.org/abs/2602.11988v3) · [Khatri, REALM, October 2026](https://aclanthology.org/2026.realm-1.5/)

The package layout draws on workspace tools such as [pnpm](https://pnpm.io/workspaces). Other references include [Standard Readme](https://github.com/RichardLitt/standard-readme) for reader navigation, [GitHub community health files](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/creating-a-default-community-health-file) for governance and [Changesets](https://github.com/changesets/changesets) for release notes. The twelve-section contract is RepoKeel's own adaptation.

The original design also credits [beautify-github-readme](https://github.com/oil-oil/beautify-github-readme), [Best-README-Template](https://github.com/othneildrew/Best-README-Template), [readme-md-generator](https://github.com/kefranabg/readme-md-generator) and [Shields](https://github.com/badges/shields) for README and badge conventions. Governance references include the [GitHub special files catalog](https://github.com/joelparkerhenderson/github-special-files-and-paths), [CNCF project template](https://github.com/cncf/project-template) and [Microsoft repository templates](https://github.com/microsoft/repo-templates). Workspace and dependency maintenance references include [Turborepo](https://github.com/vercel/turborepo), [Nx](https://github.com/nrwl/nx) and [Renovate](https://github.com/renovatebot/renovate).

## Source entry points

| Task | Starting symbol | Owner |
| --- | --- | --- |
| Dispatch a command | `runCli` | [CLI](../packages/cli/src/index.js) |
| Audit repository files | `auditRepository` | [Audit](../packages/core/src/auditor.js) |
| Plan updates | `planRepository` | [Planner](../packages/core/src/planner.js) |
| Build the README | `assembleReadme` | [Content](../packages/content/src/assembler.js) |
| Generate governance files | `generateGovernanceFiles` | [Governance](../packages/governance/src/writer.js) |
| Draw the repository banner | `renderHeroSvg` | [Identity](../packages/identity/src/hero.js) |
| Draft a pull request | `formatPrBody` | [Lifecycle](../packages/lifecycle/src/merge-risk.js) |
| Select a project preset | `getPreset` | [Presets](../packages/presets/src/index.js) |
| Read the packaged skill | `getSkillDefinition` | [Skill](../packages/repokeel/src/index.js) |
