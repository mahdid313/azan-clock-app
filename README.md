# Azan Clock

Turns an old Android phone into a prayer clock for the wall. It shows the time and the day's prayer times, plays the azan, plays the duas you schedule and gives tasbeeh reminders. You can control it from another phone on the same Wi-Fi, and use that phone as an extra speaker.

- [USER_GUIDE.md](USER_GUIDE.md): setting up and using the clock
- [BUILD_INSTRUCTIONS.md](BUILD_INSTRUCTIONS.md): making the APK
- [LIBRARY.md](LIBRARY.md): a library of recordings that the clock downloads by itself

## Try it on a computer

```bash
npm install
npm start
```

Then open http://localhost:8080. Everything works there except the remote, which needs the Android app.

## What plays when

All sound goes through one player (`src/js/audio-player.js`) with fixed rules:

| | When something else is playing |
|---|---|
| **Azan** | Always plays, and stops whatever was on |
| **Dua** | Waits for an azan or another dua to finish; replaces a tasbeeh |
| **Tasbeeh** | Is skipped. Also skipped within 5 minutes of an azan (adjustable) |

If an azan recording is missing or damaged, a soft chime plays instead.

## Where things are

```
src/                    the app (this folder is packed into the APK)
  index.html            the clock              remote.html   the phone remote
  css/theme.css         colours and fonts: start here to restyle
  css/clock.css         the clock screen       css/panels.css   settings
  js/app.js             starts everything and connects the parts below
  js/scheduler.js       what is due now        js/audio-player.js   what may sound
  js/prayer-times.js    timetables and BST     js/timetables.js     where they are kept
  js/settings.js        settings, and the only code that changes them
  js/clock-view.js      draws the clock        js/panels.js   settings screens, shared with the remote
  js/remote-host.js     the clock's side of the remote      js/remote.js   the phone's side
  js/library.js         recordings added later: from a phone, or from a GitHub library
  js/speaker.js         keeps a phone acting as a speaker in step with the clock
  js/catalog.js         the list of recordings and cities
  Timing/               timetables             Azan/ Duas/ Tasbeeh/   your recordings (not in git)
android/app/src/main/java/com/azanclock/app/
  RemoteServer.java     the small web server behind the remote
  Recordings.java       recordings added after installing
test/                   npm test
```

The code avoids newer browser features (such as `?.` and flexbox `gap`) because old phones often have an old WebView.
