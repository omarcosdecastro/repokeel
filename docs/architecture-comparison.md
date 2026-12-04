# Architecture JSON-IR, Comparison & Composition Verification

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro  
Source: `tt-a1i/archify` (commit `25cf37080fc8b1dbe758a4efc3935b55f3327083`, MIT License)  

---

## 1. Overview & Motivation

Modern software engineering repositories require rigorous architectural documentation that stays synchronized with the codebase. In traditional repositories, architecture diagrams are static images or Markdown files that become stale as soon as code changes.

By adapting key architectural principles from **Archify** (`tt-a1i/archify`), RepoKeel introduces:
1. **Architecture JSON-IR Specification**: A deterministic, machine-readable Intermediate Representation schema for components, boundaries, connections, and semantic cards.
2. **Architecture Drift Comparator (`compareArchitecture`)**: An automated comparison engine that contrasts baseline (`base.json`) and proposed (`head.json`) architecture models, identifying additions, removals, reroutes, and classifying changes by impact (*Topology*, *Semantic*, *Scope*, *Geometry*).
3. **Composition & Quality Verifier (`verifyArchitectureComposition`)**: Automated layout audit measuring connection crossings, maximum bends (recommending $\le 2$ bends), minimum segment lengths ($\ge 16\text{px}$), and boundary containment.
4. **Repository Evidence Grounding**: Direct linkage between architecture components and committed source files via `sources: [{ path, lines }]`, extending RepoKeel's `repo://` Grounded Claims standard.
5. **Interactive Standalone HTML Explorer (`renderInteractiveArchitectureHtml`)**: Zero-dependency, offline-first HTML architecture page with dark/light themes, SVG pan & zoom, and component inspection drawers.

---

## 2. Architecture JSON-IR Specification

An architecture model is represented as a structured JSON object:

```json
{
  "title": "Payment Mesh Architecture",
  "description": "High-throughput tokenized payment pipeline",
  "components": [
    {
      "id": "edge-gateway",
      "label": "Edge API Gateway",
      "sublabel": "Reverse Proxy & TLS Termination",
      "type": "cloud",
      "tag": "v2.4",
      "pos": [60, 120],
      "size": [160, 64],
      "sources": [
        { "path": "packages/gateway/src/index.js", "lines": [10, 85] }
      ]
    },
    {
      "id": "payment-core",
      "label": "Payment Processor",
      "sublabel": "PCI-DSS Level 1 Enclave",
      "type": "backend",
      "pos": [300, 120],
      "size": [160, 64],
      "sources": [
        { "path": "packages/core/src/processor.js", "lines": [25, 140] }
      ]
    }
  ],
  "boundaries": [
    {
      "id": "pci-vpc",
      "label": "PCI Secure Enclave",
      "type": "security",
      "pos": [40, 80],
      "size": [460, 160],
      "wraps": ["edge-gateway", "payment-core"]
    }
  ],
  "connections": [
    {
      "id": "c1",
      "from": "edge-gateway",
      "to": "payment-core",
      "label": "mTLS Token Stream",
      "variant": "security",
      "via": [[240, 152]]
    }
  ]
}
```

### Component Types
Supported component types in RepoKeel JSON-IR:
- `backend`: Core application services, microservices, or domain handlers.
- `database`: Relational databases, key-value stores, or stateful persistence.
- `cloud`: Cloud providers, CDNs, edge compute, or external platforms.
- `queue`: Message brokers, event streams (Kafka/RabbitMQ), or job queues.
- `security`: Auth gateways, identity providers, firewalls, or KMS modules.
- `external`: Third-party APIs, vendor integrations, or external client surfaces.

---

## 3. Architecture Comparison Engine (`compareArchitecture`)

When a pull request alters an architecture file, `compareArchitecture(base, head)` computes an exact structural and semantic diff:

### Change Classifications
- **Topology**: Structural changes such as components added/removed, connections added/removed, or connection endpoints altered.
- **Semantic**: Modifications to component titles, roles, types, or connection protocol labels.
- **Scope**: Boundaries added, removed, or component boundary membership modified.
- **Geometry**: Coordinate movements (`pos`), dimension updates (`size`), or waypoint changes (`via`) without endpoint changes.

### Output Structure
```javascript
import { compareArchitecture } from '@repokeel/core';

const diff = compareArchitecture(baseJson, headJson);
console.log(diff.summary);
// {
//   totalChanges: 4,
//   componentsAdded: 1,
//   componentsRemoved: 0,
//   componentsChanged: 1,
//   componentsMoved: 0,
//   connectionsAdded: 1,
//   ...
// }
```

---

## 4. Composition & Verification Gate (`verifyArchitectureComposition`)

To ensure clarity and avoid visual spaghetti diagrams, RepoKeel enforces mathematical composition invariants:

1. **Relationship Crossings**: Detects 2D interior line segment intersections between distinct connections.
2. **Bend Limit Invariant**: Recommends at most 2 bends (`via` waypoints) per connection to maintain readability.
3. **Minimum Segment Clearance**: Requires segments to be at least $16\text{px}$ in length, preventing arrowhead overlap.
4. **Boundary Containment**: Verifies that wrapped component IDs exist and their bounding boxes reside inside their boundary envelope.
5. **Grounded Source Citations**: Validates that non-external components provide repository source code line citations.

```javascript
import { verifyArchitectureComposition } from '@repokeel/core';

const result = verifyArchitectureComposition(model);
console.log(result.score);  // 0 to 100
console.log(result.valid);  // true if no errors
```

---

## 5. Interactive Standalone HTML Explorer

`@repokeel/identity` provides `renderInteractiveArchitectureHtml(model, options)`:
- **Zero Runtime Dependencies**: Completely standalone HTML5, with inline SVG and CSS variables.
- **Theme Resilience**: Light/dark mode switcher with persistent preference.
- **Dynamic Pan & Zoom**: Smooth mouse wheel zoom, pan drag, and reset viewport button.
- **Inspector Panel**: Clicking components highlights connected inbound/outbound edges and reveals file/line citations.

---

## 6. Command Line Interface (CLI)

The CLI compares two local models. In text mode, `--verify` prints the composition verdict and `--html FILE` writes an explorer. Use the [JavaScript verifier](#4-composition--verification-gate-verifyarchitecturecomposition) to enforce a composition verdict in automation. `--json` returns the diff.

```bash
# Compare architecture models and print terminal diff
repokeel compare arch base.json head.json

# Compare with automated composition verification
repokeel compare arch base.json head.json --verify

# Compare and export standalone interactive HTML explorer
repokeel compare arch base.json head.json --verify --html dist/arch.html

# Output JSON diff for CI review bots
repokeel compare arch base.json head.json --json
```
