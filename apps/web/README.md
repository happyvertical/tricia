# @tricia/web

The Tricia website and hosted support/error relay (`https://tricia.happyvertical.com`),
built on SvelteKit 3, Svelte 5, `@sveltejs/adapter-node`, and `@happyvertical/smrt-product-kit`.

## Run it

From the repository root (Node 26, pnpm 11):

```sh
pnpm install
pnpm dev                          # dev server
pnpm test                         # unit and relay route tests
pnpm typecheck                    # svelte-kit sync + svelte-check
pnpm build                        # writes Node server to apps/web/build
```

## Features & Environment Bindings

Every product-kit feature is disabled when its variables are unset:

- **In-app support relay (`/api/support/[...path]`):** Powered by
  `@happyvertical/smrt-product-kit/support`. Configured via `WORK_SUPPORT_URL`,
  `WORK_SUPPORT_PRODUCT_KEY`, and `WORK_SUPPORT_SECRET` (`support` binding).
  Admin routes are not mounted; desktop installs use guest sessions.
- **Opt-in desktop error relay (`POST /api/desktop-errors`):** Rate-limited
  endpoint accepting only already-redacted `DesktopErrorReport` payloads from
  `@happyvertical/smrt-product-kit/desktop` and forwarding them server-side when
  `GLITCHTIP_DSN` is set. No DSN or secret is ever embedded in `apps/desktop`.
- **Hosted error reporting (`hooks.server.ts`, `hooks.client.ts`):** Powered by
  `@happyvertical/smrt-product-kit/errors` (`GLITCHTIP_DSN`, `PUBLIC_GLITCHTIP_DSN`,
  `errors` binding). Sends only redacted exceptions (`sendDefaultPii: false`).
- **Cookieless page-view analytics (`+layout.server.ts`, `+layout.svelte`):**
  Powered by `@happyvertical/smrt-product-kit/analytics` (`MATOMO_URL`,
  `MATOMO_SITE_ID`, or `PUBLIC_MATOMO_URL`, `PUBLIC_MATOMO_SITE_ID`, `analytics`
  binding). Reports static route templates only, with no cookies.
- **Health check (`GET /healthz`):** Readiness/liveness endpoint for hosted deployments.

## Output

Two build modes, selected by `TRICIA_STATIC`:

- **Static (`pnpm build:static`, i.e. `TRICIA_STATIC=1`)**: uses
  `@sveltejs/adapter-static` and prerenders every page into `apps/web/build`
  (`index.html`, `docs/`, `download/`, `about/`, `support/`, `changelog/`,
  `sitemap.xml`, `robots.txt`, plus `static/` assets). Server-only routes
  (`api/support/*`, `api/desktop-errors`, `healthz`) are skipped
  (`prerender = false`, `strict: false`). `404.html` is the SPA fallback: point
  CloudFront's 404/403 custom error response at `/404.html`, and the client
  router renders `+error.svelte`.
- **Node (`pnpm build`, default)**: uses `@sveltejs/adapter-node` and writes the
  server to `apps/web/build` (`node apps/web/build`), defaulting
  `BODY_SIZE_LIMIT` to `15728640` (15 MiB) so screenshot attachments up to the
  support kit's 14 MiB request cap succeed. This is the build that hosts the
  support and desktop error relay.

All pages use trailing slashes.

## Deployment

Launch is desktop-first: `tricia.happyvertical.com` is the static build
published to S3 + CloudFront by `.github/workflows/deploy-site.yaml` on pushes
to `main` that touch the site (it fails loudly if `build/index.html` is
missing). The hosted relay (node build, container image) is deployed
separately later.
