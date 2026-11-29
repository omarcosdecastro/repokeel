# SVG Diagramming & Vector Asset Quality in RepoKeel

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro  
Source: `bybit-exchange/svg-diagram` (commit `c30c9e3bc9a70f2b77b60c7ea27157de3a88d81a`, MIT)  

---

## 1. Overview & Motivation

In repository presentation, architecture and workflow diagrams are critical for conversion and understanding. While Mermaid diagrams work well in GitHub markdown parsers, they suffer from several limitations:
1. They require browser JavaScript or specialized markdown renderers to display.
2. They do not render in raw image viewers, social previews, PDFs, static site generators without mermaid.js, or HTML embeds.
3. They lack dark/light theme resilience when embedded as exported raster graphics.

By adapting the **`svg-diagram`** house style from Bybit Exchange, RepoKeel introduces:
- **Layer A (Identity) & Layer E (Architecture)** pure SVG generation: hand-placed, deterministic vector architecture diagrams that render anywhere with zero external dependencies.
- **Vector Quality Gate (`lintSvgContent`)**: an automated linter in `@repokeel/core` that audits SVG assets for XML escaping, valid viewBox margins, baseline centering, dark theme resilience, and marker geometry.
- **Agent skill guidance**: the RepoKeel skill (`packages/repokeel/`) carries the same diagram rules for Claude Code, Codex, Cursor, Gemini and other Agent Skills hosts.

---

## 2. Layout Arithmetic & Geometric Discipline

RepoKeel's SVG generators follow strict layout formulas ensuring pixel-perfect optical balance without layout engine guessing:

### Box Dimensions
- **Single Line**: `height = font-size * 3` (e.g. 36px for 12px font: 12px top padding, 12px glyph height, 12px bottom padding).
- **Multiple Lines**: `height = font-size * 3 + (lines - 1) * line-height` (line-height = 1.5 * font-size = 18px).

### Optical Baseline Centering
In SVG, `<text y=...>` positions the font baseline rather than the top of the glyph. To optically center text inside a box:
```
text y = box y + height / 2 + font-size * 0.35
```
For titles positioned from the top:
```
title y = top margin + font-size * 0.75
```

### Connector & Arrowhead Geometry
- **Clearance**: Start 5px away from source box edge; terminate 11px short of target box edge (5px visual clearance + 6px notched tip extension).
- **Marker Units**: Every `<marker>` must explicitly specify `markerUnits="userSpaceOnUse"`, preventing arrowheads from swelling when line stroke-width changes.
- **Notched Markers**: Uses `refX="2"`, `refY="4"` with path `M0,0 L8,4 L0,8 L2,4 z` for seamless line joins.

### Dark Theme Resilience (Canvas Card Fallback)
Every diagram paints an opaque or styled background card `<rect>` as its first graphic element:
```xml
<rect width="100%" height="100%" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
```
This guarantees crisp legibility whether viewed on GitHub's dark theme, light theme, or embedded in external documentation.

---

## 3. SVG Lint Gate (`lintSvgContent`)

RepoKeel's `@repokeel/core` provides `lintSvgContent(svgContent, filePath)` to check vector assets against 5 foundational safety rules:

| Check Rule | Severity | Rationale |
| --- | --- | --- |
| `VIEWBOX_MISSING` / `MALFORMED` | error | Without viewBox, SVG fails to scale responsively in markdown and web containers. |
| `XML_UNESCAPED_AMPERSAND` | error | Bare `&` in `<text>` breaks XML parsing, causing the entire image to fail rendering. Must be `&amp;`. |
| `XML_UNESCAPED_ANGLE_BRACKET` | error | Bare `<` or `>` inside text content breaks XML tag hierarchy. Must be `&lt;` or `&gt;`. |
| `MARKER_UNITS_MISSING_USERSPACE` | warning | Omitting `markerUnits="userSpaceOnUse"` scales markers by strokeWidth, breaking layout clearances. |
| `LIGHT_BG_FALLBACK_MISSING` | warning | Prevents dark text from becoming unreadable against GitHub dark mode background. |
| `FONT_STACK_MISSING` | warning | Text elements should declare CJK and system fallback fonts (`system-ui, sans-serif`). |

---

## 4. Usage in Code

### Generating an Architecture Diagram (`@repokeel/identity`)

```javascript
import { renderArchitectureDiagramSvg } from '@repokeel/identity';

const svg = renderArchitectureDiagramSvg({
  title: 'Repository Data Pipeline',
  nodes: [
    { id: 'ingest', label: 'Ingestion Layer', items: ['GitHub API', 'Markdown AST'], type: 'input' },
    { id: 'core', label: 'RepoKeel Engine', items: ['Auditor', 'Pre-Flight Gate'], type: 'process' },
    { id: 'deliver', label: 'Artifacts', items: ['Verified README', 'SVG Hero'], type: 'output' }
  ]
});
```

```javascript
import { lintSvgContent } from '@repokeel/core';

const findings = lintSvgContent(svgString, 'assets/arch.svg');
if (findings.length > 0) {
  console.warn('SVG quality hazards detected:', findings);
}
```

