/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MAX_REQUIREMENT_LENGTH = 2048;
const MAX_DECLARATIONS = 1024;
const DISTRIBUTION = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i;
const MARKER_WORDS = new Set([
  'python_version', 'python_full_version', 'os_name', 'sys_platform', 'platform_release',
  'platform_system', 'platform_version', 'platform_machine', 'platform_python_implementation',
  'implementation_name', 'implementation_version', 'extra', 'extras', 'dependency_groups'
]);
const COMPARISON = /^(===|~=|==|!=|<=|>=|<|>)/;
const VERSION = /^v?(?:\d+!)?\d+(?:\.\d+)*(?:[-_.]?(?:alpha|beta|preview|pre|rc|a|b|c)[-_.]?\d*)?(?:-\d+|[-_.]?(?:post|rev|r)[-_.]?\d*)?(?:[-_.]?dev[-_.]?\d*)?(?:\+[a-z0-9]+(?:[-_.][a-z0-9]+)*)?$/i;
const PREFIX_VERSION = /^(?:\d+!)?\d+(?:\.\d+)*\.\*$/;
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:\S+$/i;

function validMarker(source) {
  const lexer = /[ \t]*(===|~=|==|!=|<=|>=|<|>|\(|\)|'[^'\r\n\\]*'|"[^"\r\n\\]*"|[a-z_]+)[ \t]*/gy;
  let next = lexer.exec(source)?.[1];
  let end = lexer.lastIndex;
  const take = () => {
    const token = next;
    next = lexer.exec(source)?.[1];
    if (next) end = lexer.lastIndex;
    return token;
  };
  const operand = token => token && (MARKER_WORDS.has(token) || token.startsWith('"') || token.startsWith("'"));

  function expression(depth) {
    if (depth > 32) return false;
    do {
      if (next === '(') {
        take();
        if (!expression(depth + 1) || take() !== ')') return false;
      } else {
        if (!operand(take())) return false;
        const op = take();
        if (op === 'not') {
          if (take() !== 'in') return false;
        } else if (op !== 'in' && !(op && COMPARISON.test(op))) {
          return false;
        }
        if (!operand(take())) return false;
      }
      if (next !== 'and' && next !== 'or') return true;
      take();
    } while (next);
    return false;
  }

  return Boolean(next && expression(0) && next === undefined && end === source.length);
}

function classifySpecifier(text) {
  if (!text) return { status: 'unpinned', version: '', reason: 'No exact Python version is declared.' };
  let versions = text;
  if (versions.startsWith('(') && versions.endsWith(')')) versions = versions.slice(1, -1).trim();
  const clauses = versions.split(',').map(clause => clause.trim());
  if (clauses.length > 1 && clauses.at(-1) === '') clauses.pop();
  const parsed = [];
  for (const clause of clauses) {
    const op = COMPARISON.exec(clause)?.[0];
    if (!op) return null;
    const version = clause.slice(op.length).trim();
    // Arbitrary equality can contain values outside PEP 440. Do not report those values.
    if (op === '===') {
      if (!/^[^\s;(),]+$/.test(version)) return null;
      parsed.push({ op, version: '[arbitrary equality omitted]', prefix: false });
      continue;
    }
    const prefix = (op === '==' || op === '!=') && PREFIX_VERSION.test(version);
    if (!prefix && !VERSION.test(version)) return null;
    if ((op === '~=' && !/^v?(?:\d+!)?\d+\.\d/i.test(version))
      || ((op !== '==' && op !== '!=') && version.includes('+'))) return null;
    parsed.push({ op, version, prefix });
  }
  const fixed = parsed.length === 1 && parsed[0].op === '==' && !parsed[0].prefix;
  return {
    status: fixed ? 'pinned' : 'unpinned',
    version: parsed.map(({ op, version }) => op + version).join(', '),
    reason: fixed ? undefined : 'No exact Python version is declared.'
  };
}

function parseRequirement(text) {
  if (typeof text !== 'string' || text.length > MAX_REQUIREMENT_LENGTH || /[\r\n\0]/.test(text)) return null;
  if (text.includes('$' + '{')) return null;
  const match = /^([a-z0-9][a-z0-9._-]*)[ \t]*(?:\[([^\]]*)\][ \t]*)?(.*)$/i.exec(text.trim());
  if (!match || !DISTRIBUTION.test(match[1])) return null;
  if (match[2]?.trim() && !match[2].split(',').every(extra => DISTRIBUTION.test(extra.trim()))) return null;

  const name = match[1];
  const specifier = match[3];
  const direct = specifier.startsWith('@');
  const separator = direct ? /[ \t]+;/.exec(specifier)?.index : specifier.indexOf(';');
  const hasMarker = separator !== undefined && separator !== -1;
  const constraint = (hasMarker ? specifier.slice(0, separator) : specifier).trim();
  if (hasMarker && !validMarker(specifier.slice(specifier.indexOf(';', separator) + 1).trim())) return null;

  if (direct) {
    if (!URL_SCHEME.test(constraint.slice(1).trim())) return null;
    return {
      name, version: '[direct reference omitted]', status: 'git-unpinned',
      reason: 'Direct references are outside the exact Python version policy.'
    };
  }
  const safety = classifySpecifier(constraint);
  return safety && { name, ...safety };
}

