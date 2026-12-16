/**
 * CLI Command: repokeel deps
 * Audits dependency pinning safety, monorepo version drift, and scaffolds hardened bot configs
 * Adapted from dependabot/dependabot-core and Renovate
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeDependencyHealth,
  getDependabotPreset,
  validateDependabotConfig,
  getRenovateConfig
} from '@repokeel/lifecycle';
import { c } from './colors.js';

export async function cmdDeps(parsed, targetDir) {
  if (parsed.flags?.help || parsed.options?.help || parsed.subcommand === 'help') {
    printDepsHelp();
    return 0;
  }

  const subcommand = parsed.subcommand || parsed.args?.[0] || parsed.positionals?.[0] || 'status';
  const isJson = Boolean(parsed.flags?.json || parsed.options?.json);

  switch (subcommand) {
    case 'check':
      return handleDepsCheck(parsed, targetDir, isJson);

    case 'config':
      return handleDepsConfig(parsed, targetDir, isJson);

    case 'status':
      return handleDepsStatus(parsed, targetDir, isJson);
    default:
      console.error('Use deps check, config or status.');
      return 2;
  }
}

function lockfileLabel(health) {
  if (!health.hasLockfile) return c.gray + 'None detected' + c.reset;
  const types = [...new Set(health.lockfiles.map(file => file.type))].join(', ');
  return 'Present (' + types + ') — manifest agreement not checked';
}

function verdictLabel(verdict) {
  return {
    pass: c.green + '✓ PASS',
    fail: c.red + '✗ ISSUES FOUND',
    inconclusive: c.yellow + '! INCONCLUSIVE'
  }[verdict] + c.reset;
}

function handleDepsCheck(parsed, targetDir, isJson) {
  const health = analyzeDependencyHealth(targetDir);

  if (isJson) {
    console.log(JSON.stringify(health, null, 2));
    return health.ok ? 0 : 1;
  }

  console.log(`\n${c.cyan}${c.bold}RepoKeel Dependency Health & Pin Safety Auditor${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log('Manifest Coverage   : ' + health.coverage);
  console.log('Manifests Scanned   : ' + health.manifestsCount);
  for (const manifest of health.auditedManifests) {
    console.log('  ' + manifest.path + ' [' + manifest.ecosystem + ', ' + manifest.coverage +
      ', declarations checked: ' + manifest.declarationsChecked + ']');
  }
  console.log('Declarations Checked: ' + health.totalDependencies);
  console.log('Lockfile Status     : ' + lockfileLabel(health));
  console.log('Health Verdict      : ' + verdictLabel(health.verdict) + '\n');

  if (health.coverage === 'none') console.log('No supported dependency manifest was detected.\n');
  if (health.coverageIssues.length > 0) {
    console.log('Coverage Gaps (' + health.coverageIssues.length + ')');
    for (const issue of health.coverageIssues.slice(0, 10)) {
      const location = issue.path + (issue.line ? ':' + issue.line : '') + (issue.section ? ' [' + issue.section + ']' : '');
      console.log('  ! ' + location + ' — ' + issue.message);
    }
    if (health.coverageIssues.length > 10) console.log('  See --json for the remaining gaps.');
    console.log('');
  }

  if (health.unpinned.length > 0) {
    console.log(`${c.red}${c.bold}Unpinned Dependencies (${health.unpinned.length}):${c.reset}`);
    for (const u of health.unpinned) {
      console.log(`  • ${c.bold(u.name)}: "${u.version}" in ${u.manifestPath} [${u.type}] -> ${u.reason}`);
    }
    console.log('');
  }

  if (health.volatileZero.length > 0) {
    console.log(`${c.yellow}${c.bold}Volatile Zero Carets (^0.x.x) (${health.volatileZero.length}):${c.reset}`);
    for (const v of health.volatileZero) {
      console.log(`  • ${c.bold(v.name)}: "${v.version}" in ${v.manifestPath} [${v.type}]`);
    }
    console.log('');
  }

  if (health.monorepoDrift.length > 0) {
    console.log(`${c.yellow}${c.bold}Monorepo Version Drift (${health.monorepoDrift.length}):${c.reset}`);
    for (const drift of health.monorepoDrift) {
      const versionsStr = drift.occurrences.map(o => `${o.workspace}: ${o.version}`).join(', ');
      console.log(`  • ${c.bold(drift.name)} -> ${versionsStr}`);
    }
    console.log('');
  }

  if (health.warnings.length > 0) {
    console.log(`${c.yellow}${c.bold}Warnings (${health.warnings.length}):${c.reset}`);
    for (const w of health.warnings) {
      console.log(`  ! ${w}`);
    }
    console.log('');
  }

  if (health.errors.length > 0) {
    console.log(`${c.red}${c.bold}Errors (${health.errors.length}):${c.reset}`);
    for (const e of health.errors) {
      console.log(`  ✗ ${e}`);
    }
    console.log('');
  }

  const isStrict = Boolean(parsed.flags?.strict || parsed.options?.strict);
  if (isStrict && !health.ok) {
    console.error(`${c.red}[STRICT ERROR] Dependency health check failed.${c.reset}`);
    return 1;
  }

  return 0;
}

function handleDepsConfig(parsed, targetDir, isJson) {
  const stage = parsed.options?.stage || 'public';
  const bot = parsed.options?.bot || 'dependabot';
  const shouldWrite = Boolean(parsed.flags?.write || parsed.options?.write);

  const dependabotYaml = getDependabotPreset({ stage });
  const renovateJson = getRenovateConfig();

  if (isJson) {
    console.log(JSON.stringify({
      stage,
      dependabot: dependabotYaml,
      renovate: JSON.parse(renovateJson)
    }, null, 2));
    return 0;
  }

  if (shouldWrite) {
    if (bot === 'dependabot' || bot === 'both') {
      const depDir = path.join(targetDir, '.github');
      if (!fs.existsSync(depDir)) fs.mkdirSync(depDir, { recursive: true });
      const depPath = path.join(depDir, 'dependabot.yml');
      fs.writeFileSync(depPath, dependabotYaml, 'utf-8');
      console.log(`${c.green}✓ Wrote hardened Dependabot configuration to: ${depPath}${c.reset}`);
    }

    if (bot === 'renovate' || bot === 'both') {
      const renPath = path.join(targetDir, 'renovate.json');
      fs.writeFileSync(renPath, renovateJson, 'utf-8');
      console.log(`${c.green}✓ Wrote Renovate configuration to: ${renPath}${c.reset}`);
    }
    return 0;
  }

  console.log(`\n${c.cyan}${c.bold}Generated Dependabot Configuration (.github/dependabot.yml)${c.reset}`);
  console.log(`${c.gray}═`.repeat(60) + `${c.reset}`);
  console.log(dependabotYaml);
  console.log(`${c.gray}Tip: pass --write to persist this file to .github/dependabot.yml${c.reset}\n`);
  return 0;
}

function handleDepsStatus(parsed, targetDir, isJson) {
  const dependabotPath = path.join(targetDir, '.github', 'dependabot.yml');
  const hasDependabot = fs.existsSync(dependabotPath);
  let dependabotValid = null;

  if (hasDependabot) {
    const content = fs.readFileSync(dependabotPath, 'utf-8');
    dependabotValid = validateDependabotConfig(content);
  }

  const renovatePath = path.join(targetDir, 'renovate.json');
  const hasRenovate = fs.existsSync(renovatePath);

  const health = analyzeDependencyHealth(targetDir);

  if (isJson) {
    console.log(JSON.stringify({
      hasDependabot,
      dependabotValidation: dependabotValid,
      hasRenovate,
      health
    }, null, 2));
    return 0;
  }

  console.log(`\n${c.cyan}${c.bold}RepoKeel Dependency & Bot Automation Status${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`Dependabot (.github/dependabot.yml) : ${hasDependabot ? (dependabotValid?.ok ? c.green + '✓ Active (Hardened)' : c.yellow + '! Issues detected') : c.gray + 'None'}${c.reset}`);
  console.log(`Renovate (renovate.json)            : ${hasRenovate ? c.green + '✓ Active' : c.gray + 'None'}${c.reset}`);
  console.log('Manifest Coverage                  : ' + health.coverage);
  console.log('Manifests Scanned                   : ' + health.manifestsCount);
  console.log('Declarations Checked                : ' + health.totalDependencies);
  console.log('Lockfile                            : ' + lockfileLabel(health));
  console.log('Health Verdict                      : ' + verdictLabel(health.verdict));
  console.log('Pin Safety Issues                   : ' + health.unpinned.length + ' unpinned and ' + health.gitDependencies.length + ' direct references flagged');
  console.log('Monorepo Version Drift              : ' + health.monorepoDrift.length + ' conflicting packages');
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}\n`);

  return 0;
}

function printDepsHelp() {
  console.log(`
Usage: repokeel deps <command> [options]

Commands:
  check            Audit dependency pin safety, loose ranges, and monorepo drift
  config           Generate or write hardened bot configurations (.github/dependabot.yml)
  status           Show dependency health, lockfile status, and active bot configs

Options:
  --write          Persist generated configuration files to disk
  --bot <bName>    Bot target: dependabot (default), renovate, or both
  --stage <stage>  Project stage calibration: seed, public (default), community, governed
  --strict         Exit with code 1 if checks fail or coverage is incomplete
  --json           Output machine-readable JSON (check exits 1 unless it passes)
`);
}
