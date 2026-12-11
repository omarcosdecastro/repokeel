/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

// Names and scripts come from the detector. Only link known destinations and
// command names selected by projectCommandGroups, never a shell body.
function explainCommand(group) {
  if (!group) return;
  const task = group.quickStart.at(-1).split(' ').at(-1);
  switch (group.source) {
    case 'package.json': return `${group.quickStart[0].split(' ')[0]} installs dependencies and runs the ${task} script in package.json`;
    case 'Makefile': return `Make runs the ${task} target in Makefile`;
    case 'go.mod': return 'Go tests the packages under the module root defined by go.mod';
    case 'Cargo.toml': return 'Cargo builds and tests the targets selected by Cargo.toml';
    case 'Package.swift': return 'Swift builds the package described in Package.swift';
    case 'Gemfile': return 'Bundler installs the gems listed in Gemfile';
    case 'uv.lock': return 'uv syncs the project environment using uv.lock';
    case 'pyproject.toml':
    case 'pytest.ini':
    case 'conftest.py':
    case 'requirements-dev.txt':
    case 'requirements.txt': return `Quick Start prepares a virtual environment and runs pytest (see ${group.source})`;
  }
}

export function readmeTour(evidence, quickStart) {
  const dirs = new Set(evidence.topDirs);
  const docs = new Set(evidence.docFiles);
  const highlights = [];
  const steps = [];
  const example = ['examples', 'samples', 'demo'].find(dir => dirs.has(dir));
  if (example) highlights.push({ text: 'Browse examples', path: example + '/' });
  const guides = [['usage.md', 'Read the usage guide'], ['getting-started.md', 'Get started'],
    ['tutorial.md', 'Follow the tutorial'], ['api.md', 'Look up the API']];
  const guide = guides.find(([file]) => docs.has(file));
  if (guide) highlights.push({ text: guide[1], path: 'docs/' + guide[0] });

  const extra = quickStart?.commands.filter(command => !quickStart.quickStart.includes(command));
  if (extra?.length) highlights.push({ text: 'Other commands include ' + extra.slice(0, 2).join(' and '), path: quickStart.source });
  if (evidence.hasWorkflows) highlights.push({ text: 'Inspect GitHub Actions workflows', path: '.github/workflows/' });
  if (docs.has('architecture.md')) highlights.push({ text: 'Explore the architecture', path: 'docs/architecture.md' });

  const explanation = explainCommand(quickStart);
  if (explanation) steps.push({ text: explanation, path: quickStart.source });
  const entry = ['bin', 'cli', 'cmd'].find(dir => dirs.has(dir));
  if (entry) steps.push({ text: `Explore command entry points in ${entry}/`, path: entry + '/' });
  const source = ['src', 'packages', 'internal', 'lib', 'app', 'apps', 'pkg', 'crates', 'server', 'client', 'web', 'api'].find(dir => dirs.has(dir));
  if (source) steps.push({ text: `Read the implementation in ${source}/`, path: source + '/' });
  const tests = evidence.testPaths?.[0];
  if (tests) {
    const target = highlights.length || steps.length < 2 ? steps : highlights;
    target.push({ text: `Check expected behavior in ${tests}/`, path: tests + '/' });
  }
  return { highlights, howItWorks: steps.length >= 2 ? steps : [] };
}
