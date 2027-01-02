# Tricia — Agent Instructions

Hindsight bank: `repo-happyvertical-tricia`

## Repository Layout

- `apps/web` (`@tricia/web`): SvelteKit 3 + Svelte 5 site for `https://tricia.happyvertical.com`. Deployed as a static build (`TRICIA_STATIC=1`) to S3 + CloudFront by `.github/workflows/deploy-site.yaml`; the node build is the hosted support/error relay, deferred until after the desktop launch (branch `later/relay-hosting` holds its container and HostedApp work). Part of the root pnpm workspace.
- `apps/desktop` (`@tricia/desktop`): Standalone pnpm project (excluded from the root workspace) packaging Tricia's database-defined application builder with `@happyvertical/smrt-desktop`. The builder source, engine, worker, routes, UI, and tests live in [apps/desktop/builder](apps/desktop/builder/ORIGIN.md). Owns its own `pnpm-lock.yaml` and `smrt-desktop.json`.
- `apps/android`: Tricia's Android identity (`smrt-android.json`) for `@happyvertical/smrt-android-host`, which packages `apps/desktop` for a phone. Test builds only; no code and no package of its own.
- `tools/screenshots` (`@tricia/screenshots`): Playwright screenshot regenerator for `docs/screenshots`, seeded against a local Tricia builder instance.

## Invariants & Upgrade Rules

1. **Tricia owns the application builder**. Keep product behavior and compatibility in this repository. SMRT provides general SDK packages and the desktop wrapper. Preserve the builder's existing persistence namespace and installation data roots.
2. **Keep `smrt` package pins in lockstep**: Every `@happyvertical/smrt-*` dependency version in the desktop and builder manifests and `smrt_desktop_version` in `.github/workflows/desktop.yml` must match the same published `smrt` release. Pin `desktop-consumer-build.yml` by full commit SHA. Use the matching release tag once it includes the native runner policy. Until then, the reviewed runner-policy revision may be pinned with the v0.83.4 package cohort because it preserves that release's Linux build interface. Verify the pinned workflow and update the policy test when upgrading the pin.
3. **Permanent desktop identity**: `productId` (`tricia`), `bundleId` (`com.happyvertical.tricia`, also the Android `applicationId`), and `updaterPublicKey` (minisign key ID `9100CCAB173F4804`; never use the revoked `5B2587FBCE289D4F` key) are settled owner inputs. Do not replace them with placeholders or generated keys.
4. **No lifecycle scripts on desktop install**: Install `apps/desktop` with `pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts` (only `esbuild` and `protobufjs` are permitted in `allowBuilds` for bundler work).

## Validation Commands

Run all checks from the repository root (Node 26, pnpm 11) before opening or updating a pull request:

```sh
pnpm install --frozen-lockfile
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
pnpm lint
pnpm --dir apps/desktop lint:builder
pnpm typecheck
pnpm build
pnpm --dir apps/desktop build
pnpm --dir apps/desktop typecheck:builder
pnpm --dir apps/desktop test:builder
pnpm test
node "$(realpath apps/desktop/node_modules/@happyvertical/smrt-desktop/wrapper/scripts/release-preflight.mjs)" \
  --config apps/desktop/smrt-desktop.json \
  --inputs apps/desktop apps/desktop/node_modules/@happyvertical/smrt-app-cli/dist/bin/smrt-mcp-bridge.mjs
```
