/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import path from 'node:path';

const MAX_MANIFEST_BYTES = 256 * 1024;
const MAX_DIRECTORY_ENTRIES = 512;
const MAX_MANIFESTS = 64;
const MAX_WORKSPACE_DIRECTORIES = 64;

const LOCKFILES = [
  ['pnpm-lock.yaml', 'javascript', 'pnpm'],
  ['package-lock.json', 'javascript', 'npm'],
  ['npm-shrinkwrap.json', 'javascript', 'npm'],
  ['yarn.lock', 'javascript', 'yarn'],
  ['bun.lock', 'javascript', 'bun'],
  ['bun.lockb', 'javascript', 'bun'],
  ['pylock.toml', 'python', 'pylock'],
  ['uv.lock', 'python', 'uv'],
  ['poetry.lock', 'python', 'poetry'],
  ['Pipfile.lock', 'python', 'pipenv'],
  ['pdm.lock', 'python', 'pdm']
];

const UNSUPPORTED_MANIFESTS = new Set([
  'Pipfile', 'setup.py', 'setup.cfg', 'environment.yml', 'environment.yaml',
  'Cargo.toml', 'go.mod', 'Gemfile', 'composer.json', 'pom.xml', 'build.gradle',
  'build.gradle.kts', 'Package.swift', 'pubspec.yaml', 'mix.exs', 'deno.json', 'deno.jsonc'
]);

