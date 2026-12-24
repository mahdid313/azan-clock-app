/**
 * audio.js
 * Audio engine for Azan, Duas and Tasbeeh.
 *
 * Playback is priority-based. The original bug — "tasbeeh and azan clashing,
 * or azan just randomly stopping" — was caused by _play() unconditionally
 * pausing whatever was already sounding, while the tasbeeh guard only checked
 * whether the *current minute* was a prayer minute. An azan starting at 13:00
 * and running three minutes was therefore cut off by the 13:15 tasbeeh.
 *
 * Now every sound carries a priority. A sound may only interrupt something of
 * strictly lower priority; equal or lower priority either queues (duas) or is
 * dropped (tasbeeh). Azan can never be interrupted by anything.
 */

const AUDIO_PRIORITY = {
    TASBEEH: 1,
    DUA: 2,
    AZAN: 3
};

// Canonical asset layout, matching AUDIO_FILENAMES.txt and the original app.
const AUDIO_DIRS = {
    AZAN: 'Azan',
    DUAS: 'Duas',
    TASBEEH: 'Tasbeeh'
};

class AudioController {
    constructor() {
        this.player = document.getElementById('master-audio-player');
        this.queue = [];
        this.current = null;          // { filename, priority }
        this.lastPlayedEvent = null;
        this.lastTasbeehMinute = -1;
        this.missingFiles = new Set();

        this.tasbeehFiles = [
            'Alhamdulillah.mp3',
            'Salawat.mp3',
            'Subhanallah.mp3',
            'Takbeer.mp3'
        ];
        this.currentTasbeehIndex = 0;

        this.player.addEventListener('ended', () => this._onFinished());
        this.player.addEventListener('error', () => {
            const src = this.player.getAttribute('src');
            if (src && !this.missingFiles.has(src)) {
                this.missingFiles.add(src);
                if (typeof showError === 'function') {
                    showError(`Audio file missing: ${src}`, true);
                }
                console.warn('[audio] missing file:', src);
            }
            this._onFinished();
        });
    }

    // --- playback core ----------------------------------------------------

    get isBusy() {
        return this.current !== null && !this.player.paused && !this.player.ended;
    }

    _onFinished() {
        this.current = null;
        if (this.queue.length > 0) {
            const next = this.queue.shift();
            this._start(next.filename, next.volume, next.priority);
        }
    }

    /**
     * Request playback. Returns true if the sound started or was queued.
     *
     * - Higher priority than what is playing  -> interrupt.
     * - Otherwise, if `queueIfBusy`           -> queue behind it.
     * - Otherwise                             -> drop.
     */
    request(filename, volume, priority, queueIfBusy = false) {
        if (this.isBusy) {
            if (priority > this.current.priority) {
                this._start(filename, volume, priority);
                return true;
            }
            if (queueIfBusy) {
                this.queue.push({ filename, volume, priority });
                return true;
            }
            return false;
        }
        this._start(filename, volume, priority);
        return true;
    }

    _start(filename, volume, priority) {
        if (!this.player.paused) {
            this.player.pause();
            this.player.currentTime = 0;
        }

        this.current = { filename, priority };

        // A user-supplied replacement can be stored against the bare filename.
        const key = `audio_${filename.split('/').pop()}`;
        let src = filename;
        try {
            const customSrc = localStorage.getItem(key);
            if (customSrc) src = customSrc;
        } catch (e) { /* storage unavailable */ }

        this.player.src = src;
        const vol = typeof volume === 'number' ? volume : 80;
        this.player.volume = Math.max(0, Math.min(vol / 100, 1));
        this.player.play().catch(e => {
            // Autoplay policy or a missing file; either way, free the slot.
            console.log('[audio] playback prevented:', e && e.message);
            this._onFinished();
        });
    }

    stop() {
        this.player.pause();
        this.player.currentTime = 0;
        this.current = null;
        this.queue = [];
    }

    // --- settings preview (separate element, never touches the main queue) --

    testAudio(filename, volume) {
        const testPlayer = document.getElementById('test-audio-player');
        if (!testPlayer) return;
        testPlayer.src = filename;
        const vol = typeof volume === 'number' ? volume : 80;
        testPlayer.volume = Math.max(0, Math.min(vol / 100, 1));
        testPlayer.play().catch(e => console.log('[audio] test blocked:', e && e.message));
    }

    stopTestAudio() {
        const testPlayer = document.getElementById('test-audio-player');
        if (!testPlayer) return;
        testPlayer.pause();
        testPlayer.currentTime = 0;
    }

    // --- scheduling -------------------------------------------------------

    _timeToMinutes(timeStr) {
        if (!timeStr || timeStr === '--:--') return null;
        const parts = String(timeStr).split(':');
        const h = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (isNaN(h) || isNaN(m)) return null;
        return h * 60 + m;
    }

