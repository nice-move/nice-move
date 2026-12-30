import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterAll, expect, it } from 'vitest';

import {
  loadProjectConfig,
  mergeConfig,
} from '../packages/cli/src/lint/staged.mjs';

const root = process.cwd();
const cheetor = pathToFileURL(
  resolve(root, 'packages/cli/node_modules/cheetor/index.mjs'),
).href;
const staged = pathToFileURL(
  resolve(root, 'packages/cli/src/lint/staged.mjs'),
).href;

function git(args: string[], cwd: string) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
    ),
    stdio: 'pipe',
  });
}

function runStaged(cwd: string, args: string[]) {
  const script = [
    `import { Cheetor } from ${JSON.stringify(cheetor)};`,
    `import { staged } from ${JSON.stringify(staged)};`,
    `new Cheetor({ version: '0.0.0', bin: 'nice-move' }, import.meta.url)`,
    `  .command('lint', 'Lint', (cli) => staged(cli))`,
    `  .setup();`,
  ].join('\n');

  return execFileSync(
    process.execPath,
    ['--input-type=module', '-e', script, '_', 'lint', 'staged', ...args],
    { cwd, encoding: 'utf8', stdio: 'pipe' },
  );
}

const dirs: string[] = [];

function makeDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix));

  dirs.push(dir);

  return dir;
}

afterAll(() => {
  for (const dir of dirs) {
    rmSync(dir, { force: true, recursive: true });
  }
});

const check = () => 'pnpm test';

it('should merge project config with built-in config', () => {
  const defaultConfig = { '*.js': ['prettier -w -u'] };
  const projectConfig = {
    '*.js': ['eslint --fix'],
    '*': [check],
  };
  const merged = mergeConfig(defaultConfig, projectConfig);

  expect(Object.keys(merged)).toEqual(['*.js', '*']);
  expect(merged['*.js']).toEqual(['eslint --fix']);
  expect(merged['*'][0]()).toBe('pnpm test');
  expect(mergeConfig(defaultConfig, undefined)).toBe(defaultConfig);
});

it('should load project config from package.json, config files, or --config', async () => {
  const dir = makeDir('nice-move-staged-config-');

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      'lint-staged': { '*.md': ['echo pkg'] },
    }),
  );

  expect(await loadProjectConfig(dir)).toEqual({ '*.md': ['echo pkg'] });

  writeFileSync(
    join(dir, 'lint-staged.config.mjs'),
    "export default { '*': [() => 'echo custom'] };\n",
  );

  const fromFile = await loadProjectConfig(dir);

  expect(Object.keys(fromFile)).toEqual(['*']);
  expect(fromFile['*'][0]()).toBe('echo custom');

  writeFileSync(
    join(dir, 'custom.config.json'),
    JSON.stringify({ '*.json': ['echo explicit'] }),
  );

  expect(await loadProjectConfig(dir, 'custom.config.json')).toEqual({
    '*.json': ['echo explicit'],
  });

  const empty = makeDir('nice-move-staged-empty-');

  writeFileSync(join(empty, 'package.json'), '{}');

  expect(await loadProjectConfig(empty)).toBeUndefined();
});

it('should hide unstaged changes and untracked files with --hide-all and restore them', () => {
  const repo = makeDir('nice-move-staged-hide-all-');

  git(['init', '--quiet'], repo);
  git(['config', 'core.autocrlf', 'false'], repo);
  git(['config', 'user.email', 'nice-move@example.com'], repo);
  git(['config', 'user.name', 'nice-move'], repo);

  writeFileSync(join(repo, 'package.json'), '{}\n');
  writeFileSync(join(repo, 'staged.txt'), 'staged\n');
  writeFileSync(join(repo, 'unstaged.txt'), 'unstaged\n');
  writeFileSync(
    join(repo, 'lint-staged.config.mjs'),
    "export default { '*': [() => 'node check.mjs'] };\n",
  );
  writeFileSync(
    join(repo, 'check.mjs'),
    `${[
      "import { existsSync, readFileSync } from 'node:fs';",
      "if (readFileSync('staged.txt', 'utf8').trim() !== 'staged-update') process.exit(1);",
      "if (readFileSync('unstaged.txt', 'utf8').trim() !== 'unstaged') process.exit(1);",
      "if (existsSync('untracked.txt')) process.exit(1);",
    ].join('\n')}\n`,
  );

  git(['add', '.'], repo);
  git(['commit', '--quiet', '-m', 'chore: init'], repo);

  writeFileSync(join(repo, 'staged.txt'), 'staged-update\n');
  git(['add', 'staged.txt'], repo);
  writeFileSync(join(repo, 'unstaged.txt'), 'unstaged-dirty\n');
  writeFileSync(join(repo, 'untracked.txt'), 'untracked\n');

  expect(() =>
    runStaged(repo, ['--hide-all', '--no-concurrent']),
  ).not.toThrow();
  expect(readFileSync(join(repo, 'staged.txt'), 'utf8').trim()).toBe(
    'staged-update',
  );
  expect(readFileSync(join(repo, 'unstaged.txt'), 'utf8').trim()).toBe(
    'unstaged-dirty',
  );
  expect(readFileSync(join(repo, 'untracked.txt'), 'utf8').trim()).toBe(
    'untracked',
  );
});
