/**
 * @fileoverview Read-only check for private session links in a pull request description.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { parseArgs } from 'node:util';
import { readCheckedBytes } from '@repokeel/core';
import { findPrivateSessionLinks, parseRepoSlug, runGh } from '@repokeel/lifecycle';

const MAX_BODY_BYTES = 64 * 1024;
const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function reportPrSessionLinks(findings, isJson) {
  const status = findings.length ? 'blocked' : 'clean';
  if (isJson) {
    console.log(JSON.stringify({ status, findings }, null, 2));
  } else if (findings.length) {
    for (const { id, message } of findings) console.log(`${id}: ${message}`);
    console.log(findings[0].fixHint);
  } else {
    console.log('No private session links found.');
  }
  return findings.length ? 1 : 0;
}

export function handlePrCheck(args, targetDir) {
  let values;
  try {
    ({ values } = parseArgs({
      args,
      options: {
        'body-file': { type: 'string' },
        pr: { type: 'string' },
        repo: { type: 'string' },
        path: { type: 'string' },
        json: { type: 'boolean' },
      },
    }));
  } catch {
    console.error('Usage: repokeel pr check --body-file FILE | --pr N [--repo owner/name] [--path DIR] [--json]');
    return 2;
  }

  const { 'body-file': file, pr, repo, path: directory, json } = values;
  const number = Number(pr);
  if ((file === undefined) === (pr === undefined) || (file !== undefined && !file.trim()) ||
    (pr !== undefined && (!Number.isSafeInteger(number) || number < 1 || String(number) !== pr)) ||
    (repo !== undefined && (!pr || parseRepoSlug(repo) !== repo || repo.endsWith('/.'))) ||
    directory?.trim() === '') {
    console.error('repokeel pr check: give one nonempty --body-file or a positive --pr number with an optional --repo owner/name.');
    return 2;
  }

  let body;
  if (file !== undefined) {
    try {
      body = UTF8.decode(readCheckedBytes(targetDir, file, MAX_BODY_BYTES, false));
    } catch {
      console.error('repokeel pr check: could not read a UTF-8 body file of at most 64 KiB.');
      return 2;
    }
  } else {
    const ghArgs = ['pr', 'view', pr, '--json', 'body'];
    if (repo) ghArgs.push('-R', repo);
    // A single byte can occupy six bytes when JSON escapes it.
    const result = runGh(ghArgs, { cwd: targetDir, maxBuffer: 6 * MAX_BODY_BYTES + 1024 });
    if (result.ok) body = result.data?.body;
  }

  if (typeof body !== 'string' || body.includes('\0') || Buffer.byteLength(body) > MAX_BODY_BYTES) {
    console.error('repokeel pr check: expected an available UTF-8 PR body of at most 64 KiB.');
    return 2;
  }
  return reportPrSessionLinks(findPrivateSessionLinks(body), json);
}
