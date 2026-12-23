# Building the app

You need [Node.js](https://nodejs.org) 22 or later and [Android Studio](https://developer.android.com/studio), which brings Java and the Android SDK.

## First time

```bash
npm install
```

Put your recordings in `src/Azan`, `src/Duas` and `src/Tasbeeh`. They are not stored in git. The exact file names are listed in `src/js/catalog.js`, and this shows any that are missing:

```bash
npm run check
```

## Make the APK

```bash
npm run build
```

This runs the tests, then writes `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to the phone and open it to install. If Gradle cannot find the Android SDK, open the `android` folder in Android Studio once.

Build on the same computer as last time and it installs over the old version, keeping the settings. An APK built on a different computer is signed differently, so Android asks you to uninstall the old app first.

## Common changes

- **Colours and fonts:** the variables at the top of `src/css/theme.css`.
- **Add a recording without rebuilding:** use the Library tab, see [LIBRARY.md](LIBRARY.md).
- **Build in another recording:** put the MP3 in its folder and add a line to `src/js/catalog.js`.
- **Add a built-in city:** put the CSV in `src/Timing` and add a line to `CITIES` in `src/js/catalog.js`.

## Tests

```bash
npm test
```

GitHub also runs these, the remote server's tests and a full Android build on every push (`.github/workflows/android.yml`).
