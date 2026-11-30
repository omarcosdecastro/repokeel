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
import { runReadmeCheck } from '../packages/cli/src/commands-readme.js';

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

function parse(args) {
  if (args.reduce((size, arg) => size + Buffer.byteLength(arg), 0) > 16384) {
    throw new Error('arguments exceed 16384 bytes');
  }
  const parsed = { subcommand: 'check', options: {}, flags: {} };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const [raw, ...valueParts] = args[i].split('=');
    const key = raw === '-h' ? 'help' : raw.startsWith('--') ? raw.slice(2) : '';
    const valueOption = ['path', 'file', 'lang'].includes(key);
    if (!valueOption && !['help', 'strict', 'json'].includes(key)) {
      throw new Error(`unknown argument: ${args[i]}`);
    }
    if (seen.has(key)) throw new Error(`duplicate option: --${key}`);
    seen.add(key);
    if (!valueOption) {
      if (valueParts.length) throw new Error(`--${key} does not take a value`);
      parsed.flags[key] = true;
      continue;
    }
    const value = valueParts.length ? valueParts.join('=') : args[++i];
    if (value === undefined || value.startsWith('--') || value === '-h') {
      throw new Error(`--${key} requires a value`);
    }
    const limit = key === 'lang' ? 64 : 4096;
    if (!value.trim() || value.includes('\0') || Buffer.byteLength(value) > limit) {
      throw new Error(`--${key} requires a nonblank value of at most ${limit} bytes without NUL characters`);
    }
    if (key === 'lang' && !/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(value)) {
      throw new Error('--lang requires a language code such as en or pt-BR');
    }
    parsed.options[key] = value;
  }
  return parsed;
}

try {
  const parsed = parse(process.argv.slice(2));
  if (parsed.flags.help) console.log(HELP);
  else process.exitCode = runReadmeCheck(parsed, path.resolve(parsed.options.path || '.'), { readReadmeText, lintReadme, standalone: true });
} catch (error) {
  console.error(`readme-check: ${error.message}\nUse --help for usage.`);
  process.exitCode = 2;
}
