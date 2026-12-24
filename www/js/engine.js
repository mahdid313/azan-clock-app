/**
 * engine.js
 * Prayer time calculation engine.
 *
 * IMPORTANT — storage convention:
 * All bundled timetable datasets (hujjatOverrideData, najafOverrideData,
 * icelOverrideData) and openFajrData store LOCAL CLOCK TIME, i.e. BST during
 * British Summer Time and GMT otherwise. They must NOT have a DST offset
 * re-applied. This was verified against all three datasets by comparing their
 * stored sunrise against astronomical sunrise (362/365 days within 1 minute
 * when read as local time; 60 minutes out when read as GMT).
 *
 * The PrayTimes math fallback is therefore asked for local clock time too, by
 * passing the UK's current UTC offset (0 in winter, 1 in summer) as timezone.
 */

const IMSAAK_BEFORE_FAJR_MINS = 10;

class AzanCalculator {
    constructor() {
        this.pt = new window.PrayTimes('MWL');
    }

    // --- geo helpers -----------------------------------------------------

    getDistanceMiles(lat1, lon1, lat2, lon2) {
        if ([lat1, lon1, lat2, lon2].some(v => typeof v !== 'number' || isNaN(v))) return Infinity;
        const R = 3958.8;
        const dLat = this.deg2rad(lat2 - lat1);
        const dLon = this.deg2rad(lon2 - lon1);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(this.deg2rad(lat1)) * Math.cos(this.deg2rad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    deg2rad(deg) { return deg * (Math.PI / 180); }

    // --- time helpers ----------------------------------------------------

    parseTimeStr(timeStr) {
        if (!timeStr || typeof timeStr !== 'string') return null;
        const parts = timeStr.split(':');
        if (parts.length < 2) return null;
        const h = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (isNaN(h) || isNaN(m)) return null;
        return h * 60 + m;
    }

    formatTimeMins(mins) {
        if (mins === null || mins === undefined || isNaN(mins)) return '--:--';
        let v = Math.round(mins) % 1440;
        if (v < 0) v += 1440;
        const h = Math.floor(v / 60);
        const m = v % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    }

    dateKey(date) {
        return `${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
    }

    /**
     * UK daylight saving: 01:00 UTC on the last Sunday of March through
     * 01:00 UTC on the last Sunday of October. Computed explicitly rather than
     * inferred from the host timezone, so the app is correct on a device that
     * is not set to UK local time.
     */
    isDaylightSavings(d) {
        const y = d.getFullYear();
        const lastSunday = (month) => {
            const last = new Date(Date.UTC(y, month + 1, 0));
            last.setUTCDate(last.getUTCDate() - last.getUTCDay());
            return last;
        };
        const start = lastSunday(2);   // March
        const end = lastSunday(9);     // October
        const day = new Date(Date.UTC(y, d.getMonth(), d.getDate()));
        return day >= start && day < end;
    }

    // --- dataset resolution ----------------------------------------------

    resolveDataset(name) {
        if (name === 'najaf_uk_override' && typeof najafOverrideData !== 'undefined') return najafOverrideData;
        if (name === 'icel_uk_override' && typeof icelOverrideData !== 'undefined') return icelOverrideData;
        if (name === 'hujjat_uk_override' && typeof hujjatOverrideData !== 'undefined') return hujjatOverrideData;
        return null;
    }

    /**
     * Find which timetable entry (if any) applies at this location.
     *
     * Two dataset shapes are supported:
     *  - 'single_point': a flat { "MM-DD": {...} } map anchored to one place
     *    (Hujjat / Stanmore). In range or nothing.
     *  - 'nearest_neighbor': { cityId: { lat, lng, data } }. Snaps to the
     *    closest city.
     *
     * Returns { name, data, distance, isHome } or null.
     */
    findTimetable(presetObj, lat, lng) {
        const dataset = this.resolveDataset(presetObj.overrideDataset);
        if (!dataset) return null;

        const homeRadius = presetObj.homeRadiusMiles || 30;
        const maxRadius = presetObj.overrideMaxRadiusMiles || homeRadius;

        if (presetObj.overrideLogic === 'single_point') {
            const dist = this.getDistanceMiles(lat, lng, presetObj.overrideLat, presetObj.overrideLng);
            if (dist > maxRadius) return null;
            return {
                name: presetObj.overrideName || presetObj.name,
                data: dataset,
                distance: dist,
                isHome: dist <= homeRadius
            };
        }

        let nearest = null;
        let minDistance = Infinity;
        for (const cityId in dataset) {
            const city = dataset[cityId];
            if (!city || typeof city.lat !== 'number') continue;
            const dist = this.getDistanceMiles(lat, lng, city.lat, city.lng);
            if (dist < minDistance) {
                minDistance = dist;
                nearest = { name: city.name || cityId, data: city.data, distance: dist };
            }
        }
        if (!nearest || minDistance > maxRadius) return null;
        nearest.isHome = minDistance <= homeRadius;
        return nearest;
    }

    // --- math fallback ---------------------------------------------------

    computeAstronomical(date, lat, lng, presetObj) {
        const fajrAngle = presetObj.fajrAngle
            || (presetObj.fajrMethod === '12deg' ? 12.15
                : presetObj.fajrMethod === '16deg' ? 16
                : 18);

        const highLats = presetObj.fajrFallback === 'oneseventh' ? 'OneSeventh'
            : presetObj.fajrFallback === 'none' ? 'None'
            : 'NightMiddle';

        this.pt.adjust({
            fajr: fajrAngle,
            maghrib: '0 min',   // sunset; a fixed offset is applied below
            isha: 14,
            dhuhr: '0 min',     // true zawal; the preset offset is applied below
            highLats: highLats
        });

        // Ask PrayTimes for local clock time directly.
        const tzOffset = this.isDaylightSavings(date) ? 1 : 0;
        return this.pt.getTimes(date, [lat, lng], tzOffset, 0, '24h');
    }

    /**
     * Hujjat Fajr, per the KSIMC methodology:
     *   Fajr = OpenFajr(Birmingham) + (Sunrise_local - Sunrise_Birmingham)
     * Validated against the Hujjat timetable: median error 0 min,
     * 292/365 days within 1 minute.
     */
    applyOpenFajr(date, lat, lng, localSunriseMins) {
        if (typeof openFajrData === 'undefined') return null;
        const openFajrStr = openFajrData[this.dateKey(date)];
        if (!openFajrStr) return null;

        const ofMins = this.parseTimeStr(openFajrStr);
        if (ofMins === null || localSunriseMins === null) return null;

        const bham = this.computeAstronomical(date, 52.4862, -1.8904, { fajrMethod: 'openfajr' });
        const bhamSunrise = this.parseTimeStr(bham.sunrise);
        if (bhamSunrise === null) return null;

        return ofMins + (localSunriseMins - bhamSunrise);
    }

    // --- main -------------------------------------------------------------

    /**
     * Returns times for a single day. `opts.skipTomorrow` prevents the
     * one-level recursion used to fill tomorrowFajr.
     */
    calculate(date, lat, lng, presetObj, opts = {}) {
        const key = this.dateKey(date);
        const astro = this.computeAstronomical(date, lat, lng, presetObj);

        let source = 'Calculated';
        let fajr = this.parseTimeStr(astro.fajr);
        let sunrise = this.parseTimeStr(astro.sunrise);
        let zohr = this.parseTimeStr(astro.dhuhr);
        let sunset = this.parseTimeStr(astro.sunset);
        let maghrib = null;
        let midnight = this.parseTimeStr(astro.midnight);

        // 1. Timetable override, when one covers this location.
        const timetable = opts.forceCalculate ? null : this.findTimetable(presetObj, lat, lng);
        if (timetable && timetable.data && timetable.data[key]) {
            const day = timetable.data[key];
            // Stored as local clock time — used verbatim, no DST adjustment.
            const tFajr = this.parseTimeStr(day.fajr);
            const tSunrise = this.parseTimeStr(day.sunrise);
            const tZohr = this.parseTimeStr(day.zohr);
            const tSunset = this.parseTimeStr(day.sunset);
            const tMaghrib = this.parseTimeStr(day.maghrib);
            const tMidnight = this.parseTimeStr(day.midnight);

            if (tFajr !== null) fajr = tFajr;
            if (tSunrise !== null) sunrise = tSunrise;
            if (tZohr !== null) zohr = tZohr;
            if (tSunset !== null) sunset = tSunset;      // else keep astronomical
            if (tMaghrib !== null) maghrib = tMaghrib;
            if (tMidnight !== null) midnight = tMidnight; // else keep astronomical

            source = timetable.isHome
                ? `Timetable (${timetable.name})`
                : `Timetable (${timetable.name}, ${Math.round(timetable.distance)} mi)`;
        } else {
            // 2. Pure calculation.
            if (presetObj.fajrMethod === 'openfajr' || presetObj.fajrMethod === 'dynamic') {
                const of = this.applyOpenFajr(date, lat, lng, sunrise);
                if (of !== null) fajr = of;
            }

            if (presetObj.zohrOffset) zohr += presetObj.zohrOffset;

            if (presetObj.maghribMethod === 'angle' && presetObj.maghribAngle) {
                this.pt.adjust({ maghrib: presetObj.maghribAngle });
                const withAngle = this.pt.getTimes(
                    date, [lat, lng], this.isDaylightSavings(date) ? 1 : 0, 0, '24h'
                );
                maghrib = this.parseTimeStr(withAngle.maghrib);
            } else {
                maghrib = sunset === null ? null : sunset + (presetObj.maghribOffset || 0);
            }
        }

        // 3. Summer cap — keeps Fajr from drifting absurdly early at UK latitudes.
        if (presetObj.fajrCap) {
            const capMins = this.parseTimeStr(presetObj.fajrCap);
            if (capMins !== null && fajr !== null && fajr < capMins) fajr = capMins;
        }

        // 4. User fine-tuning, applied on top of whichever source won.
        const tune = opts.tuning || {};
        if (tune.fajrOffset) fajr += tune.fajrOffset;
        if (tune.zohrOffset) zohr += tune.zohrOffset;
        if (tune.maghribOffset && maghrib !== null) maghrib += tune.maghribOffset;

        // 5. Derived times.
        const imsaak = fajr === null ? null : fajr - IMSAAK_BEFORE_FAJR_MINS;

        let tomorrowFajr = null;
        if (!opts.skipTomorrow) {
            const t = new Date(date);
            t.setDate(t.getDate() + 1);
            const next = this.calculate(t, lat, lng, presetObj, { ...opts, skipTomorrow: true });
            tomorrowFajr = next.fajr;
        }

        return {
            source,
            imsaak: this.formatTimeMins(imsaak),
            fajr: this.formatTimeMins(fajr),
            sunrise: this.formatTimeMins(sunrise),
            dhuhr: this.formatTimeMins(zohr),
            sunset: this.formatTimeMins(sunset),
            maghrib: this.formatTimeMins(maghrib),
            midnight: this.formatTimeMins(midnight),
            tomorrowFajr: tomorrowFajr || '--:--'
        };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AzanCalculator;
} else {
    window.AzanEngine = new AzanCalculator();

    window.AzanEngine.getTodayTimes = function (settings, date = new Date()) {
        const presetId = settings.preset || 'najaf';
        let presetObj = presetId === 'custom'
            ? { ...(prayerPresets.custom || {}), ...(settings.custom || {}) }
            : prayerPresets[presetId];

        if (!presetObj) presetObj = prayerPresets.najaf;

        const lat = typeof settings.latitude === 'number' ? settings.latitude : 51.5074;
        const lng = typeof settings.longitude === 'number' ? settings.longitude : -0.1278;

        // Geographic override policy.
        //
        // Inside the preset's home area the printed timetable always wins — a
        // Hujjat or Najaf user at home must match their mosque's calendar.
        // The setting only governs what happens once you travel outside it:
        //   'nearest'   -> snap to the closest covered city, if within reach
        //   'calculate' -> fall back to the calculation method
        let opts = { tuning: {
            fajrOffset: settings.fajrOffset || 0,
            zohrOffset: settings.zohrOffset || 0,
            maghribOffset: settings.maghribOffset || 0
        } };

        if (presetObj.overrideDataset) {
            const found = this.findTimetable(presetObj, lat, lng);
            const outside = !found || !found.isHome;
            if (outside && (settings.outsideAreaBehavior || 'nearest') === 'calculate') {
                opts.forceCalculate = true;
            }
        }

        return this.calculate(date, lat, lng, presetObj, opts);
    };
}
