# Tricia for Android

Tricia on a phone, working on its own: the same app shell and server as the desktop app, with its
data in the phone's private storage. [`@happyvertical/smrt-android-host`](https://github.com/happyvertical/smrt/tree/main/packages/smrt-android-host)
does the packaging. This folder holds only Tricia's Android identity; the name, look, help pages and
version come from [`apps/desktop`](../desktop).

**Test builds only.** There is no signed release, and no backup yet: uninstalling the app or losing
the phone loses its data.

## Build

You need a published smrt release that includes `smrt-android-host`, with `apps/desktop` pinned to
it, plus JDK 21, the Android SDK (`ANDROID_HOME`) and the NDK (`ANDROID_NDK_HOME`).

```sh
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
pnpm --dir apps/desktop build
pnpm --package=@happyvertical/smrt-android-host@<smrt version> dlx \
  smrt-android build --config apps/android
adb install -r apps/android/dist/com.happyvertical.tricia.dev-0.1.0.apk
```

Test builds install as `com.happyvertical.tricia.dev`, beside any future release.
