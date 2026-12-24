# Tricia desktop app

Tricia is a standalone pnpm project with its own lockfile. This directory owns the product
identity, launcher, build and support wiring. Published SMRT packages provide the hosts and
[desktop wrapper](https://github.com/happyvertical/smrt/tree/main/packages/smrt-desktop). The
0.2.0 release setup combines [App Shell](https://github.com/happyvertical/smrt/tree/main/packages/app-shell)
and the package-owned Stock and orders cookbook in one installer. Until the cookbook build is
enabled, the ordinary build packages App Shell.

## Build

You need Node 26 and pnpm 11.

```sh
cd apps/desktop
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
```

To bundle the runtime and build an installer, follow "Building an installer" in the smrt-desktop
README. The [Desktop workflow](../../.github/workflows/desktop.yml) does this on pull requests and
`main` pushes that touch `apps/desktop` or the workflow. It builds unsigned macOS (Apple
silicon), Linux (x64) and Windows (x64) installers and runs launch smoke tests.

## Persistent local development

On macOS or Linux, start the real combined desktop host with Node 26 and pnpm 11 from the
repository root. The runner installs and builds in a private directory using the desktop lockfile
and the normal package build. It leaves the host running after the command exits.

```sh
node apps/desktop/dev.mjs start
node apps/desktop/dev.mjs status
node apps/desktop/dev.mjs open
node apps/desktop/dev.mjs refresh
node apps/desktop/dev.mjs stop
```

Visit `http://127.0.0.1:4797` in your browser. On a fresh profile, the root leads to owner
setup. The `open` command uses the desktop wrapper's normal authenticated owner-claim route to
open the app from your default browser. Its per-launch capability is kept in private local state.
`refresh` builds a new snapshot while the old host remains available, then restarts on the same
port after the build succeeds. `start` reuses the last healthy snapshot. `stop` preserves data.
The runner refuses to stop an unrelated process or bind to an occupied port.

If a browser has a separate cookie jar (for example, an embedded development browser), connect
that browser explicitly instead of reopening a stale `/setup` page:

```sh
node apps/desktop/dev.mjs access
```

Open `http://127.0.0.1:4793/` in the desired browser and choose **Request local access**. Confirm
that the displayed code matches the intended browser, then run `node apps/desktop/dev.mjs
approve-access <code>` from the local terminal. In the same browser, choose **Continue after
approval**, then **Open Tricia**. The approved request uses the desktop host's existing owner-link
handler and returns its scoped HttpOnly session cookie. The desktop launch capability stays in
private local process state. An unclaimed disposable profile can complete the standard desktop
owner bootstrap through this explicitly approved flow.

The pairing code expires after two minutes, the broker expires after five minutes, and an approved
request is consumed once. The broker stops automatically after successful access; `node
apps/desktop/dev.mjs access-stop` cancels a pending pairing without stopping Tricia. If port 4793 is
occupied, select another loopback port with `access --port <port>`.

Each checkout has its own private `~/.local/state/tricia-dev/<checkout-id>/profile` directory.
The fresh cookbook selects `cookbook-runtime`; the legacy runtime, when present, stays in
`runtime`. The runner uses an isolated home and disables desktop keychain access. It does not
inherit provider credentials. `status` prints the URL, revision, data path and private log path.
Never share the private log or server state file.

For a disposable second profile, use the same instance name for all commands and choose a
separate port:

```sh
TRICIA_DEV_INSTANCE=qa node apps/desktop/dev.mjs start --port 4799
TRICIA_DEV_INSTANCE=qa node apps/desktop/dev.mjs stop
```

To evaluate unpublished SMRT changes, first build the changed packages in an SMRT checkout based
on the pinned release. Then explicitly list the changed packages. The runner copies built
artifacts into every corresponding package instance in its private frozen installation. Its
published package manifests and Tricia's checked-in pins and lockfile remain authoritative.

```sh
TRICIA_DEV_INSTANCE=qa node apps/desktop/dev.mjs refresh --port 4799 \
  --overlay /absolute/path/to/smrt \
  --package core --package template-sveltekit --package cli
```

Supported overlay packages are `core`, `template-sveltekit`, `cli`, `chat`, `app-shell`,
`desktop`, `ui`, `svelte`, and `secrets` (it bundles a copy of the UI messages). Build CLI after cookbook template changes because CLI embeds the generated template.
The overlay must match the published version and export map. A sealed prepared overlay may add
explicit `dist/` subpath exports only when the ledger verifies the package manifest and every new
target. Published export entries, dependencies, scripts and other package fields remain unchanged.
Refresh the QA instance first and
verify setup, activation, and restart before running the same refresh without `TRICIA_DEV_INSTANCE`
on the owner profile. A plain `refresh` returns to published package code. Keep profile data and
staged code within this development directory. The release workflow always uses the published
pins.

For a targeted development preview assembled from published package artifacts and freshly emitted
SMRT files, keep the artifact directories outside the checkout under `packages/<package-directory>`
with their original package manifests. Seal them against the actual SMRT source checkout before
refreshing. The runner verifies each requested package's SHA-256 digest and the source revision
(including uncommitted changes) before copying. When a catalog provenance ledger is present,
the runner verifies every recorded source and artifact file hash and fingerprints those exact source
files. Concurrent build scratch outside that ledger does not change the source identity. The base
commit is preserved separately. When source changes are prepared from a later checkout, the
ledger also records the published artifact base. The runner checks that base against Tricia’s
pinned SMRT revision and reports it separately from the selected source fingerprint.

```sh
node apps/desktop/dev.mjs seal-overlay \
  --overlay /absolute/path/to/smrt --prepared /absolute/path/to/artifacts \
  --package core --package template-sveltekit --package cli
TRICIA_DEV_INSTANCE=qa node apps/desktop/dev.mjs refresh --port 4799 --dev-preview \
  --overlay /absolute/path/to/smrt --prepared /absolute/path/to/artifacts \
  --package core --package template-sveltekit --package cli
```

The explicit `--dev-preview` builds the isolated preview with limited local concurrency and a
fresh frozen installation. Full documented release validation still runs independently. The
runner reports an uncommitted source fingerprint for a dirty preview. QA markers preserve the
base SMRT commit, the desktop version, and a fingerprint combining the exact Tricia commit,
sealed overlay SHA-256, and staged runtime snapshot digest. The runner separately reports the
sealed overlay SHA-256.
After the disposable instance has passed UI verification, promote its exact healthy build to the
owner instance with `node apps/desktop/dev.mjs promote --from-instance qa`. The runner copies and
checks the build snapshot before stopping the owner process. It retains the owner port and profile,
keeps QA running, and creates a verified private backup of the stopped owner data before starting
the candidate. Replacing a prior build through `refresh` uses the same rollback process. If startup fails, the runner stops the candidate and restores both data directories
before restarting the previous build. The verified backup and candidate-mutated data remain available
for recovery. An incomplete backup never permits candidate startup. If restoration cannot be verified,
the runner leaves the host stopped and reports the recovery marker and retained paths; starting or
promoting another host is blocked until that recovery is resolved.

When the integrated cookbook Local QA UI is available, open it from the account menu or press
F3, enable QA, and use F9 to record a marker. The runner supplies the built SMRT revision and
Tricia version for local markers.

## Managed local models

The native desktop sidecar registers the managed model surface after choosing the application's
profile and before loading either host. The SMRT Desktop package owns the model catalog,
fit estimates, runtime paths, and lifecycle. Tricia supplies the pinned SDK verified transfer
implementation. The published SMRT 0.79.8 build predates the managed model export and continues to
launch both profiles. With the compatible SMRT export, browser development displays the planned
candidate without registering native controls or loading the downloader. There is no hardware
allowlist: SMRT offers a model on any supported platform where it is estimated to fit. The App
Shell's Ask Help chooser enables Qwen4 only when the native control is registered. It answers through
that control, so Ask Help and the assistant take turns on the one local model that can run.

### Desktop mode for development

`--desktop` on `start` or `refresh` is a development aid that runs the Node host with the same
privileged signal the native wrapper gives its sidecar (`SMRT_DESKTOP_KEYCHAIN=1`, alongside the
owner-link secret, loopback `HOST`/`ORIGIN` and absolute `SMRT_DATA_DIR` the runner always sets).
The managed model control then registers and passes SMRT's own desktop-origin check. It is still
viewed in a browser. It is not the native window, the signed app, or the wrapper's supervisor.

The overlay must be sealed first, and all nine packages are overlaid. A plain boot does not
create the file key store (`.smrt-keys-cookbook-runtime`); SMRT creates the key lazily when the
first browser session is established, so `start --desktop` straight after `refresh` is refused.
Establish a session once in plain mode, then stop and relaunch:

```sh
node apps/desktop/dev.mjs seal-overlay --overlay /absolute/path/to/smrt \
  --prepared /absolute/path/to/artifacts \
  --package core --package template-sveltekit --package cli --package svelte --package chat \
  --package app-shell --package desktop --package ui
export TRICIA_DEV_INSTANCE=desk
node apps/desktop/dev.mjs refresh --port 4802 --dev-preview \
  --overlay /absolute/path/to/smrt --prepared /absolute/path/to/artifacts \
  --package core --package template-sveltekit --package cli --package svelte --package chat \
  --package app-shell --package desktop --package ui
node apps/desktop/dev.mjs start        # plain boot (refresh already starts it; skip if running)
node apps/desktop/dev.mjs access       # then open the printed broker URL and request access
node apps/desktop/dev.mjs approve-access <code>
# In the browser: Continue after approval, then Open Tricia once.
node apps/desktop/dev.mjs stop
node apps/desktop/dev.mjs start --desktop
```

Limits:

- Named instances only. The default owner instance also needs `--allow-default-instance`. The mode
  applies to that launch only; `status` reports it, and plain `start`, `refresh` and `promote`
  always start without it.
- The OS keychain is never used. With the signal set, SMRT would keep the secrets key under the
  real `smrt-vault.tricia` keychain service. The runner therefore refuses any profile whose data
  root lacks an existing private file key store or has keychain-sealed items, which keeps SMRT on
  file custody. A plain file copy of another profile is refused by SMRT installation custody;
  start a fresh instance once without the mode instead.
- The published SMRT 0.79.8 has no managed model export, so the mode needs a compatible overlay.
- The Mac's built-in AI needs the helper the packaged app compiles. On an Apple silicon Mac with a
  Swift toolchain, desktop mode compiles the build's own smrt-desktop source with the packaged
  flags into `<instance>/apple-bridge`, verifies it and passes `SMRT_DESKTOP_APPLE_BRIDGE`. It
  recompiles only when the source or flags change. Otherwise the host starts without that choice
  and says why in one line. `status` shows the helper's SHA-256. The first compile can add a
  little time to the start. The overlay does not replace that Swift source, so an unpublished
  change to it is not picked up.
- The runner never installs the llama.cpp runtime or a model. With a compatible overlay, the
  owner's download in Connect AI fetches both after licence acceptance. The runner sets
  `SMRT_DATA_DIR=<profile>/runtime`, but `cookbook-server.js` then calls `selectDesktopProfile`,
  which re-points `SMRT_DATA_DIR` at `<profile>/cookbook-runtime` before the cookbook host
  registers the managed model. The runtime therefore lands in
  `<profile>/cookbook-runtime/llama-runtime`, and models in `model-bank-v1` beside it. Do not place
  anything under `<profile>/runtime`: once the profile marker says `new`, a non-empty legacy root
  makes the selector throw `selection-conflict` and the host will not start. Files under
  `cookbook-runtime` do not affect profile selection, which is decided by the marker and the legacy
  root. A model is refused only when its platform is unsupported or it does not fit the computer's
  memory or disk.

## Pin and build the release

Use the published SMRT release that contains both the runtime-composed Stock and orders template
and the desktop profile selector with consumer build support. The upstream qualification used SDK
0.124.3. Install the dependency closure from Tricia's desktop lockfile.

1. Set the desktop package version for the release. Pin all direct `@happyvertical/smrt-*`
   dependencies to the same published SMRT version, including the template's build and runtime
   dependencies. Include the model-provider closure of every supported cookbook, including
   indirect providers such as Places for Events. Refresh `pnpm-lock.yaml` and the third-party
   notices. The build registers these providers in the generated cookbook project even when the
   starter selects only Stock and orders. The `cookbook-provider-closure.test.mjs` test checks
   the generated host’s installed manifests, recipe models and provider dependencies.
2. Set `smrt_desktop_version` to that version and pin the reusable Desktop workflow to its tagged
   commit. Set `use_package_build_script: true` so the packaging workflow runs the combined build.
3. Include `smrt.cookbook.json` in the product configuration's `runtimeFiles` to enable the cookbook.
   Run the frozen install and `pnpm build`. The build composes the cookbook from installed package
   manifests and stages its adapter in `build/cookbook/` beside the App Shell build. Verify the
   packaged runtime dependencies and acknowledged dynamic imports.

The [Renovate manager](../../renovate.json) tracks the desktop workflow version alongside
`@happyvertical/smrt-desktop`.

Before signing, qualify an unsigned installer with disposable fresh and populated App Shell
profiles. Verify the fresh Stock and orders workbook review and explicit approval, restart and
reopen both profiles, and check each support entry. Use the release guide and repeat the upgrade
check with the prior public installer and the signed candidate. [Release guide](../../docs/releasing.md)

## Profiles and storage

The single desktop launcher selects the profile before loading either application host. Existing
App Shell profiles keep their records in `runtime`. Fresh Stock and orders profiles use
`cookbook-runtime` under the same app-data parent. Older installers continue to read only
`runtime`. Profile conflicts stop startup. The bundled product keeps the same `tricia` product
ID, `com.happyvertical.tricia` bundle ID and update signing key. [Migration tracking](https://github.com/happyvertical/tricia/issues/56)

## Backup, phone access and optional hosted services

Tricia needs no cloud. Backup and phone access come from the App Shell in the pinned SMRT release,
and Tricia adds no screens or code for them. `smrt-desktop.json` names no hosted service:

- No `vault`. The Backup screen offers **Nowhere** (the default) or **A folder**; the hosted vault
  is not listed. Nothing is backed up until the person picks a folder and confirms a recovery code.
- No `relay`. Phone access is off until the person turns it on, then works on the home network or
  the person's own tailnet. The relay ("away from home") block is not shown.

`test/optional-services.test.mjs` holds both defaults. To offer a hosted service once one exists,
add `"vault": { "url": "https://…" }` or `"relay": { "url": "wss://…/" }` to `smrt-desktop.json`
(the bundler passes them to the app as `SMRT_APP_SHELL_VAULT_URL` and `SMRT_APP_SHELL_RELAY_URL`)
and update that test. An address alone offers nothing: the vault also needs
`installVaultBackupHost` from `@happyvertical/smrt-app-shell/vault-backup` called before the shell
starts, and each service needs its feature (`backup.vault`, `remote.access`) granted by a
registered entitlement source. A service that is configured but unreachable must never block
writes, sign the person out or stop the app from starting.

Limits in the pinned release:

- Both screens exist only in App Shell profiles (`runtime`). A fresh install selects Stock and
  orders (`cookbook-runtime`), whose host has no Backup or Phone access screen and answers 404 at
  `/settings/backup`, `/settings/phone-access` and `/api/mobile/`. A backup therefore cannot be
  restored onto a fresh install
  ([smrt#6480](https://github.com/happyvertical/smrt/issues/6480)).
- A paired phone gets a session and nothing else: there are no `/api/mobile/*` data routes
  ([smrt#6455](https://github.com/happyvertical/smrt/issues/6455)).
- The hosted relay package does not load under Node in SMRT 0.80.5 to 0.80.8
  ([smrt#6481](https://github.com/happyvertical/smrt/issues/6481)), so phone access through a
  relay is untested. Do not add `relay` before the pinned release carries the fix.
- Backup has no Google Drive target and no restore from another enrolled device
  ([smrt#6445](https://github.com/happyvertical/smrt/issues/6445)).

The App Shell reaches `@happyvertical/smrt-cli` at run time for the backup engine, so the product
file acknowledges two lazy imports that a desktop app never loads (`oxc-parser` from
`smrt-scanner`, `googleapis-common` from `@googleapis/drive`); drop them when
[smrt#6461](https://github.com/happyvertical/smrt/issues/6461) removes the dependency. The cookbook
template requires `@happyvertical/smrt-access-relay` as a direct pin in the same cohort.

## Release

Before merging, verify CI and the unsigned Desktop jobs on the PR head. Merging triggers another
unsigned build. To publish signed installers, manually run the
[Desktop workflow](../../.github/workflows/desktop.yml) from `main` with `release` ticked. It fails
closed unless every release input is present:

- Product identity in `smrt-desktop.json`: `productId` (`tricia`), `bundleId`
  (`com.happyvertical.tricia`), `displayName` (`Tricia`), and `updaterPublicKey` (minisign key ID
  `9100CCAB173F4804`). Note that `bundleId` cannot be changed cleanly once people have installed the
  first release.
- Protected `desktop-release` GitHub environment (`main` only, required reviewer, no admin bypass)
  holding `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
  `APPLE_PASSWORD`, `APPLE_TEAM_ID`, `TAURI_SIGNING_PRIVATE_KEY`, and
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

The approved release workflow publishes a signed and notarized macOS DMG, a signed and
timestamped Windows setup EXE, and an unsigned Linux DEB. It verifies the macOS and Windows
updater payloads against `updaterPublicKey` and publishes them with `latest.json` on the
[rolling desktop release](https://github.com/happyvertical/tricia/releases/tag/desktop-latest).

### Updates and help before the hosted relay exists

Stock and orders opens **Support & Privacy** from the owner account menu. App Shell uses the
account menu when supported by the bundled shell, with a **Report a problem** link in the
normal page flow as the fallback. The page includes the opt-in crash-reporting preference.

The hosted relay (`/api/support`, `/api/desktop-errors`) may not exist at first launch. Update
awareness does not need it: it reads the Tauri `latest.json` published to the rolling
`desktop-latest` prerelease
(`https://github.com/happyvertical/tricia/releases/download/desktop-latest/latest.json`; override
with `TRICIA_UPDATE_FEED_URL`). When the relay is unreachable or unconfigured, Support & Privacy
shows links to GitHub Discussions (Q&A) and GitHub Issues plus a copyable block with only the app
version and platform. When the relay works, the in-app report flow is unchanged.

### Release event to Work

Publishing a GitHub release runs the
[Work Release Events workflow](../../.github/workflows/work-release-events.yml), which sends a
signed `package-publish` event (product `tricia`, version from the tag, changelog from the release
notes, release URL) to Work's `/api/public/release-events`. Work drafts a social post for the
owner's approval queue. The workflow never fails a release and skips with a notice when the
`WORK_RELEASE_EVENT_SECRET` Actions secret is absent; the owner adds that secret. Releases created
by another workflow with the default `GITHUB_TOKEN` do not trigger it, so run it manually with the
tag. Test the sender with `node --test scripts/` from the repository root.

The icons are her face as the app icon, written by `node tools/brand-assets/generate.mjs` (see
[tools/brand-assets](../../tools/brand-assets/README.md)).
