# Grounded Claims & Documentation Verification Specification

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro  
License: MIT  
Adapted from: `langchain-ai/openwiki` (commit `b5d2407`, release `v0.5.0`)  

---

## 1. Overview

Documentation frequently drifts away from actual codebase implementation over time. In accordance with RepoKeel's core philosophy—*never let the homepage or documentation lie about the code*—this specification adapts the **Grounded Claims** architecture and **Mermaid Quality Discipline** originally pioneered in `openwiki`.

---

## 2. Grounded Claims Architecture

### 2.1 The Claim Contract
A **Claim** represents a single, substantive, independently falsifiable system truth asserted in repository documentation (e.g., in `README.md` or `docs/`).

Examples of substantive claims:
- "Authentication tokens are verified against macOS Keychain using biometric auth."
- "The CLI operates in memory and stages previews in `.repokeel/preview` without touching production files."
- "Workspaces support pnpm, npm, and bun dependency trees."

Claims must not be trivial statements (e.g. merely that a symbol exists). They assert behaviors, invariants, boundaries, lifecycles, and security guarantees.

### 2.2 Code Citations in the Checkout
Link substantive claims to repository-relative files or line spans.
```text
repo://packages/core/src/scorer.js#L12-L20
repo://packages/governance/src/agent-files.js
```
- Spans are bounded language-agnostic line ranges.
- Whole-file citations (`repo://packages/core/src/secrets.js`) are permitted only when the entire file constitutes the evidence.

### 2.3 Verify the File and the Claim

RepoKeel checks that a citation names a readable repository file within the 1 MiB read limit. It verifies that a line range uses valid numbers in order and falls inside the file. The check uses the selected checkout.

Review the cited code or run the relevant test to verify the meaning of the claim. Update the citation when the evidence moves. Revise the claim when the behavior changes.

---

## 3. Mermaid Diagrams Quality & Syntax Safety Rules

To prevent broken or degraded Mermaid renders across GitHub and Markdown engines, all generated diagrams must follow these strict syntax rules:

1. **Diagram Selection**:
   - `sequenceDiagram`: Request lifecycles, cross-component workflows, agent tool loops.
   - `stateDiagram-v2`: State machines, job states, lifecycle phases.
   - `erDiagram`: Entities, schema relationships, database models.
   - `flowchart TD`: Branching logic and decision control flows.

2. **Syntax Safety Gates**:
   - **No Reserved Word Collisions**: Never use Mermaid reserved words (`note`, `end`, `loop`, `alt`, `opt`, `par`, `and`, `else`, `activate`, `deactivate`, `class`, `state`, `click`, `link`) as participant names, aliases, or node IDs.
   - **Label Quoting**: Any label with parentheses, brackets, or punctuation must be enclosed in double quotes: `A["calls verifyToken(jwt)"]`.
   - **No Semicolons or Pipes**: Never place semicolons (`;`) or vertical bars (`|`) inside node, message, or edge labels.
   - **Edge Syntax Safety**: In `flowchart`, never start a node ID with `o` or `x` followed by a hyphen (which denotes edge endpoints in Mermaid).
   - **Explicit Captions**: Every diagram must have a 1-line descriptive caption directly below it.

---

## 4. Open Knowledge Format (OKF v0.2) Frontmatter

All deep documentation files generated under `docs/` should use structured OKF frontmatter:

```yaml
---
type: architecture
title: Grounded Claims & Documentation Verification Specification
description: Technical specification for linking documentation claims to versioned code spans and enforcing Mermaid syntax safety.
tags: [grounded-claims, verification, documentation, mermaid, openwiki]
---
```

This ensures AI coding agents and human contributors can search, navigate, and index documentation with consistent taxonomy.
