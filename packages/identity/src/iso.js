/**
 * @fileoverview RepoKeel Isometric Physical Machine Technical Illustration Engine
 * Adapted from wheresryan22/anatomy (commit 454a0ef, MIT License)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * Standard isometric camera constants (Azimuth 45 deg, Elevation 30 deg).
 */
export const AZIMUTH = 45;
export const ELEVATION = 30;

const RADIANS = Math.PI / 180;
const UNIT = Math.sqrt(1.6);

/**
 * Craftsmanship invariants and 16 anti-patterns adapted from anatomy craft standard.
 */
export const ANATOMY_CRAFT_INVARIANTS = {
  philosophy: "The object is the explanation",
  antiPatterns: [
    { id: "no_abstract_stacks", description: "Floating plates or slabs standing for layers are banned. Turn them into drawers, racks, trays, or guide pillars." },
    { id: "no_plain_slabs", description: "Large empty slabs are banned. Break into base, carriage, and parts with grooves, screws, and rulers." },
    { id: "no_blueprint_furniture", description: "Leader lines, balloons, dimension arrows, and floating labels belong in captions, not the drawing." },
    { id: "no_mid_air_lines", description: "Every line and connector must land on a physical part." },
    { id: "no_wireframes", description: "See-through boxes where back edges show are strictly banned." },
    { id: "no_color_everywhere", description: "Monochrome technical palette with exactly one lit accent telling the eye where to look." },
    { id: "no_text_in_drawing", description: "At most one tiny engraved label; all metadata belongs in card corners and readouts." },
    { id: "no_copying_reference", description: "Invent the machine for the software mechanism; never trace a reference." },
    { id: "no_raw_pointer_jumps", description: "Ease all state transitions." },
    { id: "no_pipes_through_pipes", description: "Pipes, cables, and conduits must maintain geometric clearance and depth order." },
    { id: "no_abrupt_textures", description: "Shade curved surfaces smoothly; textures must end on real edges or fade." },
    { id: "no_abrupt_shaders", description: "Transitions must ride envelopes reaching zero before canvas boundaries." },
    { id: "no_floating_textures_flat", description: "Seams run edge-to-edge around corners; ticks hang directly from ruler strips." },
    { id: "no_stand_in_shapes", description: "Record true geometric shapes rather than disconnected visual slivers." },
    { id: "no_dark_glows_on_white", description: "Design light first; never paste dark-theme glows on white grounds." },
    { id: "no_close_up_fixes_by_eye", description: "Measure clearances and crossings mathematically rather than fudging 1x visuals." }
  ],
  sizingTiers: {
    S: { min: 0, max: 300, name: "Inline / Icon" },
    M: { min: 300, max: 600, name: "Card / Section Explainer" },
    L: { min: 600, max: 1200, name: "Hero Subject Machine" },
    XL: { min: 1200, max: 2400, name: "Comprehensive Subsystem Bench" }
  },
  tones: {
    light: {
      paper: "#ffffff",
      base: "#f8fafc",
      top: "#ffffff",
      left: "#e2e8f0",
      right: "#cbd5e1",
      bevel: "#ffffff",
      lineLo: "#cbd5e1",
      lineMid: "#94a3b8",
      lineHi: "#334155",
      faint: "#e2e8f0",
      lit: "#0284c7",
      halo: "rgba(15, 23, 42, 0.08)"
    },
    dark: {
      paper: "#090d16",
      base: "#0f172a",
      top: "#334155",
      left: "#1e293b",
      right: "#0f172a",
      bevel: "#475569",
      lineLo: "#334155",
      lineMid: "#64748b",
      lineHi: "#f8fafc",
      faint: "#1e293b",
      lit: "#38bdf8",
      halo: "rgba(0, 0, 0, 0.5)"
    }
  }
};

/**
 * Escapes XML/SVG special characters.
 * @param {string} str 
 * @returns {string}
 */
