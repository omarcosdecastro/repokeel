<!--
Author: Marcos de Castro
X/Twitter: @oMarcosdeCastro
-->
# RepoKeel Audit Scoring Engine

RepoKeel measures repository health across 6 concrete architectural layers without inflated or theatrical scores. If a capability is not measured, it is not shown.

## Layer Weights & Focus Areas

| Layer | Weight | Objective |
| :--- | :---: | :--- |
| **Identity** | 15% | Real project-derived SVG hero, editable vector assets, and clean visual orientation. |
| **Content** | 20% | Canonical 12-section order, quick start <= 5 commands, zero buzzwords, valid links. |
| **Signal & Trust** | 15% | Verified badges backed by disk evidence. Zero orphan shields or personal streak toys. |
| **Governance** | 20% | Stage-mandated files (LICENSE, SECURITY, CONTRIBUTING, CODEOWNERS, templates). |
| **Architecture** | 15% | Root directory cleanliness, isolated source, and healthy monorepo package boundaries. |
| **Lifecycle** | 15% | Active CI workflows, automated dependency maintenance, and deterministic versioning. |

## Scoring Formula

Each layer begins with a baseline score of **100**. Points are deducted per detected finding:
- `error`: **-25 points** (critical blocker; e.g. broken relative link, missing LICENSE, unbacked build badge)
- `warning`: **-10 points** (architectural drift; e.g. multiple H1 headings, polluted root directory, README bloat)
- `info`: **-2 points** (optimization opportunity; e.g. missing Renovate config in community stage)

Layer scores are clamped between 0 and 100:
$$\text{LayerScore} = \max(0, 100 - \sum \text{penalties})$$

The Composite Health Score is the weighted average across all 6 layers:
$$\text{TotalScore} = \sum (\text{LayerScore}_i \times \text{Weight}_i)$$
