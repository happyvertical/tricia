# Tricia desktop cookbook composition proof

The production design packages App Shell and the Stock and orders cookbook in one desktop app. An
existing App Shell profile keeps using `runtime`. A fresh cookbook profile uses `cookbook-runtime`
under the same parent. The separate data roots keep an older Tricia binary confined to the legacy
directory. Migration of legacy data is tracked separately in [#56](https://github.com/happyvertical/tricia/issues/56).

This directory exercises the layout of the combined output with fixture files. The test uses fresh
temporary directories and does not start a runtime. The fixture emits build files and a cookbook
document only. Regular desktop builds still use App Shell on the pinned 0.79.1 cohort.

```sh
node --test apps/desktop/test/production-composition.test.mjs
```

| Requirement                                                                         | Fixture evidence                                                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Desktop entry and licenses coexist with the adapter-node handler, client and server | Builds are placed under `build/` and `build/cookbook/`. The test verifies the original input is preserved.                     |
| The app root contains the operator's cookbook document                              | `smrt.cookbook.json` is copied to the app root and no dependencies or desktop configuration are copied from the generated app. |
| Invalid inputs cannot replace a valid stage                                         | Missing layout, symlinks, a collision with the legacy namespace, an output within an input and an existing output all fail.    |

## Published cohort required

Public SMRT 0.79.0 includes the CLI's bundled cookbook template, but its template lacks the native
recipe host and its `@happyvertical/smrt-products` package lacks the `./stock-setup` export. Its
`@happyvertical/smrt-desktop` package also lacks the `./profile` API. Qualify the first published SMRT
cohort containing both the native Stock and orders template and its package manifests from
[SMRT #6272](https://github.com/happyvertical/smrt/issues/6272) and the desktop profile selector.
Use the same published version across the Tricia desktop manifest, locks and the tagged reusable
workflow. Refresh third-party notices from the combined production dependencies.

Generate the cookbook app with the qualified cohort's bundled template:

```sh
smrt cookbook apply <document> <project-dir> --runtime-composition --no-install
```

Starting with [SMRT #6298](https://github.com/happyvertical/smrt/pull/6298), the bundled template
defaults to app-owned `smrt.application.json`. Tricia passes `--runtime-composition` to retain
`smrt.cookbook.json` as the composition source for the native Stock and orders wizard. Use the
Stock and orders document from the qualified upstream release, set
`"smrtNativeProfile": "stock-market"` in the generated manifest, and build with adapter-node from
a frozen, scripts-disabled install. Keep the generated adapter handler
and its relative client and server directories together at `build/cookbook/`. Add
`smrt.cookbook.json` to the desktop product config's `runtimeFiles` for copying to the bundled app
root. Ensure every external runtime dependency in the generated app resolves from the combined
desktop project's own production lockfile. The build passes each direct SMRT dependency's public
`./manifest.json` export to the CLI, including exports under nested paths such as `dist/lib/`.
A declared export must resolve inside its installed package. Keep compiler-only dependencies
out of the production closure.

The reusable Desktop workflow calls `pnpm --dir "$APP_DIR" exec smrt app build` before it bundles. A
change limited to the app's `package.json` build script cannot compose the workflow's installer.
Set the published workflow input `use_package_build_script: true` when enabling the cookbook. The
desktop bundler copies the built tree recursively and installs production dependencies from the
consumer's lockfile. Reconcile the QA wrapper's separately acknowledged dynamic imports against the
actual packaged dependency closure when qualifying the combined build.

The single desktop entry must call `selectDesktopProfile` from
`@happyvertical/smrt-desktop/profile` before it imports either host. Use
`resolveApplicationId({ sourceRoot, explicitId: process.env.SMRT_APP_ID })` from SMRT App Runtime to
derive the same identity as both hosts. The bundled sidecar manifest already supplies the product
ID as `SMRT_APP_ID`. Use the launcher working directory as `sourceRoot`, the supervisor's `SMRT_DATA_DIR` as
`legacyDataDirectory`, and `newDirectoryName: 'cookbook-runtime'`. Assign the returned `dataDirectory` to
`SMRT_DATA_DIR` before the selected import. Keep the existing launcher working directory for App Shell. The
cookbook changes to the bundled app root before loading the generated handler. Selection or startup errors must stop the launch before it can open the other
profile.

The selected cookbook handler owns the existing desktop health, owner-link, and MCP routes.
Use the desktop supervisor's port and loopback origin. Set the adapter origin and request-size limit
before loading the handler. Reuse the Tricia Support & Privacy integration and product configuration.
The QA wrapper at Tricia commit `51788207d5` established this handler and lifecycle shape. Production
uses its normal keychain, relay, updater feed, bundle identity and signing configuration.

Before shipping a qualified artifact, verify disposable fresh and populated legacy profiles across
first launch and restart. Exercise missing or ambiguous profile evidence, then run an older
App Shell installer against the same profile parent and verify it cannot open cookbook data. Verify
owner approval, stock receipt, sales and purchase flows, the support affordance, updater preflight,
and valid release signatures with the normal desktop release workflow.
