# Wayfinding & Multi-Session Planning Specification

Adapted from: `mattpocock/skills` (Wayfinder pattern, commit `d81f3a1`)  
Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro  
License: MIT  

## 1. The Multi-Session Context Problem

Large-scale repository development (such as architecture migrations, major version upgrades, or cross-cutting governance rollouts) exceeds the context horizon of a single AI agent session. When agents attempt to execute sprawling initiatives without structured boundaries:
1. Context degradation leads to hallucinated requirements.
2. Architecture decisions are silently rewritten across sessions.
3. Unblocked vs blocked tasks blur, causing thrashing.

## 2. Core Heuristic: Plan, Don't Do

Wayfinding charts the route before charging toward the destination. A session's responsibility during charting is producing clear decisions, not deliverables.

- **The Destination**: The concrete end state (a locked specification, an architecture decision record, or a data migration).
- **Decision Tickets**: Each ticket resolves a single question or decision, sized to one agent session.
- **The Frontier**: The set of open, unblocked, unclaimed tickets at the edge of the known problem space.

## 3. The Map Structure

The canonical roadmap map contains:

```markdown
## Destination
[Precise 1-2 line description of what reaching the end looks like]

## Notes
[Domain rules, standing preferences, required skills]

## Decisions So Far
- [Ticket Title](link): One-line gist of the decided outcome

## Not Yet Specified (Fog of War)
- [In-scope suspected questions not yet sharp enough to ticket]

## Out of Scope
- [Work explicitly ruled beyond the destination; never graduates]
```

## 4. Ticket Types & Execution Disciplines

Every ticket is explicitly classified:
- **Research (AFK)**: Reading docs, third-party APIs, or local benchmarks to surface a fact a decision depends on.
- **Prototype (HITL)**: Building a rough, concrete artifact or spike to react to and test assumptions.
- **Grilling (HITL)**: Socratic, adversarial discussion stress-testing assumptions before locking a design.
- **Task (AFK / HITL)**: Unblocking prerequisites (e.g., credential provisioning, access setup, data structure scaffolding).

## 5. Verification Gate: Test-First Invariants

- Defect isolation: Reproduce bugs with a failing test probe before touching implementation code.
- Verification-before-completion: No ticket is closed without runnable, objective proof.

## 6. Subagent Freshness & Swarm Orchestration Invariants

Adapted from `mattpocock/skills` (PR #1341 & PR #1342):

1. **Fresh Context Window per Subagent**:
   - Start every subagent with a fresh context window seeing only its brief. Never fork the parent conversation. Forking inherits conversation history, destroying the isolated scope subagents exist for.
2. **Fresh Implementer per Ticket**:
   - Dispatch a fresh implementer subagent for each ticket on the task graph frontier.
   - Each implementer works in its own dedicated git worktree on its own branch.
   - Never reuse an implementer subagent across tickets; doing so contaminates context with prior diffs and causes hallucination bleed.
3. **Fresh Implementer for Code Review**:
   - Resolve all issues raised by integration code review in a single fresh implementer subagent.
4. **Context Pointers over Raw Dumps**:
   - Communicate primarily via context pointers: file paths, line ranges, commit hashes, and issue IDs.
5. **Role Asymmetry**:
   - Mechanical merger subagents that execute git merge operations on the integration branch may be safely reused across merges.
