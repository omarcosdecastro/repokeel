/**
 * @fileoverview RepoKeel Canonical README Hub Assembler
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { renderReadmeCredit } from './generator.js';
import { renderLanguageSwitcher, renderTranslationDisclaimer } from './i18n.js';

/**
 * @typedef {Object} ReadmeData
 * @property {string} name
 * @property {string} [tagline]
 * @property {string} [heroPath]
 * @property {string} [heroAlt] What the hero says, for screen readers (defaults to the name and tagline)
 * @property {string} [proofStripAlt] The facts on the strip, read aloud
 * @property {string} [architectureAlt] One sentence describing the diagram
 * @property {string} [proofStripPath]
 * @property {string[]} [verifiedBadges]
 * @property {Array<string | {text: string, path: string}>} [highlights] Plain text with optional repository links
 * @property {Array<string | {text: string, path: string}>} [howItWorks] Ordered steps with optional repository links
 * @property {string[]} [whyBullets]
 * @property {string[]} [quickStartCommands]
 * @property {string} [quickStartNote]
 * @property {string} [whatItDoes]
 * @property {string} [architectureMap]
 * @property {string} [architectureSvgPath]
 * @property {string} [machineSvgPath]
 * @property {string} [usage]
 * @property {Array<{ option: string, type: string, defaultVal: string, description: string }>} [configOptions]
 * @property {string[]} [limitations]
 * @property {Array<{ title: string, path: string, description?: string }>} [docLinks]
 * @property {string} [contributingText]
 * @property {string} [licenseType]
 * @property {string} [licensePath]
 * @property {boolean} [missingLicenseFile]
 * @property {string} [author]
 * @property {string} [maintainer]
 * @property {'source' | 'visible' | 'off'} [credit] Optional attribution for the README generator
 * @property {boolean | string} [starCta]
 * @property {Array<{ title: string, impact: string }>} [featuresGrid]
 * @property {string} [currentLanguage]
 * @property {string[]} [availableLanguages]
 */

function escAttr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function escapeReadmeText(value) {
  return value.replace(/([\\`*_[\]<>~&])/g, '\\$1');
}

function tourItems(items, limit) {
  const lines = new Set();
  if (!Array.isArray(items)) return [];
  for (const item of items) {
    const text = typeof item === 'string' ? item : item?.text;
    if (typeof text !== 'string' || text.length > 200 || !text.trim() || /[\x00-\x1f\x7f]/.test(text)) continue;
    const label = escapeReadmeText(text.trim());
    if (typeof item === 'string') lines.add(label);
    else if (typeof item.path === 'string' && item.path.length <= 200 &&
      /^(?:[.\w-]+\/)*[.\w-]+\/?$/.test(item.path) && !item.path.split('/').some(part => part === '..' || part === '.')) {
      lines.add(`[${label}](${item.path})`);
    }
    if (lines.size === limit) break;
  }
  return [...lines];
}

/**
 * Assembles a markdown README strictly according to the Section Contract.
 * Empty sections are omitted cleanly without placeholder noise.
 * @param {ReadmeData} data
 * @returns {string}
 */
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

  sections.push(data.tagline ? `# ${data.name}\n\n> ${data.tagline}\n` : `# ${data.name}\n`);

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

  const highlights = tourItems(data.highlights, 3);
  const steps = tourItems(data.howItWorks, 4);
  const navigationIndex = sections.length;
  if (highlights.length) sections.push(`## Highlights\n\n${highlights.map(text => '- ' + text).join('\n')}\n`);

  // 3. Why / Problem (≤ 3 bullets)
  if (data.whyBullets && data.whyBullets.length > 0) {
    const bullets = data.whyBullets.slice(0, 3).map(b => `- ${b}`).join('\n');
    sections.push(`## Why\n\n${bullets}\n`);
  }

  // 4. Quick Start (≤ 5 commands)
  if (data.quickStartCommands && data.quickStartCommands.length > 0) {
    const cmds = data.quickStartCommands.slice(0, 5).join('\n');
    const note = data.quickStartNote ? `${data.quickStartNote}\n\n` : '';
    sections.push(`## Quick Start\n\n${note}\`\`\`bash\n${cmds}\n\`\`\`\n`);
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
  if (steps.length) {
    const walkthrough = steps.map((text, i) => `${i + 1}. ${text}`).join('\n');
    sections.push(`## How it works\n\n${walkthrough}\n${archSection ? '\n' + archSection.trim() + '\n' : ''}`);
  } else if (archSection) {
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
  }

  // 10. Docs Index
  if (data.docLinks && data.docLinks.length > 0) {
    const links = data.docLinks.map(dl => `- [${dl.title}](${dl.path})${dl.description ? ` — ${dl.description}` : ''}`).join('\n');
    sections.push(`## Documentation\n\n${links}\n`);
  }

  // Optional author-requested repository callout
  if (data.starCta) {
    const customPrompt = typeof data.starCta === 'string' 
      ? data.starCta 
      : `You can bookmark **${data.name}** with a GitHub star if you want to find it again.`;
    sections.push(`> [!TIP]\n> **Star the Repository**: ${customPrompt}\n`);
  }

  // 11. Contributing
  if (data.contributingText) sections.push(`## Contributing\n\n${data.contributingText}\n`);

  // A license name and a path are separate facts. Either may be supplied independently.
  let license;
  if (data.licensePath) {
    const label = data.licenseType ? `${data.licenseType} license` : 'license file';
    license = `See the [${label}](${data.licensePath}).`;
  } else if (data.licenseType) {
    license = `License: ${data.licenseType}.`;
  } else if (data.missingLicenseFile) {
    license = 'No license file was detected at the repository root.';
  }
  if (license) sections.push(`## License\n\n${license}\n`);
  if (data.author) sections.push(`## Author\n\n${data.author}\n`);
  if (data.maintainer) sections.push(`## Maintainer\n\n${data.maintainer}\n`);

  if (highlights.length || steps.length) {
    const titles = ['Highlights', 'Quick Start', 'How it works', 'Architecture', 'Usage', 'Documentation', 'Contributing'];
    const links = titles.filter(title => sections.some(section => section.startsWith(`## ${title}\n`)))
      .map(title => `[${title}](#${title.toLowerCase().replaceAll(' ', '-')})`);
    if (links.length >= 3) sections.splice(navigationIndex, 0, links.slice(0, 5).join(' · ') + '\n');
  }

  const credit = renderReadmeCredit(data.credit);
  if (credit) sections.push(`${credit}\n`);

  return sections.join('\n');
}
