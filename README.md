# SlateTap

A phone-first expense tracker. Type an amount, tap a category, and it is saved. It can also read HDFC Bank's payment emails and add them for you. Everything stays on the phone.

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

## Reading HDFC emails

The app reads Gmail straight from the phone, with read-only access and no server in between. All of it is in two files:

- `GmailReader.java` asks Gmail only for new mail from `alerts@hdfcbank.bank.in`, checks the exact sender again, and keeps a list of every email it opened. The list is in Settings.
- Older mail stays closed unless you tap "Add the last 4 months", which reads it once.
- `PaymentParser.java` picks out the amount, payee, date and reference number with regular expressions.

Google has to know the app before anyone can sign in. In Google Cloud, set up the project's Google Auth Platform, enable the Gmail API, and register an Android app with package `com.slatetap.app` and the SHA-1 of the signing key (`apksigner verify --print-certs app-release.apk`). There is no client ID or secret in the code.

The web app owns all data. While it is closed, the Android side only adds numbered entries to a list (`CaptureStore.java`), which the app reads the next time it opens (`src/utils/capture.ts`).

Do not add a notification listener, SMS or accessibility service. In India, Play Protect blocks sideloaded apps that declare one.

## Tests

```
bun run test
```

Use made-up names, accounts and reference numbers in tests, never real bank emails.
