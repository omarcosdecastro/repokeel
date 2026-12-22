/**
 * CLI Command: repokeel brief [check]
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 *
 * repokeel brief: the state of this repository in at most three priorities, from local git and (unless
 * --no-gh) GitHub. --write saves .repokeel/briefs/<date>.md, which ignores itself in git.
 * repokeel brief check: the morning view; compares the latest saved brief with the state now.
 * Exit 0 done, 2 not a git repository.
 */

import { collectGitFacts, collectGithubFacts, buildBriefItems, rankPriorities, renderBrief, compareBrief, briefDate, readLatestBrief, writeBrief, runGit } from '@repokeel/lifecycle';
import { c } from './colors.js';

const wantJson = (p) => Boolean(p.flags?.json || p.options?.json);

function gather(parsed, targetDir, since) {
  const now = Date.now();
  const git = collectGitFacts(targetDir, { since, now });
  const github = parsed.flags['no-gh'] ? { available: false, reason: '--no-gh' } : collectGithubFacts(targetDir, { now });
  return { git, github };
}

export function cmdBrief(parsed, targetDir) {
  if (runGit(['rev-parse', '--is-inside-work-tree'], targetDir) !== 'true') return notRepo();
  const date = briefDate(new Date());
  const prev = readLatestBrief(targetDir, date);
  if (parsed.subcommand === 'check') {
    if (!prev) {
      if (wantJson(parsed)) {
        console.log(JSON.stringify({ prevDate: null, resolved: [], unverified: [], stillOpen: [], newRisks: [] }, null, 2));
        return 0;
      }
      console.log('No saved brief yet. Run repokeel brief --write at the end of the day, then repokeel brief check the next morning.');
      return 0;
    }
    const facts = gather(parsed, targetDir, `${prev.date} 05:00`);
    if (!facts.git.repo) return notRepo();
    const cmp = compareBrief(prev, buildBriefItems(facts));
    if (wantJson(parsed)) {
      console.log(JSON.stringify(cmp, null, 2));
      return 0;
    }
    console.log(`\n${c.cyan}${c.bold}RepoKeel Brief Check${c.reset} ${c.gray}(plan from ${prev.date} vs now)${c.reset}`);
    for (const k of cmp.resolved) console.log(`  ${c.green}DONE${c.reset}  ${k}`);
    for (const k of cmp.unverified) console.log(`  ${c.yellow}UNVERIFIED${c.reset}  ${k}`);
    for (const i of cmp.stillOpen) console.log(`  ${c.yellow}OPEN${c.reset}  ${i.what}\n        ${c.gray}first move: ${i.first}${c.reset}`);
    for (const i of cmp.newRisks) console.log(`  ${c.red}NEW RISK${c.reset} ${i.what}`);
    const total = cmp.resolved.length + cmp.stillOpen.length + cmp.unverified.length;
    console.log(`  ${total ? `${cmp.resolved.length} of ${total} priorities resolved.` : 'The saved brief had no priorities.'}\n`);
    return 0;
  }
  if (parsed.subcommand) {
    console.log('Usage: repokeel brief [--since "<git date>"] [--no-gh] [--write] [--json] [--max N]\n       repokeel brief check');
    return parsed.subcommand === 'help' ? 0 : 2;
  }
  const since = parsed.options.since || (prev && prev.date < date ? `${prev.date} 05:00` : '24 hours ago');
  const facts = gather(parsed, targetDir, since);
  if (!facts.git.repo) return notRepo();
  const built = buildBriefItems(facts);
  const max = Math.min(Math.max(Number(parsed.options.max) || 3, 1), 5);
  if (wantJson(parsed)) {
    console.log(JSON.stringify({ date, since, priorities: rankPriorities(built.items, max), items: built.items, notes: built.notes }, null, 2));
    return 0;
  }
  const md = renderBrief(date, facts, built, { max });
  if (parsed.flags.write) {
    const file = writeBrief(targetDir, date, md);
    console.log(`${c.green}wrote${c.reset} ${file} ${c.gray}(git ignores .repokeel/briefs/)${c.reset}`);
  } else {
    console.log(md);
  }
  return 0;
}

function notRepo() {
  console.error(`${c.red}repokeel brief: not inside a git work tree${c.reset}`);
  return 2;
}
