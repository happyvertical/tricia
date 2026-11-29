# @tricia/web

The Tricia website: three static pages (SvelteKit, Svelte 5, `adapter-static`,
TypeScript). It has no trackers, no analytics, no third-party scripts and no
runtime server.

## Run it

From the repository root (Node 26, pnpm 11):

```sh
pnpm install
pnpm dev                          # dev server
pnpm build                        # writes apps/web/build
pnpm --filter @tricia/web preview # serve the built output locally
```

## Output

The site has three pages: the home page (`/`), `/download/` and `/docs/`.

`pnpm build` writes plain files to `apps/web/build`: `index.html`,
`download/index.html`, `docs/index.html`, the `_app/` assets and `favicon.svg`.
Pages are pre-rendered with trailing slashes.

The illustration on the home page is plain HTML and CSS with a small script that
steps through it. With reduced motion requested, or without script, all four
steps are shown at once.

## Deployment

Pushes to `main` that touch `apps/web` or workspace manifests (and manual
`workflow_dispatch` runs) deploy `apps/web/build` to `https://tricia.happyvertical.com`
via [`.github/workflows/deploy-site.yaml`](../../.github/workflows/deploy-site.yaml),
syncing to S3 with immutable caching on `_app/immutable/*` and invalidating
CloudFront.
