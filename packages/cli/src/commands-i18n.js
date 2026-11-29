/**
 * @fileoverview RepoKeel CLI: multilingual READMEs. English README.md is the source; each
 * README.<lang>.md records which English text it translates. RepoKeel scaffolds, links, stamps
 * and checks translations; the translating itself is done by a person or an agent.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  SUPPORTED_LANGUAGES, RECOMMENDED_TRANSLATIONS, fileFor, langOfFile,
  scaffoldTranslation, stampTranslation, syncSwitchers, lintTranslations
} from '@repokeel/content';
import { report } from './report.js';
import { c } from './colors.js';

const USAGE = `Usage:
  repokeel i18n list                         languages RepoKeel knows, recommended ones marked
  repokeel i18n add <lang...> | --recommended  scaffold README.<lang>.md, marked "not translated yet"
  repokeel i18n stamp <lang...> | --all      record that a translation matches the current README.md
  repokeel i18n sync                         rewrite the language switcher in every README
  repokeel i18n check [--strict] [--json]    pending, stale or unlinked translations; non-English README.md`;

/** README.md plus every README.<lang>.md at the root, as file name to content. */
export function readReadmes(root) {
  const out = {};
  let names = [];
  try { names = fs.readdirSync(root); } catch { return out; }
  for (const name of names) {
    if (name === 'README.md' || (name.startsWith('README.') && langOfFile(name))) {
      try { out[name] = fs.readFileSync(path.join(root, name), 'utf8'); } catch { /* unreadable: skip */ }
    }
  }
  return out;
}

function writeAll(root, files) {
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(root, name), text, 'utf8');
  return Object.keys(files);
}

export function cmdI18n(parsed, targetDir) {
  const sub = parsed.subcommand;
  if (sub === 'list') {
    console.log(`\n${c.cyan}${c.bold}RepoKeel languages${c.reset} (English README.md is the source)`);
    for (const [code, info] of Object.entries(SUPPORTED_LANGUAGES)) {
      const mark = info.default ? `${c.green}source${c.reset}` : RECOMMENDED_TRANSLATIONS.includes(code) ? `${c.gray}recommended${c.reset}` : '';
      console.log(`  ${c.bold}${code.padEnd(6)}${c.reset} ${info.native.padEnd(20)} ${info.file.padEnd(18)} ${mark}`);
    }
    console.log('');
    return 0;
  }
  if (sub === 'check') {
    return report(parsed, 'Translations Check', lintTranslations(readReadmes(targetDir)));
  }

  const readmes = readReadmes(targetDir);
  const english = readmes['README.md'];
  if (['add', 'stamp', 'sync'].includes(sub) && english == null) {
    console.error(`${c.red}No README.md here.${c.reset} Write the English README first; translations are made from it.`);
    return 1;
  }

  if (sub === 'add') {
    const langs = parsed.flags.recommended ? RECOMMENDED_TRANSLATIONS : parsed.positionals;
    const bad = langs.filter((l) => l === 'en' || !SUPPORTED_LANGUAGES[l]);
    if (!langs.length || bad.length) {
      console.error(`${c.red}${bad.length ? `Unknown language: ${bad.join(', ')}.` : 'Name at least one language.'}${c.reset} Run \`repokeel i18n list\`.`);
      return 2;
    }
    const created = {};
    for (const lang of langs) {
      const file = fileFor(lang);
      if (readmes[file] != null && !parsed.flags.force) {
        console.log(`${c.gray}kept ${file} (exists; --force replaces it)${c.reset}`);
        continue;
      }
      created[file] = scaffoldTranslation(english, lang);
    }
    const next = { ...readmes, ...created };
    const written = writeAll(targetDir, { ...created, ...syncSwitchers(next) });
    for (const f of Object.keys(created)) console.log(`${c.green}+ ${f}${c.reset} (English text, marked not translated yet)`);
    if (written.length) console.log(`${c.gray}switcher updated in ${written.filter((f) => !created[f]).join(', ') || 'new files only'}${c.reset}`);
    console.log(`\nNext: translate each new file, delete its warning lines, then run ${c.cyan}repokeel i18n stamp ${langs.join(' ')}${c.reset}.`);
    console.log(`${c.gray}Until then \`repokeel share check\` fails, so an English copy is never published as a translation.${c.reset}\n`);
    return 0;
  }

  if (sub === 'stamp') {
    const langs = parsed.flags.all ? Object.keys(readmes).map(langOfFile).filter((l) => l && l !== 'en') : parsed.positionals;
    if (!langs.length) { console.error(`${c.red}Name a language, or pass --all.${c.reset}`); return 2; }
    let failed = 0;
    const stamped = {};
    for (const lang of langs) {
      const file = fileFor(lang);
      if (readmes[file] == null) { console.error(`${c.red}${file} does not exist.${c.reset}`); failed++; continue; }
      const r = stampTranslation(readmes[file], english, lang);
      if (!r.ok) { console.error(`${c.red}Not stamped: ${file}${c.reset} — ${r.reason}.`); failed++; continue; }
      stamped[file] = r.text;
      console.log(`${c.green}stamped ${file}${c.reset} against the current README.md`);
    }
    writeAll(targetDir, stamped);
    return failed ? 1 : 0;
  }

  if (sub === 'sync') {
    const written = writeAll(targetDir, syncSwitchers(readmes));
    console.log(written.length ? `${c.green}switcher updated:${c.reset} ${written.join(', ')}` : `${c.gray}switchers already match${c.reset}`);
    return 0;
  }

  console.log(USAGE);
  return sub ? 2 : 0;
}
