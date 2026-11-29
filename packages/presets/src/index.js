/**
 * @fileoverview RepoKeel Preset Configurations
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * @typedef {Object} PresetDefinition
 * @property {'seed' | 'library' | 'app' | 'monorepo' | 'profile' | 'docs' | 'agent-toolkit' | 'systems'} name
 * @property {string} title
 * @property {string} description
 * @property {'seed' | 'public' | 'community' | 'governed'} defaultStage
 * @property {string[]} sections
 * @property {boolean} requiresCI
 * @property {boolean} allowProfileWidgets
 * @property {string[]} defaultWhy
 * @property {(name: string) => string[]} defaultQuickStart
 * @property {string[]} defaultLimitations
 */

/** @type {Record<string, PresetDefinition>} */
export const PRESETS = {
  seed: {
    name: 'seed',
    title: 'Seed / Minimal',
    description: 'Fast, zero-overhead bootstrap for new ideas, prototypes, and exploratory code.',
    defaultStage: 'seed',
    sections: ['identity_header', 'why_problem', 'quick_start', 'what_it_does', 'status_limitations', 'security_license_maintainers'],
    requiresCI: false,
    allowProfileWidgets: false,
    defaultWhy: [
      'Rapid prototype validation without ceremonial overhead',
      'Standardized clean root structure from day one',
      'Ready to escalate to public or community when viable'
    ],
    defaultQuickStart: (name) => [
      `git clone https://github.com/user/${name}.git`,
      `cd ${name}`,
      'npm install',
      'npm test'
    ],
    defaultLimitations: [
      'Early-stage experimental code; APIs are subject to change without deprecation notices.'
    ]
  },

  library: {
    name: 'library',
    title: 'Open Source Library / Package',
    description: 'Production-ready reusable package (npm, PyPI, Crates, Go) with verified signals and governance.',
    defaultStage: 'public',
    sections: [
      'identity_header',
      'proof_strip',
      'why_problem',
      'quick_start',
      'what_it_does',
      'usage',
      'configuration',
      'status_limitations',
      'docs_index',
      'contributing',
      'security_license_maintainers'
    ],
    requiresCI: true,
    allowProfileWidgets: false,
    defaultWhy: [
      'Solves recurring boilerplate with zero runtime dependencies',
      'Deterministic behavior and strictly typed interfaces',
      'Transparent governance and predictable release cadence'
    ],
    defaultQuickStart: (name) => [
      `npm install ${name}`,
      '# Import and run in your project',
      `import { init } from '${name}';`
    ],
    defaultLimitations: [
      'Requires modern runtime environment (Node.js >= 20).',
      'Browser bundles require an ESM-compatible bundler.'
    ]
  },

  app: {
    name: 'app',
    title: 'Application / Service',
    description: 'Web application, desktop tool, or service with dev server and deployment workflows.',
    defaultStage: 'public',
    sections: [
      'identity_header',
      'proof_strip',
      'why_problem',
      'quick_start',
      'what_it_does',
      'architecture_map',
      'usage',
      'configuration',
      'status_limitations',
      'docs_index',
      'contributing',
      'security_license_maintainers'
    ],
    requiresCI: true,
    allowProfileWidgets: false,
    defaultWhy: [
      'Deliver immediate business value with reliable user experiences',
      'Automated preview environments and containerized builds',
      'Clear separation of concerns between client and server'
    ],
    defaultQuickStart: (name) => [
      `git clone https://github.com/user/${name}.git`,
      `cd ${name}`,
      'cp .env.example .env',
      'npm install',
      'npm run dev'
    ],
    defaultLimitations: [
      'Requires environment configuration variables before initial run.'
    ],
    performanceInvariants: [
      'Animate transform and opacity, never width, height, top, or left',
      'Virtualize long lists to avoid DOM layout recalculation bottlenecks',
      'Keep animated blur() filters constrained under 20px',
      'Do not use transition: all; explicitly enumerate animated properties',
      'Mutate ref.current.style directly for frame loops to avoid React state re-renders',
      'Apply will-change: transform sparingly only when 1px subpixel shift is observed'
    ]
  },

  monorepo: {
    name: 'monorepo',
    title: 'Monorepo / Multi-Package Workspace',
    description: 'Multi-package workspace (pnpm workspaces / Turborepo / Nx) with package boundaries and module map.',
    defaultStage: 'public',
    sections: [
      'identity_header',
      'proof_strip',
      'why_problem',
      'quick_start',
      'what_it_does',
      'architecture_map',
      'usage',
      'status_limitations',
      'docs_index',
      'contributing',
      'security_license_maintainers'
    ],
    requiresCI: true,
    allowProfileWidgets: false,
    defaultWhy: [
      'Shared tooling and atomic cross-package commits',
      'Enforced architectural boundaries between packages',
      'Automated semantic releases with Changesets'
    ],
    defaultQuickStart: (name) => [
      `git clone https://github.com/user/${name}.git`,
      `cd ${name}`,
      'pnpm install',
      'pnpm build',
      'pnpm test'
    ],
    defaultLimitations: [
      'Requires pnpm >= 9 and Node.js >= 20.'
    ]
  },

  profile: {
    name: 'profile',
    title: 'GitHub Profile README',
    description: 'Personal GitHub profile homepage (username/username). Excludes corporate governance overhead.',
    defaultStage: 'seed',
    sections: [
      'identity_header',
      'what_it_does',
      'usage'
    ],
    requiresCI: false,
    allowProfileWidgets: true,
    defaultWhy: [
      'Showcase technical specialties, open source work, and verified accomplishments'
    ],
    defaultQuickStart: () => [
      '# Edit this README.md directly in your GitHub profile repository'
    ],
    defaultLimitations: []
  },

  docs: {
    name: 'docs',
    title: 'Documentation / Knowledge Hub',
    description: 'Technical specifications, architecture decision records (ADRs), and guides.',
    defaultStage: 'public',
    sections: [
      'identity_header',
      'why_problem',
      'what_it_does',
      'architecture_map',
      'docs_index',
      'contributing',
      'security_license_maintainers'
    ],
    requiresCI: false,
    allowProfileWidgets: false,
    defaultWhy: [
      'Maintain an unambiguous single source of truth for technical architecture',
      'Lower contributor onboarding friction with indexed documentation',
      'Track decisions and specifications over long time horizons'
    ],
    defaultQuickStart: () => [
      'npm install',
      'npm run docs:dev'
    ],
    defaultLimitations: [
      'Documentation-only repository; executable code lives in downstream project repositories.'
    ]
  },

  'agent-toolkit': {
    name: 'agent-toolkit',
    title: 'Agent Toolkit & Deterministic Systems',
    description: 'AI agent skills, deterministic verification oracles, and hardware/physical engineering repositories.',
    defaultStage: 'public',
    sections: [
      'identity_header',
      'proof_strip',
      'why_problem',
      'quick_start',
      'what_it_does',
      'architecture_map',
      'usage',
      'configuration',
      'status_limitations',
      'docs_index',
      'contributing',
      'security_license_maintainers'
    ],
    requiresCI: true,
    allowProfileWidgets: false,
    defaultWhy: [
      'Deterministic execution oracles over unverified agent proposals',
      'Single-owner workspace contract preventing cross-agent collisions',
      'Multi-runtime path portability across Claude Code, Codex, Antigravity, and OpenCode'
    ],
    defaultQuickStart: (name) => [
      `git clone https://github.com/user/${name}.git`,
      `cd ${name}`,
      '# Run verification suite across all deterministic gates',
      'python3 selftest.py || npm test'
    ],
    defaultLimitations: [
      'Physical, CAD, and EDA verification gates require local domain tooling (KiCad, Blender, FreeCAD).'
    ],
    agentInvariants: [
      'Single-owner workspace contract: each file in hw/ or out/ has exactly one owning skill or module',
      'Quantitative claims must carry verified, estimate, or assumption metadata tags',
      'Deterministic gates: test and validation scripts must exit 0 on pass and non-zero on failure',
      'Multi-runtime path resolution: avoid hardcoded runtime directories in shell scripts',
      'Source files must remain under the 5,000-token / 20 KB agent maintainability ceiling'
    ]
  }
};

