/**
 * @fileoverview Checks before a repository is shared: llms.txt, agent files, supply chain and a
 * combined `share check` that also looks for machine paths and secrets in the files git would push.
 * Read-only.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import { isProjectLicenseName, lintReadme } from '@repokeel/core';
import { langOfFile, lintLlmsTxt, lintTranslations } from '@repokeel/content';
import { lintAgentsMd, lintCopilotInstructions, lintSkillMd } from '@repokeel/governance';
import { scanSupplyChain, runGit } from '@repokeel/lifecycle';
import { report } from './report.js';
import { c } from './colors.js';
import { childPrivateTerms, inventoryError, listError, loadPrivateTerms, privacyFindings, publicFindings } from './share-privacy.js';
import { inventory, localEntryExists, workingText as read } from './share-snapshots.js';
import { inspectSubmodules } from './share-submodules.js';
import { skillResourceCounts, skillResourceFindings, skillResourceStatus } from './skill-resources.js';
import { agentSelection, cmdAgentInventory, fallbackPaths, isSkill } from './agent-inventory.js';
export { loadPrivateTerms } from './share-privacy.js';

const AGENTS_INVENTORY_INCOMPLETE = {
  id: 'AGENTS_INVENTORY_INCOMPLETE', layer: 'governance', severity: 'warning',
  title: 'Agent files could not all be selected', message: 'File discovery failed or reached its limit.',
  fixHint: 'Check Git or directory access and rerun the check.', evidencePath: '.', autoFixable: false
};

function llmsFindings(root, readFile = rel => read(root, rel)) {
  const text = readFile('llms.txt');
  if (text == null) return [];
  return lintLlmsTxt(text, { exists: (rel) => localEntryExists(root, rel) });
}

function agentReport(parsed, title, findings, counts) {
  const status = skillResourceStatus(counts);
  const { skillsSelected, referenceDocumentsRead, linksChecked, unavailable, incomplete, byStatus } = counts;
  const skillResources = { status, skillsSelected, referenceDocumentsRead, linksChecked, unavailable, incomplete, byStatus };
  const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;
  const summary = `Skill resources (${status}): ${plural(skillsSelected, 'skill')}, ${plural(referenceDocumentsRead, 'reference')} read, ` +
    `${plural(linksChecked, 'link')} checked, ${unavailable} unavailable, ${incomplete} incomplete\n` +
    `  Skills by status: ${byStatus.complete} complete, ${byStatus['no-links']} no-links, ` +
    `${byStatus.unavailable} unavailable, ${byStatus.incomplete} incomplete`;
  return report(parsed, title, findings, { skillResources }, summary);
}

function agentFindings(root, { paths, source, observed, incomplete }, counts, readFile = rel => read(root, rel)) {
  const selected = source === 'git' ? paths : null;
  counts.observed ||= observed;
  const agents = paths.has('AGENTS.md') ? readFile('AGENTS.md') : null;
  const copilotPath = '.github/copilot-instructions.md';
  const copilot = paths.has(copilotPath) ? readFile(copilotPath) : null;
  const out = [];
  if (incomplete) {
    counts.incomplete++;
    out.push(AGENTS_INVENTORY_INCOMPLETE);
  }
  if (agents == null) {
    out.push({ id: 'AGENTS_MISSING', layer: 'governance', severity: 'info', title: 'No root AGENTS.md checked',
      message: 'No readable root AGENTS.md was selected for this check.', fixHint: 'Run `repokeel plan` and `repokeel apply --preview` to draft a short one from the repository.', evidencePath: 'AGENTS.md' });
  } else {
    out.push(...lintAgentsMd(agents));
  }
  if (copilot != null) out.push(...lintCopilotInstructions(copilot, agents || ''));
  for (const rel of paths) {
    if (!isSkill(rel)) continue;
    counts.skillsSelected++;
    const dirName = path.basename(path.dirname(path.join(root, rel)));
    const text = readFile(rel);
    if (text == null) {
      counts.incomplete++;
      counts.byStatus.incomplete++;
      out.push({
        id: 'SKILL_UNAVAILABLE', layer: 'governance', severity: 'warning', title: 'Skill could not be checked',
        message: 'The selected SKILL.md is unavailable as readable UTF-8 text.',
        fixHint: 'Restore or include a regular UTF-8 file of at most 1 MiB.',
        evidencePath: rel, autoFixable: false
      });
      continue;
    }
    out.push(...lintSkillMd(text, { file: rel, dirName: dirName === path.basename(root) && rel === 'SKILL.md' ? undefined : dirName }));
    out.push(...skillResourceFindings(root, rel, text, selected, counts));
  }
  return out;
}

/** Files git would push: tracked plus untracked-but-not-ignored. Null when this is not a git work tree. */
function pushableFiles(root) {
  if (runGit(['rev-parse', '--is-inside-work-tree'], root) !== 'true') return null;
  const out = runGit(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root);
  return out == null ? null : out.split('\0').filter(Boolean);
}

export function cmdGeoCheck(parsed, targetDir) {
  if (read(targetDir, 'llms.txt') == null) {
    console.log(`${c.yellow}No llms.txt here. Draft one with \`repokeel geo\`.${c.reset}`);
    return 0;
  }
  return report(parsed, 'llms.txt Check', llmsFindings(targetDir), { file: 'llms.txt' });
}

