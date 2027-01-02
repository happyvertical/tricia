# Tricia desktop cookbook composition proof

Tricia opens fresh and existing App Shell installations in the application
builder under `runtime`. A previously selected Stock and orders Cookbook
profile continues to open through the compatibility adapter in its own
`cookbook-runtime` under the same parent. Profile migration is tracked in
[#56](https://github.com/happyvertical/tricia/issues/56).

This directory exercises the layout of the combined output with fixture files. The test uses fresh
temporary directories and does not start a runtime. The fixture emits build files and a cookbook
document only. The regular [desktop build](../README.md) stages both hosts.

```sh
node --test apps/desktop/test/production-composition.test.mjs
```

| Requirement                                                                         | Fixture evidence                                                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Desktop entry and licenses coexist with the adapter-node handler, client and server | Builds are placed under `build/` and `build/cookbook/`. The test verifies the original input is preserved.                     |
| The app root contains the operator's cookbook document                              | `smrt.cookbook.json` is copied to the app root and no dependencies or desktop configuration are copied from the generated app. |
| Invalid inputs cannot replace a valid stage                                         | Missing layout, symlinks, a collision with the legacy namespace, an output within an input and an existing output all fail.    |

## Compatibility adapter

The fixture above models the original staging layout. The current
[desktop build](../build.mjs) compiles the [Stock and orders source](../stock-orders/ORIGIN.md)
against the frozen desktop dependencies. The recipe is now a build input only.
Keep the adapter handler, client and server together under `build/cookbook/`.
Use the [launch rehearsal](../README.md) to verify real profiles and backups.

The reusable Desktop workflow calls `pnpm --dir "$APP_DIR" exec smrt app build` before it bundles. A
change limited to the app's `package.json` build script cannot compose the workflow's installer.
Set the published workflow input `use_package_build_script: true` when enabling the cookbook. The
desktop bundler copies the built tree recursively and installs production dependencies from the
consumer's lockfile. Reconcile the QA wrapper's separately acknowledged dynamic imports against the
actual packaged dependency closure when qualifying the combined build.

The entry uses the wrapper's original `SMRT_DATA_DIR` when there is no
Cookbook profile marker. An existing marker goes through the published profile
selector and its custody checks. A Cookbook root without its marker fails
closed. The launcher assigns the selected data directory before loading the
host.

The selected cookbook handler owns the existing desktop health, owner-link, and MCP routes.
Use the desktop supervisor's port and loopback origin. Set the adapter origin and request-size limit
before loading the handler. Reuse the Tricia Support & Privacy integration and product configuration.
The QA wrapper at Tricia commit `51788207d5` established this handler and lifecycle shape. Production
uses its normal keychain, relay, updater feed, bundle identity and signing configuration.

Before shipping a qualified artifact, verify fresh builder, populated App Shell,
and established Cookbook profiles across first launch and restart. Exercise missing or ambiguous profile evidence, then run an older
App Shell installer against the same profile parent and verify it cannot open cookbook data. Verify
owner approval, stock receipt, sales and purchase flows, the support affordance, updater preflight,
and valid release signatures with the normal desktop release workflow.
