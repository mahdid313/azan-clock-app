# Audit and repair — `www/`

Work done on 17 August 2026. The `www/` codebase was audited against the full
project chat history (`transcript.jsonl`, 78 user turns / 1487 events), then
the findings were fixed and verified.

Companion document: [`METHODOLOGY_NOTES.md`](METHODOLOGY_NOTES.md) records how
the prayer time parameters were derived and what remains imperfect.

---

## 1. Starting state

**The app did not run.** It threw on boot and never recovered — clock frozen at
`00:00:00`, every prayer time `--:--`, no calculation engine.

```
GET /PrayTimes.js 404 (File not found)
TypeError: window.PrayTimes is not a constructor        engine.js:170
TypeError: Cannot read properties of undefined
          (reading 'getTodayTimes')                     app.js:369
```

`index.html` loaded `PrayTimes.js`; the file is `js/praytimes.js`. That 404
killed `AzanEngine`, which killed `AppController`, so `window.App` was never
created and the clock interval never started. Nothing downstream had ever
executed, which is why so many separate faults had accumulated unnoticed.

---

## 2. Boot blockers fixed

| Issue | Fix |
|---|---|
| `PrayTimes.js` 404 — wrong directory and wrong case | Corrected to `js/praytimes.js` |
| `openfajr.js` never loaded, though the engine's OpenFajr branch depends on `openFajrData` | Added to `index.html`. Hujjat Fajr was silently falling back to generic 18° maths |
| Clock view had no DOM ids for Fajr/Sunrise/Zohr/Sunset/Maghrib/Midnight — only Imsaak and Tomorrow Fajr | Added ids to all cards, plus the missing Sunset and Midnight cards |
| Azan/Dua/Tasbeeh paths contradicted each other (`Azan/x.mp3` in the engine vs `audio/azan/x.mp3` in settings) | Unified on `Azan/`, `Duas/`, `Tasbeeh/` — the convention in `AUDIO_FILENAMES.txt` and the original app |
| Engine returned six fields but the renderer iterated eight, printing the literal string `undefined` for Imsaak and Tomorrow Fajr | Engine now computes both; renderer falls back to `--:--` |

---

## 3. The original bug — azan cutting out

Reported at the very start of the project: *"tasbeeh and azan clashing, or azan
just randomly stopping."* It had never been fixed.

**Cause.** `_play()` unconditionally paused whatever was already sounding,
while the tasbeeh guard only checked whether the *current minute* was a prayer
minute. An azan starting at 13:00 and running three minutes was therefore cut
off by the 13:15 tasbeeh. The same applied to any dua landing on a non-azan
minute mid-azan.

**Fix.** Playback is now priority-based:

```
AZAN (3)  >  DUA (2)  >  TASBEEH (1)
```

A sound may only interrupt something of strictly lower priority. Duas queue
behind whatever is playing rather than cutting it off. Tasbeeh never interrupts
and never queues — if anything at all is sounding, including an azan that
started minutes earlier, that tasbeeh slot is skipped.

Verified:

```
13:11  Zohr azan fires             -> Azan/Najaf.mp3
13:15  tasbeeh slot, azan playing  -> skipped, azan continues   PASS
13:30  azan finished, tasbeeh slot -> Tasbeeh/Alhamdulillah.mp3 PASS
```

Also fixed in `audio.js`:

- `settings.tasbeehAudio === 'rotate'` was compared against the stored value
  `'Rotate'`. Rotation never worked, and it requested a nonexistent file called
  `Tasbeeh/Rotate`.
- `now.getMinutes() % settings.tasbeehFrequency` had no guard against an
  undefined or zero frequency.
- `settings.duaSchedule[dayOfWeek]` had no guard and would throw every tick if
  the schedule was missing.
- `isPrayerTime` was declared, tested, and never assigned — permanently false.

---

## 4. A one-hour error found during repair

Not in the original audit. While deriving the methodology parameters it became
clear that **all three timetable datasets and `openFajrData` store local clock
time (BST-aware), but the engine was adding +60 minutes for DST on top.** Every
override time was an hour wrong for the 211 days a year the UK is on BST.

