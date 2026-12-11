/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
// Commands are names that a contributor can inspect. Never copy a script's shell body.
const SCRIPT_NAMES = ['build', 'test', 'check', 'verify', 'lint', 'typecheck', 'dev', 'start', 'test:unit', 'test:ci', 'format'];
const MAKE_NAMES = ['build', 'test', 'check', 'verify', 'lint', 'fmt', 'format', 'dev'];
const VERIFY_TASKS = ['test:ci', 'test', 'test:unit', 'check', 'verify', 'lint', 'typecheck', 'build'];
const FIRST_TASKS = ['test', 'check', 'verify', 'test:unit', 'test:ci', 'build', 'dev', 'start', 'lint', 'typecheck'];

function taskGroup(source, tasks, render, install) {
  const commands = tasks.map(render);
  const first = FIRST_TASKS.find((task) => tasks.includes(task));
  const prefix = install ? [install] : [];
  const verify = VERIFY_TASKS.find((task) => tasks.includes(task));
  return { source, commands: [...prefix, ...commands], quickStart: first ? [...prefix, render(first)] : [], verification: verify && render(verify) };
}

/** Check only obvious placeholders. The script body is never executed during detection. */
export function hasProjectScript(scripts, name) {
  const body = scripts?.[name];
  if (typeof body !== 'string' || !body.trim()) return false;
  if (name.startsWith('test') && /no test specified/i.test(body)) return false;
  const placeholder = /^(?:true|:|exit\s+0|(?:echo|printf)(?:[^\S\n][^;&|<>$`\n]*)?)$/i;
  return !body.split(/&&|;/).map(part => part.trim()).every(part => !part || placeholder.test(part));
}

/** Repository targets take priority over ecosystem defaults for the quick start. */
export function projectCommandGroups(info = {}) {
  const files = new Set(info.rootFiles || []);
  const groups = [];
  const targets = MAKE_NAMES.filter((t) => info.makeTargets?.includes(t));
  if (targets.length) groups.push(taskGroup('Makefile', targets, (name) => `make ${name}`));

  const scripts = SCRIPT_NAMES.filter((name) => hasProjectScript(info.scripts, name));
  const pm = info.packageManager === undefined ? 'npm' : /^(npm|pnpm|yarn|bun)(?:@(?:[0-9]+(?:\.[0-9]+){0,2}(?:[-+][A-Za-z0-9.+-]+)?)?)?$/.exec(info.packageManager)?.[1];
  if (scripts.length && pm) {
    const run = (name) => pm === 'bun' || (pm === 'npm' && name !== 'test') ? `${pm} run ${name}` : `${pm} ${name}`;
    groups.push(taskGroup('package.json', scripts, run, `${pm} install`));
  }

  function add(source, commands, quickStart, verification, note) {
    if (files.has(source)) groups.push({ source, commands, quickStart, verification, ...(note && { note }) });
  }
  add('Package.swift', ['swift build', 'swift test'], ['swift build']);
  if (!files.has('Package.swift')) {
    const projects = [...files].filter((f) => /\.(xcodeproj|xcworkspace)$/.test(f));
    if (projects.length === 1) add(projects[0], ['xcodebuild -list'], ['xcodebuild -list']);
  }
  add('Cargo.toml', ['cargo build', 'cargo test', 'cargo clippy'], ['cargo test'], 'cargo test');
  add('go.mod', ['go build ./...', 'go test ./...', 'go vet ./...'], ['go test ./...'], 'go test ./...');
  const pytestConfig = info.pytestSource || ['pytest.ini', 'conftest.py'].find((file) => files.has(file));
  if (files.has('uv.lock') && files.has('pyproject.toml')) {
    const commands = pytestConfig ? ['uv sync', 'uv run pytest'] : ['uv sync'];
    add('uv.lock', commands, commands, pytestConfig && 'uv run pytest');
  } else if (pytestConfig) {
    const requirements = ['requirements.txt', 'requirements-dev.txt'].filter(file => files.has(file));
    const install = requirements.map(file => '-r ' + file);
    if (info.installPythonProject || files.has('setup.py')) install.push('-e .');
    install.push('pytest');
    const pytest = 'python -m pytest';
    const commands = ['python3 -m venv .venv', '. .venv/bin/activate', 'python -m pip install ' + install.join(' '), pytest];
    const note = 'The setup commands use a POSIX shell. In Windows PowerShell, use `py -m venv .venv` and `.\\.venv\\Scripts\\Activate.ps1` for the first two steps.';
    add(pytestConfig, commands, commands, pytest, note);
  }
  add('Gemfile', ['bundle install'], ['bundle install']);
  return groups;
}

/** Flat command list for consumers that do not need provenance. */
export function projectCommands(info = {}) {
  return [...new Set(projectCommandGroups(info).flatMap((group) => group.commands))];
}
