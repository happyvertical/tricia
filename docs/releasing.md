# Releasing Tricia

Two things happen on a release: the desktop workflow publishes signed installers, and a versioned
GitHub release carries the notes. The site reads both from GitHub, so neither needs a site deploy.

## 1. Publish the signed build

1. Check the version in `apps/desktop/package.json`. It becomes the installer version.
2. Start the workflow from `main` with `release` ticked:

   ```sh
   gh workflow run desktop.yml -R happyvertical/tricia --ref main -f release=true
   ```

3. The run waits on the protected `desktop-release` environment. The required reviewer approves it
   from the run page ("Review deployments").
4. Every leg is built, signed (macOS is also notarized), verified against the updater public key in
   `apps/desktop/smrt-desktop.json`, and only then uploaded.

The workflow publishes to one rolling prerelease tagged `desktop-latest`. It holds the installers
and the update feed `latest.json`, and each new build replaces its files. It is not a versioned
release, creates no notes and fires no `release` event. The download page lists its installers and
the in-app update notice reads its feed.

## 2. Write the notes (versioned release)

After the build is published, create the versioned release. Start from the generated notes, then
fill in the sections of `.github/RELEASE_NOTES_TEMPLATE.md`:

```sh
gh release create vX.Y.Z -R happyvertical/tricia --target main \
  --title "Tricia X.Y.Z" --generate-notes --draft
# edit the draft body to match the template, then publish it:
gh release edit vX.Y.Z -R happyvertical/tricia --draft=false
```

`.github/release.yml` groups the generated notes by label. A published release:

- appears on the site's `/changelog/` page, newest first, and in the releases Atom feed (a published prerelease appears too, labelled);
- fires the `Work Release Events` workflow when it is created with a user token, so a social
  draft can be prepared for approval. A release created with the default `GITHUB_TOKEN` does not
  fire it; run that workflow manually with the tag.

## 3. After the release

- Check the download page lists the installers and the changelog shows the notes.
- The installers carry Tricia's LICENSE and `THIRD_PARTY_NOTICES.md` in `app/build/licenses/` (emitted by `apps/desktop/vite.config.js`), next to each dependency's own LICENSE file and Node's `licenses/node-LICENSE`. Regenerate the notices with `node tools/licenses/generate.mjs` when dependencies change.
- Installed apps tell their owners a newer version exists; updating is a manual download until the
  in-app updater client ships (smrt#5955).
- Run `node tools/brand-assets/generate.mjs` and `tools/screenshots` only when the product's look
  changed, and commit the results.

## Site hosting notes

- The site is static: `deploy-site.yaml` builds with `TRICIA_STATIC=1` and syncs `apps/web/build` to
  S3 behind CloudFront. Merging to `main` with changes under `apps/web` deploys it.
- Unknown URLs: the bucket is private, so S3 answers 403 and CloudFront passes it on, which shows raw
  XML instead of the site's 404 page. `tools/cloudfront/set-error-pages.sh` sets the distribution's
  custom error responses (403 and 404 to `/404.html`). It needs AWS credentials that can update the
  distribution, which the deploy role does not have, so it is run once by hand. `--dry-run` shows the
  change without calling AWS.
