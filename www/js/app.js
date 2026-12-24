/**
 * app.js
 * The Master View Controller and Clock Loop
 */

class AppController {
    constructor() {
        this.settings = window.AppStorage.load();
        this.currentView = this.settings.defaultView || 'portrait';
        this.todayTimes = null;
        this.lastDateStr = null;

        this.initDOM();
        this.applySettings();
        this.initMobile();
        this.updateBattery();
        setInterval(() => this.updateBattery(), 60000);
        this.bindEvents();
        
        // Start Master Loop
        this.tick();
        setInterval(() => this.tick(), 1000);
    }

    /**
     * Clock view is a landscape always-on display: lock landscape, keep the
     * screen awake, hide the status bar. App view is an ordinary portrait
     * phone app: lock portrait, show the status bar, and let the screen sleep.
     */
    async applyViewChrome() {
        const isClock = this.currentView === 'landscape';
        try {
            // No bundler is used here, so bare-specifier dynamic imports cannot
            // resolve. Installed Capacitor plugins are read from the registry.
            const P = (window.Capacitor && window.Capacitor.Plugins) || {};
            if (window.Capacitor && window.Capacitor.isNativePlatform()) {
                if (P.ScreenOrientation) {
                    await P.ScreenOrientation.lock({ orientation: isClock ? 'landscape' : 'portrait' });
                }
                if (P.StatusBar) {
                    if (isClock) await P.StatusBar.hide(); else await P.StatusBar.show();
                }
                if (P.KeepAwake) {
                    if (isClock) await P.KeepAwake.keepAwake(); else await P.KeepAwake.allowSleep();
                }
            } else if (isClock && navigator.wakeLock) {
                // Only request when one is not already held. This runs on every
                // visibilitychange, and re-requesting each time is wasteful and
                // floods the console where the API is unavailable.
                if (!this.wakeLock || this.wakeLock.released) {
                    this.wakeLock = await navigator.wakeLock.request('screen');
                    this.wakeLock.addEventListener('release', () => { this.wakeLock = null; });
                }
            } else if (!isClock && this.wakeLock) {
                await this.wakeLock.release();
                this.wakeLock = null;
            }
        } catch (e) {
            // Expected on desktop browsers and when the page is backgrounded.
            // Logged once rather than on every visibility change.
            if (!this._chromeWarned) {
                this._chromeWarned = true;
                console.log('Screen/orientation features unavailable:', e && e.message);
            }
        }
    }