---

## 5. Editorial Diagram Design Standards (`cathrynlavery/diagram-design` Alignment)

Adapted from: `cathrynlavery/diagram-design` (commit `ed9e135`, MIT)  
Author: Marcos de Castro (@oMarcosdeCastro)  

To prevent AI-generated diagrams from devolving into unreadable "Mermaid slop" or cluttered rainbow graphics, RepoKeel enforces editorial diagram standards:

### 1. Target Cognitive Density: 4/10 (Max 9 Nodes)
- Schematics must remain technically complete without needing an external guide.
- If an architecture exceeds 9 nodes, decompose it into a high-level system overview plus subsystem schematics (`validateDiagramDensity`).
- "The highest-quality move is usually deletion": two nodes that always travel together become one node.

### 2. Accent Discipline: 1–2 Focal Nodes Max
- Coral/accent colors are editorial focus markers, not flags for every node.
- Exactly 1 to 2 focal nodes per diagram carry accent fills; all supporting nodes use neutral paper/ink tones.

### 3. Strict Ban on Drop Shadows (`BOX_SHADOW_DISALLOWED`)
- Zero `feDropShadow` or `filter="drop-shadow"`. Raster blurs pixelate across zoom levels and fail in dark themes.
- Structure is established purely through clean geometry, 1px hairline rules, and surface fills.

### 4. Grid Geometry & Mobile Readability
- Canvas dimensions (`totalWidth`, `totalHeight`) are strictly divisible by 4.
- Embedded diagrams in HTML wrap within `<div class="repokeel-diagram-container" style="overflow-x: auto;">` with preserved `min-width` via `renderResponsiveDiagramHtml`, preventing text shrinkage on mobile viewports.

### 5. Accessible WCAG 2.x Contrast Contract
- Text tokens maintain >= 4.5:1 contrast against the blended background surface.
- Essential marks, arrows, and borders maintain >= 3:1 contrast.

---

## 6. Physical Machine Illustration Standards (`wheresryan22/anatomy` Alignment)

Adapted from: `wheresryan22/anatomy` (commit `454a0ef`, MIT)  
Author: Marcos de Castro (@oMarcosdeCastro)  

For core subsystem architecture and hero explainers, RepoKeel moves beyond flat 2D boxes by adopting the **Physical Machine Metaphor**:

### 1. "The Object is the Explanation"
- Abstract software concepts (schedulers, auth gates, pipelines, buffers) are illustrated as tangible, buildable technical machines:
  - *Authorization / Integrity Gates*: Pin-tumbler locks, stepped test blocks.
  - *Pipelines / Schedulers*: Gantry plotters, dual-rail carriages, slider stops.
  - *Buffers / Caches*: Trays in a rack, drawer cases with pull bars.
  - *Telemetry / Health*: Dial indicators, calibrated ruler strips, zero marks.
- Density comes from real physical structure (feet, rails, stops, bushings, knobs), never superficial surface noise.

### 2. Craftsmanship Anti-Patterns (16 Banned Habits)
- **No abstract stacks**: Floating slabs standing for layers are banned. Turn them into trays, drawers, or guide pillars.
- **No plain slabs**: Large empty surfaces must be broken into a base, carriage, and components with grooves, screws, and rulers.
- **No blueprint furniture inside the drawing**: Leader lines, dimension arrows, balloons, and floating labels belong in card corners and readouts.
- **No mid-air line endings**: Every stroke, seam, or connector must terminate on a physical part.
- **No wireframes**: See-through boxes where back edges show are strictly banned.
- **Monochrome technical palette**: Only one lit focal accent telling the eye where to look.

### 3. Four-Tone Shading Discipline
Volumetric parts are rendered with four discrete luminance tones:
- **Top Face**: Lightest tone (`#ffffff` light / `#334155` dark).
- **Left Face**: Mid structural tone (`#e2e8f0` light / `#1e293b` dark).
- **Right Face**: Shadow tone (`#cbd5e1` light / `#0f172a` dark).
- **Bevel / Crease**: Highlight edge catching the overhead light (`#ffffff` light / `#475569` dark).
- **Grounding Halo**: Soft ambient occlusion shadow beneath the base plate (`rgba(15, 23, 42, 0.08)` light / `rgba(0, 0, 0, 0.5)` dark).

### 4. Mathematical Isometric Projection
- **Camera Configuration**: Azimuth 45°, Elevation 30° via `cameraOf({ azimuth: 45, elevation: 30 })`.
- **Projection Formula**: World `[x, y, z]` to screen `[sx, sy]` via `projectIsometric(point, camera)`.
- **Painter's Depth Ordering**: Parts sorted by `depthOf([x, y, z], camera)` ascending (back to front), preventing visual collision.

### 5. Framed Technical Card Presentation
- Figures are enclosed in a technical card (`renderFramedCardSvg`) featuring:
  - `FIG. 01` figure badge.
  - Monospace machine title and telemetry readout (e.g. `STATE: ARMED | AZIMUTH: 45°`).
  - Subtle hairline grid and responsive viewBox divisible by 4.

