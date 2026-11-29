/**
 * @fileoverview RepoKeel CLI — Identity and docs commands: identity, docs, geo.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { detectProject } from '@repokeel/core';
import { extractBloatedSections, generateLlmsTxt, recommendGitHubTopics } from '@repokeel/content';
import { renderHeroSvg, renderProofStripSvg, renderSectionRuleSvg, renderArchitectureDiagramSvg, renderMachineExplainerSvg, extractTheme, deriveProofSignals, deriveArchitectureNodes } from '@repokeel/identity';
import { c } from './colors.js';
import { cmdIdentitySocial } from './commands-social.js';
import { cmdGeoCheck } from './commands-share.js';

export async function cmdIdentity(parsed, targetDir) {
  if (parsed.subcommand === 'social') return cmdIdentitySocial(parsed, targetDir);
  const outDir = parsed.options.out ? path.resolve(parsed.options.out) : path.join(targetDir, 'assets');
  const evidence = await detectProject(targetDir);
  const theme = extractTheme(evidence);
  const name = evidence.name || path.basename(targetDir);
  const written = [];

  await fs.mkdir(outDir, { recursive: true });

  const hero = renderHeroSvg({ title: name, tagline: evidence.description || '', domainBadge: 'REPOSITORY', theme });
  await fs.writeFile(path.join(outDir, 'hero.svg'), hero, 'utf8');
  written.push('hero.svg');

  // Only facts the repository proves: no "Passing" (a static file cannot know), no default license.
  const signals = deriveProofSignals(evidence, parsed.options.stage);
  if (signals.length) {
    await fs.writeFile(path.join(outDir, 'proof-strip.svg'), renderProofStripSvg(signals, theme), 'utf8');
    written.push(`proof-strip.svg ${c.gray}(${signals.map((s) => s.label).join(', ')})${c.reset}`);
  }

  await fs.writeFile(path.join(outDir, 'section-rule.svg'), renderSectionRuleSvg(theme), 'utf8');
  written.push('section-rule.svg');

  const nodes = deriveArchitectureNodes(evidence, name);
  if (nodes) {
    const archSvg = renderArchitectureDiagramSvg({ title: `${name} layout`, nodes, theme });
    await fs.writeFile(path.join(outDir, 'architecture.svg'), archSvg, 'utf8');
    written.push(`architecture.svg ${c.gray}(boxes from real top-level folders; edit to show the real flow)${c.reset}`);
  }

  if (parsed.flags.extras) {
    const machineSvg = renderMachineExplainerSvg({
      title: `${name.toUpperCase()}`,
      figNumber: 'FIG. 01',
      hint: 'DECORATIVE ISOMETRIC ILLUSTRATION',
      readout: '',
      theme: theme.mode || 'light'
    });
    await fs.writeFile(path.join(outDir, 'machine.svg'), machineSvg, 'utf8');
    written.push(`machine.svg ${c.gray}(decorative; states no facts)${c.reset}`);
  }

  console.log(`${c.green}Generated SVG identity assets in:${c.reset} ${outDir}`);
  for (const w of written) console.log(`  - ${w}`);
  if (!signals.length) console.log(`  ${c.yellow}skipped proof-strip.svg:${c.reset} no license, version, CI or tests found to show`);
  if (!nodes) console.log(`  ${c.yellow}skipped architecture.svg:${c.reset} no source folders found; run \`repokeel codemap build\` for a grounded map`);
  console.log(`  ${c.gray}Social card for link previews: repokeel identity social${c.reset}`);
}

export async function cmdDocs(parsed, targetDir) {
  if (parsed.subcommand === 'sync') {
    const readmePath = path.join(targetDir, 'README.md');
    try {
      const content = await fs.readFile(readmePath, 'utf8');
      const syncResult = extractBloatedSections(content);
      if (syncResult.extracted.length === 0) {
        console.log(`${c.green}README.md is already compact. No bloated sections found.${c.reset}`);
      } else {
        console.log(`Identified ${syncResult.extracted.length} bloated section(s) to sync into docs/:`);
        const docsDir = path.join(targetDir, 'docs');
        await fs.mkdir(docsDir, { recursive: true });
        for (const item of syncResult.extracted) {
          const outPath = path.join(docsDir, `${item.slug}.md`);
          await fs.writeFile(outPath, item.content, 'utf8');
          console.log(`  ${c.cyan}→${c.reset} docs/${item.slug}.md (${item.wordCount} words)`);
        }
        if (parsed.flags.write) {
          await fs.writeFile(readmePath, syncResult.hubContent, 'utf8');
          console.log(`${c.green}README.md updated to hub links.${c.reset}`);
        } else {
          console.log(`${c.yellow}Run with --write to update README.md with hub summaries.${c.reset}`);
        }
      }
    } catch (err) {
      console.error(`Cannot read README.md: ${err.message}`);
    }
  }
}

/**
 * Lists the repository's own docs for llms.txt: README plus docs/*.md, each titled by its H1.
 * Only files that exist are listed; nothing is invented.
 */
