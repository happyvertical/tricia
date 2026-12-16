# Tricia desktop app

The [smrt app shell](https://github.com/happyvertical/smrt/tree/main/packages/app-shell) packaged
with [smrt-desktop](https://github.com/happyvertical/smrt/tree/main/packages/smrt-desktop) and
wired with `@happyvertical/smrt-product-kit/desktop` for in-app problem reporting, GitHub Releases
update awareness, and strictly opt-in redacted crash reporting (off by default, zero secrets or
DSNs in the desktop bundle). All application code comes from the published packages. This folder
holds Tricia's product identity (`smrt-desktop.json`), its icons, and the product build and launch
entries. The pinned cohort currently builds the App Shell entry.

It is a standalone pnpm project with its own lockfile, outside the repository's workspace.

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

## Upgrade smrt

Set every `@happyvertical/smrt-*` version in `package.json` to the same release, run
`pnpm install --ignore-scripts` in `apps/desktop` to refresh `pnpm-lock.yaml`, and update
`smrt_desktop_version` and the tagged workflow commit in `.github/workflows/desktop.yml`.
Renovate's custom manager in [`renovate.json`](../../renovate.json) keeps `smrt_desktop_version` in
step with `@happyvertical/smrt-desktop`.

Use a published cohort that includes the app shell's `local-help` provider chooser,
the inference package's `local-apple` entry, and desktop support for `appleFoundationModels`,
`local-llama` and `model-bank`. The desktop server imports
`@happyvertical/smrt-inference` and `@happyvertical/smrt-desktop` as direct runtime dependencies.
After repinning, verify a frozen install and the unsigned Desktop workflow from the new commit.

## Enable the Stock and orders cookbook

The cookbook build is gated by `smrt.cookbook.json` in the product configuration's `runtimeFiles`.
When upgrading to a published SMRT cohort with the native cookbook and desktop profile selector,
make these changes together:

1. Set the installer version in `apps/desktop/package.json` above the current rolling release.
   Update all SMRT pins, the desktop lockfile, third-party notices and the reusable workflow tag.
2. Set `use_package_build_script: true` on the Tricia desktop workflow call. Declare the generated
   template's build and runtime dependencies in the Tricia lockfile and add
   `smrt.cookbook.json` to the product configuration's `runtimeFiles`. Qualify any dynamic imports
   introduced by the cookbook against the bundled dependency closure.
3. Run the frozen install and `pnpm build`. The build applies the cookbook using the published
   CLI and installed package manifests, builds it against the same lockfile as App Shell, and
   stages the adapter under `build/cookbook/`. Qualify the unsigned installers before release.

The wrapper continues to launch one entry from the same working directory. That entry selects the
profile before loading either host. Existing App Shell installations keep their `runtime` data
directory. Fresh installs use the Stock and orders cookbook and a separate `cookbook-runtime`
directory, so an older installer continues to open only `runtime`. The cookbook entry uses the
bundled app directory for its generated assets and cookbook document. An ambiguous profile stops
startup. App Shell migration is tracked in [#56](https://github.com/happyvertical/tricia/issues/56).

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

When approved, the workflow builds, signs, notarizes, verifies updater signatures against
`updaterPublicKey`, and publishes the installers and `latest.json` update feed to this repository's
GitHub Releases.

### Updates and help before the hosted relay exists

Choose **Report a problem** in the owner's account menu to open Support & Privacy. Builds with
older app shells open the same page from the floating **Report a problem** button at the bottom of
the window. The page also contains the crash-reporting preference.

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
