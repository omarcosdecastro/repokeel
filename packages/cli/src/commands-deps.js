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
    default:
      return handleDepsStatus(parsed, targetDir, isJson);
  }
}

function handleDepsCheck(parsed, targetDir, isJson) {
  const health = analyzeDependencyHealth(targetDir);

  if (isJson) {
    console.log(JSON.stringify(health, null, 2));
    return health.ok ? 0 : 1;
  }

  console.log(`\n${c.cyan}${c.bold}RepoKeel Dependency Health & Pin Safety Auditor${c.reset}`);
  console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
  console.log(`Manifests Scanned   : ${health.manifestsCount}`);
  console.log(`Total Dependencies  : ${health.totalDependencies}`);
  console.log(`Lockfile Status     : ${health.hasLockfile ? c.green + `✓ Valid (${health.lockfileType})` : c.red + '✗ Missing'}${c.reset}`);
  console.log(`Health Verdict      : ${health.ok ? c.green + '✓ PASS' : c.red + '✗ ISSUES FOUND'}${c.reset}\n`);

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
  console.log(`Manifests / Workspaces              : ${health.manifestsCount}`);
  console.log(`Total Dependencies                  : ${health.totalDependencies}`);
  console.log(`Lockfile                            : ${health.hasLockfile ? c.green + `✓ Present (${health.lockfileType})` : c.red + '✗ Missing'}${c.reset}`);
  console.log(`Pin Safety Issues                   : ${health.unpinned.length === 0 ? c.green + '0 unpinned' : c.red + `${health.unpinned.length} unpinned`}${c.reset}`);
  console.log(`Monorepo Version Drift              : ${health.monorepoDrift.length === 0 ? c.green + '0 drift' : c.yellow + `${health.monorepoDrift.length} conflicting packages`}${c.reset}`);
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
  --strict         Exit with code 1 if dependency safety issues or drift exist
  --json           Output machine-readable JSON
`);
}
