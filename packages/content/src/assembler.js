/**
 * @fileoverview RepoKeel Canonical README Hub Assembler
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { renderLanguageSwitcher, renderTranslationDisclaimer } from './i18n.js';

/**
 * @typedef {Object} ReadmeData
 * @property {string} name
 * @property {string} tagline
 * @property {string} [heroPath]
 * @property {string} [heroAlt] What the hero says, for screen readers (defaults to the name and tagline)
 * @property {string} [proofStripAlt] The facts on the strip, read aloud
 * @property {string} [architectureAlt] One sentence describing the diagram
 * @property {string} [proofStripPath]
 * @property {string[]} [verifiedBadges]
 * @property {string[]} [whyBullets]
 * @property {string[]} [quickStartCommands]
 * @property {string} [whatItDoes]
 * @property {string} [architectureMap]
 * @property {string} [architectureSvgPath]
 * @property {string} [machineSvgPath]
 * @property {string} [usage]
 * @property {Array<{ option: string, type: string, defaultVal: string, description: string }>} [configOptions]
 * @property {string[]} [limitations]
 * @property {Array<{ title: string, path: string, description: string }>} [docLinks]
 * @property {string} [contributingText]
 * @property {string} [licenseType]
 * @property {string} [licensePath]
 * @property {string} [maintainer]
 * @property {boolean | string} [starCta]
 * @property {Array<{ title: string, impact: string }>} [featuresGrid]
 * @property {string} [currentLanguage]
 * @property {string[]} [availableLanguages]
 */

/**
 * Assembles a markdown README strictly according to the Section Contract.
 * Empty sections are omitted cleanly without placeholder noise.
 * @param {ReadmeData} data 
 * @returns {string}
 */
