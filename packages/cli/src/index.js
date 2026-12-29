/**
 * @fileoverview RepoKeel Command Line Interface
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { handlePrArtifact } from './commands-pr-artifact.js';
import path from 'node:path';
import { c } from './colors.js';
import { cmdInit, cmdAudit, cmdScore, cmdPreflight, cmdPlan, cmdApply, cmdCompare, cmdMap } from './commands-project.js';
import { cmdIdentity, cmdDocs, cmdGeo } from './commands-identity.js';
import { cmdGithub, cmdSkill, cmdI18n, cmdLaunch } from './commands-lifecycle.js';
import { cmdPqc } from './commands-pqc.js';
import { cmdSecurity } from './commands-security.js';
import { cmdIntegrate } from './commands-integrate.js';
import { cmdGate } from './commands-gate.js';
import { cmdCodemap } from './commands-codemap.js';
import { cmdPr } from './commands-pr.js';
import { cmdDeps } from './commands-deps.js';
import { cmdRelease } from './commands-release.js';
import { parseReadmeArgs } from './commands-readme.js';
import { cmdCommit, cmdReadme } from './commands-commit.js';
import { cmdGithubCheck, cmdContrib } from './commands-github.js';
import { cmdBrief } from './commands-brief.js';
import { cmdAgents, cmdSupply, cmdShare } from './commands-share.js';
import { cmdPushCheck } from './commands-push-plan.js';

/**
 * Parses CLI arguments into an options object.
 * @param {string[]} args 
 */
export function parseArgs(args) {
  const result = {
    command: args[0] || 'help',
    subcommand: undefined,
    positionals: [],
    flags: {},
    options: {}
  };

  if (result.command === 'readme' && args[1] === 'check') {
    return { ...result, ...parseReadmeArgs(args.slice(2)) };
  }

  let idx = 1;
  if (args[1] && !args[1].startsWith('-')) {
    result.subcommand = args[1];
    idx = 2;
  }

  while (idx < args.length) {
    const arg = args[idx];
    if (arg.startsWith('--') && arg.indexOf('=') > 2) {
      // --key=value carries values that start with "-" (e.g. --message=-x).
      const eq = arg.indexOf('=');
      result.options[arg.slice(2, eq)] = arg.slice(eq + 1);
      idx += 1;
    } else if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[idx + 1];
      if (next && !next.startsWith('-')) {
        result.options[key] = next;
        idx += 2;
      } else {
        result.flags[key] = true;
        idx += 1;
      }
    } else if (arg.startsWith('-')) {
      const key = arg.slice(1);
      result.flags[key] = true;
      idx += 1;
    } else {
      result.positionals.push(arg);
      idx += 1;
    }
  }

  return result;
}

/**
 * Main CLI dispatcher.
 * @param {string[]} argv 
 */
