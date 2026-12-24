/**
 * notifications.js
 * Prayer time notifications for App (portrait) mode.
 *
 * The settings UI persisted notifyEnabled / notifyFajr / notifyZohr /
 * notifyMaghrib / notifyMinutesBefore, but nothing ever read them. This module
 * consumes them.
 *
 * On a Capacitor build it schedules real local notifications through
 * @capacitor/local-notifications, so they fire even when the app is closed.
 * In a browser it falls back to the Notification API, which only fires while
 * the page is open.
 */

class NotificationController {
    constructor() {
        this.permission = 'default';
        this.native = null;           // LocalNotifications plugin, when available
        this.scheduledForDate = null; // date key the native schedule covers
        this.firedWeb = new Set();    // dedupe for the browser fallback
        this.init();
    }

    async init() {
        try {
            // These pages are loaded as plain scripts with no bundler, so a
            // bare `import('@capacitor/local-notifications')` cannot resolve.
            // Capacitor exposes installed plugins on window.Capacitor.Plugins,
            // which is the correct access path for an unbundled web layer.
            const plugins = window.Capacitor && window.Capacitor.Plugins;
            if (window.Capacitor && window.Capacitor.isNativePlatform() && plugins && plugins.LocalNotifications) {
                this.native = plugins.LocalNotifications;
                const res = await this.native.checkPermissions();
                this.permission = res.display;
            } else if ('Notification' in window) {
                this.permission = Notification.permission;
            }
        } catch (e) {
            console.log('[notifications] unavailable:', e && e.message);
        }
    }

    get available() {
        return !!this.native || ('Notification' in window);
    }

    async requestPermission() {
        try {
            if (this.native) {
                const res = await this.native.requestPermissions();
                this.permission = res.display;
                return this.permission === 'granted';
            }
            if ('Notification' in window) {
                this.permission = await Notification.requestPermission();
                return this.permission === 'granted';
            }
        } catch (e) {
            console.log('[notifications] permission request failed:', e && e.message);
        }
        return false;
    }

    _enabledPrayers(settings) {
        const list = [];
        if (settings.notifyFajr) list.push({ id: 1, key: 'fajr', label: 'Fajr' });
        if (settings.notifyZohr) list.push({ id: 2, key: 'dhuhr', label: 'Zohr' });
        if (settings.notifyMaghrib) list.push({ id: 3, key: 'maghrib', label: 'Maghrib' });
        return list;
    }

    _body(label, minsBefore) {
        return minsBefore > 0
            ? `${label} is in ${minsBefore} minute${minsBefore === 1 ? '' : 's'}.`
            : `It is time for ${label}.`;
    }

    /**
     * Schedule the whole day at once. Native only — this is what allows a
     * notification to arrive with the app closed.
     */
    async scheduleDay(todayTimes, settings, date = new Date()) {
        if (!this.native || !settings.notifyEnabled) return;
        if (this.permission !== 'granted') return;

        const dateKey = date.toDateString();
        if (this.scheduledForDate === dateKey) return;

        const minsBefore = parseInt(settings.notifyMinutesBefore, 10) || 0;
        const notifications = [];

        for (const p of this._enabledPrayers(settings)) {
            const timeStr = todayTimes[p.key];
            if (!timeStr || timeStr === '--:--') continue;
            const [h, m] = timeStr.split(':').map(Number);
            if (isNaN(h) || isNaN(m)) continue;

            const at = new Date(date);
            at.setHours(h, m - minsBefore, 0, 0);
            if (at <= new Date()) continue;

            notifications.push({
                id: p.id,
                title: `${p.label} — Azan Clock`,
                body: this._body(p.label, minsBefore),
                schedule: { at }
            });
        }

        try {
            await this.native.cancel({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }] });
            if (notifications.length) await this.native.schedule({ notifications });
            this.scheduledForDate = dateKey;
        } catch (e) {
            console.log('[notifications] schedule failed:', e && e.message);
        }
    }

    /**
     * Browser fallback: fire from the clock tick while the page is open.
     * Native builds use scheduleDay() instead, so this is a no-op there.
     */
    check(now, todayTimes, settings) {
        if (this.native) return;
        if (!settings.notifyEnabled || this.permission !== 'granted') return;
        if (!todayTimes || now.getSeconds() > 1) return;

        const minsBefore = parseInt(settings.notifyMinutesBefore, 10) || 0;
        const currentMinutes = now.getHours() * 60 + now.getMinutes();

        for (const p of this._enabledPrayers(settings)) {
            const timeStr = todayTimes[p.key];
            if (!timeStr || timeStr === '--:--') continue;
            const [h, m] = timeStr.split(':').map(Number);
            if (isNaN(h) || isNaN(m)) continue;

            const target = h * 60 + m - minsBefore;
            if (currentMinutes !== target) continue;

            const dedupe = `${now.toDateString()}-${p.key}`;
            if (this.firedWeb.has(dedupe)) continue;
            this.firedWeb.add(dedupe);

            try {
                new Notification(`${p.label} — Azan Clock`, {
                    body: this._body(p.label, minsBefore),
                    tag: dedupe
                });
            } catch (e) {
                console.log('[notifications] display failed:', e && e.message);
            }
        }
    }

    /** Called when the day rolls over or settings change. */
    reset() {
        this.scheduledForDate = null;
        this.firedWeb.clear();
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.NotificationEngine = new NotificationController();
});