async function geoDocFiles(targetDir, evidence) {
  const files = [];
  const titleOf = async (rel) => {
    try {
      const h1 = /^#\s+(.+)$/m.exec(await fs.readFile(path.join(targetDir, rel), 'utf8'));
      return h1 ? h1[1].replace(/[`*_]/g, '').trim() : rel;
    } catch { return null; }
  };
  if (evidence.readmePath && await titleOf(evidence.readmePath)) files.push({ title: 'README', path: evidence.readmePath });
  for (const name of (evidence.docFiles || []).filter((f) => /\.md$/i.test(f)).sort().slice(0, 25)) {
    const rel = `docs/${name}`;
    const title = await titleOf(rel);
    if (title) files.push({ title, path: rel });
  }
  return files;
}

export async function cmdGeo(parsed, targetDir) {
  if (parsed.subcommand === 'check') return cmdGeoCheck(parsed, targetDir);
  const evidence = await detectProject(targetDir);
  const name = evidence.name || path.basename(targetDir);
  const desc = evidence.description || '';
  const topics = recommendGitHubTopics(name, desc);
  let hasFull = false;
  try { await fs.access(path.join(targetDir, 'llms-full.txt')); hasFull = true; } catch { /* absent */ }

  const llmsContent = generateLlmsTxt({
    name,
    description: desc || 'TODO: say what this project does and for whom, in one sentence.',
    keywords: topics,
    coreFiles: await geoDocFiles(targetDir, evidence),
    optionalFiles: hasFull ? [{ title: 'Full context', path: 'llms-full.txt', description: 'Longer version for large context windows' }] : []
  });

  console.log(`\n${c.cyan}${c.bold}RepoKeel Generative Engine Optimization (GEO)${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`Recommended GitHub Topics (${topics.length}): ${c.bold}${topics.join(', ')}${c.reset}\n`);

  let llmsExists = false;
  try { await fs.access(path.join(targetDir, 'llms.txt')); llmsExists = true; } catch { /* absent */ }
  if (parsed.flags.write && llmsExists && !parsed.flags.force) {
    console.log(`${c.yellow}llms.txt already exists; kept as is. Check it with \`repokeel geo check\`, or pass --force to replace it.${c.reset}`);
  }
  if (parsed.flags.write) {
    if (!llmsExists || parsed.flags.force) await fs.writeFile(path.join(targetDir, 'llms.txt'), llmsContent, 'utf8');
    const ghDir = path.join(targetDir, '.github');
    await fs.mkdir(ghDir, { recursive: true });
    await fs.writeFile(path.join(ghDir, 'topics.json'), JSON.stringify(topics, null, 2), 'utf8');
    console.log(`${c.green}✓ Written llms.txt and .github/topics.json${c.reset}\n`);
  } else {
    console.log(`${c.bold}Generated llms.txt preview:${c.reset}`);
    console.log(llmsContent);
    console.log(`\n${c.yellow}Run \`repokeel geo --write\` to write llms.txt and .github/topics.json to disk.${c.reset}\n`);
  }
}