Confirmed by comparing each dataset's stored sunrise against astronomical
sunrise:

| Dataset | Read as local time | Read as GMT |
|---|---|---|
| Hujjat / Stanmore | median 1 min, 352/365 within 1 min | median 58 min |
| Najaf / London | median 0 min, 362/365 within 1 min | median 60 min |
| ICEL / London | median 0 min, 361/366 within 1 min | median 60 min |

The engine now uses timetable values verbatim and asks PrayTimes for local
clock time directly, by passing the UK's current UTC offset as the `timezone`
argument.

UK DST is also now computed explicitly — 01:00 UTC on the last Sunday in March
to 01:00 UTC on the last Sunday in October — rather than inferred from the host
device's timezone. The app stays correct on a device not set to UK time.

---

## 5. Methodology corrections

Parameters were reverse-engineered from each institution's published timetable
rather than taken from its prose description. Several were wrong.

| | Was | Now | Fit against printed timetable |
|---|---|---|---|
| Hujjat Maghrib | 4° depression angle | Sunset + **14** min, fixed | 362/365 days within 1 min |
| Hujjat Zohr | Zawal + 7 min | Zawal + **5** min | 362/365 days within 1 min |
| Najaf Maghrib | 4° depression angle | Sunset + **15** min, fixed | 362/365 days within 1 min |
| ICEL Maghrib | 4° depression angle | Sunset + **15** min, fixed | 363/366 days within 1 min |

The Hujjat Maghrib complaint raised during the project had only ever been fixed
in the UI — the engine still computed a depression angle and landed about ten
minutes late.

Two further faults meant the Hujjat override could never fire at all:

- The preset declared `overrideDataRef` while the engine read `overrideDataset`.
- `hujjatOverrideData` is a flat `{"MM-DD": {...}}` date map, but the engine
  iterated it as a city map (`{id: {lat, lng, data}}`), so `city.lat` was
  `undefined`, the distance was `NaN`, and nothing ever matched.

### Geographic override

Rebuilt to match what was actually asked for during planning. Inside a preset's
covered area the printed timetable **always** wins, so the app matches the
mosque's calendar exactly. The setting only governs what happens once you leave
that area:

- **Nearest covered city** — snap to the closest city the preset publishes for
- **Calculate** — apply the preset's method at your actual coordinates

Previously a single global switch disabled the override everywhere. Turning it
off put a London Najaf user 19 minutes out *at home*.

| Preset | Coverage | Home radius | Snap radius |
|---|---|---|---|
| Hujjat | Stanmore only (single point) | 30 mi | 30 mi |
| Najaf | 38 UK cities | 20 mi | 35 mi |
| ICEL | 5 UK cities | 20 mi | 40 mi |

Hujjat publishes for Stanmore only, so it never offers the choice — beyond 30
miles it always calculates using the Hujjat method.

---

## 6. Settings rebuilt

The requested structure had never been built. The Methodology tab is now
exactly:

**Preset → Fajr → Zohr → Maghrib → Methodology guide**

with **18 (i) explainer buttons**, covering the basics that were asked for:
what Zawal is, what a depression angle means, why UK summers break the
geometry, what Imsaak and Islamic midnight are.

Four collapsible guide sections:

1. The prayer times, explained
2. Why summer is difficult in the UK
3. How each preset was derived (with measured accuracy)
4. How your location is used

Other settings work:

- **Hujjat** now hides the geographic override and explains it is Stanmore-only
- **Custom** preset is selectable and editable; preset values are shown but locked
- **Location** has a 38-city picker instead of raw latitude/longitude entry
- **Notifications** are implemented, not merely persisted — native scheduling
  through the Capacitor plugin registry, browser fallback while the page is open
- **Marja** filters which presets are offered (Sistani → Hujjat, Najaf, Custom;
  Khamenei → ICEL, Custom)

---

## 7. Other fixes

**`app.js`**

