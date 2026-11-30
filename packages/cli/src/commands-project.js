/**
 * @fileoverview RepoKeel CLI — Project commands: init, audit, score, preflight, plan, apply.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { detectProject, auditRepository, scoreRepository, planRepository, applyPlan, runPreflight, compareArchitecture, verifyArchitectureComposition, generateRepoMap } from '@repokeel/core';
import { REPOKEEL_GENERATOR, README_CREDIT_MODES } from '@repokeel/content';
import { renderInteractiveArchitectureHtml } from '@repokeel/identity';
import { c } from './colors.js';

function validCreditOption(parsed) {
  const count = parsed.rawArgs?.filter(arg => arg === '--credit' || arg.startsWith('--credit=')).length ?? 0;
  if (count > 1) {
    console.error('Specify --credit only once.');
    return false;
  }
  const credit = parsed.options.credit;
  if (parsed.flags.credit || (credit !== undefined && !README_CREDIT_MODES.includes(credit))) {
    console.error(`--credit requires one of: ${README_CREDIT_MODES.join(', ')}.`);
    return false;
  }
  return true;
}

export async function cmdInit(parsed, targetDir) {
  if (!validCreditOption(parsed)) return 2;
  const preset = parsed.options.preset || 'library';
  const stage = parsed.options.stage;
  console.log(`${c.cyan}${c.bold}RepoKeel Init${c.reset} — Bootstrapping repository`);
  console.log(`${c.dim}Target directory:${c.reset} ${targetDir}`);
  console.log(`${c.dim}Preset:${c.reset} ${preset}`);

  const evidence = await detectProject(targetDir);
  const plan = planRepository(evidence, {
    preset, stage, license: parsed.options.license, agents: parsed.options.agents, credit: parsed.options.credit
  });
  
  console.log(`\nPlanned ${c.bold}${plan.files.length}${c.reset} files for stage '${plan.stage}':`);
  for (const file of plan.files) {
    console.log(`  ${c.green}+${c.reset} ${file.relativePath} ${c.gray}(${file.reason})${c.reset}`);
  }

  console.log(`\n${c.yellow}Run \`repokeel apply --preview\` to stage files in .repokeel/preview or \`repokeel apply --write\` to apply directly.${c.reset}`);
}

export async function cmdAudit(parsed, targetDir) {
  const evidence = await detectProject(targetDir);
  const stage = parsed.options.stage || 'public';
  const findings = auditRepository(evidence, stage, parsed.options.preset || 'library');
  const scorecard = scoreRepository(findings, stage);

  const strictFailure = parsed.flags.strict && findings.some(f => f.severity === 'warning' || f.severity === 'error');
  const exitCode = strictFailure ? 1 : undefined;
  if (parsed.flags.json) {
    console.log(JSON.stringify({ ...scorecard, generator: REPOKEEL_GENERATOR }, null, 2));
    return exitCode;
  }

  console.log(`\n${c.cyan}${c.bold}RepoKeel Repository Scorecard${c.reset} ${c.dim}[${evidence.name}]${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`Composite Health Score: ${scorecard.totalScore >= 80 ? c.green : scorecard.totalScore >= 50 ? c.yellow : c.red}${c.bold}${scorecard.totalScore}/100${c.reset} (Stage: ${stage.toUpperCase()})\n`);

  for (const [id, layer] of Object.entries(scorecard.layers)) {
    const color = layer.score >= 80 ? c.green : layer.score >= 50 ? c.yellow : c.red;
    const bar = '█'.repeat(Math.round(layer.score / 10)) + '░'.repeat(10 - Math.round(layer.score / 10));
    console.log(`  ${layer.name.padEnd(20)} [${bar}] ${color}${layer.score.toString().padStart(3)}/100${c.reset}`);
  }

  console.log(`\n${c.bold}Audit Findings (${findings.length}):${c.reset}`);
  if (findings.length === 0) {
    console.log(`  ${c.green}✓ All 6 layers pass without any findings.${c.reset}`);
  } else {
    for (const f of findings) {
      const sevColor = f.severity === 'error' ? c.red : f.severity === 'warning' ? c.yellow : c.dim;
      const icon = f.severity === 'error' ? '✖' : f.severity === 'warning' ? '▲' : 'ℹ';
      console.log(`\n  ${sevColor}${icon} [${f.severity.toUpperCase()}] ${f.title}${c.reset} (${f.layer})`);
      console.log(`    ${f.message}`);
      if (f.fixHint) {
        console.log(`    ${c.cyan}Fix:${c.reset} ${f.fixHint}`);
      }
    }
  }
  console.log('');
  return exitCode;
}

export async function cmdScore(parsed, targetDir) {
  const evidence = await detectProject(targetDir);
  const stage = parsed.options.stage || 'public';
  const findings = auditRepository(evidence, stage);
  const scorecard = scoreRepository(findings, stage);

  console.log(`Score: ${scorecard.totalScore}/100`);
  for (const [id, layer] of Object.entries(scorecard.layers)) {
    console.log(`- ${layer.name}: ${layer.score}/100`);
  }
}

export async function cmdPreflight(parsed, targetDir) {
  const stage = parsed.options.stage || 'public';
  const preset = parsed.options.preset || 'library';
  const report = await runPreflight(targetDir, { stage, preset });

  if (parsed.flags.json) {
    console.log(JSON.stringify(report, null, 2));
    if (report.verdict === 'BLOCKED') process.exit(1);
    return;
  }

  console.log(`\n${c.cyan}${c.bold}RepoKeel Local Preflight Checks${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  
  const verdictColor = report.verdict === 'APPROVED_FOR_PUBLISH' ? c.green : report.verdict === 'BLOCKED' ? c.red : c.yellow;
  const verdictIcon = report.verdict === 'APPROVED_FOR_PUBLISH' ? '✓' : report.verdict === 'BLOCKED' ? '✖' : '▲';
  console.log(`Local Check Verdict: ${verdictColor}${c.bold}${verdictIcon} ${report.verdict.replace(/_/g, ' ')}${c.reset} (Target: ${stage.toUpperCase()})\n`);
  console.log(`${report.summary}\n`);

  console.log(`${c.bold}Local checks (each must pass):${c.reset}`);
  for (const gate of report.hardGates) {
    const icon = gate.passed ? `${c.green}✓ PASS${c.reset}` : `${c.red}✖ FAIL${c.reset}`;
    console.log(`  [${icon}] ${c.bold}${gate.name}${c.reset}`);
    console.log(`         ${c.dim}${gate.details}${c.reset}`);
    if (gate.violations && gate.violations.length > 0) {
      for (const v of gate.violations.slice(0, 3)) {
        console.log(`         ${c.red}→ ${v}${c.reset}`);
      }
    }
  }

  console.log(`\n${c.bold}README presentation signals (advisory):${c.reset} ${report.conversionIndex.score >= 80 ? c.green : c.yellow}${c.bold}${report.conversionIndex.score}/100${c.reset}`);
  console.log('  This heuristic score does not predict stars or adoption and does not control the verdict.');
  const presentationLabels = {
    aboveTheFold: 'Opening clarity', quickStart: 'Quick Start example',
    credibility: 'Architecture and limits', starEngagement: 'Useful next step', scannability: 'Section structure'
  };
  for (const [key, item] of Object.entries(report.conversionIndex.criteria)) {
    const itemIcon = item.passed ? `${c.green}✓${c.reset}` : `${c.yellow}▲${c.reset}`;
    console.log(`  ${itemIcon} ${presentationLabels[key].padEnd(23)}: ${item.score}/${item.maxScore} ${c.gray}(${item.hint || ''})${c.reset}`);
  }

  if (report.blockers.length > 0) {
    console.log(`\n${c.red}${c.bold}Local Check Blockers (${report.blockers.length}):${c.reset}`);
    for (const b of report.blockers) {
      console.log(`  ${c.red}✖${c.reset} ${b}`);
    }
    console.log(`\n${c.yellow}Inspect each blocker and its evidence. Use \`repokeel plan\` and \`repokeel apply --preview\` for supported changes.${c.reset}\n`);
    process.exit(1);
  } else {
    console.log(`\n${c.green}✓ Local checks passed. A person must still verify tests, CI, license terms, and release requirements.${c.reset}\n`);
  }
}

export async function cmdPlan(parsed, targetDir) {
  if (!validCreditOption(parsed)) return 2;
  const evidence = await detectProject(targetDir);
  const preset = parsed.options.preset || (evidence.isMonorepo ? 'monorepo' : 'library');
  const stage = parsed.options.stage;
  const plan = planRepository(evidence, {
    preset, stage, license: parsed.options.license, agents: parsed.options.agents, credit: parsed.options.credit
  });

  console.log(`\n${c.cyan}${c.bold}RepoKeel Execution Plan${c.reset} — Preset: ${plan.preset} | Stage: ${plan.stage}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  for (const f of plan.files) {
    const actionSymbol = f.action === 'create' ? `${c.green}+ CREATE${c.reset}` : f.action === 'noop' ? `${c.gray}= KEEP  ${c.reset}` : `${c.yellow}~ UPDATE${c.reset}`;
    console.log(`  ${actionSymbol} ${c.bold}${f.relativePath}${c.reset}`);
    console.log(`    ${c.dim}${f.reason}${c.reset}`);
  }
  for (const w of plan.warnings || []) console.log(`  ${c.yellow}! ${w}${c.reset}`);
  console.log(`\n${c.yellow}No files were modified. To apply, run \`repokeel apply --preview\` or \`repokeel apply --write\` (write keeps existing governance files and backs up anything it replaces to .repokeel/backup/).${c.reset}\n`);
}

export async function cmdApply(parsed, targetDir) {
  if (!validCreditOption(parsed)) return 2;
  const isPreview = parsed.flags.preview;
  const isWrite = parsed.flags.write;

  if (!isPreview && !isWrite) {
    console.error(`${c.red}Safety check failure:${c.reset} You must specify either ${c.bold}--preview${c.reset} (to stage in .repokeel/preview) or ${c.bold}--write${c.reset} (to apply directly).`);
    process.exit(1);
  }

  const evidence = await detectProject(targetDir);
  const preset = parsed.options.preset || (evidence.isMonorepo ? 'monorepo' : 'library');
  const stage = parsed.options.stage;
  const plan = planRepository(evidence, {
    preset, stage, license: parsed.options.license, agents: parsed.options.agents, credit: parsed.options.credit
  });
  const result = await applyPlan(plan, { rootDir: targetDir, preview: isPreview, write: isWrite });

  console.log(`\n${c.green}${c.bold}Applied RepoKeel Plan [${result.mode.toUpperCase()}]${c.reset}`);
  console.log(`Written ${result.filesWritten.length} files:`);
  for (const f of result.filesWritten) {
    console.log(`  ${c.cyan}✓${c.reset} ${f}`);
  }
  if (result.archivedPreview) console.log(`Previous preview kept at ${result.archivedPreview}`);
  if (result.skipped?.length) console.log(`${c.gray}Kept ${result.skipped.length} existing file(s): ${result.skipped.join(', ')}${c.reset}`);
  if (result.backups?.length) console.log(`${c.gray}Saved ${result.backups.length} original(s) under .repokeel/backup/ before replacing them${c.reset}`);
  for (const w of plan.warnings || []) console.log(`${c.yellow}! ${w}${c.reset}`);
  console.log('');
}

export async function cmdCompare(parsed, targetDir) {
  if (parsed.subcommand !== 'arch') {
    console.error(`${c.red}Unknown comparison type:${c.reset} \`${parsed.subcommand || ''}\`. Usage: \`repokeel compare arch <base.json> <head.json>\``);
    process.exit(1);
  }

  const [baseRel, headRel] = parsed.positionals;
  if (!baseRel || !headRel) {
    console.error(`${c.red}Missing file arguments:${c.reset} Usage: \`repokeel compare arch <base.json> <head.json>\``);
    process.exit(1);
  }

  const basePath = path.resolve(targetDir, baseRel);
  const headPath = path.resolve(targetDir, headRel);

  let baseContent, headContent;
  try {
    baseContent = await fs.readFile(basePath, 'utf8');
  } catch (err) {
    console.error(`${c.red}Error reading base file:${c.reset} ${basePath} (${err.message})`);
    process.exit(1);
  }

  try {
    headContent = await fs.readFile(headPath, 'utf8');
  } catch (err) {
    console.error(`${c.red}Error reading head file:${c.reset} ${headPath} (${err.message})`);
    process.exit(1);
  }

  const diff = compareArchitecture(baseContent, headContent);

  if (parsed.flags.json) {
    console.log(JSON.stringify(diff, null, 2));
    return;
  }

  console.log(`\n${c.cyan}${c.bold}RepoKeel Architecture Drift Comparison${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`Base: ${c.dim}${path.relative(targetDir, basePath)}${c.reset}`);
  console.log(`Head: ${c.dim}${path.relative(targetDir, headPath)}${c.reset}`);

  console.log(`\n${c.bold}Summary:${c.reset} ${diff.summary.totalChanges === 0 ? `${c.green}Zero architectural drift${c.reset}` : `${c.yellow}${diff.summary.totalChanges} changes detected${c.reset}`}`);

  const activeCategories = [];
  if (diff.classification.topology) activeCategories.push(`${c.red}Topology${c.reset}`);
  if (diff.classification.semantic) activeCategories.push(`${c.yellow}Semantic${c.reset}`);
  if (diff.classification.scope) activeCategories.push(`${c.cyan}Scope${c.reset}`);
  if (diff.classification.geometry) activeCategories.push(`${c.dim}Geometry${c.reset}`);

  if (activeCategories.length > 0) {
    console.log(`Impact Categories: ${activeCategories.join(', ')}`);
  }

  // Components breakdown
  if (diff.summary.componentsAdded > 0 || diff.summary.componentsRemoved > 0 || diff.summary.componentsChanged > 0 || diff.summary.componentsMoved > 0) {
    const totalComps = diff.summary.componentsAdded + diff.summary.componentsRemoved + diff.summary.componentsChanged + diff.summary.componentsMoved;
    console.log(`\n${c.bold}Components (${totalComps}):${c.reset}`);
    for (const comp of diff.components.added) {
      console.log(`  ${c.green}+ [ADDED]${c.reset} ${comp.id} (${comp.type || 'backend'}): "${comp.label}"`);
    }
    for (const comp of diff.components.removed) {
      console.log(`  ${c.red}- [REMOVED]${c.reset} ${comp.id}: "${comp.label}"`);
    }
    for (const comp of diff.components.changed) {
      const keys = Object.keys(comp.changes).map(k => `${k}: ${comp.changes[k].from} → ${comp.changes[k].to}`).join('; ');
      console.log(`  ${c.yellow}Δ [CHANGED]${c.reset} ${comp.id} (${keys})`);
    }
    for (const comp of diff.components.moved) {
      console.log(`  ${c.dim}↔ [MOVED]${c.reset} ${comp.id}: pos [${comp.fromPos || '?'}] → [${comp.toPos || '?'}]`);
    }
  }

  // Connections breakdown
  if (diff.summary.connectionsAdded > 0 || diff.summary.connectionsRemoved > 0 || diff.summary.connectionsChanged > 0 || diff.summary.connectionsRerouted > 0) {
    const totalConns = diff.summary.connectionsAdded + diff.summary.connectionsRemoved + diff.summary.connectionsChanged + diff.summary.connectionsRerouted;
    console.log(`\n${c.bold}Connections (${totalConns}):${c.reset}`);
    for (const conn of diff.connections.added) {
      console.log(`  ${c.green}+ [ADDED]${c.reset} ${conn.id || `${conn.from}->${conn.to}`}: ${conn.from} → ${conn.to} ${conn.label ? `("${conn.label}")` : ''}`);
    }
    for (const conn of diff.connections.removed) {
      console.log(`  ${c.red}- [REMOVED]${c.reset} ${conn.id || `${conn.from}->${conn.to}`}: ${conn.from} → ${conn.to}`);
    }
    for (const conn of diff.connections.changed) {
      console.log(`  ${c.yellow}Δ [CHANGED]${c.reset} ${conn.id}`);
    }
    for (const conn of diff.connections.rerouted) {
      console.log(`  ${c.cyan}↻ [REROUTED]${c.reset} ${conn.id}: ${conn.from.base}→${conn.to.base} to ${conn.from.head}→${conn.to.head}`);
    }
  }

  // Boundaries breakdown
  if (diff.summary.boundariesAdded > 0 || diff.summary.boundariesRemoved > 0 || diff.summary.boundariesChanged > 0) {
    const totalBounds = diff.summary.boundariesAdded + diff.summary.boundariesRemoved + diff.summary.boundariesChanged;
    console.log(`\n${c.bold}Boundaries (${totalBounds}):${c.reset}`);
    for (const b of diff.boundaries.added) {
      console.log(`  ${c.green}+ [ADDED]${c.reset} ${b.id} ("${b.label}") wraps [${(b.wraps || []).join(', ')}]`);
    }
    for (const b of diff.boundaries.removed) {
      console.log(`  ${c.red}- [REMOVED]${c.reset} ${b.id}`);
    }
    for (const b of diff.boundaries.changed) {
      const added = b.wrapsDiff.added.length > 0 ? `added [${b.wrapsDiff.added.join(', ')}]` : '';
      const removed = b.wrapsDiff.removed.length > 0 ? `removed [${b.wrapsDiff.removed.join(', ')}]` : '';
      console.log(`  ${c.yellow}Δ [CHANGED]${c.reset} ${b.id} (${[added, removed].filter(Boolean).join(', ')})`);
    }
  }

  // If --verify flag passed, verify head architecture composition
  if (parsed.flags.verify) {
    const headModel = JSON.parse(headContent);
    const verification = verifyArchitectureComposition(headModel);
    console.log(`\n${c.cyan}${c.bold}Composition Verification Gate [Head Model]${c.reset}`);
    console.log(`Quality Score: ${verification.score >= 80 ? c.green : c.yellow}${verification.score}/100${c.reset} (${verification.valid ? 'VALID' : 'INVALID'})`);
    if (verification.findings.length > 0) {
      for (const f of verification.findings) {
        const col = f.severity === 'error' ? c.red : f.severity === 'warning' ? c.yellow : c.dim;
        console.log(`  ${col}[${f.severity.toUpperCase()}] ${f.rule}:${c.reset} ${f.message}`);
      }
    } else {
      console.log(`  ${c.green}✓ All composition invariants (crossings, bend limits, segment clearances) satisfied.${c.reset}`);
    }
  }

  // If --html <file> passed, generate interactive HTML
  if (parsed.options.html) {
    const headModel = JSON.parse(headContent);
    const verification = verifyArchitectureComposition(headModel);
    const html = renderInteractiveArchitectureHtml(headModel, { verification });
    const outHtmlPath = path.resolve(targetDir, parsed.options.html);
    await fs.writeFile(outHtmlPath, html, 'utf8');
    console.log(`\n${c.green}✓ Interactive Architecture Explorer exported to:${c.reset} ${path.relative(targetDir, outHtmlPath)}`);
  }
}

export async function cmdMap(parsed, targetDir) {
  const evidence = await detectProject(targetDir);
  const repoMapContent = generateRepoMap(evidence);

  if (parsed.flags.write || parsed.options.out) {
    const outFile = parsed.options.out ? path.resolve(targetDir, parsed.options.out) : path.join(targetDir, 'REPO_MAP.md');
    await fs.writeFile(outFile, repoMapContent, 'utf8');
    console.log(`\n${c.green}✓ Grounded Repo Map generated:${c.reset} ${path.relative(targetDir, outFile)}\n`);
  } else {
    console.log(`\n${c.cyan}${c.bold}RepoKeel Repo Map${c.reset} ${c.dim}[${evidence.name}]${c.reset}`);
    console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}\n`);
    console.log(repoMapContent);
    console.log(`\n${c.yellow}Run \`repokeel map --write\` to save as REPO_MAP.md in the project root.${c.reset}\n`);
  }
}

