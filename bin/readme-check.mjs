#!/usr/bin/env node
/**
 * @fileoverview Read-only README checks without installing workspace packages.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import path from 'node:path';
import { lintReadme } from '../packages/core/src/readme-quality.js';
import { readReadmeText } from '../packages/core/src/readme-file.js';
import { parseReadmeArgs, runReadmeCheck } from '../packages/cli/src/commands-readme.js';

const HELP = `Usage: node bin/readme-check.mjs [--path DIR] [--file README.md] [--lang en|pt|...] [--strict] [--json]

Check a checkout without installing packages. No files are written.
--path DIR    Repository root (default: current directory).
--file FILE   Regular file inside the checkout, up to 1 MiB (default: README.md).
--lang CODE   Language used for readability metrics (default: en).
--strict      Exit 1 for warnings as well as errors.
--json        Print a JSON result without terminal formatting.
--help, -h    Show this help without reading the target.

Exit codes: 0 clean (or warnings without --strict), 1 findings, 2 invalid input or unreadable README.
Options may occur once. Values must be nonblank and at most 4096 bytes
(64 bytes for --lang); total arguments must not exceed 16384 bytes.`;

try {
  const parsed = parseReadmeArgs(process.argv.slice(2));
  if (parsed.flags.help) console.log(HELP);
  else process.exitCode = runReadmeCheck(parsed, path.resolve(parsed.options.path || '.'), { readReadmeText, lintReadme, standalone: true });
} catch (error) {
  console.error(`readme-check: ${error.message}\nUse --help for usage.`);
  process.exitCode = 2;
}