function collectRequirement(result, text, type, location) {
  const requirement = parseRequirement(text);
  if (requirement) {
    result.declarations.push({ ...requirement, type, ...location });
  } else {
    result.issues.push({
      code: 'unsupported-requirement', message: 'Expected a supported literal Python requirement.', ...location
    });
  }
}

export function readPythonRequirements(content) {
  const result = { supported: true, declarations: [], issues: [] };
  const lines = content.split(/\r\n|\n|\r/);
  if (lines.at(-1) === '') lines.pop();
  const encoding = /^#.*?coding[:=]\s*([-\w.]+)/m.exec(lines.slice(0, 2).join('\n'));
  if (encoding && !/^utf[-_]?8$/i.test(encoding[1])) {
    return {
      supported: false, declarations: [],
      issues: [{ code: 'invalid-encoding', message: 'Only UTF-8 requirements manifests are supported.' }]
    };
  }
  let count = 0;
  let continued = false;
  let logicalLine = '';
  let line = 1;
  for (let index = 0; index < lines.length; index++) {
    if (!continued) line = index + 1;
    const physical = lines[index];
    const comment = /^[ \t]*#/.test(physical);
    continued = !comment && physical.endsWith('\\') && !physical.endsWith('\\\\');
    logicalLine += comment ? ' ' + physical : continued ? physical.slice(0, -1) : physical;
    if (continued) continue;

    const text = logicalLine.replace(/(^|[ \t]+)#.*$/, '').trim();
    logicalLine = '';
    if (!text) continue;
    if (++count > MAX_DECLARATIONS) {
      result.issues.push({ code: 'declaration-limit', message: 'Requirement declaration limit reached.' });
      break;
    }
    if (text.startsWith('-') || /[ \t]--/.test(text)) {
      result.issues.push({ code: 'unsupported-pip-directive', message: 'pip includes and options are outside literal requirement coverage.', line });
    } else {
      collectRequirement(result, text, 'production', { line });
    }
  }
  if (continued) result.issues.push({ code: 'unfinished-requirement', message: 'Last requirement has an unfinished continuation.', line });
  if (count === 0 && result.issues.length === 0) {
    result.supported = false;
    result.issues.push({ code: 'empty-manifest', message: 'Requirements manifest contains no dependency declarations.' });
  }
  return result;
}

const PYPROJECT_SCRIPT = [
  'import json, sys',
  'try:',
  '    import tomllib',
  'except ModuleNotFoundError:',
  '    sys.exit(3)',
  'try:',
  '    data = tomllib.loads(sys.stdin.buffer.read().decode("utf-8"))',
  'except (tomllib.TOMLDecodeError, UnicodeError, ValueError, RecursionError):',
  '    sys.exit(4)',
  'project = data.get("project")',
  'build = data.get("build-system")',
  'tool = data.get("tool")',
  'tool = tool if isinstance(tool, dict) else {}',
  'dynamic = project.get("dynamic", []) if isinstance(project, dict) else []',
  'optional = project.get("optional-dependencies", {}) if isinstance(project, dict) else {}',
  'items = []',
  'invalid = False',
  'limit = 1024',
  'def add(section, kind, values):',
  '    global invalid',
  '    if not isinstance(values, list):',
  '        invalid = True',
  '        return',
  '    for value in values[:max(0, limit + 1 - len(items))]:',
  '        items.append([section, kind, value[:2049] if isinstance(value, str) else None])',
  'if isinstance(project, dict):',
  '    add("project.dependencies", "production", project.get("dependencies", []))',
  '    if isinstance(optional, dict):',
  '        for values in optional.values():',
  '            add("project.optional-dependencies", "optional", values)',
  '    else:',
  '        invalid = True',
  'elif "project" in data:',
  '    invalid = True',
  'if isinstance(build, dict):',
  '    add("build-system.requires", "build", build.get("requires"))',
  'elif "build-system" in data:',
  '    invalid = True',
  'dynamic_valid = isinstance(dynamic, list) and all(isinstance(value, str) for value in dynamic)',
  'dynamic_deps = dynamic_valid and bool({"dependencies", "optional-dependencies"}.intersection(dynamic))',
  'unsupported_tools = ("poetry",) if not isinstance(project, dict) else ()',
  'poetry = tool.get("poetry")',
  'uv = tool.get("uv")',
  'pdm = tool.get("pdm")',
  'setuptools = tool.get("setuptools")',
  'unsupported = ("dependency-groups" in data or any(key in tool for key in unsupported_tools)',
  '    or isinstance(poetry, dict) and any(key in poetry for key in ("dependencies", "dev-dependencies", "group", "source"))',
  '    or isinstance(uv, dict) and any(key in uv for key in ("sources", "workspace", "dev-dependencies", "constraint-dependencies", "override-dependencies"))',
  '    or isinstance(pdm, dict) and "dev-dependencies" in pdm',
  '    or isinstance(setuptools, dict) and "dynamic" in setuptools)',
  'config_tools = {"ruff", "black", "pytest", "coverage", "mypy", "isort", "flake8", "pylint", "pyright", "basedpyright", "bandit"}',
  'context_only = set(data) == {"tool"} and bool(tool) and set(tool).issubset(config_tools)',
  'print(json.dumps({"project": isinstance(project, dict), "invalid": invalid or not dynamic_valid,',
  '    "dynamic": dynamic_deps, "unsupported": unsupported, "contextOnly": context_only, "items": items}))'
].join('\n');

function hostPythonPath(candidate) {
  // These platform shims can launch an installer when Python is unavailable.
  if (process.platform === 'win32' && /(?:^|[\\/])WindowsApps(?:[\\/]|$)/i.test(candidate)) return null;
  if (process.platform !== 'darwin' || candidate !== '/usr/bin/python3') return candidate;
  const xcode = spawnSync('/usr/bin/xcode-select', ['--print-path'], {
    cwd: path.dirname(process.execPath), env: {}, encoding: 'utf8',
    timeout: 1000, maxBuffer: 1024, killSignal: 'SIGKILL'
  });
  const developerDir = xcode.status === 0 ? xcode.stdout.trim() : '';
  return path.isAbsolute(developerDir) ? path.join(developerDir, 'usr', 'bin', 'python3') : null;
}

function* findPythonInterpreters(repoDir) {
  const seen = new Set();
  const executable = process.platform === 'win32' ? 'python.exe' : 'python3';
  for (const directory of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!path.isAbsolute(directory)) continue;
    try {
      const candidate = path.join(directory, executable);
      const interpreter = hostPythonPath(candidate);
      if (!interpreter) continue;
      const resolved = fs.realpathSync(interpreter);
      if (process.platform === 'win32' && !hostPythonPath(resolved)) continue;
      const relative = path.relative(repoDir, resolved);
      const candidateRelative = path.relative(repoDir, candidate);
      const outside = value => value === '..' || value.startsWith('..' + path.sep) || path.isAbsolute(value);
      if (!seen.has(resolved) && outside(relative) && outside(candidateRelative) && fs.statSync(resolved).isFile()) {
        fs.accessSync(resolved, fs.constants.X_OK);
        seen.add(resolved);
        yield resolved;
      }
    } catch {
      // Only an executable outside the repository may read TOML.
    }
  }
}

