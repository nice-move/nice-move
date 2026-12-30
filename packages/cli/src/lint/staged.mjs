import { access, readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { getPkg } from 'settingz';

import { getConfig } from './get-config.mjs';

const CONFIG_FILES = [
  'lint-staged.config.mjs',
  'lint-staged.config.cjs',
  'lint-staged.config.js',
  'lint-staged.config.json',
  '.lintstagedrc.json',
  '.lintstagedrc.mjs',
  '.lintstagedrc.cjs',
  '.lintstagedrc.js',
];

function getDependencies() {
  const devDependencies = getPkg('devDependencies');

  const isPrettier = 'prettier' in devDependencies;
  const isEslint = 'eslint' in devDependencies;
  const isStylelint = 'stylelint' in devDependencies;
  const isGarou = 'garou' in devDependencies;

  return {
    garou: isGarou,
    stylelint: isStylelint,
    eslint: isEslint,
    prettier: isPrettier,
  };
}

async function exists(path) {
  try {
    await access(path);

    return true;
  } catch {
    return false;
  }
}

async function loadConfigFile(path) {
  if (extname(path) === '.json') {
    return JSON.parse(await readFile(path, 'utf8'));
  }

  const { default: loaded } = await import(pathToFileURL(resolve(path)).href);
  const config =
    typeof loaded === 'function' ? await loaded(dirname(path)) : loaded;

  return config;
}

export async function loadProjectConfig(cwd = process.cwd(), configPath) {
  if (configPath) {
    return loadConfigFile(resolve(cwd, configPath));
  }

  let dir = resolve(cwd);

  for (;;) {
    for (const file of CONFIG_FILES) {
      const path = join(dir, file);

      if (await exists(path)) {
        return loadConfigFile(path);
      }
    }

    const pkgPath = join(dir, 'package.json');

    if (await exists(pkgPath)) {
      const { 'lint-staged': config } = JSON.parse(
        await readFile(pkgPath, 'utf8'),
      );

      return config;
    }

    const parent = dirname(dir);

    if (parent === dir) {
      return undefined;
    }

    dir = parent;
  }
}

export function mergeConfig(defaultConfig, projectConfig) {
  return projectConfig ? { ...defaultConfig, ...projectConfig } : defaultConfig;
}

async function linter({ configPath, ...options } = {}) {
  const { default: lintStaged } = await import('lint-staged');

  const dependencies = getDependencies();
  const projectConfig = await loadProjectConfig(process.cwd(), configPath);
  const config = mergeConfig(getConfig(dependencies), projectConfig);

  return lintStaged({
    allowEmpty: true,
    concurrent: true,
    config,
    cwd: process.cwd(),
    debug: false,
    hideAll: false,
    hidePartiallyStaged: true,
    hideUnstaged: false,
    quiet: false,
    relative: false,
    stash: true,
    ...options,
  });
}

export function staged(cli) {
  cli.command(
    'staged',
    'Lint and format git staged files',
    (yargs) =>
      yargs
        .option('hide-all', {
          type: 'boolean',
          default: false,
          describe:
            'Hide all unstaged changes and untracked files while running tasks',
        })
        .option('hide-unstaged', {
          type: 'boolean',
          default: false,
          describe: 'Hide all unstaged changes while running tasks',
        })
        .option('hide-partially-staged', {
          type: 'boolean',
          default: true,
          describe: 'Hide unstaged changes from partially staged files',
        })
        .option('concurrent', {
          type: 'boolean',
          default: true,
          describe:
            'Run tasks concurrently (use --no-concurrent to run them serially)',
        })
        .option('config', {
          type: 'string',
          describe:
            'Path to a project lint-staged config file merged with built-in tasks',
        }),
    (argv) => {
      linter({
        concurrent: argv.concurrent,
        hideAll: argv.hideAll,
        hidePartiallyStaged: argv.hidePartiallyStaged,
        hideUnstaged: argv.hideUnstaged,
        configPath: argv.config,
      })
        .then((passed) => {
          process.exitCode = passed ? 0 : 1;
        })
        .catch((error) => {
          console.error(error);
          process.exitCode = 1;
        });
    },
  );
}
