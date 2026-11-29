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
import { lintReadme, scanForSecrets } from '@repokeel/core';
import { lintLlmsTxt, lintTranslations } from '@repokeel/content';
import { lintAgentsMd, lintCopilotInstructions, lintSkillMd } from '@repokeel/governance';
import { scanSupplyChain, runGit } from '@repokeel/lifecycle';
import { report } from './report.js';
import { readReadmes } from './commands-i18n.js';

const read = (root, rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; } };
const LOCAL_PATH = /(?:\/Users|\/home)\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\/;

function llmsFindings(root) {
  const text = read(root, 'llms.txt');
  if (text == null) return [];
  return lintLlmsTxt(text, { exists: (rel) => fs.existsSync(path.join(root, rel)) });
}

function agentFindings(root) {
  const agents = read(root, 'AGENTS.md');
  const copilot = read(root, '.github/copilot-instructions.md');
  const out = [];
  if (agents == null) {
    out.push({ id: 'AGENTS_MISSING', layer: 'governance', severity: 'info', title: 'No AGENTS.md',
      message: 'No AGENTS.md at the root. Codex, Copilot, Cursor and other agents read it.', fixHint: 'Run `repokeel plan` and `repokeel apply --preview` to draft a short one from the repository.', evidencePath: 'AGENTS.md' });
  } else {
    out.push(...lintAgentsMd(agents));
  }
  if (copilot != null) out.push(...lintCopilotInstructions(copilot, agents || ''));
  for (const rel of skillFiles(root)) {
    const dirName = path.basename(path.dirname(path.join(root, rel)));
    out.push(...lintSkillMd(read(root, rel) || '', { file: rel, dirName: dirName === path.basename(root) && rel === 'SKILL.md' ? undefined : dirName }));
  }
  return out;
}

/** SKILL.md files git would push, or found by a bounded walk outside git. */
function skillFiles(root) {
  const files = pushableFiles(root);
  if (files) return files.filter((f) => /(^|\/)SKILL\.md$/.test(f));
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 6 || found.length >= 200) return;
    let entries = [];
    try { entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isSymbolicLink() || ['node_modules', '.git', 'dist', 'build'].includes(e.name)) continue;
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) walk(rel, depth + 1);
      else if (e.name === 'SKILL.md') found.push(rel);
    }
  };
  walk('', 0);
  return found;
}

/** Files git would push: tracked plus untracked-but-not-ignored. Null when this is not a git work tree. */
function pushableFiles(root) {
  if (runGit(['rev-parse', '--is-inside-work-tree'], root) !== 'true') return null;
  const out = runGit(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root);
  return out == null ? null : out.split('\0').filter(Boolean);
}

/**
 * Words that must never reach a public repository: internal hostnames, codenames, private tool
 * names. The lists live outside what git pushes: --private-terms <file>, .git/info/repokeel-private-terms
 * (this clone) and $XDG_CONFIG_HOME/repokeel/private-terms.txt (every repository of this user).
 */
function privateTermSources(root, parsed) {
  const sources = [];
  if (parsed.options?.['private-terms']) sources.push(path.resolve(root, parsed.options['private-terms']));
  const gitDir = runGit(['rev-parse', '--git-dir'], root);
  if (gitDir) sources.push(path.resolve(root, gitDir, 'info', 'repokeel-private-terms'));
  const home = process.env.HOME || process.env.USERPROFILE;
  const config = process.env.XDG_CONFIG_HOME || (home ? path.join(home, '.config') : null);
  if (config) sources.push(path.join(config, 'repokeel', 'private-terms.txt'));
  return sources;
}

export function loadPrivateTerms(root, parsed) {
  const terms = new Set();
  const used = [];
  for (const file of privateTermSources(root, parsed)) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    used.push(file);
    for (const line of text.split(/\r?\n/)) {
      const term = line.replace(/\s+#.*$/, '').trim();
      if (term && !term.startsWith('#') && term.length >= 3) terms.add(term);
    }
  }
  return { terms: [...terms], used };
}

function privateTermFindings(root, parsed, files) {
  const { terms, used } = loadPrivateTerms(root, parsed);
  const out = [];
  const pushSet = new Set(files);
  for (const file of used) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    if (pushSet.has(rel)) {
      out.push({ id: 'SHARE_PRIVATE_TERMS_TRACKED', layer: 'lifecycle', severity: 'error', title: 'The private-terms list would be pushed',
        message: `${rel} lists what must stay private, and git would publish it.`, fixHint: 'Move it to .git/info/repokeel-private-terms, or ignore it in .gitignore.', evidencePath: rel });
    }
  }
  if (!terms.length) return out;
  const lowered = terms.map((t) => [t, t.toLowerCase()]);
  const hits = [];
  for (const rel of files) {
    if (hits.length >= 10 || used.some((f) => path.relative(root, f).split(path.sep).join('/') === rel)) continue;
    let st;
    try { st = fs.lstatSync(path.join(root, rel)); } catch { continue; }
    if (!st.isFile() || st.size > 512 * 1024 || /\.(png|jpe?g|gif|ico|pdf|zip|gz|woff2?)$/i.test(rel)) continue;
    const lines = (read(root, rel) || '').toLowerCase().split('\n');
    for (const [term, low] of lowered) {
      const i = lines.findIndex((l) => l.includes(low));
      if (i !== -1) { hits.push({ rel, line: i + 1, term }); break; }
    }
  }
  if (hits.length) {
    out.push({ id: 'SHARE_PRIVATE_TERM', layer: 'lifecycle', severity: 'error', title: 'Private term in pushed files',
      message: `${hits.length}${hits.length >= 10 ? '+' : ''} file(s) name a term from your private list: ${hits.slice(0, 4).map((h) => `${h.rel}:${h.line} (${h.term})`).join(', ')}.`,
      fixHint: 'Replace the local name with a generic one, or move the file out of what git pushes.', evidencePath: hits[0].rel, line: hits[0].line });
  }
  return out;
}