    async initMobile() {
        await this.applyViewChrome();
        
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') this.applyViewChrome();
        });
    }

    initDOM() {
        this.els = {
            viewLandscape: document.getElementById('view-landscape'),
            viewPortrait: document.getElementById('view-portrait'),
            
            app: {
                time: document.getElementById('app-current-time'),
                date: document.getElementById('app-current-date'),
                countdown: document.getElementById('app-next-prayer-countdown'),
                prayers: {
                    imsaak: { container: document.getElementById('app-prayer-imsaak'), time: document.getElementById('app-time-imsaak') },
                    fajr: { container: document.getElementById('app-prayer-fajr'), time: document.getElementById('app-time-fajr') },
                    sunrise: { container: document.getElementById('app-prayer-sunrise'), time: document.getElementById('app-time-sunrise') },
                    zohr: { container: document.getElementById('app-prayer-zohr'), time: document.getElementById('app-time-zohr') },
                    sunset: { container: document.getElementById('app-prayer-sunset'), time: document.getElementById('app-time-sunset') },
                    maghrib: { container: document.getElementById('app-prayer-maghrib'), time: document.getElementById('app-time-maghrib') },
                    midnight: { container: document.getElementById('app-prayer-midnight'), time: document.getElementById('app-time-midnight') },
                    tomorrowFajr: { container: document.getElementById('app-prayer-tomorrow-fajr'), time: document.getElementById('app-time-tomorrow-fajr') }
                }
            },
            landscape: {
                time: document.getElementById('current-time'),
                date: document.getElementById('current-date'),
                countdown: document.getElementById('countdown'),
                prayers: {
                    imsaak: { container: document.getElementById('prayer-imsaak'), time: document.getElementById('time-imsaak') },
                    fajr: { container: document.getElementById('prayer-fajr'), time: document.getElementById('time-fajr') },
                    sunrise: { container: document.getElementById('prayer-sunrise'), time: document.getElementById('time-sunrise') },
                    zohr: { container: document.getElementById('prayer-zohr'), time: document.getElementById('time-zohr') },
                    sunset: { container: document.getElementById('prayer-sunset'), time: document.getElementById('time-sunset') },
                    maghrib: { container: document.getElementById('prayer-maghrib'), time: document.getElementById('time-maghrib') },
                    midnight: { container: document.getElementById('prayer-midnight'), time: document.getElementById('time-midnight') },
                    tomorrowFajr: { container: document.getElementById('prayer-tomorrow-fajr'), time: document.getElementById('time-tomorrow-fajr') }
                }
            },
            battery: document.getElementById('battery'),
            tomorrowTimes: document.getElementById('tomorrow-times'),
            errorMessage: document.getElementById('error-message')
        };

        // Enforce initial view
        this.updateViewVisibility();
    }

    bindEvents() {
        // Additional bindings can go here
    }

    updateViewVisibility() {
        // Toggled by class rather than inline style, so each view keeps the
        // display mode its own CSS defines (the landscape view is a flex
        // column; an inline `display: block` silently broke its layout).
        const portrait = this.currentView === 'portrait';
        this.els.viewPortrait.style.display = '';
        this.els.viewLandscape.style.display = '';
        this.els.viewPortrait.classList.toggle('visible', portrait);
        this.els.viewLandscape.classList.toggle('visible', !portrait);
        document.body.classList.toggle('view-clock', !portrait);
        document.body.classList.toggle('view-app', portrait);
    }

    applySettings() {
        // Reset only the classes this method owns, so the view-mode classes
        // set by updateViewVisibility() survive.
        document.body.classList.forEach && [...document.body.classList]
            .filter(c => c.startsWith('theme-') || c.startsWith('font-') || c === 'light-mode')
            .forEach(c => document.body.classList.remove(c));

        if (this.settings.theme) {
            document.body.classList.add(`theme-${this.settings.theme}`);
        }
        if (this.settings.lightMode) {
            document.body.classList.add('light-mode');
        }
        if (this.settings.fontSize) {
            document.body.classList.add(`font-${this.settings.fontSize}`);
        }
        
        // Apply view mode
        if (this.settings.defaultView && this.currentView !== this.settings.defaultView) {
            this.currentView = this.settings.defaultView;
            this.updateViewVisibility();
            this.applyViewChrome();
        }
        
        // Show/hide based on toggles
        const toggleDisplay = (p, setting) => {
            if (this.els.app.prayers[p]?.container) {
                this.els.app.prayers[p].container.style.display = setting ? 'flex' : 'none';
            }
            if (this.els.landscape.prayers[p]?.container) {
                this.els.landscape.prayers[p].container.style.display = setting ? 'flex' : 'none';
            }
        };
        
        toggleDisplay('sunrise', this.settings.showSunrise);
        toggleDisplay('sunset', this.settings.showSunset);
        toggleDisplay('imsaak', this.settings.showImsaak);
        toggleDisplay('midnight', this.settings.showMidnight);
        toggleDisplay('tomorrowFajr', this.settings.showTomorrowFajr);

        // Date visibility
        [this.els.app.date, this.els.landscape.date].forEach(el => {
            if (el) el.style.display = this.settings.showDate ? 'block' : 'none';
        });

        if (this.els.app.countdown) this.els.app.countdown.style.display = this.settings.showCountdown ? 'block' : 'none';
        if (this.els.landscape.countdown) this.els.landscape.countdown.style.display = this.settings.showCountdown ? 'block' : 'none';
        
        if (this.els.battery) this.els.battery.style.display = this.settings.showBattery ? 'block' : 'none';
        
        // Apply brightness
        document.body.style.filter = `brightness(${this.settings.brightness || 100}%)`;
        
        // Mute button
        const btn = document.getElementById('mute-btn');
        if (btn) {
            if (this.settings.muted) {
                btn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';
            } else {
                btn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>';
            }
        }
    }

    onSettingsChanged() {
        this.settings = window.AppStorage.load();
        this.applySettings();
        this.lastDateStr = null; // Force recalculation
        this.tick();
    }

    async updateBattery() {
        if (!this.settings.showBattery || !navigator.getBattery) return;
        try {
            const battery = await navigator.getBattery();
            const level = Math.round(battery.level * 100);
            if (this.els.battery) {
                this.els.battery.innerText = `Battery: ${level}%`;
            }
        } catch (e) {
            console.log('Battery API not supported');
        }
    }

    updateTomorrowTimes(now) {
        if (!this.todayTimes || !this.els.tomorrowTimes) return;
        if (this.currentView !== 'landscape') { this.els.tomorrowTimes.style.display = 'none'; return; }
        const maghribDate = this.timeStrToDate(this.todayTimes.maghrib, now);
        if (!maghribDate || now <= maghribDate) {
            this.els.tomorrowTimes.style.display = 'none';
            return;
        }

        // Computed once per day, not once per tick — the engine scans a
        // 38-city dataset and this runs every second after Maghrib.
        if (this.tomorrowCacheDate !== this.lastDateStr) {
            const tomorrow = new Date(now);
            tomorrow.setDate(tomorrow.getDate() + 1);
            try {
                this.tomorrowTimesCache = window.AzanEngine.getTodayTimes(this.settings, tomorrow);
                this.tomorrowCacheDate = this.lastDateStr;
            } catch (e) {
                this.tomorrowTimesCache = null;
            }
        }

        const t = this.tomorrowTimesCache;
        if (!t) { this.els.tomorrowTimes.style.display = 'none'; return; }
        this.els.tomorrowTimes.innerHTML =
            `<div>Tomorrow — Fajr ${t.fajr} &nbsp;|&nbsp; Zohr ${t.dhuhr} &nbsp;|&nbsp; Maghrib ${t.maghrib}</div>`;
        this.els.tomorrowTimes.style.display = 'block';
    }

    tick() {
        const now = new Date();
        const dateStr = now.toDateString();

        // 1. Recalculate on boot and at midnight when the day rolls over.
        if (this.lastDateStr !== dateStr) {
            try {
                this.todayTimes = window.AzanEngine.getTodayTimes(this.settings, now);
            } catch (e) {
                console.error('Prayer time calculation failed:', e);
                showError('Could not calculate prayer times. Check your location in Settings.');
                this.todayTimes = null;
            }
            this.lastDateStr = dateStr;
            this.renderPrayerTimes();

            if (window.NotificationEngine) {
                window.NotificationEngine.reset();
                window.NotificationEngine.scheduleDay(this.todayTimes, this.settings, now);
            }
        }

        this.updateTomorrowTimes(now);

        // 2. Format times
        let timeStr = '';
        const m = now.getMinutes().toString().padStart(2, '0');
        const s = now.getSeconds().toString().padStart(2, '0');
        
        if (this.settings.timeFormat === '12' || this.settings.timeFormat === '12h') {
            const period = now.getHours() >= 12 ? 'PM' : 'AM';
            const displayH = now.getHours() % 12 || 12;
            timeStr = this.settings.showSeconds ? `${displayH}:${m}:${s} ${period}` : `${displayH}:${m} ${period}`;
        } else {
            const h = now.getHours().toString().padStart(2, '0');
            timeStr = this.settings.showSeconds ? `${h}:${m}:${s}` : `${h}:${m}`;
        }
        
        // 3. Update DOM for Both Views
        if (this.els.app.time) this.els.app.time.innerText = timeStr;
        if (this.els.landscape.time) this.els.landscape.time.innerText = timeStr;
        
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        const dateFormatted = now.toLocaleDateString('en-GB', options);
        if (this.els.app.date) this.els.app.date.innerText = dateFormatted;
        if (this.els.landscape.date) this.els.landscape.date.innerText = dateFormatted;

        // 4. Update Countdown
        this.updateCountdown(now);

        // 5. Trigger Audio Engine
        if (window.AudioEngine && !this.settings.muted) {
            window.AudioEngine.check(now, this.todayTimes, this.settings);
        }

        // 6. Notifications (browser fallback; native builds are pre-scheduled)
        if (window.NotificationEngine) {
            window.NotificationEngine.check(now, this.todayTimes, this.settings);
        }

        // Auto Dim
        if (this.settings.autoDim && this.todayTimes) {
            const maghribDate = this.timeStrToDate(this.todayTimes.maghrib, now);
            if (maghribDate && now > maghribDate) {
                document.body.style.filter = 'brightness(50%)';
            } else {
                document.body.style.filter = `brightness(${this.settings.brightness || 100}%)`;
            }
        }
    }

    renderPrayerTimes() {
        ['imsaak', 'fajr', 'sunrise', 'zohr', 'sunset', 'maghrib', 'midnight', 'tomorrowFajr'].forEach(p => {
            const key = p === 'zohr' ? 'dhuhr' : p;
            // Fall back to a placeholder rather than rendering "undefined".
            const timeStr = (this.todayTimes && this.todayTimes[key]) || '--:--';
            if (this.els.app.prayers[p]?.time) this.els.app.prayers[p].time.innerText = timeStr;
            if (this.els.landscape.prayers[p]?.time) this.els.landscape.prayers[p].time.innerText = timeStr;
        });
    }

    timeStrToDate(timeStr, baseDate) {
        if (!timeStr || timeStr === '--:--') return null;
        const [h, m] = timeStr.split(':');
        const d = new Date(baseDate);
        d.setHours(parseInt(h), parseInt(m), 0, 0);
        return d;
    }

    updateCountdown(now) {
        if (!this.todayTimes) return;

        // The countdown targets only the three prayers. Sunrise, Sunset,
        // Midnight and Imsaak are reference times — they are displayed but
        // never counted down to.
        const pTimes = [
            { id: 'fajr', name: 'Fajr', date: this.timeStrToDate(this.todayTimes.fajr, now) },
            { id: 'zohr', name: 'Zohr', date: this.timeStrToDate(this.todayTimes.dhuhr, now) },
            { id: 'maghrib', name: 'Maghrib', date: this.timeStrToDate(this.todayTimes.maghrib, now) }
        ];

        let next = null;
        for (let p of pTimes) {
            if (p.date && p.date > now) {
                next = p;
                break;
            }
        }

        // Reset highlights
        Object.values(this.els.app.prayers).forEach(p => { p.container?.classList.remove('active'); p.container?.classList.remove('upcoming'); });
        Object.values(this.els.landscape.prayers).forEach(p => { p.container?.classList.remove('active'); p.container?.classList.remove('upcoming'); });

        // After Maghrib the next prayer is tomorrow's Fajr, so keep counting
        // rather than freezing on a static message.
        let label, targetDate;
        if (next) {
            label = next.name;
            targetDate = next.date;

            // Colour coding: amber from 30 minutes out, green in the final 5.
            const diffMins = Math.floor((next.date - now) / 60000);
            const cls = diffMins <= 5 ? 'active' : diffMins <= 30 ? 'upcoming' : null;
            if (cls) {
                this.els.app.prayers[next.id]?.container?.classList.add(cls);
                this.els.landscape.prayers[next.id]?.container?.classList.add(cls);
            }
        } else {
            label = 'Fajr';
            const tomorrow = new Date(now);
            tomorrow.setDate(tomorrow.getDate() + 1);
            targetDate = this.timeStrToDate(this.todayTimes.tomorrowFajr, tomorrow);
            this.els.app.prayers['tomorrowFajr']?.container?.classList.add('upcoming');
            this.els.landscape.prayers['tomorrowFajr']?.container?.classList.add('upcoming');
        }

        if (!targetDate) {
            if (this.els.app.countdown) this.els.app.countdown.innerText = '';
            if (this.els.landscape.countdown) this.els.landscape.countdown.innerText = '';
            return;
        }

        const totalSecs = Math.max(0, Math.floor((targetDate - now) / 1000));
        const hStr = Math.floor(totalSecs / 3600).toString().padStart(2, '0');
        const mStr = Math.floor((totalSecs % 3600) / 60).toString().padStart(2, '0');
        const sStr = (totalSecs % 60).toString().padStart(2, '0');

        const text = `${label} in ${hStr}:${mStr}:${sStr}`;
        if (this.els.app.countdown) this.els.app.countdown.innerText = text;
        if (this.els.landscape.countdown) this.els.landscape.countdown.innerText = text;
    }
}

function toggleMute() {
    const s = window.AppStorage.load();
    s.muted = !s.muted;
    window.AppStorage.save(s);
    const btn = document.getElementById('mute-btn');
    if (btn) {
        if (s.muted) {
            if (window.AudioEngine) window.AudioEngine.stop();
            btn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';
        } else {
            btn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>';
        }
    }
    if (window.App) window.App.settings = window.AppStorage.load();
}

function showError(message, isError = true) {
    const el = document.getElementById('error-message');
    if (!el) return;
    el.textContent = message;
    el.className = isError ? 'error-message show' : 'error-message show success';
    setTimeout(() => { el.classList.remove('show'); }, 3000);
}

// Bootstrap
window.addEventListener('DOMContentLoaded', () => {
    window.App = new AppController();
});