    _resolveTasbeehFile(setting) {
        const choice = String(setting || 'rotate');
        if (choice.toLowerCase() === 'rotate') {
            const file = this.tasbeehFiles[this.currentTasbeehIndex];
            this.currentTasbeehIndex = (this.currentTasbeehIndex + 1) % this.tasbeehFiles.length;
            return `${AUDIO_DIRS.TASBEEH}/${file}`;
        }
        return `${AUDIO_DIRS.TASBEEH}/${choice}`;
    }

    /**
     * Called by the master clock tick every second.
     */
    check(now, todayTimes, settings) {
        if (!todayTimes || !settings) return;

        // Only evaluate at the top of each minute. Seconds 0 and 1 are both
        // accepted so an event is not missed if the app starts mid-second.
        if (now.getSeconds() > 1) return;

        const h = String(now.getHours()).padStart(2, '0');
        const m = String(now.getMinutes()).padStart(2, '0');
        const currentTimeStr = `${h}:${m}`;
        const currentMinutes = now.getHours() * 60 + now.getMinutes();
        const dayOfWeek = now.getDay();

        const eventKey = `${now.getDate()}/${now.getMonth() + 1}-${currentTimeStr}`;
        const alreadyHandled = this.lastPlayedEvent === eventKey;

        // 1. Azan — highest priority, interrupts anything.
        const azanFor = [
            { time: todayTimes.fajr, enabled: settings.playFajrAzan },
            { time: todayTimes.dhuhr, enabled: settings.playZohrAzan },
            { time: todayTimes.maghrib, enabled: settings.playMaghribAzan }
        ];
        const isAzanMinute = azanFor.some(a => a.time === currentTimeStr);

        if (!alreadyHandled) {
            for (const a of azanFor) {
                if (a.time === currentTimeStr && a.enabled) {
                    this.request(
                        `${AUDIO_DIRS.AZAN}/${settings.azanAudio || 'Najaf.mp3'}`,
                        settings.volumeAzan,
                        AUDIO_PRIORITY.AZAN
                    );
                    this.lastPlayedEvent = eventKey;
                    return;
                }
            }
        }

        // 2. Duas — queue behind anything already playing rather than cutting it.
        const schedule = (settings.duaSchedule && settings.duaSchedule[dayOfWeek]) || [];
        let duaFired = false;

        if (!alreadyHandled) {
            schedule.forEach(event => {
                if (!event || !event.audio) return;

                let targetTime;
                if (event.prayer === 'Fixed Time') {
                    targetTime = this._timeToMinutes(event.offset);
                } else {
                    const baseMap = {
                        Fajr: todayTimes.fajr,
                        Sunrise: todayTimes.sunrise,
                        Zohr: todayTimes.dhuhr,
                        Maghrib: todayTimes.maghrib
                    };
                    const base = this._timeToMinutes(baseMap[event.prayer]);
                    if (base === null) return;
                    const off = parseInt(event.offset, 10);
                    targetTime = base + (isNaN(off) ? 0 : off);
                }

                if (targetTime === null || currentMinutes !== targetTime) return;

                this.request(
                    `${AUDIO_DIRS.DUAS}/${event.audio}`,
                    settings.volumeDuas,
                    AUDIO_PRIORITY.DUA,
                    true   // queue rather than interrupt
                );
                duaFired = true;
            });

            if (duaFired) this.lastPlayedEvent = eventKey;
        }

        // 3. Tasbeeh — lowest priority. Never interrupts, never queues; if
        //    anything at all is sounding (including an azan started minutes
        //    ago) it is simply skipped this cycle.
        const freq = parseInt(settings.tasbeehFrequency, 10);
        if (!settings.tasbeehEnabled || !freq || freq <= 0) {
            this.lastTasbeehMinute = -1;
            return;
        }

        if (now.getMinutes() % freq !== 0) {
            this.lastTasbeehMinute = -1;
            return;
        }

        if (duaFired || isAzanMinute || this.isBusy) return;
        if (this.lastTasbeehMinute === now.getMinutes()) return;

        const startMinutes = this._timeToMinutes(settings.tasbeehStart);
        const endMinutes = this._timeToMinutes(settings.tasbeehEnd);
        if (startMinutes === null || endMinutes === null) return;
        if (currentMinutes < startMinutes || currentMinutes > endMinutes) return;

        const started = this.request(
            this._resolveTasbeehFile(settings.tasbeehAudio),
            settings.volumeTasbeeh,
            AUDIO_PRIORITY.TASBEEH
        );
        if (started) {
            this.lastTasbeehMinute = now.getMinutes();
            this.lastPlayedEvent = eventKey;
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.AudioEngine = new AudioController();
});