- Orientation was locked to landscape unconditionally, in both views. Clock view
  now locks landscape, keeps the screen awake and hides the status bar; App view
  locks portrait, shows the status bar and lets the screen sleep.
- `showDate` and `showTomorrowFajr` were saved and loaded but never applied.
- `updateTomorrowTimes()` recalculated a full day of times *every second* after
  Maghrib, scanning the 38-city dataset each time. Now cached per day.
- Highlighting restricted to Fajr, Sunrise, Zohr and Maghrib. Sunset, Midnight,
  Imsaak and Tomorrow Fajr are reference times and are left unstyled.
- Null guards around `todayTimes`, plus a visible error if calculation fails.
- Removed dead `checkForUpdates()` pointing at `github.com/username/repo`.

**`storage.js`** — defaults had drifted from the UI:

| Key | Was | Problem |
|---|---|---|
| `theme` | `'theme-green'` | Produced the class `theme-theme-green`, matching no CSS rule |
| `timeFormat` | `'24'` | Select only has `12h`/`24h`, so it rendered blank |
| `tasbeehAudio` | `'rotate'` | Select has `'Rotate'`, so it never matched |
| `defaultView` | absent | — |
| `notifyEnabled` | absent | — |

**`css/app.css`** — `#view-landscape` had no rules at all and ran on whatever
the legacy CSS happened to set, which is why the two views looked like different
apps. Both now draw from the same `:root` token set. Added styles for the new
settings components, with light-mode variants.

**Capacitor plugin access** — the code used dynamic `import()` of bare
specifiers (`import('@capacitor/status-bar')`). With no bundler in the web layer
these can never resolve; they were failing silently into a catch block. Switched
to `window.Capacitor.Plugins`, which is the correct unbundled access path.
Added `@capacitor/local-notifications` and `@capacitor/status-bar` to
`package.json` — both were used but neither was a dependency.

---

## 8. Verification

Full-year regression, engine against each published timetable, comparing Fajr,
Sunrise, Zohr and Maghrib for every day:

| Preset / city | Exact matches |
|---|---|
| Hujjat @ Stanmore | 1460/1460 (100%) |
| Najaf @ London | 1460/1460 (100%) |
| Najaf @ Glasgow | 1460/1460 (100%) |
| Najaf @ Birmingham | 1460/1460 (100%) |
| ICEL @ London | 1460/1460 (100%) |
| ICEL @ Manchester | 1460/1460 (100%) |

Additionally:

- 12,096 output fields across four presets and a full year — zero `NaN`, zero
  `undefined`, zero nulls
- DST transition days (28–30 March, 24–26 October 2026) verified — clean
  one-hour step, matching the timetable
- Summer fallbacks at 58°N (Isle of Lewis) produce sensible times where an 18°
  angle has no solution
- All modules pass `node --check`
- Browser loads with an error-free console; both views populate; settings
  save/reload round-trip verified

---

## 9. Files

**Modified**

```
www/index.html
www/presets.js
www/js/engine.js
www/js/audio.js
www/js/settings.js
www/js/storage.js
www/js/app.js
www/css/app.css
package.json
```

**Added**

```
www/js/notifications.js
METHODOLOGY_NOTES.md
CHANGES.md            (this file)
```

**Moved to `_removed_www/`** — quarantined rather than deleted, all unreferenced
by `index.html`:

```
fix_bugs.js  fix_presets.js  inject_app_view.js  merge.js  css/style.css  js/ui.js
```

`js/ui.js` was superseded by `app.js`. `css/style.css` (329 lines) was never
linked from anywhere.

---

## 10. Outstanding

These are known and deliberate, not oversights.

1. ~~No audio files exist.~~ **Resolved** — all 35 recordings supplied and
   verified loading (5 azan, 26 duas, 4 tasbeeh). See §11.