export async function runCli(argv) {
  if (argv[0] === 'pr' && argv[1] === 'artifact') return handlePrArtifact(argv.slice(2));
  if (argv[0] === 'pqc') return cmdPqc(argv.slice(1));
  if (argv[0] === 'security') return cmdSecurity(argv.slice(1));
  if (argv[0] === 'skill') return cmdSkill(argv.slice(1));
  if (argv[0] === 'share' && argv[1] === 'push-check') return cmdPushCheck(argv.slice(2));
  if (argv[0] === 'integrate') return cmdIntegrate(argv.slice(1));
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    if (argv.includes('--json')) console.error(JSON.stringify({ error: err.message }));
    else console.error(`repokeel ${argv[0]}: ${err.message}`);
    return 2;
  }
  parsed.rawArgs = argv.slice(1);

  // --help must never reach a command that writes (identity once wrote SVGs on --help). Only commands
  // with their own help text receive it; every other one gets the global help.
  const ownHelp = new Set(['pr', 'deps', 'dependencies', 'release']);
  const help = parsed.flags.help || parsed.flags.h || parsed.options.help !== undefined || parsed.subcommand === 'help';
  if (help) {
    if (!ownHelp.has(parsed.command)) parsed.command = 'help';
    else if (parsed.command === 'release') parsed.subcommand = undefined;
    else parsed.flags.help = true;
  }

  // The generic parser retains only the last value. Never let a bad explicit target select the working tree.
  const directory = parsed.options.path;
  const repeated = parsed.rawArgs.filter(arg => arg === '--path' || arg.startsWith('--path=')).length > 1;
  const invalid = directory !== undefined && (!directory.trim() || directory.includes('\0') || Buffer.byteLength(directory) > 4096);
  if (!help && (parsed.flags.path || repeated || invalid)) {
    const error = '--path requires a non-blank value of at most 4096 bytes without NUL characters. Specify it only once.';
    if (parsed.flags.json) console.error(JSON.stringify({ error }));
    else console.error(error);
    return 2;
  }
  const targetDir = path.resolve(directory ?? '.');

  switch (parsed.command) {
    case 'init':
      return cmdInit(parsed, targetDir);

    case 'audit':
      return cmdAudit(parsed, targetDir);

    case 'score':
      return cmdScore(parsed, targetDir);

    case 'preflight':
      return cmdPreflight(parsed, targetDir);

    case 'plan':
      return cmdPlan(parsed, targetDir);

    case 'apply':
      return cmdApply(parsed, targetDir);

    case 'identity':
      return cmdIdentity(parsed, targetDir);

    case 'docs':
      return cmdDocs(parsed, targetDir);

    case 'geo':
      return cmdGeo(parsed, targetDir);

    case 'github':
      if (parsed.subcommand && !['status', 'check'].includes(parsed.subcommand)) {
        console.error('Use github status or check.');
        return 2;
      }
      return parsed.subcommand === 'check' ? cmdGithubCheck(parsed, targetDir) : cmdGithub(parsed, targetDir);

    case 'commit':
      return cmdCommit(parsed, targetDir);

    case 'readme':
      return cmdReadme(parsed, targetDir);

    case 'contrib':
    case 'contribute':
      return cmdContrib(parsed, targetDir);

    case 'brief':
      return cmdBrief(parsed, targetDir);

    case 'agents':
      return cmdAgents(parsed, targetDir);

    case 'supply':
      return cmdSupply(parsed, targetDir);

    case 'share':
      return cmdShare(parsed, targetDir);

    case 'i18n':
      return cmdI18n(parsed, targetDir);

    case 'launch':
      return cmdLaunch(parsed, targetDir);

    case 'compare':
      return cmdCompare(parsed, targetDir);

    case 'map':
      return cmdMap(parsed, targetDir);

    case 'gate':
      return cmdGate(parsed, targetDir);

    case 'codemap':
      return cmdCodemap(parsed, targetDir);

    case 'pr':
      return cmdPr(parsed, targetDir);

    case 'deps':
    case 'dependencies':
      return cmdDeps(parsed, targetDir);

    case 'release':
      return cmdRelease(parsed, targetDir);

    case 'help':
    default: {
      console.log(`
${c.cyan}${c.bold}RepoKeel${c.reset} — Repository Operating System (v0.21.1)
${c.gray}Audit a project, preview changes, or install a recurring repository check.${c.reset}

${c.bold}USAGE:${c.reset}
  repokeel <command> [options]

${c.bold}COMMANDS:${c.reset}
  ${c.cyan}init${c.reset} [--preset <p>] [--stage <s>]   Scaffold repository architecture (English default)
  ${c.cyan}audit${c.reset} [--top N] [--json] [--stage S]  Audit six areas. Use --top 1..10 to show priority findings
         --json --compact                 Emit one JSON line with all findings in audit order. Omit --top
  ${c.cyan}preflight${c.reset} [--json] [--stage <s>]   Run 5 hard gates and an advisory README presentation check
  ${c.cyan}map${c.reset} [--write] [--out <file>]        Generate grounded Repo Map (Start Here, Main Flow, Ignore First)
  ${c.cyan}map${c.reset} --json [--commit ID] [--focus DIR] [--match TERM] [--limit N] Rank paths at HEAD or a full local ID (40 or 64 hex digits). Match filenames ignoring case (read-only, default 7, range 1–100)
  ${c.cyan}compare arch <base> <head>${c.reset}         Compare architecture models for drift, topology & scope
  ${c.cyan}launch${c.reset} [--write]                    Generate multi-channel launch playbook & distribution guide
  ${c.cyan}plan${c.reset} [--preset <p>] [--stage <s>]   Inspect changes; --pqc-target nginx|openssh adds a staging fragment
  ${c.cyan}apply${c.reset} --preview | --write           Apply planned changes (preview stages in .repokeel/preview)
  ${c.cyan}identity${c.reset} [--out <dir>]              Generate deterministic SVG assets (hero, proof-strip)
  ${c.cyan}docs sync${c.reset} [--write]                 Extract bloated sections from README to docs/
  ${c.cyan}geo${c.reset} [--write]                       Generate llms.txt and recommended GitHub Topics
  ${c.cyan}i18n list | add <lang...> | stamp | sync | check${c.reset}  English README.md as source; scaffold, link, stamp and check translations
  ${c.cyan}integrate github${c.reset} [--write]           Preview or install the read-only GitHub Actions audit
  ${c.cyan}github status${c.reset}                       Check GitHub CLI and token authentication
  ${c.cyan}github check${c.reset} [--repo o/r] [--stage s] About box, social preview, security, rules, releases (read-only)
  ${c.cyan}contrib check${c.reset} --repo o/r [--issue N]  Before contributing elsewhere: rules, AI policy, duplicates, fork sync, PR body
  ${c.cyan}commit check${c.reset} [--range A..B] | hook      Commit format, Conventional Commits, DCO, private session links
  ${c.cyan}readme check${c.reset} [--file F]              Plain language, alt text, first screen, code languages, alerts, anchors
  ${c.cyan}agents check${c.reset}                       AGENTS.md short with real commands; Copilot file not repeating it; SKILL.md per the Agent Skills spec
  ${c.cyan}agents inventory [--json]${c.reset}          List instruction and documentation paths, roles and sizes (read-only)
  ${c.cyan}supply check${c.reset}                       Actions pinned to SHAs, no curl | sh, no movable raw URLs, no unpinned npx, no invisible characters
  ${c.cyan}geo check${c.reset}                          llms.txt follows llmstxt.org (H1, summary, link-only H2 sections)
  ${c.cyan}pqc check | migrate | prioritize${c.reset}  Inspect crypto use, preview a migration or rank recorded observations
  ${c.cyan}security review${c.reset} --base SHA --head SHA [--strict]  Compare committed GitHub Actions bindings offline
  ${c.cyan}security coverage${c.reset} --file PLAN [--path DIR] [--json]  Verify local scanner coverage evidence
  ${c.cyan}security triage${c.reset} --file RECORD [--path DIR] [--json]  Classify one local record for human review
  ${c.cyan}security summarize${c.reset} --file REPORT [--baseline FILE | --candidate-digests] [--json]  Summarize local SARIF 2.1.0 records offline
  ${c.cyan}share check${c.reset}                        All of the above plus translations, private files, home paths, secrets and your private terms
  ${c.cyan}share push-check${c.reset} --help           Check a literal Git push plan against local evidence
  ${c.cyan}brief${c.reset} [--write] [--no-gh] | check      Daily brief: at most 3 priorities from git and GitHub state
  ${c.cyan}skill install${c.reset} [--scope project]     Preview personal links or project entries (see skill install --help)
  ${c.cyan}gate status | enable | disable | pass | check${c.reset}  Verification stop gate & comprehension gate
  ${c.cyan}codemap status | build | validate | stale | infer${c.reset} Evidence-checked codemap & vocabulary drift
  ${c.cyan}pr risk | check | artifact | format | approve | calibrate | next${c.reset}  Merge risk, private session links, PR drafting and review
  ${c.cyan}release check${c.reset} [--stage <s>] [--strict] Version vs CHANGELOG, migration notes, tags, changesets
  ${c.cyan}deps check | config | status${c.reset}       Dependency pin safety, monorepo drift & bot configs
  ${c.cyan}score${c.reset}                               Output quick score breakdown (0-100)

${c.bold}PRESETS:${c.reset}
  seed | library | app | monorepo | profile | docs | agent-toolkit (alias: systems)

${c.bold}STAGES:${c.reset}
  seed | public | community | governed

${c.bold}GENERATED README CREDIT:${c.reset}
  init, plan and apply accept --credit source|visible|off

${c.bold}LANGUAGES:${c.reset}
  en (default) | pt-BR | es | zh-CN | ja | de | fr | ko
`);
      break;
    }
  }
}

