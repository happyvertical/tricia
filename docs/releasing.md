# Releasing Tricia

Two things happen on a release: the desktop workflow publishes signed installers, and a versioned
GitHub release carries the notes. The site reads both from GitHub, so neither needs a site deploy.

## Before merging desktop changes

Check the PR head has green CI and unsigned Desktop builds for macOS, Linux and Windows,
including the launch smoke tests. The push to `main` runs the unsigned Desktop workflow again.
Signing and notarization run on a separate manual release from `main`, with approval through the
`desktop-release` environment.

## 1. Publish the signed build

1. Set the version in `apps/desktop/package.json` above the current version in the rolling feed.
   It becomes the installer version and lets existing installations detect the update.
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

### Qualify Ask Help

Use a disposable macOS user profile on an Apple silicon Mac with macOS 26 or later. Record
the Tricia and macOS versions, SMRT package cohort, artifact SHA-256, and workflow run.
Use the unsigned installer for development checks and repeat the install and upgrade checks
with the signed, notarized release artifact. Keep a copy of the previous signed installer
and the test profile's data before upgrading.

1. Verify the app passes `codesign --verify --deep --strict` and
   `spctl --assess --type execute --verbose=2`. Confirm the bundle identifier is
   `com.happyvertical.tricia` and the workflow verified the updater signature with key
   `9100CCAB173F4804`.
2. Install and launch Tricia in the new profile. Skip the AI account connection. Confirm
   Help chapters open with Apple Intelligence off. When Ask Help reports the model is
   unavailable, follow the setup instructions in Help.
3. Enable Apple Intelligence and wait until its model is ready. Disconnect the Mac from
   external networks and leave loopback available. In Help, ask “Where do I review changes before
   applying them?” Confirm the answer describes Changes waiting and that its links open the
   corresponding sections in the bundled manual. Record the network isolation and whether
   a non-loopback connection attempt was observed during the question.
4. Ask a question outside the manual, such as “What is tomorrow's weather?” Expect an
   indication that the manual lacks an answer. Start a new question and cancel it. Confirm
   you can ask again and open chapters throughout. Use upstream provider failure coverage
   to verify a failed response leaves Help readable and returns no partial answer.
   Confirm the chooser leaves Apple Intelligence selected. Qwen4 is disabled in a build without
   the managed model control. In a build with it, Qwen4 can be chosen, and asking before it is
   downloaded says the model is unavailable and returns no answer. Opening the chooser must leave
   the model files and download state untouched. Before releasing a build with it, verify offline
   Qwen4 answers and sustained memory headroom during startup, repeated requests and idle time.
5. Launch the installer on Linux and Windows. Verify it can open the same Help chapters and
   that Ask Help reports the model is unavailable. Compare startup and the AI account
   connection screens with the previous release.
6. Upgrade an existing signed installation with a test record and a connected AI account.
   Verify the records, account connection and Help links are still present. Check that the
   previous version sees the new version in the update feed, then install over the old app.
   Confirm that general assistant actions and workbook import still use the connected account.

If a signed qualification fails, record the artifact and failing step before continuing with
release notes. Recover the test profile with the saved copy and the previous signed
installer. Any change to the rolling release follows the protected release workflow.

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
- The installers carry Tricia's LICENSE and `THIRD_PARTY_NOTICES.md` in `app/build/licenses/` (emitted by `apps/desktop/vite.config.js`), next to each dependency's own LICENSE file and Node's `licenses/node-LICENSE`. When dependencies change, regenerate the notices with `node tools/licenses/generate.mjs` and format the result with `pnpm exec biome format --write apps/desktop/THIRD_PARTY_NOTICES.md`.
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
