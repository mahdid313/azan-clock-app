# Methodology notes

How the calculation parameters in `www/presets.js` were derived, and what is
known to be imperfect. Every figure below was measured against the
institution's own published timetable across a full year.

## Storage convention (important)

`hujjatOverrideData`, `najafOverrideData`, `icelOverrideData` and
`openFajrData` all store **local clock time** — BST during British Summer
Time, GMT otherwise. They must not have a DST offset re-applied.

Verified by comparing each dataset's stored sunrise against astronomical
sunrise:

| Dataset | Read as local time | Read as GMT |
|---|---|---|
| Hujjat / Stanmore | median 1 min, 352/365 within 1 min | median 58 min |
| Najaf / London | median 0 min, 362/365 within 1 min | median 60 min |
| ICEL / London | median 0 min, 361/366 within 1 min | median 60 min |

The engine therefore asks PrayTimes for local clock time directly, by passing
the UK's current UTC offset (0 or 1) as the `timezone` argument, and uses
timetable values verbatim.

UK DST is computed explicitly — 01:00 UTC on the last Sunday in March to
01:00 UTC on the last Sunday in October — rather than inferred from the host
device's timezone, so the app stays correct on a device not set to UK time.

## Derived parameters

### KSIMC Hujjat (Stanmore)

    Fajr    = OpenFajr(Birmingham) + (Sunrise_local − Sunrise_Birmingham)
    Zohr    = Zawal + 5 minutes
    Maghrib = Sunset + 14 minutes   (fixed offset, NOT a depression angle)

| Time | Fit vs printed timetable |
|---|---|
| Fajr | median error 0 min; 292/365 days within 1 min |
| Zohr | median +5 min; 362/365 days within 1 min |
| Maghrib | median +14 min; 362/365 days within 1 min |

Hujjat's Maghrib being a fixed offset matters: treating it as a depression
angle produced times about 10 minutes late.

### Najaf.org

    Fajr    = 12.15° depression angle, night-middle fallback in summer
    Zohr    = Zawal
    Maghrib = Sunset + 15 minutes

| Time | Fit vs printed timetable |
|---|---|
| Zohr | median 0 min; 362/365 days within 1 min |
| Maghrib | median +15 min; 362/365 days within 1 min |
| Fajr (Glasgow) | 12.10° best fit, mean absolute error 1.7 min, 331/365 within 2 min |

### ICEL

    Fajr    = 16° depression angle (fallback only), one-seventh in summer
    Zohr    = Zawal
    Maghrib = Sunset + 15 minutes

ICEL does not follow one consistent depression angle across its cities — the
best fit is 14.15° in London but 17.70° in Glasgow. Its printed timetable is
treated as authoritative and the angle is only used outside the five covered
cities.

## Geographic override policy

Inside a preset's covered area the printed timetable always wins, so the app
matches the mosque's calendar exactly. The `outsideAreaBehavior` setting only
governs what happens once you leave it:

- `nearest` — snap to the closest covered city, if within the snap radius
- `calculate` — apply the preset's method at your actual coordinates

| Preset | Coverage | Home radius | Snap radius |
|---|---|---|---|
| Hujjat | Stanmore only (single point) | 30 mi | 30 mi |
| Najaf | 38 UK cities | 20 mi | 35 mi |
| ICEL | 5 UK cities | 20 mi | 40 mi |

Hujjat publishes for Stanmore only, so it never offers the geographic override
choice — outside 30 miles it always falls back to calculating the Hujjat
method for your location.

## Verification

A full-year regression compares the engine against each published timetable,
day by day, for Fajr, Sunrise, Zohr and Maghrib:

| Preset / city | Exact matches |
|---|---|
| Hujjat @ Stanmore | 1460/1460 (100%) |
| Najaf @ London | 1460/1460 (100%) |
| Najaf @ Glasgow | 1460/1460 (100%) |
| Najaf @ Birmingham | 1460/1460 (100%) |
| ICEL @ London | 1460/1460 (100%) |
| ICEL @ Manchester | 1460/1460 (100%) |

## Known imperfections

1. **Najaf/ICEL Fajr in London does not fit a clean depression angle.** The
   published London curve sits roughly 19 minutes earlier than a 12.15°
   calculation across the whole year — a constant offset rather than a shape
   mismatch, which suggests London is generated from a different basis than
   the northern cities. This only affects users outside all covered cities;
   inside them the printed timetable is used and matches exactly. Worth
   revisiting against `najaf_reverse_engineered.md`.

2. **Imsaak is assumed to be Fajr − 10 minutes.** This matches the
   `Timing/*_yearless.csv` source data, but none of the three JS datasets
   carry an Imsaak column, so it is derived rather than read.

3. **Midnight is astronomical.** Najaf and Hujjat data carry no midnight
   column, so it is computed as the midpoint between sunset and dawn.

4. **The 365-day datasets are still bundled** (`najaf_override.js` is 1.4 MB).
   They are the reason the timetable paths match exactly, but they conflict
   with the goal of dropping large CSV arrays. Replacing them would mean
   accepting calculated times, which currently cannot reproduce the printed
   London Fajr — see (1).
