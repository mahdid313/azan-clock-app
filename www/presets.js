// Preset configurations for UK Shia prayer time methodologies.
//
// The offsets below were reverse-engineered from each institution's own
// published timetable rather than copied from their prose description, and
// each is annotated with how well it reproduces that timetable.

const prayerPresets = {
    "hujjat": {
        id: "hujjat",
        name: "KSIMC Hujjat (Stanmore)",
        marja: "sistani",
        shortDesc: "London only. Follows the printed Stanmore timetable.",
        description: "The methodology used by the Council of European Jamaats at Hujjat, Stanmore. Fajr follows OpenFajr observational data rather than a depression angle. Zohr is Zawal + 5 minutes and Maghrib is a fixed Sunset + 14 minutes.",

        // Fajr = OpenFajr(Birmingham) shifted by the sunrise difference.
        // Median error 0 min vs the Hujjat timetable; 292/365 days within 1 min.
        fajrMethod: "openfajr",
        fajrAngle: 18,          // only used if openFajr data is unavailable

        // Zohr = Zawal + 5 min. Median +5; 362/365 days within 1 min.
        zohrOffset: 5,

        // Maghrib = Sunset + 14 min (fixed, NOT a depression angle).
        // Median +14; 362/365 days within 1 min.
        maghribMethod: "fixed",
        maghribOffset: 14,

        // Hujjat publishes for Stanmore only, so this is a single anchor point
        // rather than a set of cities.
        overrideDataset: "hujjat_uk_override",
        overrideLogic: "single_point",
        overrideName: "Stanmore",
        overrideLat: 51.6166,
        overrideLng: -0.3167,
        homeRadiusMiles: 30,
        overrideMaxRadiusMiles: 30,
        londonOnly: true,
        supportsGeographicOverride: false
    },

    "najaf": {
        id: "najaf",
        name: "Najaf.org",
        marja: "sistani",
        shortDesc: "38 UK cities. 12.15° Fajr.",
        description: "The methodology published by Najaf.org, covering 38 UK cities. Fajr uses a 12.15° depression angle, Zohr is true Zawal, and Maghrib is a fixed Sunset + 15 minutes.",

        // 12.15° reproduces the Najaf curve well at northern latitudes
        // (Glasgow: mean absolute error 1.7 min, 331/365 days within 2 min).
        // Fit is weaker in London — see METHODOLOGY_NOTES.md.
        fajrMethod: "12deg",
        fajrAngle: 12.15,
        fajrFallback: "nightmiddle",

        // Zohr = true Zawal. Median 0; 362/365 days within 1 min.
        zohrOffset: 0,

        // Maghrib = Sunset + 15 min. Median +15; 362/365 days within 1 min.
        maghribMethod: "fixed",
        maghribOffset: 15,

        overrideDataset: "najaf_uk_override",
        overrideLogic: "nearest_neighbor",
        homeRadiusMiles: 20,
        overrideMaxRadiusMiles: 35,
        supportsGeographicOverride: true
    },

    "icel": {
        id: "icel",
        name: "ICEL (Islamic Centre of England)",
        marja: "khamenei",
        shortDesc: "5 UK cities. Followers of Ayatollah Khamenei.",
        description: "The methodology published by the Islamic Centre of England for followers of Ayatollah Khamenei. Covers London, Cardiff, Glasgow, Manchester and Newcastle. Zohr is true Zawal and Maghrib is a fixed Sunset + 15 minutes.",

        // ICEL does not follow one consistent depression angle across its
        // cities (best fit is 14.15° in London but 17.7° in Glasgow), so the
        // published timetable is authoritative and 16° is only a fallback for
        // locations outside the five covered cities.
        fajrMethod: "16deg",
        fajrAngle: 16,
        fajrFallback: "oneseventh",

        // Zohr = true Zawal. Median 0; 363/366 days within 1 min.
        zohrOffset: 0,

        // Maghrib = Sunset + 15 min in London. Median +15; 363/366 within 1 min.
        maghribMethod: "fixed",
        maghribOffset: 15,

        overrideDataset: "icel_uk_override",
        overrideLogic: "nearest_neighbor",
        homeRadiusMiles: 20,
        overrideMaxRadiusMiles: 40,
        supportsGeographicOverride: true
    },

    "custom": {
        id: "custom",
        name: "Custom",
        marja: "any",
        shortDesc: "Set your own angles and offsets.",
        description: "Build your own methodology. Choose the Fajr depression angle, the summer fallback rule, and fixed offsets for Zohr and Maghrib. Nothing is overridden by a printed timetable.",

        fajrMethod: "custom",
        fajrAngle: 18,
        fajrFallback: "nightmiddle",
        zohrOffset: 0,
        maghribMethod: "fixed",
        maghribOffset: 15,
        supportsGeographicOverride: false
    }
};

function getPreset(presetId) {
    return prayerPresets[presetId] || prayerPresets['custom'];
}

function getPresetsForMarja(marja) {
    return Object.values(prayerPresets).filter(
        p => p.marja === marja || p.marja === 'any'
    );
}
