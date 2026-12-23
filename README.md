# SlateTap

A phone-first expense tracker. Type an amount, tap a category, and it is saved. Everything stays on the phone.

The app is React and Vite, wrapped as an Android app with Capacitor. The same code still runs in a browser.

## Run it in a browser

```
bun install
bun run dev
```

## Build the Android app

You need Node 24, JDK 21 and the Android SDK (platform 37).

```
bun run android:build
```

The APK is written to `android/app/build/outputs/apk/release/`.

Release builds are signed only if `android/keystore.properties` exists, with `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Always use the same key: Android refuses an update signed with a different one, and uninstalling the app deletes its data. Raise `versionCode` in `android/app/build.gradle` for each release.
