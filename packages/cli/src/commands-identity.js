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

async function statIfPresent(file) {
  try {
    return await fs.lstat(file);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function documentExists(file, content) {
  const stat = await statIfPresent(file);
  if (!stat) return false;
  if (!stat.isFile() || !(await fs.readFile(file)).equals(Buffer.from(content))) {
    throw new Error(`Cannot sync docs: ${file} already exists with a different type or content.`);
  }
  return true;
}

export async function cmdDocs(parsed, targetDir) {
  if (parsed.subcommand !== 'sync') return;
  const readme = path.join(targetDir, 'README.md');
  const original = await fs.lstat(readme);
  if (!original.isFile()) throw new Error(`Cannot sync docs: ${readme} must be a regular file.`);
  const bytes = await fs.readFile(readme);
  const content = bytes.toString('utf8');
  if (!bytes.equals(Buffer.from(content))) throw new Error('Cannot sync docs: README.md contains invalid UTF-8.');
  const { hubContent, extracted } = extractBloatedSections(content);
  if (!extracted.length) {
    console.log(`${c.green}README.md is already compact. No bloated sections found.${c.reset}`);
    return;
  }

  const docs = path.join(targetDir, 'docs');
  const dir = await statIfPresent(docs);
  if (dir && !dir.isDirectory()) throw new Error(`Cannot sync docs: ${docs} must be a directory and cannot be a symlink.`);
  const pending = [];
  for (const item of extracted) {
    const file = path.join(docs, `${item.slug}.md`);
    if (!await documentExists(file, item.content)) pending.push(item);
    console.log(`  ${c.cyan}→${c.reset} docs/${item.slug}.md (${item.wordCount} words)`);
  }
  if (!parsed.flags.write || parsed.flags.preview) {
    console.log(`${c.yellow}Run with --write to create documents and update README.md.${c.reset}`);
    return;
  }

  if (!dir) await fs.mkdir(docs);
  const stage = await fs.mkdtemp(path.join(targetDir, '.repokeel-docs-'));
  try {
    // Publish only complete files. A failed run may leave completed documents for the next run to reuse.
    for (const item of pending) {
      const file = path.join(docs, `${item.slug}.md`);
      const ready = path.join(stage, 'document');
      await fs.writeFile(ready, item.content);
      await fs.link(ready, file);
      await fs.unlink(ready);
    }
    const next = path.join(stage, 'README.md');
    await fs.writeFile(next, hubContent, { mode: original.mode & 0o777 });
    await fs.chmod(next, original.mode & 0o777);
    if (!(await fs.lstat(docs)).isDirectory()) throw new Error('Cannot sync docs: docs directory changed during sync.');
    for (const item of extracted) {
      const file = path.join(docs, `${item.slug}.md`);
      if (!await documentExists(file, item.content)) throw new Error(`Cannot sync docs: ${file} is missing.`);
    }
    if (!(await fs.lstat(readme)).isFile() || !(await fs.readFile(readme)).equals(bytes)) {
      throw new Error('Cannot sync docs: README.md changed during sync.');
    }
    await fs.rename(next, readme);
    console.log(`${c.green}README.md updated to hub links.${c.reset}`);
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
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