export function readDependencyManifest(filePath) {
  let descriptor;
  try {
    const status = fs.lstatSync(filePath);
    if (!status.isFile()) return { code: 'not-regular', message: 'Manifest is not a regular file.' };
    const noFollow = fs.constants.O_NOFOLLOW ?? 0;
    const nonBlock = fs.constants.O_NONBLOCK ?? 0;
    descriptor = fs.openSync(filePath, fs.constants.O_RDONLY | noFollow | nonBlock);
    const opened = fs.fstatSync(descriptor);
    if (!opened.isFile() || opened.ino !== status.ino || opened.dev !== status.dev) {
      return { code: 'not-regular', message: 'Manifest changed before it could be read.' };
    }
    if (opened.size <= MAX_MANIFEST_BYTES) {
      const buffer = Buffer.alloc(Math.min(opened.size + 1, MAX_MANIFEST_BYTES + 1));
      let length = 0;
      while (length < buffer.length) {
        const bytes = fs.readSync(descriptor, buffer, length, buffer.length - length, null);
        if (bytes === 0) break;
        length += bytes;
      }
      if (length <= opened.size) {
        try {
          return { content: new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length)) };
        } catch {
          return { code: 'invalid-encoding', message: 'Manifest requires valid UTF-8.' };
        }
      }
    }
    return { code: 'size-limit', message: 'Manifest exceeded the size limit or grew while being read.' };
  } catch (error) {
    return error.code === 'ENOENT'
      ? { code: 'missing', message: 'Manifest is missing.' }
      : { code: 'unreadable', message: 'Manifest could not be read.' };
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

function listEntries(root, directory, issues, optional = false) {
  let handle;
  const entries = [];
  try {
    const dirPath = path.join(root, directory);
    if (!fs.lstatSync(dirPath).isDirectory() || fs.realpathSync(dirPath) !== dirPath) {
      issues.push({ path: directory, code: 'unsupported-directory', message: 'Discovery requires a real directory.' });
      return entries;
    }
    handle = fs.opendirSync(dirPath);
    while (entries.length < MAX_DIRECTORY_ENTRIES) {
      const entry = handle.readSync();
      if (!entry) break;
      entries.push(entry);
    }
    if (entries.length === MAX_DIRECTORY_ENTRIES && handle.readSync()) {
      issues.push({ path: directory, code: 'discovery-limit', message: 'Directory entry limit reached.' });
    }
  } catch (error) {
    if (!optional || error.code !== 'ENOENT') {
      issues.push({ path: directory, code: 'unreadable-directory', message: 'Discovery could not read the directory.' });
    }
  } finally {
    if (handle) handle.closeSync();
  }
  return entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

function manifestKind(name, requirementsDirectory) {
  if (requirementsDirectory) return /\.(?:txt|in)$/i.test(name) ? 'requirements' : null;
  if (name === 'package.json') return 'javascript';
  if (name === 'pnpm-workspace.yaml') return 'pnpm-workspace';
  if (name === 'pyproject.toml') return 'pyproject';
  if (/^requirements(?:[-_.][\w.-]+)?\.(?:txt|in)$/i.test(name)) return 'requirements';
  if (UNSUPPORTED_MANIFESTS.has(name) || /^constraints(?:[-_.][\w.-]+)?\.(?:txt|in)$/i.test(name)) {
    return 'unsupported';
  }
  return null;
}

export function discoverDependencyManifests(repoDir, issues) {
  let root;
  try {
    root = fs.realpathSync(repoDir);
  } catch {
    issues.push({ path: '.', code: 'unreadable-directory', message: 'Discovery could not read the repository directory.' });
    return { manifests: [], lockfiles: [] };
  }

  const manifests = [];
  const lockfiles = [];
  const directories = ['.'];
  workspaceDiscovery: for (const collection of ['packages', 'apps', 'examples']) {
    for (const entry of listEntries(root, collection, issues, true)) {
      if (directories.length > MAX_WORKSPACE_DIRECTORIES) {
        issues.push({ path: '.', code: 'discovery-limit', message: 'Workspace directory limit reached.' });
        break workspaceDiscovery;
      }
      if (entry.isSymbolicLink()) {
        issues.push({ path: collection, code: 'unsupported-workspace-link', message: 'Workspace links were skipped.' });
      } else if (entry.isDirectory() && !entry.name.startsWith('.')) {
        directories.push(path.join(collection, entry.name));
      }
    }
  }

  let manifestLimitReported = false;
  for (const directory of directories) {
    const entries = listEntries(root, directory, issues);
    const requirements = entries.find(entry => entry.name === 'requirements');
    const sources = entries.map(entry => [directory, entry, false]);
    if (requirements) {
      const requirementsPath = path.join(directory, 'requirements');
      for (const entry of listEntries(root, requirementsPath, issues)) {
        if (entry.isDirectory() || (entry.isSymbolicLink() && !manifestKind(entry.name, true))) {
          issues.push({ path: path.join(requirementsPath, entry.name), code: 'unsupported-requirements-directory',
            message: 'Nested requirements directories and links are outside the discovery scope.' });
        } else {
          sources.push([requirementsPath, entry, true]);
        }
      }
    }

    for (const [source, entry, inRequirements] of sources) {
      const kind = manifestKind(entry.name, inRequirements);
      if (!kind) continue;
      const filename = path.join(source, entry.name);
      if (manifests.length === MAX_MANIFESTS) {
        if (!manifestLimitReported) {
          issues.push({ path: '.', code: 'discovery-limit', message: 'Manifest limit reached.' });
          manifestLimitReported = true;
        }
        break;
      }
      manifests.push({ path: filename, directory, kind });
    }

    for (const [name, ecosystem, type] of LOCKFILES) {
      if (entries.some(entry => entry.name === name && entry.isFile())) {
        lockfiles.push({ path: path.join(directory, name), directory, ecosystem, type });
      }
    }
  }
  const detectedEcosystems = new Set(manifests.map(manifest => {
    if (manifest.kind === 'pyproject' || manifest.kind === 'requirements') return 'python';
    return manifest.kind;
  }));
  for (const ecosystem of ['javascript', 'python']) {
    if (lockfiles.some(file => file.ecosystem === ecosystem) && !detectedEcosystems.has(ecosystem)) {
      issues.push({
        path: '.', code: 'lockfile-without-manifest', message: `Detected a ${ecosystem} lockfile with no supported manifest.`
      });
    }
  }

  // The first type retains the previous reporting precedence for JavaScript lockfiles.
  const rank = new Map(LOCKFILES.map(([filename], index) => [filename, index]));
  lockfiles.sort((a, b) => rank.get(path.basename(a.path)) - rank.get(path.basename(b.path)));
  return { root, manifests, lockfiles };
}
