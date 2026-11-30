/**
 * @fileoverview Conservative root Quick Start package-script evidence.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import fs from 'node:fs';
import path from 'node:path';
import { readCheckedText } from './readme-file.js';
import { rawHtmlLines } from './markdown-gfm.js';

const MAX_MANIFEST_BYTES = 256 * 1024;
const SHELL = /^(?:sh|bash|shell)$/i;
const ROOT_README = /^readme(?:\.[a-z]{2,3}(?:-[a-z\d]{2,8})*)?\.md$/i;
const SCRIPT = /^(npm|pnpm)[ \t]+run[ \t]+([a-zA-Z\d_][a-zA-Z\d:._-]*)$/;

const QUICK_START = /^(?:quick\s*start|getting started|início rápido|démarrage rapide|inicio rápido|schnellstart|快速开始|クイックスタート|빠른 시작)$/iu;
const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/;
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;

function headingAt(lines, i) {
  const atx = ATX.exec(lines[i]);
  if (atx) return { level: atx[1].length, title: (atx[2] || '').replace(/(?:^|\s+)#+\s*$/, '').trim() };
  const underline = SETEXT.exec(lines[i]);
  if (!underline) return null;
  // A Setext heading needs preceding paragraph text, not a quote, list or indented code block.
  const paragraphLine = line => line?.trim() && !/^(?: {4}|\t| {0,3}(?:>|<|#{1,6}(?:\s|$)|[*+-]\s|\d+[.)]\s))/.test(line) && !SETEXT.test(line);
  if (!paragraphLine(lines[i - 1])) return null;
  const title = paragraphLine(lines[i - 2]) ? '' : lines[i - 1].trim();
  return { level: underline[1][0] === '=' ? 1 : 2, title };
}

function rootScripts(rootDir) {
  try {
    const pkg = JSON.parse(readCheckedText(rootDir, 'package.json', MAX_MANIFEST_BYTES, true));
    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return null;
    if (pkg.scripts === undefined) return {};
    if (!pkg.scripts || typeof pkg.scripts !== 'object' || Array.isArray(pkg.scripts)) return null;
    return pkg.scripts;
  } catch {
    return null;
  }
}

// Strip only the root expression: another clause on the same line can still select a subdirectory.
const ROOT_EXPRESSIONS = [
  /\b(?:in|inside|from|at) (?:the )?(?:(?:repository|project|repo) root|(?:a |the )?terminal)\b/gi,
  /\b(?:(?:(?:diretório|pasta)[ -])?raiz (?:do|de) (?:repositório|projeto)|(?:(?:dossier|répertoire) )?racine du (?:projet|dépôt)|(?:(?:directorio|carpeta) )?raíz del (?:repositorio|proyecto))\b/giu,
  /(?:stamm|wurzel)verzeichnis des (?:projekts?|repositorys?)\b/giu,
  /(?:项目|仓库)(?:的)?根目录|(?:プロジェクト|リポジトリ)のルート(?:ディレクトリ|フォルダ)?|(?:프로젝트|저장소)의?\s*루트(?:\s*(?:디렉터리|디렉토리|폴더))?/gu
];
const LOCAL_DIRECTORY = [
  /\b(?:pasta|diretório|subpasta|dossier|répertoire|carpeta|directorio|ordner|verzeichnis)\b/iu,
  /目录|文件夹|ディレクトリ|フォルダ|폴더|디렉[터토]리/u,
  /(?:\b(?:na|no|em|dans|depuis|en|desde|im|unter)|在|进入)\s*`[^`]+`|`[^`]+`\s*(?:에서|으로|に移動|内で|中运行)/iu
];

function selectsDirectory(line) {
  // Remove explicit root instructions before looking for evidence of another directory.
  const text = ROOT_EXPRESSIONS.reduce((rest, pattern) => rest.replace(pattern, ''), line);
  if (LOCAL_DIRECTORY.some(pattern => pattern.test(text))) return true;
  if (/\b(?:cd|pushd|popd)\s+|\b(?:subproject|subfolder|subdirectory)\b/i.test(text)) return true;
  if (/\b(?:change|switch) director(?:y|ies)\b|\b(?:inside|within|navigate to|switch to|change to)\s+\S/i.test(text)) return true;
  if (/\b(?:from|into|under|in|enter|open)\s+(?:the\s+)?(?:`[^`]+`|[.\w/-]+\s+(?:directory|folder|workspace|package)|[.\w-]+\/[.\w-]+)/i.test(text)) return true;
  if (/\b(?:run|execute|work)\b.*\b(?:in|from|under)\s+\S/i.test(text)) return true;
  return /\bfrom [\w.-]+[,]?\s+(?:run|execute|start)\b/i.test(text);
}

function serverMayExist(root) {
  // Only absence proves that the implicit start script is missing. A link, a special
  // file or an inaccessible entry is inconclusive. Never open or follow server.js.
  try {
    fs.lstatSync(path.join(root, 'server.js'));
    return true;
  } catch (error) {
    return error.code !== 'ENOENT';
  }
}

/**
 * Inspect already-scanned GFM fences without interpreting or executing shell code.
 * Unknown shell syntax suppresses the section: it can change cwd, define a function,
 * create package.json, or introduce a condition spanning separate example blocks.
 */
