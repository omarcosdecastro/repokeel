// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
import fs from 'node:fs/promises';
import path from 'node:path';

/** Root project files can name tools without installing or executing them. */
export async function readProjectTools(root, files, pkg) {
  const has = (name) => files.includes(name);
  async function readRootText(name, limit = 256 * 1024, prefixOnly = false) {
    if (!has(name)) return '';
    const file = path.join(root, name);
    try {
      const stat = await fs.lstat(file);
      if (!stat.isFile()) return '';
      if (stat.size <= limit) return await fs.readFile(file, 'utf8');
      if (!prefixOnly) return '';
      const handle = await fs.open(file, 'r');
      try {
        const buffer = Buffer.alloc(limit);
        const { bytesRead } = await handle.read(buffer, 0, limit, 0);
        return buffer.toString('utf8', 0, bytesRead);
      } finally { await handle.close(); }
    } catch { return ''; }
  }
  const pyproject = await readRootText('pyproject.toml');
  // Exclude multiline TOML strings before looking for a section header.
  const sections = pyproject.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, '');
  let pytestSource = ['pytest.ini', 'conftest.py'].find(has);
  if (!pytestSource && /^[ \t]*\[tool\.pytest(?:\.ini_options)?\][ \t]*(?:#.*)?$/m.test(sections)) pytestSource = 'pyproject.toml';
  for (const file of ['requirements-dev.txt', 'requirements.txt']) {
    if (pytestSource) break;
    if (/^[ \t]*pytest(?:[ \t]*(?:[~=<>!;[#]|$))/im.test(await readRootText(file))) pytestSource = file;
  }

  const makefile = await readRootText('Makefile', Infinity);
  const makeTargets = [...new Set([...makefile.matchAll(/^([A-Za-z][\w-]*)\s*:(?!=)/gm)].map((m) => m[1]))];
  const managerLocks = { npm: ['package-lock.json', 'npm-shrinkwrap.json'], pnpm: ['pnpm-lock.yaml'], yarn: ['yarn.lock'], bun: ['bun.lock', 'bun.lockb'] };
  const lockedManagers = Object.keys(managerLocks).filter((manager) => managerLocks[manager].some(has));
  // An empty manager marks contradictory or invalid evidence. An absent manager permits the npm default.
  let packageManager = pkg?.packageManager;
  if (typeof packageManager === 'string' && packageManager.endsWith('@')) packageManager = '';
  if (typeof packageManager !== 'string' && packageManager !== undefined) packageManager = '';
  if (packageManager === undefined && lockedManagers.length > 1) packageManager = '';
  if (packageManager === undefined && lockedManagers.length === 1) packageManager = lockedManagers[0] + '@';
  if (packageManager === undefined && has('pnpm-workspace.yaml')) packageManager = 'pnpm@';

  let pnpmMajor;
  if (packageManager === 'pnpm@' && has('pnpm-lock.yaml')) {
    const header = await readRootText('pnpm-lock.yaml', 2048, true);
    const format = /^lockfileVersion:[ \t]*['"]?(\d+(?:\.\d+)?)['"]?[ \t]*(?:#.*)?$/m.exec(header)?.[1];
    pnpmMajor = { '5.3': 6, '5.4': 7, '6.0': 8, '9.0': 10 }[format];
  }
  const projectSection = sections.split(/^[ \t]*\[project\][ \t]*(?:#.*)?$/m)[1]?.split(/^[ \t]*\[/m)[0] || '';
  const buildSection = sections.split(/^[ \t]*\[build-system\][ \t]*(?:#.*)?$/m)[1]?.split(/^[ \t]*\[/m)[0] || '';
  const declaresNode = [pkg?.volta?.node, pkg?.engines?.node].some((value) => typeof value === 'string' && value.trim());
  return {
    packageManager, makeTargets, pytestSource, pnpmMajor,
    pythonVersionFile: /^[ \t]*requires-python[ \t]*=[ \t]*["'][^"'\n]+["']/m.test(projectSection) ? 'pyproject.toml' : undefined,
    nodeVersionFile: declaresNode ? 'package.json' : undefined,
    installPythonProject: /^[ \t]*name[ \t]*=[ \t]*["'][A-Za-z0-9][A-Za-z0-9._-]*["']/m.test(projectSection) ||
      /^[ \t]*build-backend[ \t]*=[ \t]*["'][^"'\n]+["']/m.test(buildSection)
  };
}