export function createPyprojectReader(repoDir) {
  const interpreters = findPythonInterpreters(repoDir);
  let python;
  const env = process.platform === 'win32' && process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {};
  const unavailable = {
    supported: false, declarations: [],
    issues: [{ code: 'toml-parser-unavailable', message: 'Reading pyproject.toml requires a host Python interpreter with tomllib.' }]
  };
  return content => {
    if (!content.trim()) {
      return { supported: false, declarations: [],
        issues: [{ code: 'empty-manifest', message: 'pyproject.toml is blank.' }] };
    }
    let parsed;
    do {
      python ??= interpreters.next().value;
      if (!python) return unavailable;
      parsed = spawnSync(python, ['-I', '-S', '-B', '-c', PYPROJECT_SCRIPT], {
        cwd: path.dirname(process.execPath), env, input: content, encoding: 'utf8',
        timeout: 1000, maxBuffer: 2 * 1024 * 1024, killSignal: 'SIGKILL', windowsHide: true
      });
      if (parsed.status === 3 || ['ENOENT', 'EACCES', 'ENOEXEC'].includes(parsed.error?.code)) python = undefined;
    } while (!python);

    if (parsed.status === 4) {
      return { supported: false, declarations: [],
        issues: [{ code: 'invalid-manifest', message: 'pyproject.toml is malformed.' }] };
    }
    const failure = {
      supported: false, declarations: [],
      issues: [{ code: 'toml-parser-failed', message: 'TOML parsing did not complete within its limits.' }]
    };
    if (parsed.status !== 0 || parsed.error) return failure;
    let data;
    try {
      data = JSON.parse(parsed.stdout);
      if (!Array.isArray(data?.items)) return failure;
    } catch {
      return failure;
    }
    const result = { supported: data.project || data.items.length > 0, declarations: [], issues: [] };
    if (data.invalid) {
      result.issues.push({ code: 'invalid-declarations', message: 'Python dependency fields have an invalid shape.' });
    }
    if (data.dynamic) {
      result.issues.push({ code: 'dynamic-python-dependencies', message: 'Dynamic project dependencies were skipped.' });
    }
    if (data.unsupported || (!data.project && !data.contextOnly)) {
      result.issues.push({ code: 'unsupported-python-metadata', message: 'Python metadata outside static project declarations was skipped.' });
    }
    if (data.items.length > MAX_DECLARATIONS) {
      result.issues.push({ code: 'declaration-limit', message: 'Requirement declaration limit reached.' });
    }
    for (const [section, type, value] of data.items.slice(0, MAX_DECLARATIONS)) {
      collectRequirement(result, value, type, { section });
    }
    return result;
  };
}