2. **The 365-day datasets are still bundled** (`najaf_override.js` alone is
   1.4 MB), against the instruction to drop large CSV arrays. They are the
   reason the timetable match is exact. Removing them means accepting calculated
   times — and the published *London* Fajr for Najaf and ICEL does not fit any
   clean depression angle (a constant ~19-minute offset year-round, unlike
   Glasgow which fits 12.10° almost perfectly). Worth resolving against
   `najaf_reverse_engineered.md` before deciding. The midnight-recalculation
   half of that instruction is implemented.

3. **Imsaak is derived** as Fajr − 10 minutes. This matches the
   `Timing/*_yearless.csv` source data, but none of the three JS datasets carry
   an Imsaak column.

4. **Midnight is astronomical** — the midpoint between sunset and dawn. Najaf
   and Hujjat data carry no midnight column.

5. `update-manager.js` and `www/Timing/*.csv` were left in place. They belong to
   the update system, which was out of scope.

**Native builds** need the two added dependencies:

```bash
npm install && npx cap sync
```

---

## 11. Second pass — audio, clock view, countdown

Follow-up after the audio recordings were supplied.

### Audio

All 35 files are present and verified loading through the app's own paths:
5 azan, 26 duas, 4 tasbeeh. The Najaf azan is 5m14s, which is longer than a
15-minute tasbeeh gap — precisely the overlap the priority system exists to
handle.

One fix: `Tasbeeh/salawat.mp3` was lowercase while the code and
`AUDIO_FILENAMES.txt` both expect `Salawat.mp3`. This works on Windows but
would 404 on Android's case-sensitive filesystem. Renamed.

Filenames containing spaces (`Surah Yaseen.mp3`, `Dua for Friday.mp3`,
`Juz 30.mp3`) were checked separately — the browser percent-encodes them when
resolving, so they load without the engine needing to encode.

### Countdown

Now targets **only Fajr, Zohr and Maghrib**. It previously counted down to
Sunrise, Sunset and Midnight as well, which are reference times rather than
prayers. Verified across all 24 hours of a day: the only labels that ever
appear are Fajr, Zohr and Maghrib.

After Maghrib it rolls to tomorrow's Fajr and keeps counting, rather than
freezing on a static "Next: Fajr tomorrow" message.

### Timing colour code — restored

The amber had been lost. Three competing `.upcoming` rules had accumulated,
and the block appended during the first pass overrode the original amber with
the green accent, leaving "upcoming" and "imminent" nearly identical.

Now defined once, as tokens, shared by both views:

| State | Colour | When |
|---|---|---|
| (none) | neutral | more than 30 minutes away |
| `upcoming` | amber `#ffc800` | within 30 minutes |
| `active` | green `--accent` | within 5 minutes |

Verified in both views: 34 min → no highlight, 24 min → amber, 3 min → green.

Prayer times are now neutral by default. The legacy sheet painted every time
with the accent colour, which left nothing for "imminent" to signal.

### Clock view restyled to match App view

Clock view was still running the original look — Courier New, bold 7em digits
with a heavy text-shadow glow, everything accent-coloured. It now shares the
App view's language:

- Inter rather than Courier New
- Light-weight (200) digits, tabular numerals, no harsh glow
- Uppercase letter-spaced prayer labels
- The same glassmorphic rounded panel for the prayer row
- Neutral text with colour reserved for state
- Scaled larger than App view, since this one is meant to be read across a room

Two layout bugs found and fixed while doing it:

- `app.js` set `display` inline when switching views, which overrode the
  landscape view's flex layout and stopped it filling the screen. Visibility is
  now driven by a `.visible` class instead, so each view keeps its own display
  mode.
- Two `#view-landscape` rules set `display: flex` at ID specificity, which
  outranked `.view-container { display: none }` and rendered **both views on
  top of each other**. Display is now owned solely by the visibility rules.

The portrait prayer row also wraps into a 4-column grid instead of crushing
eight entries into one row on a phone (3 columns below 340px).

### Other

`applyViewChrome()` re-requested a screen wake lock on every `visibilitychange`
even when one was already held, flooding the console. Now idempotent, and the
unavailable-API warning logs once rather than repeatedly.
