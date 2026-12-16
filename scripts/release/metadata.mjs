/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const packages = ['cli', 'content', 'core', 'governance', 'identity', 'lifecycle', 'presets', 'repokeel'];
const manifests = ['package.json', ...packages.map(name => `packages/${name}/package.json`)];

function stable(version) {
  if (typeof version !== 'string' || version.length > 64 ||
      !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error('Expected a stable version in MAJOR.MINOR.PATCH format');
  }
  return version.split('.').map(BigInt);
}

// Paths are fixed by this module. Reject links even within the disposable checkout.
function read(root, file) {
  let path = resolve(root);
  for (const part of file.split('/')) {
    if (!lstatSync(path).isDirectory()) throw new Error(`Unsafe release directory: ${path}`);
    path = join(path, part);
  }
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1) throw new Error(`Unsafe release file: ${file}`);
  return readFileSync(path, 'utf8');
}

function inspect(root) {
  read(root, 'action.yml');
  const edits = new Map();
  let current;

  function field(file, text, pattern, end) {
    const matches = [...text.slice(0, end).matchAll(pattern)];
    if (matches.length !== 1 || matches[0][1] !== current) {
      throw new Error(`Expected a single version matching ${current} in ${file}`);
    }
    const start = matches[0].index + matches[0][0].lastIndexOf(current);
    edits.set(file, version => text.slice(0, start) + version + text.slice(start + current.length));
  }

  for (const file of manifests) {
    const text = read(root, file);
    const { version } = JSON.parse(text);
    stable(version);
    current ??= version;
    if (version !== current) throw new Error(`Version mismatch in ${file}`);
    field(file, text, /"version"\s*:\s*"([^"]*)"/g);
  }

  const skill = 'packages/repokeel/SKILL.md';
  const source = read(root, skill);
  const header = /^---\r?\n([\s\S]*?)^---\r?$/m.exec(source);
  if (header?.index !== 0 || !/^metadata:\r?\n(?:  .*\r?\n)*  version: /m.test(header[1])) {
    throw new Error(`Missing metadata version in ${skill}`);
  }
  field(skill, source, /^  version: "([^"]+)"\r?$/gm, header[0].length);

  const cli = 'packages/cli/src/index.js';
  field(cli, read(root, cli), /Repository Operating System \(v([^)]+)\)/g);

  const log = read(root, 'CHANGELOG.md');
  const sections = [...log.matchAll(/^##[ \t]+(.*)$/gm)];
  const [pending, latest, previous] = sections;
  if (pending?.[1] !== 'Unreleased' || latest?.[1] !== current ||
      sections.slice(2).some(section => ['Unreleased', current].includes(section[1])) ||
      !log.slice(latest.index + latest[0].length, previous?.index).trim()) {
    throw new Error(`Expected Unreleased followed by nonempty ${current} notes in CHANGELOG.md`);
  }
  return { current, edits, log, pending, latest, sections };
}

export function versionAt(root) {
  return inspect(root).current;
}

// The caller owns checkout disposal if a filesystem write fails.
export function prepareMetadata(root, version) {
  const next = stable(version);
  const { current, edits, log, pending, latest, sections } = inspect(root);
  const before = stable(current);
  const change = next.findIndex((part, index) => part !== before[index]);
  if (change < 0 || next[change] < before[change]) throw new Error(`Version must exceed ${current}`);

  if (sections.some(section => section[1] === version)) throw new Error('Version already in CHANGELOG.md');
  const start = pending.index + pending[0].length;
  if (!log.slice(start, latest.index).trim()) throw new Error('Unreleased notes are empty');
  const newline = log.startsWith('\r\n', start) ? '\r\n' : '\n';
  edits.set('CHANGELOG.md', () => log.slice(0, start) + newline.repeat(2) + '## ' + version + log.slice(start));
  for (const [file, update] of edits) writeFileSync(join(root, file), update(version));
  return versionAt(root);
}
