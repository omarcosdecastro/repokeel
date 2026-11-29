<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel Architecture Specification

RepoKeel (Repository Operating System) orchestrates the 6 fundamental layers of GitHub repository architecture.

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
└── skill/        # Agent SKILL.md and operational recipes
```

## Architectural Principles

### 1. Zero Heavy Web Frameworks in v0
RepoKeel is built for instant CLI execution and headless agent pair programming. We avoid heavy web servers, Electron wrappers, or React runtime overhead in v0. Pure Node.js ESM with standard library performance enables tests to execute in <100ms.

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
AI pair programmers consume `AGENTS.md` at root and execute deterministic recipes from `packages/repokeel/SKILL.md`. All generative actions default to previewing in `.repokeel/preview/` before applying to production files.

### 5. Grounded Architecture Inquiry Standard (`poteto/how` Alignment)
When documenting, reviewing, or explaining repository architecture across complex subsystems:
- **Explorer Phase**: Parallel exploration along 2–4 distinct structural angles (entry points, call graphs, external boundaries, and failure modes). Forbids premature or ungrounded conclusions.
- **Critic Phase**: Independent rubric-based evaluation checking coupling, cohesion, boundary enforcement, failure modes, and verification against real code symbols.
- **Explainer Phase**: Senior-engineer mental model synthesis structuring documentation around core concepts, invariants, data flow, and trade-offs rather than raw file dumps.
