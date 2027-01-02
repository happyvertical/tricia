# Contributing to Tricia

Thanks for helping. Please read the [Code of Conduct](CODE_OF_CONDUCT.md) first.

## Where changes belong

Tricia's application code (app shell, assistant, workbook import, desktop wrapper logic) lives in
[happyvertical/smrt](https://github.com/happyvertical/smrt). Do not fork or reimplement it here.
This repository holds the website (`apps/web`), Tricia's desktop identity and packaging
(`apps/desktop`), and the screenshot tooling (`tools/screenshots`). Framework bugs go to the
[smrt issues](https://github.com/happyvertical/smrt/issues).

## Set up

You need Node 26 and pnpm 11.

```sh
pnpm install --frozen-lockfile
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
```

`apps/desktop` must be installed with `--ignore-scripts`.

## Check your change

Run from the repository root before opening or updating a pull request:

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm --dir apps/desktop build
node "$(realpath apps/desktop/node_modules/@happyvertical/smrt-desktop/wrapper/scripts/release-preflight.mjs)" \
  --config apps/desktop/smrt-desktop.json \
  --inputs apps/desktop apps/desktop/node_modules/@happyvertical/smrt-app-cli/dist/bin/smrt-mcp-bridge.mjs
```

## Branches and pull requests

- Never push to `main`. Work on a branch and open a pull request.
- Keep your branch up to date with the remote base branch.
- Use [conventional commits](https://www.conventionalcommits.org/), for example
  `fix(web): correct download link`.
- Use a closing keyword in the pull request description: `closes #123`, `fixes #456`.
- Open pull requests as ready for review, not as drafts, and fill in the template.
- Small unrelated fixes (ten lines or fewer) may ride along; list them under "Drive-by fixes".

## smrt version pins

Every `@happyvertical/smrt-*` version in the desktop and builder manifests and
`smrt_desktop_version` in `.github/workflows/desktop.yml` must match the same published SMRT
release. The reusable workflow pin currently carries the reviewed runner-policy change ahead of
the package release. See [AGENTS.md](AGENTS.md) for the pin policy and permanent desktop identity.

## Questions

Ask in [Discussions](https://github.com/happyvertical/tricia/discussions). See
[SUPPORT.md](SUPPORT.md).
