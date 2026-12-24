/**
 * storage.js
 * Unified interface for local storage
 */

const Storage = {
    // Default Settings
    defaultSettings: {
        // Location
        locationMethod: 'manual', // 'gps' or 'manual'
        latitude: 51.5074,
        longitude: -0.1278,
        city: 'London',
        
        // Methodology
        marja: 'sistani',
        preset: 'najaf',
        // What to do once you leave the preset's home area:
        // 'nearest'   -> snap to the closest covered city, if within reach
        // 'calculate' -> fall back to the calculation method
        outsideAreaBehavior: 'nearest',
        custom: {}, // fajrAngle, fajrFallback, zohrOffset, maghribOffset

        // Fine-tuning, applied on top of whichever source produced the time
        fajrOffset: 0,
        zohrOffset: 0,
        maghribOffset: 0,

        // Audio & Azan
        azanAudio: 'Najaf.mp3',
        volumeAzan: 80,
        playFajrAzan: true,
        playZohrAzan: true,
        playMaghribAzan: true,
        
        // Duas
        volumeDuas: 60,
        duaSchedule: {
            0: [], // Sunday
            1: [], // Monday
            2: [], // Tuesday
            3: [], // Wednesday
            4: [], // Thursday
            5: [], // Friday
            6: []  // Saturday
        },

        // Tasbeeh
        tasbeehEnabled: false,
        tasbeehStart: '09:00',
        tasbeehEnd: '21:00',
        tasbeehFrequency: 60,
        tasbeehAudio: 'Rotate',
        volumeTasbeeh: 40,

        // Display
        // App (portrait) is the default on a fresh install; Clock (landscape)
        // is the original always-on display mode.
        defaultView: 'portrait',
        theme: 'green',
        lightMode: false,
        fontSize: 'medium',
        timeFormat: '24h',
        showDate: true,
        showSunrise: true,
        showImsaak: false,
        showSunset: false,
        showTomorrowFajr: false,
        showBattery: true,
        showCountdown: true,
        showSeconds: true,
        brightness: 100,
        autoDim: false,

        // Notifications (App mode)
        notifyEnabled: false,
        notifyFajr: true,
        notifyZohr: true,
        notifyMaghrib: true,
        notifyMinutesBefore: 0,
        muted: false,
    },

    load: function() {
        try {
            const stored = localStorage.getItem('azan_unified_settings');
            if (stored) {
                return { ...this.defaultSettings, ...JSON.parse(stored) };
            }
        } catch (e) {
            console.error("Error loading settings:", e);
        }
        return { ...this.defaultSettings };
    },

    save: function(settings) {
        localStorage.setItem('azan_unified_settings', JSON.stringify(settings));
    },
    
    update: function(key, value) {
        const current = this.load();
        current[key] = value;
        this.save(current);
        return current;
    }
};

window.AppStorage = Storage;
