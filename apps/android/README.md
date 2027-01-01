# Tricia for Android

This directory holds Tricia's Android identity. The version, display name and icon come from
[the desktop app](../desktop). The standalone test app runs its server on the
phone and keeps its data in private storage. Uninstalling the app can lose that
data. There is no signed Android release.

## Standalone test packaging

[SMRT Android](https://github.com/happyvertical/smrt/tree/v0.83.4/packages/smrt-android)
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

## Hosted Android test build

[SMRT Android 0.83.4](https://github.com/happyvertical/smrt/blob/v0.83.4/packages/smrt-android/CLOUD-SESSION.md)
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

SMRT also supports a packaged client for offline capture. This build has
no such client, local server, paired view or native upload access. A browser
callback can sign in to the hosted site only. It cannot open a desktop
profile or resume its work. The standalone build uses its local server and
can run without internet while that server is available.

```sh
pnpm install --frozen-lockfile
pnpm build:android:cloud /path/to/cloud-endpoints.json
```

Both debug variants use `com.happyvertical.tricia.dev`. Use a separate emulator
or test device to avoid replacing a standalone installation. A successful build
does not verify sign-in. The hosted service must publish the Android App Links
association for the callback host and signing certificate. Verify the browser
return on a device before distribution.
