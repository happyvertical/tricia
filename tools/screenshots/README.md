# Screenshots

Regenerates the README and landing page screenshots in `docs/screenshots` from a running smrt app
shell, in the light theme and, with `THEME=dark`, the dark theme (files get a `-dark` suffix). The data is
invented (a made-up bakery, see `seed.json`), the browser is headless Chrome at 1280 by 800, and the owner is a made-up person with an example.com address.

The script does not connect an AI account. The assistant shows as off in every screenshot.

## Steps

Both routes below run in-process on your machine. No containers are involved.

Quick route, using the published app shell that `apps/desktop` already pins (so the screenshots
match the shipped version):

```sh
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
export SMRT_DATA_DIR=<a new, empty, private folder> PORT=4796 HOST=127.0.0.1 ORIGIN=http://127.0.0.1:4796
node apps/desktop/node_modules/@happyvertical/smrt-app-shell/bin/smrt-app-shell.mjs
```

In a second terminal with the same variables, `apps/desktop/node_modules/.bin/smrt app doctor`
prints the `state` path to use below. Skip steps 1 and 2.

From a smrt checkout:

1. Build and set up the app shell from a smrt checkout, as on the
   [download page](https://tricia.happyvertical.com/download), with a new, empty, private data
   folder. Run `node ../cli/bin/smrt.js app setup` and start it with `node build`, but do not open
   the setup link yourself: the script uses it.
2. Run `node ../cli/bin/smrt.js app doctor` and note the `state` path it prints.
3. Install and capture, from the root of this repository (Chrome must be installed):

   ```sh
   pnpm install
   STATE_DIR=<the state path> pnpm --filter @tricia/screenshots capture
   ```

   Set `APP_URL` if the app is not on `http://127.0.0.1:4796`, `OUT_DIR` to write somewhere other
   than `docs/screenshots`, `ONLY=01-home,04-report` to capture some of them, or `SETUP_URL` to
   pass the one-time link directly. Run it again with `THEME=dark` against a freshly set up app for
   the dark set.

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
