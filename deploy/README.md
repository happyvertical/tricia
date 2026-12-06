# Deploying the Tricia hosted relay

`apps/web` is a Node (SvelteKit adapter-node) app, not a static site. It is the
hosted support/error relay behind `https://tricia.happyvertical.com` and is run
as a happyvertical-operator `HostedApp`. The old S3 + CloudFront static deploy
is retired.

## Files

- `/Dockerfile`, `/.dockerignore`: multi-stage image (Node 26, pnpm 11) that
  builds `apps/web` and runs `node build` as a non-root user on port 3000, with
  a `/healthz` HEALTHCHECK. `apps/desktop` is not copied in.
- `/.github/workflows/publish-container.yml`: after CI succeeds on `main`,
  publishes `ghcr.io/happyvertical/tricia-web:<sha>` (amd64, provenance, SBOM)
  and writes the immutable `image@digest` to the run summary.
  `scripts/verify-publish-event.mjs` checks the triggering CI run.
- `hostedapp.yaml`: PROPOSED HostedApp manifest with `support`, `errors` and
  `analytics` bindings. It is not applied from this repository; the owner copies
  it into `happyvertical/iac` after iac review. Image digest, release id, pool
  and Work project id are placeholders.

## Cutover (owner-only steps)

1. Merge the PR containing these files; confirm "Publish container" succeeds
   and note the `image@sha256:...` digest in its summary.
2. In `happyvertical/iac`, add the manifest from `hostedapp.yaml` with the real
   pool, release id, digest and Work project id; review and merge.
3. Verify the app is Ready and `GET /healthz` returns `{"ok":true}` on the
   platform hostname.
4. Point DNS for `tricia.happyvertical.com` at the platform (replacing the
   CloudFront record) once the operator reports the domain ready.
5. Check a desktop support report and an opt-in error report reach the relay.

## Rollback

- Bad release: set the manifest's `release` and image digest back to the
  previous values in iac; the operator rolls the workload back.
- Bad cutover: restore the previous DNS record (the old CloudFront/S3 site is
  retained until the owner decommissions it). Features with unset bindings
  degrade rather than fail, so a missing binding does not need a rollback.