function escapeXml(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Formats coordinate to 1 decimal place.
 * @param {number} val 
 * @returns {string}
 */
function tenth(val) {
  const t = (Math.round(val * 10) / 10).toFixed(1).replace(/\.0$/, "");
  return t === "-0" ? "0" : t;
}

/**
 * Creates camera projection matrix parameters.
 * @param {Object} [options]
 * @param {number} [options.scale=1]
 * @param {number} [options.azimuth=45]
 * @param {number} [options.elevation=30]
 * @param {[number, number]} [options.origin=[0, 0]]
 * @returns {Object} Camera parameters
 */
export function cameraOf(options = {}) {
  const scale = options.scale ?? 1;
  const azimuth = options.azimuth ?? AZIMUTH;
  const elevation = options.elevation ?? ELEVATION;
  const origin = options.origin ?? [0, 0];

  const a = azimuth * RADIANS;
  const e = elevation * RADIANS;

  return {
    sinA: Math.sin(a),
    cosA: Math.cos(a),
    sinE: Math.sin(e),
    cosE: Math.cos(e),
    k: scale * UNIT,
    origin
  };
}

/**
 * Projects a 3D world coordinate [x, y, z] to 2D screen space [sx, sy].
 * @param {[number, number, number]} point 
 * @param {Object} camera Camera or options
 * @returns {[number, number]} Projected screen coordinates
 */
export function projectIsometric(point, camera = {}) {
  const cam = camera.sinA !== undefined ? camera : cameraOf(camera);
  const [x, y, z] = point;
  const { origin, sinA, cosA, sinE, cosE, k } = cam;

  const sx = origin[0] + (x * sinA - y * cosA) * k;
  const sy = origin[1] + ((x * cosA + y * sinA) * sinE - z * cosE) * k;

  return [sx, sy];
}

/**
 * Computes painter's depth for a 3D point.
 * Smaller depth values should be drawn before larger depth values (back-to-front).
 * @param {[number, number, number]} point 
 * @param {Object} camera Camera or options
 * @returns {number} Depth scalar
 */
export function depthOf(point, camera = {}) {
  const cam = camera.sinA !== undefined ? camera : cameraOf(camera);
  const [x, y, z] = point;
  const { cosA, sinA, sinE, cosE } = cam;

  return (x * cosA + y * sinA) * cosE + z * sinE;
}

/**
 * Generates an SVG path data string from 2D points.
 * @param {Array<[number, number]>} points 
 * @param {boolean} [closed=false] 
 * @returns {string} SVG path string
 */
export function pathOf(points, closed = false) {
  if (!points || points.length === 0) return "";
  return points.map(([x, y], i) => `${i ? "L" : "M"}${tenth(x)} ${tenth(y)}`).join("") + (closed ? "Z" : "");
}

/**
 * Renders a four-tone shaded isometric volumetric slab.
 *
 * @param {Object} plan Plan boundaries in world coordinates { x, y, w, d }
 * @param {number} z Base elevation
 * @param {number} height Slab extrusion height
 * @param {Object} camera Camera parameters
 * @param {Object} [options]
 * @param {boolean} [options.lit=false] Whether this solid is the lit focal element
 * @param {'lo'|'mid'|'hi'} [options.tone='mid'] Structural tone role
 * @param {number} [options.bevel=0.8] Bevel highlight thickness
 * @param {'light'|'dark'} [options.theme='light'] Color theme
 * @returns {string} SVG elements markup for the shaded slab
 */
export function renderIsometricSlab(plan, z, height, camera, options = {}) {
  const cam = camera.sinA !== undefined ? camera : cameraOf(camera);
  const { x, y, w, d } = plan;
  const h = Math.max(0, height);
  const lit = options.lit ?? false;
  const themeKey = options.theme === "dark" ? "dark" : "light";
  const palette = ANATOMY_CRAFT_INVARIANTS.tones[themeKey];

  // 3D vertices for top and bottom planes
  // P0 = back, P1 = right, P2 = front, P3 = left
  const topWorld = [
    [x, y, z + h],         // P0: back
    [x + w, y, z + h],     // P1: right
    [x + w, y + d, z + h], // P2: front
    [x, y + d, z + h]      // P3: left
  ];

  const botWorld = [
    [x, y, z],
    [x + w, y, z],
    [x + w, y + d, z],
    [x, y + d, z]
  ];

  const topScreen = topWorld.map(pt => projectIsometric(pt, cam));
  const botScreen = botWorld.map(pt => projectIsometric(pt, cam));

  // In 45°/30° isometric projection:
  // Top face: P0 -> P1 -> P2 -> P3 -> Z
  // Left/Front-Left face: P3 -> P2 -> B2 -> B3 -> Z
  // Right/Front-Right face: P1 -> P2 -> B2 -> B1 -> Z
  const topPath = pathOf([topScreen[0], topScreen[1], topScreen[2], topScreen[3]], true);
  const leftFacePath = pathOf([topScreen[3], topScreen[2], botScreen[2], botScreen[3]], true);
  const rightFacePath = pathOf([topScreen[1], topScreen[2], botScreen[2], botScreen[1]], true);

  // Bevel highlight line along top front edges
  const bevelPath = pathOf([topScreen[3], topScreen[2], topScreen[1]], false);

  // Determine fills
  let topFill = palette.top;
  let leftFill = palette.left;
  let rightFill = palette.right;
  let strokeColor = palette.lineMid;

  if (lit) {
    topFill = palette.lit;
    leftFill = themeKey === "light" ? "#0284c7" : "#0369a1";
    rightFill = themeKey === "light" ? "#0369a1" : "#075985";
    strokeColor = themeKey === "light" ? "#0284c7" : "#38bdf8";
  } else if (options.tone === "lo") {
    topFill = palette.base;
    leftFill = palette.left;
    rightFill = palette.right;
    strokeColor = palette.lineLo;
  } else if (options.tone === "hi") {
    topFill = palette.top;
    leftFill = palette.left;
    rightFill = palette.right;
    strokeColor = palette.lineHi;
  }

  // Halo for grounding when slab touches base plane z = 0
  let haloMarkup = "";
  if (z === 0 && h > 0) {
    const haloPoints = botScreen;
    haloMarkup = `<polygon points="${haloPoints.map(([px, py]) => `${tenth(px)},${tenth(py + 4)}`).join(' ')}" fill="${palette.halo}" filter="blur(3px)" />\n`;
  }

  return `  ${haloMarkup}  <!-- Shaded Isometric Slab (${lit ? 'lit' : options.tone || 'mid'}) -->
  <polygon points="${botScreen[3].map(tenth).join(',')} ${topScreen[3].map(tenth).join(',')} ${topScreen[2].map(tenth).join(',')} ${botScreen[2].map(tenth).join(',')}" fill="${leftFill}" stroke="${strokeColor}" stroke-width="0.8" stroke-linejoin="round" />
  <polygon points="${botScreen[1].map(tenth).join(',')} ${topScreen[1].map(tenth).join(',')} ${topScreen[2].map(tenth).join(',')} ${botScreen[2].map(tenth).join(',')}" fill="${rightFill}" stroke="${strokeColor}" stroke-width="0.8" stroke-linejoin="round" />
  <polygon points="${topScreen[0].map(tenth).join(',')} ${topScreen[1].map(tenth).join(',')} ${topScreen[2].map(tenth).join(',')} ${topScreen[3].map(tenth).join(',')}" fill="${topFill}" stroke="${strokeColor}" stroke-width="0.8" stroke-linejoin="round" />
  <path d="${bevelPath}" fill="none" stroke="${palette.bevel}" stroke-width="0.6" stroke-linecap="round" opacity="0.85" />`;
}

/**
 * Encloses technical machine illustrations in a precision framed card.
 * Adheres strictly to the anatomy card framing specification:
 * - Figure number badge (e.g. FIG. 01)
 * - Monospace title and live readout
 * - Subtle technical grid and hairline border
 * - Responsive viewBox divisible by 4
 *
 * @param {string} contentSvg Inner SVG illustration markup
 * @param {Object} [options]
 * @param {string} [options.figNumber='FIG. 01'] Figure identifier
 * @param {string} [options.title='SYSTEM MACHINE SPEC'] Machine title
 * @param {string} [options.hint='ISOMETRIC PROJECTION'] Operational hint
 * @param {string} [options.readout='STATE: ARMED | AZIMUTH: 45° ELEV: 30°'] Telemetry readout
 * @param {number} [options.width=680] Card width (must be divisible by 4)
 * @param {number} [options.height=420] Card height (must be divisible by 4)
 * @param {'light'|'dark'} [options.theme='light'] Theme mode
 * @returns {string} Fully framed card SVG
 */
export function renderFramedCardSvg(contentSvg, options = {}) {
  let width = options.width ?? 680;
  let height = options.height ?? 420;

  // Enforce viewBox divisible by 4 (editorial invariant)
  if (width % 4 !== 0) width += (4 - (width % 4));
  if (height % 4 !== 0) height += (4 - (height % 4));

  const figNumber = escapeXml(options.figNumber || "FIG. 01");
  const title = escapeXml(options.title || "SYSTEM MACHINE SPEC");
  const hint = escapeXml(options.hint || "ISOMETRIC PROJECTION");
  const readout = escapeXml(options.readout || "STATE: ARMED | AZIMUTH: 45° ELEV: 30°");
  const themeKey = options.theme === "dark" ? "dark" : "light";
  const palette = ANATOMY_CRAFT_INVARIANTS.tones[themeKey];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${title}">
  <style>
    .card-bg { fill: ${palette.paper}; }
    .card-border { stroke: ${palette.lineLo}; stroke-width: 1; fill: none; }
    .header-rule { stroke: ${palette.lineLo}; stroke-width: 1; }
    .mono-meta { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; font-size: 10px; font-weight: 600; letter-spacing: 0.08em; }
    .fig-badge { fill: ${palette.lineHi}; }
    .fig-text { fill: ${palette.paper}; font-family: ui-monospace, monospace; font-size: 9px; font-weight: 700; letter-spacing: 0.1em; }
    .title-text { fill: ${palette.lineHi}; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.05em; }
    .readout-text { fill: ${palette.lineMid}; }
    .footer-text { fill: ${palette.lineMid}; font-size: 9px; }
    .grid-line { stroke: ${palette.faint}; stroke-width: 0.5; stroke-dasharray: 2 4; }
  </style>

  <!-- Card Enclosure -->
  <rect class="card-bg" x="0" y="0" width="${width}" height="${height}" rx="8" />
  <rect class="card-border" x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="8" />

  <!-- Subtle Technical Background Grid -->
  <g class="grid-layer">
    <line class="grid-line" x1="24" y1="56" x2="${width - 24}" y2="56" />
    <line class="grid-line" x1="24" y1="${height - 40}" x2="${width - 24}" y2="${height - 40}" />
    <line class="grid-line" x1="24" y1="56" x2="24" y2="${height - 40}" />
    <line class="grid-line" x1="${width - 24}" y1="56" x2="${width - 24}" y2="${height - 40}" />
  </g>

  <!-- Technical Header Bar -->
  <g class="card-header">
    <!-- FIG. Badge -->
    <rect class="fig-badge" x="24" y="20" width="56" height="18" rx="3" />
    <text class="fig-text" x="52" y="32.5" text-anchor="middle">${figNumber}</text>

    <!-- Technical Title -->
    <text class="title-text" x="90" y="33">${title}</text>

    <!-- Real-time Readout -->
    <text class="mono-meta readout-text" x="${width - 24}" y="33" text-anchor="end">${readout}</text>

    <!-- Header Divider -->
    <line class="header-rule" x1="24" y1="46" x2="${width - 24}" y2="46" />
  </g>

  <!-- Illustration Viewport -->
  <g class="machine-viewport" transform="translate(0, 10)">
${contentSvg}
  </g>

  <!-- Technical Footer Bar -->
  <g class="card-footer">
    <line class="header-rule" x1="24" y1="${height - 28}" x2="${width - 24}" y2="${height - 28}" />
    <text class="mono-meta footer-text" x="24" y="${height - 16}">${hint}</text>
    <text class="mono-meta footer-text" x="${width - 24}" y="${height - 16}" text-anchor="end">RepoKeel IDENTITY // PHYSICAL MACHINE METAPHOR</text>
  </g>
</svg>`;
}

/**
 * Generates a complete physical machine technical explainer illustration.
 * Implements "The object is the explanation" using a precision dual-rail verification bench.
 *
 * @param {Object} [options]
 * @param {string} [options.title='SYSTEM VERIFICATION BENCH']
 * @param {string} [options.figNumber='FIG. 01']
 * @param {string} [options.hint='ISOMETRIC DUAL-RAIL MACHINE // 4-TONE SHADING']
 * @param {string} [options.readout='AZIMUTH: 45° ELEV: 30° | STATE: ARMED']
 * @param {number} [options.width=680]
 * @param {number} [options.height=420]
 * @param {'light'|'dark'} [options.theme='light']
 * @returns {string} Fully rendered framed machine explainer SVG
 */
export function renderMachineExplainerSvg(options = {}) {
  const width = options.width ?? 680;
  const height = options.height ?? 420;
  const theme = options.theme || 'light';

  const cam = cameraOf({
    scale: 1.15,
    azimuth: 45,
    elevation: 30,
    origin: [width / 2, height / 2 + 25]
  });

  // Structural elements
  const parts = [
    // 1. Heavy base plate
    {
      plan: { x: -110, y: -55, w: 220, d: 110 },
      z: 0,
      h: 10,
      opt: { tone: 'lo', theme }
    },
    // 2. Back guide rail
    {
      plan: { x: -90, y: -25, w: 180, d: 8 },
      z: 10,
      h: 6,
      opt: { tone: 'mid', theme }
    },
    // 3. Left end stop
    {
      plan: { x: -92, y: -30, w: 6, d: 60 },
      z: 10,
      h: 10,
      opt: { tone: 'hi', theme }
    },
    // 4. Stepped subsystem carriage
    {
      plan: { x: -35, y: -32, w: 70, d: 64 },
      z: 16,
      h: 8,
      opt: { tone: 'mid', theme }
    },
    // 5. Front guide rail
    {
      plan: { x: -90, y: 17, w: 180, d: 8 },
      z: 10,
      h: 6,
      opt: { tone: 'mid', theme }
    },
    // 6. Right end stop
    {
      plan: { x: 86, y: -30, w: 6, d: 60 },
      z: 10,
      h: 10,
      opt: { tone: 'hi', theme }
    },
    // 7. Lit focal toolhead (the moving subject)
    {
      plan: { x: -15, y: -18, w: 30, d: 36 },
      z: 24,
      h: 12,
      opt: { lit: true, theme }
    }
  ];

  // Painter's depth sorting: base first, then sort by center depth ascending
  const basePart = parts[0];
  const upperParts = parts.slice(1).sort((a, b) => {
    const centerA = [a.plan.x + a.plan.w / 2, a.plan.y + a.plan.d / 2, a.z + a.h / 2];
    const centerB = [b.plan.x + b.plan.w / 2, b.plan.y + b.plan.d / 2, b.z + b.h / 2];
    return depthOf(centerA, cam) - depthOf(centerB, cam);
  });

  const allOrdered = [basePart, ...upperParts];
  const contentSvg = allOrdered.map(p => renderIsometricSlab(p.plan, p.z, p.h, cam, p.opt)).join('\n');

  return renderFramedCardSvg(contentSvg, {
    title: options.title || 'SYSTEM VERIFICATION BENCH',
    figNumber: options.figNumber || 'FIG. 01',
    hint: options.hint || 'ISOMETRIC DUAL-RAIL MACHINE // 4-TONE SHADING',
    readout: options.readout || 'AZIMUTH: 45° ELEV: 30° | STATE: ARMED',
    width,
    height,
    theme
  });
}