async function hygieneFindings(root, parsed = { options: {} }) {
  const out = [];
  const files = pushableFiles(root);
  if (!files) {
    out.push({ id: 'SHARE_NO_GIT', layer: 'lifecycle', severity: 'info', title: 'Not a git work tree',
      message: 'The list of files that would be pushed is unknown, so the path and file checks were skipped.', fixHint: 'Run `git init` first, then re-run `repokeel share check`.', evidencePath: '.' });
    return out;
  }
  const risky = files.filter((f) => /(^|\/)(\.env(\.[\w-]+)?|id_rsa|id_ed25519|.*\.pem|.*\.p12|.*\.key|credentials\.json|\.npmrc|\.netrc)$/i.test(f) && !/\.env\.example$/i.test(f));
  if (risky.length) {
    out.push({ id: 'SHARE_PRIVATE_FILE', layer: 'lifecycle', severity: 'error', title: 'Private file would be pushed',
      message: `${risky.slice(0, 5).join(', ')} would be published.`, fixHint: 'Add them to .gitignore and remove them from the index (git rm --cached).', evidencePath: risky[0] });
  }
  const withPaths = [];
  for (const rel of files) {
    if (withPaths.length >= 10) break;
    const abs = path.join(root, rel);
    let st;
    try { st = fs.lstatSync(abs); } catch { continue; }
    if (!st.isFile() || st.size > 512 * 1024 || /\.(png|jpe?g|gif|ico|pdf|zip|gz|woff2?)$/i.test(rel)) continue;
    const text = read(root, rel) || '';
    const lines = text.split('\n');
    const i = lines.findIndex((l) => LOCAL_PATH.test(l));
    if (i !== -1) withPaths.push(`${rel}:${i + 1}`);
  }
  if (withPaths.length) {
    out.push({ id: 'SHARE_LOCAL_PATH', layer: 'lifecycle', severity: 'warning', title: 'Machine-specific paths in pushed files',
      message: `${withPaths.length}${withPaths.length >= 10 ? '+' : ''} file(s) name a home folder: ${withPaths.slice(0, 4).join(', ')}. They break on other machines and reveal a user name.`,
      fixHint: 'Use repository-relative paths, or ignore local-only files in .gitignore.', evidencePath: withPaths[0].split(':')[0] });
  }
  const pushSet = new Set(files);
  const secrets = (await scanForSecrets(root)).filter((s) => pushSet.has(s.file.split(path.sep).join('/')));
  if (secrets.length) {
    out.push({ id: 'SHARE_SECRET', layer: 'lifecycle', severity: 'error', title: 'Possible secret in pushed files',
      message: `${secrets.length} match(es), first ${secrets[0].file}:${secrets[0].line} (${secrets[0].type}).`, fixHint: 'Remove it, rotate the credential, and keep it in an untracked file or a secret store.', evidencePath: secrets[0].file });
  }
  out.push(...privateTermFindings(root, parsed, files));
  return out;
}

export function cmdGeoCheck(parsed, targetDir) {
  if (read(targetDir, 'llms.txt') == null) {
    console.log(`${c.yellow}No llms.txt here. Draft one with \`repokeel geo\`.${c.reset}`);
    return 0;
  }
  return report(parsed, 'llms.txt Check', llmsFindings(targetDir), { file: 'llms.txt' });
}

export function cmdAgents(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel agents check [--strict] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  return report(parsed, 'Agent Files Check', agentFindings(targetDir));
}

export function cmdSupply(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel supply check [--strict] [--json]');
    return parsed.subcommand ? 2 : 0;
  }
  const r = scanSupplyChain(targetDir, { files: pushableFiles(targetDir) || undefined });
  return report(parsed, `Supply Chain Check (${r.scanned} files${r.truncated ? ', truncated' : ''})`, r.findings, { scanned: r.scanned, truncated: r.truncated });
}

export async function cmdShare(parsed, targetDir) {
  if (parsed.subcommand !== 'check') {
    console.log('Usage: repokeel share check [--strict] [--json]   (read-only check before the first git push)');
    return parsed.subcommand ? 2 : 0;
  }
  const findings = [];
  for (const rel of ['README.md', ...fs.readdirSync(targetDir).filter((f) => /^README\.[\w-]+\.md$/i.test(f))]) {
    const md = read(targetDir, rel);
    if (md != null) findings.push(...lintReadme(md, { rootDir: targetDir, file: rel }).findings.filter((f) => f.severity !== 'info'));
  }
  if (read(targetDir, 'README.md') == null) {
    findings.push({ id: 'SHARE_NO_README', layer: 'content', severity: 'error', title: 'No README', message: 'Visitors land on an empty page.', fixHint: 'Run `repokeel init` and `repokeel apply --preview`.', evidencePath: 'README.md' });
  }
  if (read(targetDir, 'LICENSE') == null && read(targetDir, 'LICENSE.md') == null) {
    findings.push({ id: 'SHARE_NO_LICENSE', layer: 'governance', severity: 'warning', title: 'No license', message: 'Without a license nobody may legally reuse the code.', fixHint: 'Choose one at https://choosealicense.com, then add LICENSE (repokeel apply --write --license MIT for MIT).', evidencePath: 'LICENSE' });
  }
  findings.push(...agentFindings(targetDir), ...llmsFindings(targetDir), ...scanSupplyChain(targetDir, { files: pushableFiles(targetDir) || undefined }).findings, ...lintTranslations(readReadmes(targetDir)), ...await hygieneFindings(targetDir, parsed));
  return report(parsed, 'Share Check', findings);
}
