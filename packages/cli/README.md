# @nice-move/cli

Frontend develop helper for frontend development.

[![npm][npm-badge]][npm-url]
[![github][github-badge]][github-url]
![node][node-badge]

[npm-url]: https://www.npmjs.com/package/@nice-move/cli
[npm-badge]: https://img.shields.io/npm/v/@nice-move/cli.svg?style=flat-square&logo=npm
[github-url]: https://github.com/nice-move/nice-move/tree/master/packages/cli
[github-badge]: https://img.shields.io/npm/l/@nice-move/cli.svg?style=flat-square&colorB=blue&logo=github
[node-badge]: https://img.shields.io/node/v/@nice-move/cli.svg?style=flat-square&colorB=green&logo=node.js

## Installation

```bash
npm install @nice-move/cli --save-dev
```

## Usage

```bash
npm exec nice-move <command>
```

## Commands

### `lint commit`

Lint git commit message.

Use [commitlint](https://commitlint.js.org/) to enforcing [conventional commits](https://conventionalcommits.org/).

```sh
#!/bin/sh

# file: .git/hooks/commit-msg

npm exec nice-move lint commit
```

The commit message file is located with `git rev-parse --git-path COMMIT_EDITMSG`, so it works in the main worktree and in linked worktrees, and from any subdirectory.

### `lint staged`

Lint and format git staged files.

Install `eslint` / `stylelint` / `prettier` / `garou` when needed:

```bash
npm install eslint stylelint prettier garou --save-dev
```

Add configurations:

```jsonc
// file: package.json
{
  "eslintConfig": {},
  "prettier": {},
  "stylelint": {},
  "garou": {}
}
```

```sh
#!/bin/sh

# file: .git/hooks/pre-commit

npm exec nice-move lint staged
```

Change a few files, then run:

```bash
git add .
npm exec nice-move lint staged
```

#### Staged-only isolation

By default only unstaged changes in partially staged files are hidden. Use `--hide-all` to make the working tree strictly equal to the index (hiding all unstaged changes and untracked files) while tasks run, then restore everything afterwards:

```sh
npm exec nice-move lint staged --hide-all
```

| Option                       | Description                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `--hide-all`                 | Hide all unstaged changes and untracked files (implies the other hide options) |
| `--hide-unstaged`            | Hide all unstaged changes, keeping untracked files                             |
| `--no-hide-partially-staged` | Disable hiding unstaged changes from partially staged files (default: enabled) |
| `--no-concurrent`            | Run tasks serially so project-wide checks run after formatting fixes           |
| `--config <path>`            | Explicit path to a project lint-staged config file                             |

#### Project-wide checks

Project tasks can be merged with the built-in ones through `lint-staged.config.mjs`, `lint-staged.config.json`, `.lintstagedrc.json`, or the `lint-staged` field in `package.json`. Built-in patterns are overridden by the same key; new patterns are appended:

```js
// file: lint-staged.config.mjs
export default {
  '*': [() => 'pnpm run lint:type', () => 'pnpm test']
};
```

Use function tasks so staged file paths are not appended to project-wide commands. Combined with `--hide-all --no-concurrent`, `lint staged` becomes the single pre-commit entry point for formatting, type-checking and tests:

```sh
#!/bin/sh

# file: .git/hooks/pre-commit
export CI=true
npm exec nice-move lint staged --hide-all --no-concurrent
```

Setting `CI=true` in the hook also prevents Vitest from silently generating missing snapshots.

## Related

- [@nice-move/init](../init)
- [@nice-move/commitlint-config](../commitlint-config)
- [@nice-move/eslint-config-base](../eslint-config-base)
- [@nice-move/eslint-config-react](../eslint-config-react)
- [@nice-move/eslint-config-vue](../eslint-config-vue)
- [@nice-move/stylelint-config](../stylelint-config)
- [@nice-move/prettier-config](../prettier-config)
