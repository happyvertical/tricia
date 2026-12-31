# Screenshots

Regenerates the README and landing page screenshots in `docs/screenshots` from a running Tricia
builder, in the light theme and, with `THEME=dark`, the dark theme (files get a `-dark` suffix). The data is
invented (a made-up bakery, see `seed.json`), the browser is headless Chrome at 1280 by 800, and the owner is a made-up person with an example.com address.

The script does not connect an AI account. The assistant shows as off in every screenshot.

## Steps

Build the Tricia desktop project and start the local builder from the repository root. Use a
new, empty private data folder and leave the setup link for the screenshot script.

```sh
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
pnpm --dir apps/desktop build
export SMRT_DATA_DIR="/absolute/path/to/empty-private-folder"
export PORT=4796 HOST=127.0.0.1 ORIGIN=http://127.0.0.1:4796
node apps/desktop/builder/bin/smrt-app-shell.mjs
```

In a second terminal at the repository root, set the same variables and run
`apps/desktop/node_modules/.bin/smrt app doctor`. Use the printed `state` path
and install Chrome before capturing:

```sh
pnpm install
STATE_DIR="/the/printed/state/path" pnpm --filter @tricia/screenshots capture
```

Set `APP_URL` for a custom port, `OUT_DIR` for another output directory, `ONLY=01-home,04-report`
for a subset, or `SETUP_URL` to pass the one-time link directly. Run again with `THEME=dark`
against a freshly set up app for the dark set.

The script refuses an `APP_URL` that is not localhost or 127.0.0.1, because it writes seed data into
the app. Set `ALLOW_REMOTE_APP=1` only for a throwaway app that you own.

The setup link works once, so each run needs a freshly set up app with an empty data folder. Do not
commit or share the link. Look at every image before committing it.

## Landing page copies

The landing page serves `01-home`, `04-report` and `05-changes-waiting` (light and dark) from
`apps/web/static/screenshots`. After regenerating, copy those six files there; a test fails when
they drift from `docs/screenshots`.

## What it captures

Home, workbook import, the orders list and form, a report, the Changes waiting page and the
history. The Approvals page is not captured: with smrt 0.76.1 it returns an error once a template
import has been applied (happyvertical/smrt#6059). Add it back when that is fixed.
