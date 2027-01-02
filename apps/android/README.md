# Tricia for Android

This directory holds Tricia's Android identity. The version, display name and icon come from
[the desktop app](../desktop). The standalone test app runs its server on the
phone and keeps its data in private storage. Uninstalling the app can lose that
data. There is no signed Android release.

**All three debug variants use `com.happyvertical.tricia.dev`.** Use a
disposable emulator or dedicated test device. Installing another variant
can replace the existing app.

## Standalone test packaging

[SMRT Android](https://github.com/happyvertical/smrt/tree/v0.84.2/packages/smrt-android)
now requires an explicit server bundle. Use Node 26, JDK 21, Android SDK 36
(`ANDROID_HOME`) and the NDK (`ANDROID_NDK_HOME`). The device must run Android
10 or newer on ARM64.

Stage `resources/app/` with the built server and Android-compatible JavaScript
dependencies, `resources/licenses/` with notices, and
`resources/sidecar-manifest.json` with the entry, health and owner claim routes.
Native addons are unsupported. A desktop build alone does not prepare this input.

```sh
pnpm install --frozen-lockfile
pnpm exec smrt-android build --config apps/android --bundle "$ANDROID_SERVER_BUNDLE" --out apps/android/dist
adb install -r apps/android/dist/com.happyvertical.tricia.dev-*.apk
```

## Combined Android test build

Use Node 26, pnpm 11, JDK 21 and Android SDK 36 with `ANDROID_HOME` set.
Prepare [the deployment endpoints](#hosted-android-test-build) outside the repository.
No NDK, local Node runtime or server bundle is needed.

```sh
pnpm install --frozen-lockfile
pnpm build:android:combined /path/to/cloud-endpoints.json
```

The command bundles [Tricia's capture page](../capture/) and uses SMRT's
published Android host. It checks the APK report against the
`offline-capable` preset before copying the debug APK and report into
`apps/android/dist/combined/`. The installed client also checks
`/smrt-shell.json` on launch. The APK has no paired view or local server.

- Open the app in airplane mode. Type a note, take a photo or choose one
  from the device. Edits save immediately. **Done** starts a fresh capture.
  Tap a saved row to edit it or confirm deletion.
- Tap **Cloud** to open the hosted site, then **Sign in** to use the system
  browser. **Offline** returns to the capture page. The hosted page has its
  own WebView storage and no access to the native media bridge.
- Captures belong to the device and deployment. Anyone using this installation
  can read them, including after signing out of the site. A site login does
  not identify an offline owner. There is no automatic upload, native account
  grant or desktop backup of these captures.
- The packaged page saves notes and opaque photo IDs in local storage.
  Android keeps the photo copies in app-private storage. Clearing storage or
  uninstalling deletes this work. Keep the same package, signer and four
  endpoint URLs across updates. Changing a URL selects a separate notebook.
  Returning to the original settings restores access. Moving from the
  hosted-only build may require signing in again.

For an emulator check, capture a note and a photo with networking disabled,
force-stop, reopen and inspect the saved row. Reinstall the same build with
`adb -s "$serial" install -r "$apk"` and check again. Reconnect, complete
sign-in and return to **Offline**. The [SMRT emulator fixture](https://github.com/happyvertical/smrt/blob/v0.84.2/packages/smrt-android/COMPOSITION-PROOF.md)
can simulate the browser return on a disposable emulator. Use the debug
package name for its browser callback. Keep test trust settings and provider
fixtures out of the Tricia build.

## Hosted Android test build

[SMRT Android 0.84.2](https://github.com/happyvertical/smrt/blob/v0.84.2/packages/smrt-android/CLOUD-SESSION.md)
can open a hosted Tricia site and hand sign-in to the system browser. The
hosted APK needs no local server bundle, native bridge or NDK. Keep the
checked-in configuration standalone.

For a hosted test, create a JSON file outside the repository with
the four HTTPS endpoints for the deployment. Use the provider's actual
authorization endpoint and the exact callback registered for the service.
The following example is for packaging tests only.

```json
{
  "home": "https://tricia.example.com/",
  "signIn": "https://tricia.example.com/auth/example/login",
  "authorization": "https://accounts.example.com/oidc/authorize",
  "callback": "https://tricia.example.com/auth/example/callback"
}
```

Run from the repository root with Node 26, pnpm 11, JDK 21 and Android SDK 36.
The command stages a temporary configuration with just the product identity
and cloud settings, then runs the host tests. It checks the generated
`.apk.capabilities.json` against SMRT's `hosted` preset before copying the
debug APK and report to `apps/android/dist/cloud/`. Only hosted UI and cloud
access are allowed. The standalone APK stays untouched.

```sh
pnpm install --frozen-lockfile
pnpm build:android:cloud /path/to/cloud-endpoints.json
```

A successful build does not verify sign-in. The hosted service must publish the Android App Links
association for the callback host and signing certificate. Verify the browser
return on a device before distribution.
