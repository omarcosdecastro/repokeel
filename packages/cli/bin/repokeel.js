#!/usr/bin/env node
/**
 * @fileoverview RepoKeel Executable Binary
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import { runCli } from '../src/index.js';

runCli(process.argv.slice(2)).then(code => {
  // Propagate numeric return codes (e.g. `pr risk --strict`, `deps check --strict`, `pr approve --strict`)
  // so CI gates actually fail instead of silently exiting 0.
  if (typeof code === 'number' && code !== 0) process.exitCode = code;
}).catch(err => {
  console.error(`\x1b[31mError:\x1b[0m ${err.message}`);
  process.exit(1);
});
