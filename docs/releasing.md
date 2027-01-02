# Releasing Tricia

Two things happen on a release: the desktop workflow publishes signed installers, and a versioned
GitHub release carries the notes. The site reads both from GitHub, so neither needs a site deploy.

## Before merging desktop changes

Check the PR head has green CI and an unsigned Linux Desktop build with the launch smoke test.
A push to `main` or an unsigned manual dispatch runs the same Linux verification.
Run `node --test scripts/desktop-workflow-policy.test.mjs` and `actionlint` when changing
the workflow or its SMRT pin.

Signed desktop publishing is paused. Ask HappyVertical CI maintainers to qualify
macOS arm64 and Windows x64 Nomad runners with access to this public repository and the
protected `desktop-release` environment. Enable the gated full-platform release only after the runners
can build, smoke-test, sign and, for macOS, notarize the installers with the existing protections.
Restore desktop workflow OIDC access only when the protected Windows signing jobs need it again.
A signed dispatch currently fails at the capacity check before packaging or publishing, leaving
the rolling release and its download aliases untouched.

## 1. Publish the signed build

Follow these steps once native capacity is qualified and the full-platform release is re-enabled.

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
5. The alias job stages a source installer for each platform before uploading the fixed download
   names. Check that the alias job succeeds before publishing release notes.

The workflow publishes to one rolling prerelease tagged `desktop-latest`. It holds the installers
and the update feed `latest.json`, and each new build replaces its files. It is not a versioned
release, creates no notes and fires no `release` event. The download page lists its installers and
the in-app update notice reads its feed.

### Check the first session without AI

On a fresh profile, skip the AI connection and choose **Customers and invoices
(USD)**. Check the preview before applying it. There should be no new lists
until you approve the change. Add a customer, a draft invoice for that customer
and an item with quantity 3 and unit price $6.50. Quit and reopen Tricia.
Check that the customer, invoice and item are still linked and the price is
unchanged. Repeat on Windows with a profile path containing spaces and check
that the first page opens without a database error.

After building the desktop app, run `node --test apps/desktop/test/builder-launch.test.mjs`
on macOS or Linux. Set `TRICIA_TEST_BUNDLE` to the unsigned bundle directory to
exercise its packaged executable. Set `TRICIA_PREVIOUS_DESKTOP` to the previous
built desktop directory to rehearse an upgrade of the other test profiles.
The fresh invoice test always starts on the candidate version. These probes use
temporary profiles and leave the installed application alone.

### Qualify Help and offline use

Use a disposable macOS user profile on an Apple silicon Mac with macOS 26 or later. Record
the Tricia and macOS versions, SMRT package cohort, artifact SHA-256, and workflow run.
Use the unsigned installer for development checks and repeat the install and upgrade checks
with the signed, notarized release artifact. Keep a copy of the previous signed installer
and the test profile's data before upgrading.

1. Verify the app passes `codesign --verify --deep --strict` and
   `spctl --assess --type execute --verbose=2`. Confirm the bundle identifier is
   `com.happyvertical.tricia` and the workflow verified the updater signature with key
   `9100CCAB173F4804`.
2. Install and launch Tricia in the new profile and skip the AI. A new profile opens the Tricia builder. Confirm Help is in the menu under your name, every chapter opens and its search finds
   “approve”.
3. Under Settings, choose a model on this computer: download the smallest one, or use Ollama.
   Disconnect the Mac from external networks and leave loopback available. Ask “How do I approve a
   change?” and confirm the answer describes Attention. Then import a workbook, ask for a sales
   total, add a customer and approve it. Record the network isolation and whether a non-loopback
   connection attempt was observed.
4. Use a second disposable account that has never run Tricia. Install the released 0.1.0, skip the
   AI, add a test record and quit. Install the new version over it on the same account; a profile
   opens only at the path where it was created, so a copy elsewhere is refused. Confirm the record
   is still there and the builder opens the existing App Shell profile and its Help chapters. Confirm Help opens with
   Apple Intelligence off. With it on, ask “Where do I review changes before applying
   them?” in Ask Help and confirm the answer describes Changes waiting and links to the manual. Ask
   a question outside the manual, such as “What is tomorrow's weather?”, and expect to be told that
   the manual lacks an answer.
5. Launch the installer on Linux and Windows. Verify it can open the same Help chapters.
   Compare startup and the AI account connection screens with the previous release.
6. Upgrade an existing signed installation with a test record and a connected AI account.
   Verify the records, account connection and Help links are still present. Check that the
   previous version sees the new version in the update feed, then install over the old app.
   Confirm that general assistant actions and workbook import still use the connected account.

### Qualify backup and phone access

Both screens are in the builder. Test with the populated App Shell profile from step 4 and a fresh builder profile. The profile must sit at the path where it was created: one copied
to a different path is refused at start with `custody-not-recoverable`. Record which profile each
check ran on.

1. Open Settings. Confirm Backup lists **Nowhere** and **A folder** and no hosted vault, and that
   first run asked for nothing about backup.
2. Choose a folder outside the app's data, keep the recovery code, and back up. Confirm a
   `smrt-backup-…` folder with a `.hvsnap` file appears. Change a record, restore the backup from
   the same screen, let the app start again, and confirm the record is back and the replaced data
   is kept beside the profile.
3. Open Phone access. With it off, confirm only the loopback port listens
   (`lsof -nP -a -p <pid> -iTCP -sTCP:LISTEN`). Turn it on and confirm one more listener, at
   least one home-network address, and no "away from home" block. Tailnet addresses appear only
   on a computer that is on a tailnet; check them there. Note any firewall prompt from macOS or
   Windows.
4. Pair a phone on the same network. Confirm the phone stays paired after the app restarts and is
   refused after **Revoke**. From another device, confirm the phone port answers 404 outside
   `/api/mobile/`. Turn phone access off and confirm the extra listener is gone.
5. Back up again while the phone is paired. Revoke the phone, turn phone access off, then
   restore that backup. Confirm phone access is still off and the revoked phone is still refused.
6. On an existing Stock and orders Cookbook profile, confirm Settings shows neither screen.

If a signed qualification fails, record the artifact and failing step before continuing with
release notes. Recover the test profile by putting the saved copy back at its original path and
reinstalling the previous signed installer. Any change to the rolling release follows the
protected release workflow.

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
- The installers carry Tricia's LICENSE, the imported builder's `SMRT-LICENSE`, and `THIRD_PARTY_NOTICES.md` in `app/build/licenses/` (emitted by `apps/desktop/vite.config.js`), next to each dependency's own LICENSE file and Node's `licenses/node-LICENSE`. When dependencies change, regenerate the notices with `node tools/licenses/generate.mjs` and format the result with `pnpm exec biome format --write apps/desktop/THIRD_PARTY_NOTICES.md`.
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