export function cmdAgents(parsed, targetDir) {
  if (parsed.subcommand === 'inventory') return cmdAgentInventory(parsed, targetDir);
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel agents check [--strict] [--json]\n       repokeel agents inventory [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const counts = skillResourceCounts();
  const findings = agentFindings(targetDir, agentSelection(targetDir), counts);
  return agentReport(parsed, 'Agent Files Check', findings, counts);
}

export function cmdSupply(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel supply check [--strict] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const r = scanSupplyChain(targetDir, { files: pushableFiles(targetDir) || undefined, readText: rel => read(targetDir, rel) });
  return report(parsed, `Supply Chain Check (${r.scanned} files${r.truncated ? ', truncated' : ''})`, r.findings, { scanned: r.scanned, truncated: r.truncated });
}

export async function cmdShare(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel share check [--strict] [--json]   (read-only check before the first git push)\n       repokeel share push-check --help');
    return parsed.subcommand ? 2 : 0;
  }
  const counts = skillResourceCounts();
  const blocked = error => agentReport(parsed, 'Share Check', [error], { ...counts, incomplete: 1 });
  const gitRoot = runGit(['rev-parse', '--show-toplevel'], targetDir);
  const root = gitRoot || path.resolve(targetDir);
  // An explicit relative list is relative to --path, even when the full Git root is checked.
  const optionBase = gitRoot ? fs.realpathSync(targetDir) : targetDir;
  const terms = loadPrivateTerms(root, parsed, optionBase);
  if (terms.invalid) return blocked(listError());
  let snapshots;
  let names;
  try {
    snapshots = gitRoot ? inventory(root) : null;
    names = snapshots ? [...snapshots].filter(([, item]) => item.working).map(([name]) => name) : fs.readdirSync(root);
  } catch {
    return blocked(inventoryError());
  }
  const redactions = new Set(terms.terms);
  const findings = [];
  if (snapshots) inspectSubmodules(root, snapshots, (checkout, files, child) => {
    const local = childPrivateTerms(child.dir);
    for (const term of local.terms) redactions.add(term);
    if (local.invalid) {
      counts.incomplete++;
      findings.push({ ...listError(), evidencePath: child.prefix });
      return;
    }
    const combined = { terms: [...terms.terms, ...local.terms], used: [...terms.used, ...local.used] };
    const selected = new Set([...files].filter(([, item]) => item.working).map(([name]) => name));
    const readFile = rel => selected.has(rel) ? read(checkout, rel) : null;
    const nested = privacyFindings(checkout, files, combined, redactions, child);
    nested.push(...workingFindings(checkout, selected, readFile, files, counts));
    for (const f of nested) findings.push({ ...f, evidencePath: path.posix.join(child.prefix, f.evidencePath || '.') });
  });
  findings.push(...privacyFindings(root, snapshots, terms, redactions));
  const selected = snapshots && new Set(names);
  const readFile = rel => !selected || selected.has(rel) ? read(root, rel) : null;
  const readmes = {};
  for (const rel of ['README.md', ...names.filter(f => /^README\.[\w-]+\.md$/i.test(f))]) {
    const md = readFile(rel);
    if (md == null) continue;
    if (rel === 'README.md' || langOfFile(rel)) readmes[rel] = md;
    findings.push(...lintReadme(md, { rootDir: root, file: rel }).findings.filter(f => f.severity !== 'info'));
  }
  if (readmes['README.md'] == null) {
    findings.push({ id: 'SHARE_NO_README', layer: 'content', severity: 'error', title: 'No readable README', message: 'Visitors need a readable README.md.', fixHint: 'Run `repokeel init` and `repokeel apply --preview`.', evidencePath: 'README.md' });
  }
  if (!names.some(name => isProjectLicenseName(name) && readFile(name) != null)) {
    findings.push({ id: 'SHARE_NO_LICENSE', layer: 'governance', severity: 'warning', title: 'No license', message: 'Without a license nobody may legally reuse the code.', fixHint: 'Choose one at https://choosealicense.com, then add LICENSE (repokeel apply --write --license MIT for MIT).', evidencePath: 'LICENSE' });
  }
  findings.push(...workingFindings(root, selected, readFile, snapshots, counts), ...lintTranslations(readmes));
  return agentReport(parsed, 'Share Check', publicFindings(findings, [...redactions]), counts);
}

function workingFindings(root, selected, readFile, snapshots, counts) {
  const findings = [];
  const files = selected ? [...selected] : undefined;
  const supply = scanSupplyChain(root, { files, readText: readFile });
  if (supply.truncated) {
    findings.push({ id: 'SHARE_SUPPLY_INCOMPLETE', layer: 'lifecycle', severity: 'warning', title: 'Supply-chain scan reached its limit',
      message: 'The working tree exceeds the supply-chain file limit.', fixHint: 'Review remaining files separately before sharing.', evidencePath: '.' });
  }
  // The privacy scan already warns about gitlinks that could not be inspected.
  if (snapshots) {
    for (const item of snapshots.values()) {
      if (!item.inspected && item.snapshots.some(s => s.mode === '160000')) counts.incomplete++;
    }
  }
  const selection = selected ? { paths: selected, source: 'git', observed: true } : fallbackPaths(root);
  findings.push(...agentFindings(root, selection, counts, readFile), ...llmsFindings(root, readFile), ...supply.findings);
  return findings;
}
