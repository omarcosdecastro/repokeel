/**
 * @fileoverview RepoKeel Canonical README Section Contract
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

/**
 * The 12 canonical sections in order.
 */
export const SECTION_CONTRACT = [
  {
    id: 'identity_header',
    title: 'Identity Header',
    heading: null, // Rendered via SVG or top H1
    required: true,
    description: 'Generated SVG hero + one-liner tagline.'
  },
  {
    id: 'proof_strip',
    title: 'Proof Strip',
    heading: null, // Rendered below hero
    required: false,
    description: 'Verified status signals and source-backed badges.'
  },
  {
    id: 'why_problem',
    title: 'Why / Problem',
    heading: 'Why',
    required: true,
    maxBullets: 3,
    description: 'Up to 3 bullets framing the concrete problem and rationale.'
  },
  {
    id: 'quick_start',
    title: 'Quick Start',
    heading: 'Quick Start',
    required: true,
    maxCommands: 5,
    description: 'Executable commands (<=5) leading directly to first success.'
  },
  {
    id: 'what_it_does',
    title: 'What It Does',
    heading: 'What It Does',
    required: true,
    description: 'Evidence-based demonstration with real artifact or output.'
  },
  {
    id: 'architecture_map',
    title: 'Architecture Map',
    heading: 'Architecture',
    required: false,
    description: 'Tree or Mermaid structural diagram representing workspace reality.'
  },
  {
    id: 'usage',
    title: 'Usage',
    heading: 'Usage',
    required: false,
    description: 'Everyday workflows and core command invocations.'
  },
  {
    id: 'configuration',
    title: 'Configuration',
    heading: 'Configuration',
    required: false,
    description: 'Options, environment variables, or config schema table.'
  },
  {
    id: 'status_limitations',
    title: 'Status & Limitations',
    heading: 'Status & Limitations',
    required: true, // Crucial for credibility
    description: 'Current maturity, known constraints, and what it does NOT do.'
  },
  {
    id: 'docs_index',
    title: 'Documentation Index',
    heading: 'Documentation',
    required: false,
    description: 'Clean list of links pointing to deep guides in docs/.'
  },
  {
    id: 'contributing',
    title: 'Contributing',
    heading: 'Contributing',
    required: false,
    description: 'Short statement directing to CONTRIBUTING.md.'
  },
  {
    id: 'security_license_maintainers',
    title: 'Security, License & Maintainers',
    heading: 'License',
    required: true,
    description: 'License statement with link to LICENSE and maintainer credits.'
  }
];

/**
 * Validates the order and structure of sections in a markdown README.
 * @param {string} content 
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateSectionOrder(content) {
  const errors = [];
  const lines = content.split('\n');
  const foundHeadings = [];

  for (const line of lines) {
    const match = line.match(/^##\s+(.+)$/);
    if (match) {
      foundHeadings.push(match[1].trim());
    }
  }

  // Check order against SECTION_CONTRACT
  let lastContractIndex = -1;
  for (const heading of foundHeadings) {
    const contractIndex = SECTION_CONTRACT.findIndex(s => {
      if (!s.heading) return false;
      return new RegExp(s.heading, 'i').test(heading);
    });

    if (contractIndex !== -1) {
      if (contractIndex < lastContractIndex) {
        errors.push(`Section '## ${heading}' appears out of order. Canonical order expects sections to follow the standard contract.`);
      }
      lastContractIndex = contractIndex;
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}
