# Tricia for Android

This directory holds Tricia's Android identity. The version and icon come from
[the desktop app](../desktop). The standalone test app runs its server on the
phone and keeps its data in private storage. Uninstalling the app can lose that
data. There is no signed Android release.

## Standalone test packaging

[SMRT Android](https://github.com/happyvertical/smrt/tree/v0.83.1/packages/smrt-android)
now requires an explicit server bundle. Use Node 26, JDK 21, Android SDK 36
(`ANDROID_HOME`) and the NDK (`ANDROID_NDK_HOME`). The device must run Android
10 or newer on ARM64.

Stage `resources/app/` with the built server and Android-compatible JavaScript
dependencies, `resources/licenses/` with notices, and
`resources/sidecar-manifest.json` with the entry, health and owner claim routes.
Native addons are unsupported. A desktop build alone does not prepare this input.

```sh
pnpm --package=@happyvertical/smrt-android@0.83.1 dlx \
  smrt-android build --config apps/android --bundle "$ANDROID_SERVER_BUNDLE" --out apps/android/dist
adb install -r apps/android/dist/com.happyvertical.tricia.dev-*.apk
```

## Hosted Android shell

[SMRT #6764](https://github.com/happyvertical/smrt/issues/6764) tracks hosted
Android support. It is absent from 0.83.1. The proposed hosted mode takes a
separate configuration with the site's home, sign-in, authorization and callback
URLs. Its label comes from `displayName` in the app's `package.json`. It uses
neither the standalone server bundle nor its native bridge.

Keep the checked-in configuration standalone. Before enabling hosted Android,
qualify a published host with Tricia's authenticated service and verify Android
App Links for the callback. The public product website is not a sign-in service.
