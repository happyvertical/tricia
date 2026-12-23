# Tricia — Agent Instructions

Hindsight bank: `repo-happyvertical-tricia`

## Repository Layout

- `apps/web` (`@tricia/web`): SvelteKit 3 + Svelte 5 site for `https://tricia.happyvertical.com`. Deployed as a static build (`TRICIA_STATIC=1`) to S3 + CloudFront by `.github/workflows/deploy-site.yaml`; the node build is the hosted support/error relay, deferred until after the desktop launch (branch `later/relay-hosting` holds its container and HostedApp work). Part of the root pnpm workspace.
- `apps/desktop` (`@tricia/desktop`): Standalone pnpm project (excluded from the root workspace) packaging `@happyvertical/smrt-app-shell` with `@happyvertical/smrt-desktop`. Owns its own `pnpm-lock.yaml` and `smrt-desktop.json`.
- `apps/android`: Tricia's Android identity (`smrt-android.json`) for `@happyvertical/smrt-android-host`, which packages `apps/desktop` for a phone. Test builds only; no code and no package of its own.
- `tools/screenshots` (`@tricia/screenshots`): Playwright screenshot regenerator for `docs/screenshots`, seeded against a local `smrt-app-shell` instance.

## Invariants & Upgrade Rules

1. **Application code lives in `happyvertical/smrt`**: Do not fork or reimplement app-shell, assistant, or desktop wrapper logic here. `apps/desktop` holds only Tricia's product identity (`smrt-desktop.json`), icons, and the one-line `server.js` entry.
2. **Keep `smrt` pins in lockstep**: Every `@happyvertical/smrt-*` version in `apps/desktop/package.json`, `smrt_desktop_version` in `.github/workflows/desktop.yml`, and the tagged commit SHA on `uses: happyvertical/smrt/.github/workflows/desktop-consumer-build.yml@<sha> # vX.Y.Z` must match the same published `smrt` release.
3. **Permanent desktop identity**: `productId` (`tricia`), `bundleId` (`com.happyvertical.tricia`, also the Android `applicationId`), and `updaterPublicKey` (minisign key ID `9100CCAB173F4804`; never use the revoked `5B2587FBCE289D4F` key) are settled owner inputs. Do not replace them with placeholders or generated keys.
4. **No lifecycle scripts on desktop install**: Install `apps/desktop` with `pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts` (only `esbuild` and `protobufjs` are permitted in `allowBuilds` for bundler work).

## Validation Commands

Run all checks from the repository root (Node 26, pnpm 11) before opening or updating a pull request:

```sh
pnpm install --frozen-lockfile
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
pnpm lint
pnpm typecheck
pnpm build
pnpm --dir apps/desktop build
node "$(realpath apps/desktop/node_modules/@happyvertical/smrt-desktop/wrapper/scripts/release-preflight.mjs)" \
  --config apps/desktop/smrt-desktop.json \
  --inputs apps/desktop apps/desktop/node_modules/@happyvertical/smrt-app-cli/dist/bin/smrt-mcp-bridge.mjs
```