PRESETS.systems = PRESETS['agent-toolkit'];

/**
 * Retrieves a preset by name with fallback to 'library'.
 * @param {string} [name='library'] 
 * @returns {PresetDefinition}
 */
export function getPreset(name = 'library') {
  return PRESETS[name] || PRESETS.library;
}

/**
 * Returns a list of all canonical unique presets.
 * @returns {PresetDefinition[]}
 */
export function listPresets() {
  const seen = new Set();
  return Object.values(PRESETS).filter(p => {
    if (seen.has(p.name)) return false;
    seen.add(p.name);
    return true;
  });
}

/**
 * Animation and UI performance invariants adapted from emilkowalski/skills (performance-cheatsheet.md).
 * Enforces 60fps rendering, eliminates layout thrashing, and avoids state-driven animation re-renders.
 */
export const APP_PERFORMANCE_INVARIANTS = [
  { problem: 'Animation stutters', rule: 'Animate transform/opacity, never width/height/top/left' },
  { problem: 'Long list scrolls slowly', rule: 'Virtualize list to only render items visible in viewport' },
  { problem: 'Blur causes GPU pressure', rule: 'Keep animated blur() filter under 20px' },
  { problem: 'x/y translation drops frames', rule: 'Animate full transform matrix or translate3d string' },
  { problem: 'Unintended CSS properties animate', rule: 'Avoid transition: all; explicitly enumerate animated properties' },
  { problem: 'React re-renders on every frame', rule: 'Mutate ref.current.style directly instead of component state' },
  { problem: 'Element shifts 1px on motion start', rule: 'Apply will-change: transform sparingly once confirmed' }
];

export function getAppPerformanceInvariants() {
  return [...APP_PERFORMANCE_INVARIANTS];
}

export function getAgentToolkitInvariants() {
  return [...PRESETS['agent-toolkit'].agentInvariants];
}