function escAttr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function assembleReadme(data) {
  const sections = [];
  const currentLang = data.currentLanguage || 'en';

  // 1. Identity Header
  if (data.heroPath) {
    sections.push(`<div align="center">\n  <img src="${data.heroPath}" alt="${escAttr(data.heroAlt || (data.tagline ? `${data.name}: ${data.tagline}` : data.name))}" width="100%" />\n</div>\n`);
  }

  // Language Switcher Navbar
  if (data.availableLanguages && data.availableLanguages.length > 1) {
    const switcher = renderLanguageSwitcher(currentLang, data.availableLanguages);
    if (switcher) sections.push(switcher);
  }

  sections.push(`# ${data.name}\n\n> ${data.tagline}\n`);

  // Translation Disclaimer (for non-default languages)
  if (currentLang !== 'en') {
    const disclaimer = renderTranslationDisclaimer(currentLang);
    if (disclaimer) sections.push(disclaimer);
  }

  // 2. Proof Strip
  if (data.proofStripPath) {
    sections.push(`<div align="center">\n  <img src="${data.proofStripPath}" alt="${escAttr(data.proofStripAlt || 'Project facts')}" />\n</div>\n`);
  } else if (data.verifiedBadges && data.verifiedBadges.length > 0) {
    sections.push(`${data.verifiedBadges.join(' ')}\n`);
  }

  // 3. Why / Problem (≤ 3 bullets)
  if (data.whyBullets && data.whyBullets.length > 0) {
    const bullets = data.whyBullets.slice(0, 3).map(b => `- ${b}`).join('\n');
    sections.push(`## Why\n\n${bullets}\n`);
  }

  // 4. Quick Start (≤ 5 commands)
  if (data.quickStartCommands && data.quickStartCommands.length > 0) {
    const cmds = data.quickStartCommands.slice(0, 5).join('\n');
    sections.push(`## Quick Start\n\n\`\`\`bash\n${cmds}\n\`\`\`\n`);
  }

  // 5. What It Actually Does & Key Features Grid
  let whatItDoesSection = '';
  if (data.whatItDoes && data.whatItDoes.trim()) {
    whatItDoesSection += `## What It Does\n\n${data.whatItDoes.trim()}\n`;
  }
  if (data.featuresGrid && data.featuresGrid.length > 0) {
    const gridHeader = '\n| Capability | Architectural Impact |\n| :--- | :--- |\n';
    const gridRows = data.featuresGrid.map(f => `| **${f.title}** | ${f.impact} |`).join('\n');
    whatItDoesSection = whatItDoesSection ? `${whatItDoesSection}${gridHeader}${gridRows}\n` : `## What It Does\n${gridHeader}${gridRows}\n`;
  }
  if (whatItDoesSection) {
    sections.push(whatItDoesSection);
  }

  // 6. Architecture Map
  let archSection = '';
  if (data.architectureSvgPath && !(data.architectureMap && data.architectureMap.includes(data.architectureSvgPath))) {
    archSection += `<div align="center">\n  <img src="${data.architectureSvgPath}" alt="${escAttr(data.architectureAlt || `${data.name} architecture diagram`)}" width="100%" />\n</div>\n\n`;
  }
  if (data.machineSvgPath && !(data.architectureMap && data.architectureMap.includes(data.machineSvgPath))) {
    archSection += `<div align="center">\n  <img src="${data.machineSvgPath}" alt="" role="presentation" width="100%" />\n</div>\n\n`;
  }
  if (data.architectureMap && data.architectureMap.trim()) {
    archSection += `${data.architectureMap.trim()}\n`;
  }
  if (archSection) {
    sections.push(`## Architecture\n\n${archSection}`);
  }

  // 7. Usage
  if (data.usage && data.usage.trim()) {
    sections.push(`## Usage\n\n${data.usage.trim()}\n`);
  }

  // 8. Configuration Table
  if (data.configOptions && data.configOptions.length > 0) {
    const tableHeader = '| Option | Type | Default | Description |\n| :--- | :--- | :--- | :--- |\n';
    const tableRows = data.configOptions.map(opt => {
      return `| \`${opt.option}\` | \`${opt.type}\` | \`${opt.defaultVal}\` | ${opt.description} |`;
    }).join('\n');
    sections.push(`## Configuration\n\n${tableHeader}${tableRows}\n`);
  }

  // 9. Status & Limitations (mandatory for credibility)
  if (data.limitations && data.limitations.length > 0) {
    const items = data.limitations.map(l => `- ${l}`).join('\n');
    sections.push(`## Status & Limitations\n\n${items}\n`);
  } else {
    sections.push(`## Status & Limitations\n\n- Active v0.x release under continuous refinement.\n- Requires Node.js >= 20.\n`);
  }

  // 10. Docs Index
  if (data.docLinks && data.docLinks.length > 0) {
    const links = data.docLinks.map(dl => `- [${dl.title}](${dl.path}) — ${dl.description}`).join('\n');
    sections.push(`## Documentation\n\n${links}\n`);
  }

  // Star Magnet & Community Engagement Callout
  if (data.starCta) {
    const customPrompt = typeof data.starCta === 'string' 
      ? data.starCta 
      : `If **${data.name}** helps your workflow, please consider starring the repository on GitHub — it directly supports ongoing maintenance and helps other engineers discover the project!`;
    sections.push(`> [!TIP]\n> **Star the Repository**: ${customPrompt}\n`);
  }

  // 11. Contributing
  const contrib = data.contributingText || 'Contributions, bug reports, and ideas are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution rules and development setup.';
  sections.push(`## Contributing\n\n${contrib}\n`);

  // 12. Security, License & Maintainers
  const licLink = data.licensePath || 'LICENSE';
  const maintainer = data.maintainer ? ` Maintained by ${data.maintainer}.` : '';
  if (data.licenseType) {
    sections.push(`## License\n\nReleased under the [${data.licenseType} License](${licLink}).${maintainer}\n`);
  } else {
    // Without a license file nobody may reuse the code; say so instead of claiming one.
    sections.push(`## License\n\nTODO: choose a license (see https://choosealicense.com) and add a LICENSE file. Until then, others have no permission to use this code.${maintainer}\n`);
  }

  return sections.join('\n');
}
