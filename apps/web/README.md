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

`pnpm build` writes the Node server to `apps/web/build` (`node apps/web/build`),
defaulting `BODY_SIZE_LIMIT` to `15728640` (15 MiB) so screenshot attachments up
to the support kit's 14 MiB request cap succeed without hitting adapter-node's
512 KiB default.
Pages are `/`, `/download/`, and `/docs/` (with `/docs/#privacy`), all with trailing slashes.

## Deployment

The site is a Node app published as a container image, not a static bundle.
After CI passes on `main`, `.github/workflows/publish-container.yml` publishes
`ghcr.io/happyvertical/tricia-web:<sha>` (see the root `Dockerfile`). It runs as
a happyvertical-operator `HostedApp` with `support`, `errors` and `analytics`
bindings; see `deploy/README.md` and the proposed `deploy/hostedapp.yaml`. The
earlier S3 + CloudFront static deploy is retired.
