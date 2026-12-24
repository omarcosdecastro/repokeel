/**
 * @fileoverview CLI Command: repokeel codemap
 * Manages evidence-checked repository maps, Words vs Names vocabulary drift, and staleness locks.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  CODEMAP_DIR,
  codemapFolder,
  codemapRepositoryName,
  readCodemapFile,
  readCodemapRevision,
  publishCodemap,
  validateCodemap,
  deriveMismatches,
  renderCodemapHtml,
  buildCodemapLock,
  checkCodemapStale,
  inferCodemap
} from '@repokeel/core';
import { detectProject } from '@repokeel/core';
import { c } from './colors.js';

export async function cmdCodemap(parsed, targetDir) {
  const sub = parsed.subcommand || parsed.positionals[0] || 'status';
  if (sub === 'status' && (parsed.flags?.json || parsed.options?.json)) {
    let exists = false;
    try {
      const dir = codemapFolder(targetDir);
      exists = Boolean(fs.lstatSync(path.join(dir, 'codemap.json'), { throwIfNoEntry: false }));
      const report = exists ? codemapReport(readStatus(dir, targetDir)) : {};
      console.log(JSON.stringify({ repo: '.', exists, valid: false, stale: true, ...report }, null, 2));
    } catch {
      console.log(JSON.stringify({ repo: '.', exists, valid: false, stale: true }, null, 2));
      return 1;
    }
    return;
  }
  const codemapDirPath = codemapFolder(targetDir);
  const jsonPath = path.join(codemapDirPath, 'codemap.json');
  const htmlPath = path.join(codemapDirPath, 'codemap.html');
  const lockPath = path.join(codemapDirPath, 'codemap.lock');

  switch (sub) {
    case 'status': {
      if (!fs.existsSync(jsonPath)) {
        console.log(`\n${c.yellow}No codemap found in ${CODEMAP_DIR}/.${c.reset}`);
        console.log(`Run ${c.cyan}repokeel codemap infer --write${c.reset} to scaffold a grounded starter map.\n`);
        return;
      }

      let status;
      try {
        status = readStatus(codemapDirPath, targetDir);
      } catch (err) {
        console.error(`Error reading codemap.json: ${err.message}`);
        return 1;
      }
      const { data, val, stale, lockData } = status;

      console.log(`\n${c.cyan}${c.bold}RepoKeel Codemap & Vocabulary Drift Status${c.reset}`);
      console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}`);
      console.log(`Directory    : ${CODEMAP_DIR}/`);
      console.log(`Validity     : ${val.ok ? c.green + '✓ VALID (Zero unverified claims)' : c.red + `✗ INVALID (${val.errors.length} errors)`}${c.reset}`);
      console.log(`Freshness    : ${!stale.stale ? c.green + '✓ FRESH (Lock matches repository code)' : c.yellow + `! STALE (${stale.reason || 'code changed'})`}${c.reset}`);
      console.log(`Architecture : ${(data?.nodes || []).length} modules · ${(data?.edges || []).length} edges · ${(data?.flows || []).length} flows`);
      console.log(`Vocabulary   : ${Object.values(val.red || {}).flat().length} red word(s) · ${(val.ranked_mismatches || []).length} ranked mismatch(es)`);
      if (lockData) {
        console.log(`Lock Commit  : ${lockData.commit ? lockData.commit.slice(0, 12) : 'none'} ${lockData.dirty == null ? '(worktree status unknown)' : lockData.dirty ? c.yellow + '(with uncommitted changes)' : c.green + '(clean)'}${c.reset}`);
        console.log(`Generated At : ${lockData.generated_at}`);
      }
      console.log(`${c.gray}════════════════════════════════════════════════════════════${c.reset}\n`);
      return;
    }

    case 'validate': {
      if (!fs.existsSync(jsonPath)) {
        console.error(`Error: ${jsonPath} does not exist. Run 'repokeel codemap infer' first.`);
        process.exit(1);
      }

      let source;
      let data;
      try {
        source = readCodemapFile(codemapDirPath, 'codemap.json');
        data = JSON.parse(source);
      } catch (err) {
        console.error(`Error reading codemap.json: ${err.message}`);
        process.exit(1);
      }

      console.log(`\nValidating ${CODEMAP_DIR}/codemap.json against repository ground truth...`);
      const val = validateCodemap(data, targetDir);

      if (val.unknown.length > 0) {
        console.log(`\n${c.gray}Unknown items (no source evidence):${c.reset}`);
        for (const u of val.unknown) console.log(`  ? ${u}`);
      }

      if (val.warnings.length > 0) {
        console.log(`\n${c.yellow}Warnings:${c.reset}`);
        for (const w of val.warnings) console.log(`  ! ${w}`);
      }

      if (!val.ok) {
        console.error(`\n${c.red}${c.bold}Validation failed with ${val.errors.length} error(s):${c.reset}`);
        for (const err of val.errors) console.error(`  ✗ ${err}`);
        console.error('');
        process.exit(1);
      }

      console.log(`${c.green}✓ All paths, symbols, aliases, edges, flows, and mismatches verified against source!${c.reset}\n`);
      return;
    }

    case 'stale': {
      const stale = checkCodemapStale(targetDir);
      if (stale.stale) {
        console.error(`\n${c.yellow}! Codemap is stale:${c.reset} ${stale.reason}`);
        if (stale.changedNodes.length > 0) {
          console.error(`Changed modules: ${stale.changedNodes.join(', ')}`);
        }
        console.error(`Run ${c.cyan}repokeel codemap build${c.reset} to rebuild and update the lock.\n`);
        process.exit(1);
      }
      console.log(`\n${c.green}✓ Codemap is fresh and matches current repository state.${c.reset}\n`);
      return;
    }

    case 'build': {
      if (!fs.existsSync(jsonPath)) {
        console.error(`Error: ${jsonPath} does not exist. Run 'repokeel codemap infer --write' first.`);
        process.exit(1);
      }

      let source;
      let data;
      try {
        source = readCodemapFile(codemapDirPath, 'codemap.json');
        data = JSON.parse(source);
      } catch (err) {
        console.error(`Error reading codemap.json: ${err.message}`);
        process.exit(1);
      }

      console.log(`\n${c.cyan}Building codemap in ${CODEMAP_DIR}/...${c.reset}`);
      const val = validateCodemap(data, targetDir);

      if (!val.ok) {
        console.error(`\n${c.red}${c.bold}Cannot build: validation failed with ${val.errors.length} error(s):${c.reset}`);
        for (const err of val.errors) console.error(`  ✗ ${err}`);
        console.error(`\nFix the errors in ${jsonPath} before building.\n`);
        process.exit(1);
      }

      const revision = readCodemapRevision(targetDir);
      data.generated_at = revision.generated_at;
      data.generated_from_commit = revision.commit;

      const derived = deriveMismatches(data);
      const jsonText = JSON.stringify(data, null, 2) + '\n';
      const repoName = codemapRepositoryName(targetDir);

      // Render HTML
      const { page: htmlText } = renderCodemapHtml(data, derived, revision, repoName);

      // Build lock
      const lockData = buildCodemapLock(targetDir, data, jsonText, htmlText, revision);
      const lockText = JSON.stringify(lockData, null, 2) + '\n';

      publishCodemap(targetDir, { json: jsonText, html: htmlText, lock: lockText }, source);

      console.log(`  ${c.green}✓ Written:${c.reset} ${jsonPath}`);
      console.log(`  ${c.green}✓ Written:${c.reset} ${htmlPath}`);
      console.log(`  ${c.green}✓ Written:${c.reset} ${lockPath}`);
      console.log(`\n${c.green}${c.bold}✓ Codemap built successfully!${c.reset} Open ${c.cyan}${htmlPath}${c.reset} in a browser.\n`);
      return;
    }

    case 'infer': {
      console.log(`\n${c.cyan}Inferring starter codemap from repository evidence...${c.reset}`);
      const evidence = await detectProject(targetDir);
      const inferred = inferCodemap(evidence, targetDir);

      const jsonOutput = JSON.stringify(inferred, null, 2) + '\n';

      if (parsed.flags?.write) {
        if (!inferred.nodes.length) throw new Error('Insufficient source evidence to write a starter codemap.');
        const val = validateCodemap(inferred, targetDir);
        if (!val.ok) throw new Error(`Cannot write starter codemap: ${val.errors.join('; ')}`);
        publishCodemap(targetDir, { json: jsonOutput });
        console.log(`\n${c.green}✓ Scaffolding written to ${jsonPath}${c.reset}`);
        console.log(`Run ${c.cyan}repokeel codemap build${c.reset} to validate, render HTML, and write the lock.\n`);
      } else {
        console.log(`\n${c.gray}Generated starter codemap (${inferred.nodes.length} nodes, ${inferred.flows.length} flows):${c.reset}\n`);
        console.log(jsonOutput);
        console.log(`Pass ${c.cyan}--write${c.reset} to save to ${jsonPath}.\n`);
      }
      return;
    }

    default: {
      console.error(`Unknown codemap subcommand '${sub}'. Use: status, build, validate, stale, infer.`);
      process.exit(1);
    }
  }
}

function readStatus(dir, targetDir) {
  const source = readCodemapFile(dir, 'codemap.json');
  const data = JSON.parse(source);
  const val = validateCodemap(data, targetDir);
  const stale = checkCodemapStale(targetDir, source);
  let lockData = null;
  try {
    lockData = JSON.parse(readCodemapFile(dir, 'codemap.lock'));
  } catch {
    // A missing or unreadable lock affects freshness only.
  }
  return { data, val, stale, lockData };
}

function codemapReport({ data, val, stale, lockData }) {
  const { nodes, edges, flows } = data ?? {};
  const shaped = [nodes, edges, flows].every(Array.isArray);
  const count = items => Array.isArray(items) ? items.length : 0;
  const ids = new Set(Array.isArray(nodes) ? nodes.map(node => node?.id) : []);
  const { commit, dirty, generated_at } = lockData ?? {};
  // Lock-only IDs and raw freshness errors can contain arbitrary file contents or paths.
  return {
    valid: shaped && val.ok,
    stale: !shaped || stale.stale,
    reason: !shaped ? 'invalid codemap' : stale.stale
      ? (stale.changedNodes.length ? 'nodes changed' : 'codemap artifacts out of date') : undefined,
    changedNodes: stale.changedNodes.filter(id => ids.has(id) && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(id)),
    nodesCount: count(nodes),
    edgesCount: count(edges),
    flowsCount: count(flows),
    redWordsCount: Object.values(val.red || {}).flat().length,
    mismatchesCount: count(val.ranked_mismatches),
    lockCommit: typeof commit === 'string' && /^(?:none|[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ? commit : null,
    lockDirty: typeof dirty === 'boolean' ? dirty : null,
    lockGeneratedAt: typeof generated_at === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(generated_at)
      ? generated_at : null
  };
}
