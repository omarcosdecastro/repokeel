/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { lintSkillMd, projectCommands } from '../src/index.js';

const skill = (front, body = '# Body\n') => `---\n${front}\n---\n${body}`;
const ids = (text, opts) => lintSkillMd(text, opts).map((f) => f.id);
const GOOD = 'name: csv-charts\ndescription: Turns CSV files into charts. Use when the user asks for a chart from a CSV.';

test('skill files: a skill that follows the Agent Skills specification is clean', () => {
  assert.deepStrictEqual(lintSkillMd(skill(GOOD), { file: 'skills/csv-charts/SKILL.md', dirName: 'csv-charts' }), []);
  const block = 'name: csv-charts\ndescription: >\n  Turns CSV files into charts.\n  Use when asked.\nmetadata:\n  version: "1.0"';
  assert.deepStrictEqual(ids(skill(block), { dirName: 'csv-charts' }), []);
});

test('skill files: missing or broken front matter is an error', () => {
  assert.deepStrictEqual(ids('# No front matter\n'), ['SKILL_NO_FRONTMATTER']);
  assert.ok(ids(skill(`${GOOD}\nmetadata:\n\tauthor: x`)).includes('SKILL_YAML_TAB'));
  assert.deepStrictEqual(ids(skill('description: x')), ['SKILL_NAME_MISSING']);
  assert.deepStrictEqual(ids(skill('name: a')), ['SKILL_DESCRIPTION_MISSING']);
});

test('skill files: strict-YAML traps, bad names, folder mismatch and length limits', () => {
  const colon = skill('name: a\ndescription: Use when: the user asks');
  assert.deepStrictEqual(ids(colon), ['SKILL_YAML_COLON']);
  assert.deepStrictEqual(ids(skill('name: a\ndescription: "Use when: the user asks"')), []);
  for (const bad of ['CSV-Charts', '-csv', 'csv--charts', 'csv_charts', 'a'.repeat(65)]) {
    assert.ok(ids(skill(`name: ${bad}\ndescription: d`)).includes('SKILL_NAME_INVALID'), bad);
  }
  assert.deepStrictEqual(ids(skill(GOOD), { dirName: 'skill' }), ['SKILL_NAME_DIR_MISMATCH']);
  assert.deepStrictEqual(ids(skill(`name: a\ndescription: ${'x'.repeat(1025)}`)), ['SKILL_DESCRIPTION_TOO_LONG']);
  assert.deepStrictEqual(ids(skill(`name: a\ndescription: d\ncompatibility: ${'y'.repeat(501)}`)), ['SKILL_COMPATIBILITY_TOO_LONG']);
  assert.deepStrictEqual(ids(skill('name: a\ndescription: d', 'line\n'.repeat(501))), ['SKILL_BODY_LONG']);
});

test('agent files: commands come from the manifests that exist, never guessed', () => {
  assert.deepStrictEqual(projectCommands({ rootFiles: ['Package.swift', 'App.xcodeproj'] }), ['swift build', 'swift test']);
  assert.deepStrictEqual(projectCommands({ rootFiles: ['App.xcodeproj'] }), ['xcodebuild -list']);
  assert.deepStrictEqual(projectCommands({ rootFiles: ['Cargo.toml'] }), ['cargo build', 'cargo test', 'cargo clippy']);
  assert.deepStrictEqual(projectCommands({ rootFiles: ['go.mod'] }), ['go build ./...', 'go test ./...', 'go vet ./...']);
  assert.deepStrictEqual(projectCommands({ rootFiles: ['pyproject.toml', 'uv.lock', 'conftest.py'] }), ['uv sync', 'uv run pytest']);
  assert.deepStrictEqual(projectCommands({ rootFiles: ['pyproject.toml', 'pytest.ini'] }), ['python3 -m venv .venv', '. .venv/bin/activate', 'python -m pip install pytest', 'python -m pytest']);
  assert.deepStrictEqual(projectCommands({ rootFiles: ['pyproject.toml'] }), [], 'no test runner proven, none written');
  assert.deepStrictEqual(projectCommands({ scripts: { test: 'node --test' }, packageManager: 'pnpm@10', rootFiles: ['go.mod'] }),
    ['pnpm install', 'pnpm test', 'go build ./...', 'go test ./...', 'go vet ./...']);
});