export function missingPackageScripts(scan, { rootDir, file = 'README.md' } = {}) {
  if (typeof rootDir !== 'string' || !rootDir || typeof file !== 'string') return [];
  const root = path.resolve(rootDir);
  const resolved = path.resolve(root, file);
  if (path.dirname(resolved) !== root || !ROOT_README.test(path.basename(resolved))) return [];
  // A caller can supply Markdown directly without creating a README on disk.
  // An existing link, however, supplies no evidence about this checkout's root package.
  try {
    if (fs.lstatSync(resolved, { throwIfNoEntry: false })?.isSymbolicLink()) return [];
  } catch { return []; }
  file = path.basename(resolved);
  const scripts = rootScripts(rootDir);
  if (scripts === null) return [];
  const { lines, visibleLines, fences } = scan;
  const html = rawHtmlLines(visibleLines);
  const byLine = new Map(fences.map(fence => [fence.line, fence]));
  const results = [];
  let implicitStart;
  let sectionLevel = 0;
  let ambiguous = false;
  let cwdUnknown = false;
  let pending = [];
  const finish = () => {
    if (!ambiguous && !cwdUnknown) {
      for (const item of pending) results.push(item);
    }
    pending = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const heading = !html[i] && headingAt(visibleLines, i);
    if (heading) {
      if (sectionLevel && heading.level <= sectionLevel) {
        finish();
        sectionLevel = 0;
      }
      if (!sectionLevel && QUICK_START.test(heading.title)) {
        sectionLevel = heading.level;
        ambiguous = false;
      }
    }
    if (!html[i] && !/^\s*>/.test(visibleLines[i]) && selectsDirectory(visibleLines[i])) {
      cwdUnknown = true;
    }
    const fence = byLine.get(i + 1);
    if (!fence || /^\s*>/.test(lines[i])) continue;
    const shell = SHELL.test(fence.info);
    const consoleBlock = /^(?:console|terminal|shell-session)$/i.test(fence.info);
    if (!shell && !consoleBlock && fence.info) continue;
    if (!fence.endLine) {
      if (sectionLevel) ambiguous = true;
      continue;
    }
    for (let j = fence.line; j < fence.endLine - 1; j++) {
      const input = lines[j].trim();
      if (consoleBlock && !input.startsWith('$ ')) continue;
      const command = input.replace(/^\$ /, '');
      if (!command || command.startsWith('#')) continue;
      // Any directory change makes the root manifest an unreliable reference, including
      // changes in an earlier setup section. We intentionally do not guess clone names.
      if (/\b(?:cd|pushd|popd)\b/.test(command)) cwdUnknown = true;
      if (!shell && !consoleBlock) continue;
      const match = SCRIPT.exec(command);
      if (match) {
        const [, manager, script] = match;
        if (!sectionLevel || Object.hasOwn(scripts, script)) continue;
        if (manager === 'npm' && (script === 'env' || script === 'restart')) continue;
        if (script === 'start' && (implicitStart ??= serverMayExist(root))) continue;
        pending.push({ command, script, line: j + 1 });
      } else if (!/^(?:npm (?:ci|install)|pnpm install)$/.test(command) && sectionLevel) {
        ambiguous = true;
      }
    }
    i = fence.endLine - 1;
  }
  finish();
  return results.map(({ command, script, line }) => ({
    id: 'README_MISSING_PACKAGE_SCRIPT', layer: 'content', severity: 'warning',
    title: 'Quick Start references a missing package script',
    message: `${file}:${line}: "${command}" references script "${script}", which is absent from root package.json.`,
    fixHint: `Use a script defined in root package.json, or document the correct package directory for "${command}".`,
    evidencePath: file, autoFixable: false
  }));
}
