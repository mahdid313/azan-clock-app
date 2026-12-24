// ui.js handles the clock ticking, rendering times, and highlighting the next prayer

class UIController {
    constructor(engine) {
        this.engine = engine;
        this.currentTimes = null;
        
        // DOM Elements
        this.els = {
            time: document.getElementById('app-current-time'),
            date: document.getElementById('app-current-date'),
            countdown: document.getElementById('app-next-prayer-countdown'),
            prayers: {
                fajr: { container: document.getElementById('app-prayer-fajr'), time: document.getElementById('app-time-fajr') },
                sunrise: { container: document.getElementById('app-prayer-sunrise'), time: document.getElementById('app-time-sunrise') },
                zohr: { container: document.getElementById('app-prayer-zohr'), time: document.getElementById('app-time-zohr') },
                sunset: { container: document.getElementById('app-prayer-sunset'), time: document.getElementById('app-time-sunset') },
                maghrib: { container: document.getElementById('app-prayer-maghrib'), time: document.getElementById('app-time-maghrib') },
                midnight: { container: document.getElementById('app-prayer-midnight'), time: document.getElementById('app-time-midnight') }
            }
        };

        // Simulated user GPS (London center by default, should ideally come from Capacitor Geolocation plugin)
        this.lat = 51.5074;
        this.lng = -0.1278;
        
        this.startClock();
    }

    startClock() {
        this.tick();
        setInterval(() => this.tick(), 1000);
    }

    tick() {
        const now = new Date();
        
        // Update Time
        const h = now.getHours().toString().padStart(2, '0');
        const m = now.getMinutes().toString().padStart(2, '0');
        const s = now.getSeconds().toString().padStart(2, '0');
        this.els.time.innerText = `${h}:${m}:${s}`;
        
        // Update Date
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        this.els.date.innerText = now.toLocaleDateString('en-GB', options);

        // Fetch new prayer times if it's a new day or we don't have them
        const dateStr = now.toDateString();
        if (this.lastCalculatedDate !== dateStr) {
            this.calculatePrayerTimes(now);
            this.lastCalculatedDate = dateStr;
        }

        // Highlight next prayer
        this.updateNextPrayer(now);
    }

    calculatePrayerTimes(date) {
        // Read active preset from local storage or default to Najaf
        let presetId = localStorage.getItem('azan_preset') || 'najaf';
        let customSettings = JSON.parse(localStorage.getItem('azan_settings')) || null;
        
        let presetObj;
        if (presetId === 'custom' && customSettings) {
            presetObj = customSettings;
        } else {
            presetObj = prayerPresets[presetId];
        }

        // Check Travel Mode override
        const isTravelMode = localStorage.getItem('azan_travel_mode') !== 'false';
        if (!isTravelMode) {
            presetObj = { ...presetObj, overrideDataset: null }; // disable override
        }

        this.currentTimes = this.engine.calculate(date, this.lat, this.lng, presetObj);
        
        // Update DOM
        this.els.prayers.fajr.time.innerText = this.currentTimes.fajr;
        this.els.prayers.sunrise.time.innerText = this.currentTimes.sunrise;
        this.els.prayers.zohr.time.innerText = this.currentTimes.dhuhr;
        this.els.prayers.sunset.time.innerText = this.currentTimes.sunset;
        this.els.prayers.maghrib.time.innerText = this.currentTimes.maghrib;
        this.els.prayers.midnight.time.innerText = this.currentTimes.midnight;
    }

    timeStrToDate(timeStr, baseDate) {
        if (!timeStr) return null;
        const [h, m] = timeStr.split(':');
        const d = new Date(baseDate);
        d.setHours(parseInt(h), parseInt(m), 0, 0);
        return d;
    }

    updateNextPrayer(now) {
        if (!this.currentTimes) return;

        const pTimes = [
            { id: 'fajr', name: 'Fajr', date: this.timeStrToDate(this.currentTimes.fajr, now) },
            { id: 'sunrise', name: 'Sunrise', date: this.timeStrToDate(this.currentTimes.sunrise, now) },
            { id: 'zohr', name: 'Zohr', date: this.timeStrToDate(this.currentTimes.dhuhr, now) },
            { id: 'sunset', name: 'Sunset', date: this.timeStrToDate(this.currentTimes.sunset, now) },
            { id: 'maghrib', name: 'Maghrib', date: this.timeStrToDate(this.currentTimes.maghrib, now) },
            { id: 'midnight', name: 'Midnight', date: this.timeStrToDate(this.currentTimes.midnight, now) }
        ];

        let next = null;
        for (let p of pTimes) {
            if (p.date > now) {
                next = p;
                break;
            }
        }

        // Reset all highlights
        Object.values(this.els.prayers).forEach(p => p.container.classList.remove('active'));

        if (next) {
            this.els.prayers[next.id].container.classList.add('active');
            
            // Calculate countdown
            const diffMs = next.date - now;
            const diffMins = Math.floor(diffMs / 60000);
            const h = Math.floor(diffMins / 60);
            const m = diffMins % 60;
            
            if (h > 0) {
                this.els.countdown.innerText = `${next.name} in ${h}h ${m}m`;
            } else {
                this.els.countdown.innerText = `${next.name} in ${m}m`;
            }
        } else {
            // All prayers passed, next is Fajr tomorrow
            this.els.prayers['fajr'].container.classList.add('active');
            this.els.countdown.innerText = "Next: Fajr tomorrow";
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    const engine = new window.AzanCalculator();
    window.ui = new UIController(engine);
});
