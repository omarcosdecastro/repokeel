# Subagent Freshness & Context Isolation Invariants

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro  
Source: `mattpocock/skills` (PR #1341 & PR #1342, merge commit `afe8358918cd07258c2cfd9926d47775d104a297`, MIT License)  

---

## 1. The Context Bleeding Problem in AI Agent Swarms

In multi-agent systems and coding swarms, orchestrators break down large initiatives into task graphs and dispatch subagents. However, two common runtime traps routinely undermine this decomposition:

1. **The Conversation Forking Trap (PR #1341)**:
   - Certain agent harnesses (such as OpenAI Codex or default subagent forking runtimes) fork the orchestrator's conversation transcript when launching a subagent.
   - The child subagent inherits tens or hundreds of thousands of tokens of parent chatter, discarded hypotheses, user discussions, and stale file views.
   - This destroys the core reason for using subagents: a focused, clean context window that sees only its specific technical brief.

2. **The Implementer Reuse Trap (PR #1342)**:
   - An orchestrator spawns an implementer subagent to build Ticket A (e.g. backend database migrations).
   - Once Ticket A is completed, the orchestrator reuses that same subagent instance to build Ticket B (e.g. frontend React components) or to fix code-review comments.
   - The reused subagent carries Ticket A's memory, file diffs, and tool outputs forward into Ticket B.
   - Result: prompt bloat, memory degradation, hallucination bleed across tickets, and cascading regressions.

---

## 2. Core Invariants

To guarantee cognitive clarity, token economy, and isolation, RepoKeel enforces five foundational invariants across all repository workflows:

### Invariant 1: Fresh Context Window (No Forking)
> **Every subagent must start with a fresh context window seeing only its explicit brief. Never inherit or fork the parent conversation.**

Harnesses must be instructed to instantiate a brand-new session rather than branching the active thread.

### Invariant 2: Fresh Implementer Subagent Per Ticket
> **Orchestrators must dispatch a fresh implementer subagent for each ticket on the task frontier, executed in its own isolated Git worktree on its own dedicated branch.**

Under no circumstances may an implementer subagent be reused across tickets. When Ticket A completes, its subagent is terminated. Ticket B receives a fresh implementer subagent.

### Invariant 3: Fresh Implementer for Code Review Fixes
> **All issues surfaced during integration branch code review must be resolved in a single, fresh implementer subagent.**

Fixing code review comments requires evaluating the holistic diff against the integration branch. Reusing an implementer from an earlier ticket biases the agent toward that ticket's specific scope.

### Invariant 4: Sparse Communication via Context Pointers
> **Communication between orchestrators and subagents must be sparse, passing context pointers rather than raw file dumps.**

Valid context pointers include:
- Exact repository file paths and line ranges (`file:///path/to/file#L10-L45` or `repo://path#L1-L50`).
- Issue / ticket IDs.
- Git commit SHAs.
- Specifications in `docs/`.

### Invariant 5: Role Asymmetry (Merger Exception)
> **Subagents performing purely mechanical operations without creative synthesis (such as merging branches into the integration branch) may be safely reused across merges.**

Because a merger subagent executes deterministic Git merge commands, its context footprint remains minimal and does not risk architectural or semantic hallucination bleed.

---

## 3. Governance Integration in RepoKeel

RepoKeel embeds these invariants into:
- **`AGENTS.md` Generation (`packages/governance/src/templates.js`)**: Repositories bootstrapped or governed by RepoKeel provide explicit instructions to visiting coding agents.
- **Root `AGENTS.md` (Never-Rule 6)**: Protecting the RepoKeel monorepo during autonomous pair programming sessions.
- **`packages/repokeel/SKILL.md`**: Enforcing subagent freshness when agents execute the `repokeel` skill.
- **`docs/wayfinding-and-planning.md`**: Guiding multi-session roadmap execution across issue frontiers.
