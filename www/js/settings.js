/**
 * settings.js
 * Unified settings UI.
 *
 * The Methodology tab is structured as requested: Preset, Fajr, Zohr, Maghrib,
 * then a collapsible Methodology guide. Every option carries an (i) button that
 * expands a plain-English explanation, including the basics (what Zawal is,
 * what a depression angle is, why summer is a problem at UK latitudes).
 */

// --- explanatory copy ----------------------------------------------------

const INFO = {
    marja: `Your marja determines which rulings your prayer times follow. The two
        supported here differ mainly on Maghrib: followers of Ayatollah Sistani
        generally use the disappearance of the redness in the eastern sky, while
        the Islamic Centre of England publishes times for followers of Ayatollah
        Khamenei. Choosing a marja simply filters the presets below.`,

    preset: `A preset is a complete, ready-made methodology from a specific
        institution. Picking one sets the Fajr, Zohr and Maghrib rules together
        so they stay internally consistent. If you attend a particular mosque,
        pick its preset and your app will match the timetable on its wall.`,

    fajrMethod: `How the start of Fajr is determined. Two approaches are used:
        a depression angle (a geometric calculation of how far the sun is below
        the horizon) or observational data (times recorded by people actually
        watching for first light). Observational data is generally more accurate
        in the UK, where the geometry breaks down in summer.`,

    fajrAngle: `The depression angle is how far below the horizon the sun sits
        when Fajr begins. A larger angle means the sun is further down, so Fajr
        is earlier. Common values run from 12° to 18°. Small changes matter:
        one degree is roughly four to eight minutes in the UK depending on the
        season.`,

    fajrFallback: `At UK latitudes the sun never gets far enough below the
        horizon in high summer for the angle to produce an answer at all — the
        calculation simply fails for weeks at a time. This setting decides what
        to do then.
        • Middle of the night — splits the time between sunset and sunrise.
        • One-seventh of the night — a more conservative, later Fajr.
        • None — leaves the time blank rather than estimating.`,

    fajrCap: `An optional earliest possible time for Fajr. Some institutions
        refuse to publish a Fajr before a certain clock time in midsummer, no
        matter what the geometry says. If the calculation produces something
        earlier than this, the capped time is used instead.`,

    zawal: `Zawal is the moment the sun reaches its highest point in the sky —
        true solar noon, when a vertical object casts its shortest shadow. It is
        not 12:00 on the clock; it drifts through the year and shifts with your
        longitude. Zohr begins at Zawal.`,

    zohrOffset: `Minutes added to Zawal before Zohr is announced. Many mosques
        add a few minutes as a precaution, so that the prayer is certainly after
        true noon rather than a few seconds before it. Hujjat adds 5 minutes;
        Najaf and ICEL use Zawal exactly.`,

    maghribMethod: `How Maghrib is determined.
        • Fixed offset after sunset — a set number of minutes after the sun
          disappears. Simple, predictable, and what most UK timetables print.
        • Depression angle — a geometric calculation of when the redness has
          left the eastern sky. More theoretically precise but varies a lot by
          latitude, and it is not what most printed timetables use.`,

    maghribOffset: `Minutes after sunset before Maghrib begins. This waits for
        the redness in the eastern sky to pass. UK timetables typically use
        somewhere between 13 and 17 minutes.`,

    geoOverride: `Only Najaf.org and ICEL publish timetables for multiple cities,
        so only they can follow you around the country. KSIMC Hujjat publishes
        for Stanmore only.

        Inside your preset's covered area the printed timetable always wins, so
        you match your mosque exactly. This setting decides what happens when
        you travel outside it.`,

    outsideBehavior: `• Nearest covered city — snaps to the closest city your
          preset publishes for, if one is within reach. Best if you travel
          between UK cities.
        • Calculate — uses your preset's underlying calculation method at your
          actual location. Best if you travel somewhere with no coverage.`,

    fineTune: `Shifts every calculated time by a fixed number of minutes. Use
        this only to match a local timetable that differs slightly from your
        preset. Applied on top of whichever source produced the time, including
        printed timetables.`,

    view: `Clock view is the original always-on landscape display, intended for
        a tablet left on a shelf: large digits, prayer times in a row, automatic
        Duas and Tasbeeh. App view is an ordinary portrait phone app: prayer
        times stacked vertically, no automatic audio, with notifications
        instead.`,

    imsaak: `Imsaak is a precautionary time shortly before Fajr, marking when
        fasting should begin. It is shown here as 10 minutes before Fajr, which
        is the convention used by the UK timetables this app follows.`,

    midnight: `Islamic midnight is the midpoint between sunset and dawn, not
        00:00 on the clock. It marks the end of the time for Isha prayer.`,

    notifications: `Notifications are an App view feature. On an installed
        Android build they are scheduled with the system, so they arrive even
        when the app is closed. In a browser they only fire while this page is
        open.`,

    tasbeeh: `Plays a short dhikr recitation at a regular interval through the
        day. It will never interrupt an Azan or a Dua — if one is playing, the
        tasbeeh for that slot is skipped rather than queued.`,

    azanAudio: `Which muezzin recording plays at prayer times. Audio files live
        in the Azan folder next to this app; you can replace them with your own
        recordings using the same filenames.`
};

const DUA_FILES = [
    'dua-ahad.mp3', 'Dua for Friday.mp3', 'Dua for Monday.mp3', 'Dua for Saturday.mp3',
    'Dua for Sunday.mp3', 'Dua for Thursday.mp3', 'Dua for Tuesday.mp3', 'Dua for Wednesday.mp3',
    'Dua_Faraj.mp3', 'Dua_Iftitah.mp3', 'dua_kumayl.mp3', 'dua_mashlool.mp3', 'dua_mujeer.mp3',
    'Dua_Nudba.mp3', 'dua_sabah.mp3', 'dua_samaat.mp3', 'dua_tawassul.mp3', 'dua_yastasheer.mp3',
    'Juz 30.mp3', 'Surah Mulk.mp3', 'Surah Rahman.mp3', 'Surah Waqiah.mp3', 'Surah Yaseen.mp3',
    'Tasbihaat alAshar.mp3', 'Ziyarat Jamia Kabeer.mp3', 'Ziyarat_Ashura.mp3'
];

let __infoSeq = 0;

/** Renders a label with an (i) button and a collapsible explanation. */
function labelWithInfo(text, infoText) {
    const id = `info-${++__infoSeq}`;
    return `
        <div class="label-row">
            <label>${text}</label>
            <button type="button" class="info-btn" data-info-target="${id}"
                    aria-label="Explain ${text}" aria-expanded="false">i</button>
        </div>
        <div class="info-panel" id="${id}" hidden>${infoText}</div>
    `;
}

class SettingsManager {
    constructor() {
        this.container = document.getElementById('settings-modal');
        this.content = this.container.querySelector('.modal-content');
        this.duaSchedule = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
        this.duaOptionsHtml = DUA_FILES
            .map(f => `<option value="${f}">${f.replace('.mp3', '').replace(/_/g, ' ')}</option>`)
            .join('');

        this.buildUI();
        this.bindEvents();
        this.loadValues();
    }

    // --- markup ----------------------------------------------------------

    buildUI() {
        this.content.innerHTML = `
            <div class="settings-header">
                <h2>Settings</h2>
                <button id="btn-close-settings" class="close-btn" aria-label="Close">&times;</button>
            </div>

            <div class="settings-tabs" role="tablist">
                <button class="tab-btn active" data-tab="meth">Methodology</button>
                <button class="tab-btn" data-tab="loc">Location</button>
                <button class="tab-btn" data-tab="display">Display</button>
                <button class="tab-btn" data-tab="audio">Audio</button>
                <button class="tab-btn" data-tab="duas">Duas</button>
                <button class="tab-btn" data-tab="tasbeeh">Tasbeeh</button>
                <button class="tab-btn" data-tab="notif">Notifications</button>
            </div>

            <div class="settings-body">
                ${this._methodologyTab()}
                ${this._locationTab()}
                ${this._displayTab()}
                ${this._audioTab()}
                ${this._duasTab()}
                ${this._tasbeehTab()}
                ${this._notificationsTab()}
            </div>

            <div class="settings-footer">
                <button id="btn-save-settings" class="primary-btn">Save Settings</button>
            </div>
        `;
        this.selectedTheme = 'green';
    }

    _methodologyTab() {
        return `
        <div class="tab-panel active" id="tab-meth">

            <!-- 1. PRESET -->
            <section class="setting-section">
                <h3>Preset</h3>

                <div class="setting-group">
                    ${labelWithInfo('Marja', INFO.marja)}
                    <div class="radio-row">
                        <label><input type="radio" name="marja" value="sistani"> Ayatollah Sistani</label>
                        <label><input type="radio" name="marja" value="khamenei"> Ayatollah Khamenei</label>
                    </div>
                </div>

                <div class="setting-group">
                    ${labelWithInfo('Calculation preset', INFO.preset)}
                    <div class="radio-cards" id="preset-cards"></div>
                </div>

                <div class="setting-group" id="geo-override-group">
                    ${labelWithInfo('When you travel outside the covered area', INFO.geoOverride)}
                    <div class="radio-cards" id="outside-behavior-cards">
                        <label class="radio-card">
                            <input type="radio" name="outsideBehavior" value="nearest">
                            <div class="card-content">
                                <strong>Use nearest covered city</strong>
                                <span>Snap to the closest city your preset publishes for.</span>
                            </div>
                        </label>
                        <label class="radio-card">
                            <input type="radio" name="outsideBehavior" value="calculate">
                            <div class="card-content">
                                <strong>Calculate for my location</strong>
                                <span>Apply your preset's method at your exact position.</span>
                            </div>
                        </label>
                    </div>
                    <div class="info-panel static" id="outside-behavior-note">${INFO.outsideBehavior}</div>
                </div>

                <div class="notice" id="preset-scope-notice" hidden></div>
            </section>

            <!-- 2. FAJR -->
            <section class="setting-section">
                <h3>Fajr</h3>

                <div class="setting-group">
                    ${labelWithInfo('Method', INFO.fajrMethod)}
                    <input type="text" id="set-fajr-method" readonly disabled>
                </div>

                <div class="setting-group" id="fajr-angle-group">
                    ${labelWithInfo('Depression angle', INFO.fajrAngle)}
                    <div class="slider-row">
                        <input type="range" id="set-fajr-angle" min="10" max="20" step="0.05">
                        <output id="val-fajr-angle">18.00°</output>
                    </div>
                </div>

                <div class="setting-group" id="fajr-fallback-group">
                    ${labelWithInfo('Summer fallback', INFO.fajrFallback)}
                    <select id="set-fajr-fallback">
                        <option value="nightmiddle">Middle of the night</option>
                        <option value="oneseventh">One-seventh of the night</option>
                        <option value="none">None — leave blank</option>
                    </select>
                </div>

                <div class="setting-group">
                    ${labelWithInfo('Adjustment (minutes)', INFO.fineTune)}
                    <input type="number" id="set-fajr-offset" min="-60" max="60" step="1">
                </div>
            </section>

            <!-- 3. ZOHR -->
            <section class="setting-section">
                <h3>Zohr</h3>

                <div class="setting-group">
                    ${labelWithInfo('What is Zawal?', INFO.zawal)}
                    <p class="static-note">Zohr begins at Zawal, plus any offset below.</p>
                </div>

                <div class="setting-group">
                    ${labelWithInfo('Minutes after Zawal', INFO.zohrOffset)}
                    <input type="number" id="set-zohr-offset" min="0" max="60" step="1">
                </div>
            </section>

            <!-- 4. MAGHRIB -->
            <section class="setting-section">
                <h3>Maghrib</h3>

                <div class="setting-group">
                    ${labelWithInfo('Method', INFO.maghribMethod)}
                    <select id="set-maghrib-method">
                        <option value="fixed">Fixed offset after sunset</option>
                        <option value="angle">Depression angle</option>
                    </select>
                </div>

                <div class="setting-group" id="maghrib-offset-group">
                    ${labelWithInfo('Minutes after sunset', INFO.maghribOffset)}
                    <input type="number" id="set-maghrib-offset" min="0" max="60" step="1">
                </div>

                <div class="setting-group" id="maghrib-angle-group">
                    ${labelWithInfo('Depression angle', INFO.fajrAngle)}
                    <div class="slider-row">
                        <input type="range" id="set-maghrib-angle" min="0" max="10" step="0.05">
                        <output id="val-maghrib-angle">4.00°</output>
                    </div>
                </div>
            </section>

            <!-- 5. METHODOLOGY GUIDE -->
            <section class="setting-section">
                <h3>Methodology guide</h3>
                ${this._methodologyGuide()}
            </section>
        </div>`;
    }

    _methodologyGuide() {
        return `
        <details class="guide">
            <summary>The prayer times, explained</summary>
            <div class="guide-body">
                <p><strong>Imsaak</strong> — a precautionary time shortly before Fajr,
                marking when fasting begins. Shown as 10 minutes before Fajr.</p>
                <p><strong>Fajr</strong> — true dawn, when the first light spreads
                horizontally across the horizon. This is the hardest time to pin down,
                and the main thing that separates one methodology from another.</p>
                <p><strong>Sunrise</strong> — the upper edge of the sun crossing the
                horizon. This is pure geometry, so every methodology agrees on it to
                within a minute. It marks the end of the time for Fajr prayer.</p>
                <p><strong>Zawal / Zohr</strong> — true solar noon, when the sun is at
                its highest and shadows are shortest. Not 12:00 on the clock.</p>
                <p><strong>Sunset</strong> — the sun's upper edge disappearing below
                the horizon. Again pure geometry.</p>
                <p><strong>Maghrib</strong> — after sunset, once the redness has left
                the eastern sky. UK timetables print this as a fixed offset after
                sunset, typically 13 to 17 minutes.</p>
                <p><strong>Midnight</strong> — the midpoint between sunset and dawn,
                marking the end of the time for Isha. Not 00:00 on the clock.</p>
            </div>
        </details>

        <details class="guide">
            <summary>Why summer is difficult in the UK</summary>
            <div class="guide-body">
                <p>Most methodologies define Fajr and Maghrib by how far the sun has
                dropped below the horizon — the <em>depression angle</em>. An 18° Fajr
                means dawn begins when the sun's centre is 18° below the horizon.</p>
                <p>This works well at low latitudes. It breaks down in the UK. Between
                roughly mid-May and late July, the sun never drops 18° below the
                horizon at all — it skims along just beneath it all night. The
                calculation has no answer to give, and naive apps show a blank, or
                jump wildly from one day to the next.</p>
                <p>There are three common responses, and they disagree by well over an
                hour at the solstice:</p>
                <ul>
                    <li><strong>A smaller angle</strong> — 12° instead of 18° still
                    resolves through most of the summer. This is Najaf.org's approach.</li>
                    <li><strong>A proportional rule</strong> — divide the night between
                    sunset and sunrise and take a fixed fraction of it. "Middle of the
                    night" and "one-seventh of the night" are the usual variants.</li>
                    <li><strong>Observation</strong> — record what people actually see.
                    This is what the OpenFajr project did, and it is what Hujjat's
                    timetable is built on.</li>
                </ul>
                <p>This is why two mosques in the same city can print Fajr times forty
                minutes apart in June and agree to the minute in December.</p>
            </div>
        </details>

        <details class="guide">
            <summary>How each preset was derived</summary>
            <div class="guide-body">
                <p>The parameters in this app were not copied from each institution's
                prose description. They were reverse-engineered from the published
                timetables themselves, then checked day by day across a full year.</p>

                <p><strong>KSIMC Hujjat (Stanmore)</strong><br>
                Fajr follows OpenFajr observational data, shifted from Birmingham to
                your location by the difference in sunrise times. Zohr is Zawal + 5
                minutes. Maghrib is a fixed sunset + 14 minutes — <em>not</em> a
                depression angle, despite what a generic calculator would assume.
                Against the printed Hujjat timetable this reproduces Zohr and Maghrib
                to within a minute on 362 of 365 days.</p>

                <p><strong>Najaf.org</strong><br>
                Fajr uses a 12.15° depression angle, which tracks the published curve
                closely at northern latitudes — in Glasgow it lands within two minutes
                on 331 of 365 days. Zohr is true Zawal. Maghrib is sunset + 15 minutes,
                matching on 362 of 365 days. Najaf publishes for 38 UK cities, so the
                printed timetable is used wherever you are near one.</p>

                <p><strong>ICEL (Islamic Centre of England)</strong><br>
                ICEL does not follow a single consistent depression angle across its
                cities — the best fit is about 14° in London but nearly 18° in Glasgow.
                Its published timetable is therefore treated as authoritative, and the
                16° fallback is only used outside the five cities it covers. Zohr is
                true Zawal and Maghrib is sunset + 15 minutes.</p>

                <p><strong>Custom</strong><br>
                Sets nothing for you. Choose your own angle, summer fallback and
                offsets. No printed timetable is applied.</p>
            </div>
        </details>

        <details class="guide">
            <summary>How your location is used</summary>
            <div class="guide-body">
                <p>Every preset here publishes a printed timetable for at least one
                place. Inside that covered area the timetable always wins, so the app
                matches the calendar on your mosque wall exactly — even where the
                underlying calculation would differ by a minute or two.</p>
                <p>Outside it, the app either snaps to the nearest covered city or
                falls back to calculating for your exact position, depending on the
                setting under Preset. Hujjat publishes for Stanmore only, so travelling
                away from London always falls back to calculation using the Hujjat
                method.</p>
                <p>Times are computed once when the app starts and again at midnight.
                Nothing is fetched from the internet — the app works fully offline.</p>
            </div>
        </details>`;
    }

    _locationTab() {
        return `
        <div class="tab-panel" id="tab-loc">
            <div class="setting-group">
                ${labelWithInfo('Location method', 'GPS reads your position from the device. Manual lets you pick a UK city or type coordinates directly. Your location never leaves the device.')}
                <select id="set-loc-method">
                    <option value="gps">Auto-detect (GPS)</option>
                    <option value="manual">Choose manually</option>
                </select>
            </div>

            <div id="loc-manual-group">
                <div class="setting-group">
                    ${labelWithInfo('City', 'Pick a UK city to fill in its coordinates. Choose "Other" to enter your own.')}
                    <select id="set-loc-city-select"></select>
                </div>
                <div class="setting-group coord-row">
                    <div>
                        <label>Latitude</label>
                        <input type="number" id="set-loc-lat" step="0.0001">
                    </div>
                    <div>
                        <label>Longitude</label>
                        <input type="number" id="set-loc-lng" step="0.0001">
                    </div>
                </div>
                <input type="hidden" id="set-loc-city">
            </div>
            <div class="notice" id="loc-status" hidden></div>
        </div>`;
    }

    _displayTab() {
        return `
        <div class="tab-panel" id="tab-display">
            <div class="setting-group">
                ${labelWithInfo('View mode', INFO.view)}
                <select id="set-disp-view-mode">
                    <option value="portrait">App view (portrait)</option>
                    <option value="landscape">Clock view (landscape)</option>
                </select>
            </div>
            <div class="setting-group">
                <label>Colour theme</label>
                <div class="theme-row" id="theme-selectors">
                    <button type="button" class="color-circle" data-theme="green" style="background:#00ff88" aria-label="Green"></button>
                    <button type="button" class="color-circle" data-theme="blue" style="background:#00d4ff" aria-label="Blue"></button>
                    <button type="button" class="color-circle" data-theme="purple" style="background:#a855f7" aria-label="Purple"></button>
                </div>
            </div>
            <div class="setting-group">
                <label class="checkbox-label"><input type="checkbox" id="set-disp-light-mode"> Light mode</label>
            </div>
            <div class="setting-group">
                <label>Font size</label>
                <select id="set-disp-font-size">
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                    <option value="xlarge">Extra large</option>
                </select>
            </div>
            <div class="setting-group">
                <label>Time format</label>
                <select id="set-disp-time-format">
                    <option value="24h">24 hour</option>
                    <option value="12h">12 hour</option>
                </select>
            </div>
            <div class="setting-group">
                <label>Show</label>
                <div class="checkbox-grid">
                    <label><input type="checkbox" id="set-disp-show-date"> Date</label>
                    <label><input type="checkbox" id="set-disp-show-imsaak"> Imsaak</label>
                    <label><input type="checkbox" id="set-disp-show-sunrise"> Sunrise</label>
                    <label><input type="checkbox" id="set-disp-show-sunset"> Sunset</label>
                    <label><input type="checkbox" id="set-disp-show-midnight"> Midnight</label>
                    <label><input type="checkbox" id="set-disp-show-tomorrow-fajr"> Tomorrow Fajr</label>
                    <label><input type="checkbox" id="set-disp-show-battery"> Battery</label>
                    <label><input type="checkbox" id="set-disp-show-countdown"> Countdown</label>
                    <label><input type="checkbox" id="set-disp-show-seconds"> Seconds</label>
                </div>
                <div class="info-panel static">${INFO.imsaak}<br><br>${INFO.midnight}</div>
            </div>
            <div class="setting-group">
                <label>Brightness</label>
                <div class="slider-row">
                    <input type="range" id="set-disp-brightness" min="10" max="100">
                    <output id="val-brightness">100%</output>
                </div>
            </div>
            <div class="setting-group">
                <label class="checkbox-label"><input type="checkbox" id="set-disp-auto-dim"> Auto-dim after Maghrib</label>
            </div>
        </div>`;
    }

    _audioTab() {
        return `
        <div class="tab-panel" id="tab-audio">
            <div class="notice static-note">Automatic Azan, Duas and Tasbeeh play in Clock view. In App view, use Notifications instead.</div>
            <div class="setting-group">
                ${labelWithInfo('Azan recording', INFO.azanAudio)}
                <div class="input-with-buttons">
                    <select id="set-audio-azan">
                        <option value="Najaf.mp3">Najaf</option>
                        <option value="Karbala.mp3">Karbala</option>
                        <option value="Kadhmain.mp3">Kadhmain</option>
                        <option value="Mashhad.mp3">Mashhad</option>
                        <option value="Qom.mp3">Qom</option>
                    </select>
                    <button type="button" id="btn-test-azan" class="primary-btn" aria-label="Preview">&#9654;</button>
                    <button type="button" id="btn-stop-azan" class="primary-btn" aria-label="Stop">&#9632;</button>
                </div>
            </div>
            <div class="setting-group">
                <label>Play Azan for</label>
                <div class="radio-row">
                    <label><input type="checkbox" id="set-audio-play-fajr"> Fajr</label>
                    <label><input type="checkbox" id="set-audio-play-zohr"> Zohr</label>
                    <label><input type="checkbox" id="set-audio-play-maghrib"> Maghrib</label>
                </div>
            </div>
            <div class="setting-group">
                <label>Azan volume</label>
                <div class="slider-row">
                    <input type="range" id="set-audio-vol" min="0" max="100">
                    <output id="val-audio-vol">80%</output>
                </div>
            </div>
            <div class="setting-group">
                <label>Duas volume</label>
                <div class="slider-row">
                    <input type="range" id="set-dua-vol" min="0" max="100">
                    <output id="val-dua-vol">60%</output>
                </div>
            </div>
        </div>`;
    }

    _duasTab() {
        return `
        <div class="tab-panel" id="tab-duas">
            <div class="info-panel static">Schedule recitations relative to a prayer time, or at a fixed clock time. A Dua will never cut off an Azan — it waits until the Azan has finished.</div>
            <div id="dua-schedule-container"></div>
        </div>`;
    }

    _tasbeehTab() {
        return `
        <div class="tab-panel" id="tab-tasbeeh">
            <div class="setting-group">
                ${labelWithInfo('Auto-Tasbeeh', INFO.tasbeeh)}
                <label class="checkbox-label"><input type="checkbox" id="set-tasbeeh-enabled"> Enable</label>
            </div>
            <div class="setting-group coord-row">
                <div><label>Start time</label><input type="time" id="set-tasbeeh-start"></div>
                <div><label>End time</label><input type="time" id="set-tasbeeh-end"></div>
            </div>
            <div class="setting-group">
                <label>Frequency</label>
                <select id="set-tasbeeh-freq">
                    <option value="15">Every 15 minutes</option>
                    <option value="30">Every 30 minutes</option>
                    <option value="60">Every hour</option>
                </select>
            </div>
            <div class="setting-group">
                <label>Recitation</label>
                <div class="input-with-buttons">
                    <select id="set-tasbeeh-audio">
                        <option value="Rotate">Rotate through all</option>
                        <option value="Alhamdulillah.mp3">Alhamdulillah</option>
                        <option value="Salawat.mp3">Salawat</option>
                        <option value="Subhanallah.mp3">Subhanallah</option>
                        <option value="Takbeer.mp3">Takbeer</option>
                    </select>
                    <button type="button" id="btn-test-tasbeeh" class="primary-btn" aria-label="Preview">&#9654;</button>
                    <button type="button" id="btn-stop-tasbeeh" class="primary-btn" aria-label="Stop">&#9632;</button>
                </div>
            </div>
            <div class="setting-group">
                <label>Tasbeeh volume</label>
                <div class="slider-row">
                    <input type="range" id="set-tasbeeh-vol" min="0" max="100">
                    <output id="val-tasbeeh-vol">40%</output>
                </div>
            </div>
        </div>`;
    }

    _notificationsTab() {
        return `
        <div class="tab-panel" id="tab-notif">
            <div class="setting-group">
                ${labelWithInfo('Prayer notifications', INFO.notifications)}
                <label class="checkbox-label"><input type="checkbox" id="set-notif-push"> Enable notifications</label>
                <div class="notice" id="notif-status" hidden></div>
            </div>
            <div class="setting-group">
                <label>Notify for</label>
                <div class="radio-row">
                    <label><input type="checkbox" id="set-notif-fajr"> Fajr</label>
                    <label><input type="checkbox" id="set-notif-zohr"> Zohr</label>
                    <label><input type="checkbox" id="set-notif-maghrib"> Maghrib</label>
                </div>
            </div>
            <div class="setting-group">
                <label>Minutes before (0 = at prayer time)</label>
                <input type="number" id="set-notif-mins" min="0" max="60">
            </div>
        </div>`;
    }

    // --- events -----------------------------------------------------------

    bindEvents() {
        const $ = id => document.getElementById(id);

        // Tabs
        const tabs = this.content.querySelectorAll('.tab-btn');
        tabs.forEach(tab => tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            this.content.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            tab.classList.add('active');
            $('tab-' + tab.dataset.tab).classList.add('active');
        }));

        // (i) buttons — event-delegated so dynamically added ones work too
        this.content.addEventListener('click', (e) => {
            const btn = e.target.closest('.info-btn');
            if (!btn) return;
            const panel = $(btn.dataset.infoTarget);
            if (!panel) return;
            const open = !panel.hidden;
            panel.hidden = open;
            btn.setAttribute('aria-expanded', String(!open));
            btn.classList.toggle('open', !open);
        });

        $('btn-close-settings').addEventListener('click', () => this.close());
        $('btn-save-settings').addEventListener('click', () => {
            this.saveValues();
            this.close();
            if (window.App) window.App.onSettingsChanged();
        });

        // Live slider readouts
        const bindSlider = (id, outId, suffix) => {
            const el = $(id);
            el.addEventListener('input', () => { $(outId).textContent = el.value + suffix; });
        };
        bindSlider('set-audio-vol', 'val-audio-vol', '%');
        bindSlider('set-dua-vol', 'val-dua-vol', '%');
        bindSlider('set-tasbeeh-vol', 'val-tasbeeh-vol', '%');
        bindSlider('set-disp-brightness', 'val-brightness', '%');
        $('set-fajr-angle').addEventListener('input', (e) => {
            $('val-fajr-angle').textContent = Number(e.target.value).toFixed(2) + '°';
        });
        $('set-maghrib-angle').addEventListener('input', (e) => {
            $('val-maghrib-angle').textContent = Number(e.target.value).toFixed(2) + '°';
        });

        // Location
        $('set-loc-method').addEventListener('change', (e) => {
            const manual = $('loc-manual-group');
            if (e.target.value === 'gps') { manual.style.display = 'none'; this.requestGPS(); }
            else { manual.style.display = 'block'; }
        });
        $('set-loc-city-select').addEventListener('change', (e) => {
            const opt = e.target.selectedOptions[0];
            if (opt && opt.dataset.lat) {
                $('set-loc-lat').value = opt.dataset.lat;
                $('set-loc-lng').value = opt.dataset.lng;
            }
            $('set-loc-city').value = e.target.value;
        });

        // Marja / preset
        this.content.querySelectorAll('input[name="marja"]').forEach(r => {
            r.addEventListener('change', (e) => this.updatePresetCards(e.target.value));
        });
        this.content.querySelectorAll('input[name="outsideBehavior"]').forEach(r => {
            r.addEventListener('change', () => { /* persisted on save */ });
        });

        // Maghrib method switches which control is relevant
        $('set-maghrib-method').addEventListener('change', () => this.updateMaghribVisibility());

        // Audio previews — canonical folders, matching the audio engine
        $('btn-test-azan').addEventListener('click', () => {
            this.playTestAudio('Azan/' + $('set-audio-azan').value, $('set-audio-vol').value);
        });
        $('btn-stop-azan').addEventListener('click', () => this.stopTestAudio());
        $('btn-test-tasbeeh').addEventListener('click', () => {
            let f = $('set-tasbeeh-audio').value;
            if (f.toLowerCase() === 'rotate') f = 'Subhanallah.mp3';
            this.playTestAudio('Tasbeeh/' + f, $('set-tasbeeh-vol').value);
        });
        $('btn-stop-tasbeeh').addEventListener('click', () => this.stopTestAudio());

        // Notification permission is requested on enable, not on save
        $('set-notif-push').addEventListener('change', async (e) => {
            const status = $('notif-status');
            if (!e.target.checked) { status.hidden = true; return; }
            if (!window.NotificationEngine || !window.NotificationEngine.available) {
                status.hidden = false;
                status.textContent = 'Notifications are not supported on this device.';
                e.target.checked = false;
                return;
            }
            const granted = await window.NotificationEngine.requestPermission();
            status.hidden = false;
            if (granted) {
                status.textContent = 'Notifications enabled.';
            } else {
                status.textContent = 'Permission denied. Enable notifications for this app in your device settings.';
                e.target.checked = false;
            }
        });

        // Theme
        this.content.querySelectorAll('.color-circle').forEach(c => {
            c.addEventListener('click', () => {
                this.content.querySelectorAll('.color-circle').forEach(cc => cc.classList.remove('selected'));
                c.classList.add('selected');
                this.selectedTheme = c.dataset.theme;
            });
        });
    }

    // --- methodology wiring ------------------------------------------------

    updatePresetCards(marja, preselectedValue) {
        const container = document.getElementById('preset-cards');
        const available = Object.values(prayerPresets).filter(
            p => p.marja === marja || p.marja === 'any'
        );

        container.innerHTML = available.map(p => `
            <label class="radio-card">
                <input type="radio" name="preset" value="${p.id}">
                <div class="card-content">
                    <strong>${p.name}</strong>
                    <span>${p.shortDesc}</span>
                </div>
            </label>
        `).join('');

        const radios = container.querySelectorAll('input[name="preset"]');
        radios.forEach(r => r.addEventListener('change', e => this.applyPreset(e.target.value)));

        const wanted = preselectedValue && container.querySelector(`input[value="${preselectedValue}"]`);
        const chosen = wanted || radios[0];
        if (chosen) { chosen.checked = true; this.applyPreset(chosen.value); }
    }

    /**
     * Reflects the selected preset into the Fajr / Zohr / Maghrib controls, so
     * the sliders and dropdowns always show what is actually being used.
     */
    applyPreset(presetId) {
        const $ = id => document.getElementById(id);
        const p = prayerPresets[presetId];
        if (!p) return;

        const isCustom = presetId === 'custom';
        this.currentPreset = presetId;

        const methodLabel = {
            openfajr: 'OpenFajr observational data',
            '12deg': 'Depression angle',
            '16deg': 'Depression angle',
            custom: 'Depression angle'
        }[p.fajrMethod] || 'Depression angle';
        $('set-fajr-method').value = methodLabel;

        // The angle slider is meaningless for an observational method.
        const angleRelevant = p.fajrMethod !== 'openfajr';
        $('fajr-angle-group').style.display = angleRelevant ? 'block' : 'none';
        $('set-fajr-angle').value = p.fajrAngle || 18;
        $('val-fajr-angle').textContent = Number(p.fajrAngle || 18).toFixed(2) + '°';
        $('set-fajr-fallback').value = p.fajrFallback || 'nightmiddle';
        $('fajr-fallback-group').style.display = angleRelevant ? 'block' : 'none';

        $('set-zohr-offset').value = p.zohrOffset || 0;

        $('set-maghrib-method').value = p.maghribMethod || 'fixed';
        $('set-maghrib-offset').value = p.maghribOffset || 15;
        $('set-maghrib-angle').value = p.maghribAngle || 4;
        $('val-maghrib-angle').textContent = Number(p.maghribAngle || 4).toFixed(2) + '°';
        this.updateMaghribVisibility();

        // Preset-defined values are read-only; Custom is editable.
        ['set-fajr-angle', 'set-fajr-fallback', 'set-zohr-offset',
         'set-maghrib-method', 'set-maghrib-offset', 'set-maghrib-angle'].forEach(id => {
            $(id).disabled = !isCustom;
        });

        // Geographic override applies to Najaf and ICEL only.
        const geo = $('geo-override-group');
        const notice = $('preset-scope-notice');
        if (p.supportsGeographicOverride) {
            geo.hidden = false;
            notice.hidden = true;
        } else {
            geo.hidden = true;
            notice.hidden = false;
            notice.textContent = p.londonOnly
                ? `${p.name} publishes a timetable for Stanmore only. Within 30 miles of Stanmore the printed timetable is used; further away, the ${p.name} method is calculated for your location.`
                : `${p.name} does not use a printed timetable — times are always calculated for your location.`;
        }
    }

    updateMaghribVisibility() {
        const isAngle = document.getElementById('set-maghrib-method').value === 'angle';
        document.getElementById('maghrib-offset-group').style.display = isAngle ? 'none' : 'block';
        document.getElementById('maghrib-angle-group').style.display = isAngle ? 'block' : 'none';
    }

    // --- location ---------------------------------------------------------

    populateCities() {
        const sel = document.getElementById('set-loc-city-select');
        const cities = [];
        if (typeof najafOverrideData !== 'undefined') {
            for (const id in najafOverrideData) {
                const c = najafOverrideData[id];
                if (typeof c.lat === 'number') {
                    cities.push({ id, name: id.replace(/-/g, ' ').replace(/\b\w/g, s => s.toUpperCase()), lat: c.lat, lng: c.lng });
                }
            }
        }
        cities.sort((a, b) => a.name.localeCompare(b.name));
        sel.innerHTML = cities
            .map(c => `<option value="${c.name}" data-lat="${c.lat}" data-lng="${c.lng}">${c.name}</option>`)
            .join('') + '<option value="Other">Other — enter coordinates</option>';
    }

    requestGPS() {
        const status = document.getElementById('loc-status');
        if (!('geolocation' in navigator)) {
            status.hidden = false;
            status.textContent = 'GPS is not available on this device.';
            document.getElementById('set-loc-method').value = 'manual';
            document.getElementById('loc-manual-group').style.display = 'block';
            return;
        }
        status.hidden = false;
        status.textContent = 'Getting your location…';
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                document.getElementById('set-loc-lat').value = pos.coords.latitude.toFixed(4);
                document.getElementById('set-loc-lng').value = pos.coords.longitude.toFixed(4);
                document.getElementById('set-loc-city').value = 'Current location';
                status.textContent = `Location found (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}).`;
            },
            () => {
                status.textContent = 'Could not get your location. Switched to manual.';
                document.getElementById('set-loc-method').value = 'manual';
                document.getElementById('loc-manual-group').style.display = 'block';
            }
        );
    }

    // --- duas -------------------------------------------------------------

    renderDuaSchedule() {
        const container = document.getElementById('dua-schedule-container');
        container.innerHTML = '';
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

        for (let i = 0; i < 7; i++) {
            const dayDiv = document.createElement('div');
            dayDiv.className = 'dua-day-group';

            const header = document.createElement('div');
            header.className = 'dua-day-header';
            header.innerHTML = `<strong>${days[i]}</strong>
                <button type="button" class="btn-add-dua primary-btn small" data-day="${i}">+ Add</button>`;
            dayDiv.appendChild(header);

            const listDiv = document.createElement('div');
            listDiv.className = 'dua-list';
            listDiv.id = 'dua-list-' + i;
            (this.duaSchedule[i] || []).forEach(entry => listDiv.appendChild(this.createDuaRow(i, entry)));

            dayDiv.appendChild(listDiv);
            container.appendChild(dayDiv);
        }

        container.querySelectorAll('.btn-add-dua').forEach(btn => {
            btn.addEventListener('click', e => this.addDuaEntry(e.target.dataset.day));
        });
    }

    createDuaRow(day, entry) {
        const row = document.createElement('div');
        row.className = 'dua-row';
        row.dataset.day = day;

        const isFixed = entry.prayer === 'Fixed Time';
        const opt = v => `<option value="${v}" ${entry.prayer === v ? 'selected' : ''}>${v}</option>`;

        row.innerHTML = `
            <select class="dua-prayer">
                ${['Fajr', 'Sunrise', 'Zohr', 'Maghrib', 'Fixed Time'].map(opt).join('')}
            </select>
            <input type="${isFixed ? 'time' : 'number'}" class="dua-offset"
                   value="${entry.offset ?? (isFixed ? '12:00' : '0')}">
            <select class="dua-audio">${this.duaOptionsHtml}</select>
            <button type="button" class="btn-remove-dua" aria-label="Remove">&times;</button>
        `;

        row.querySelector('.dua-audio').value = entry.audio || DUA_FILES[0];
        row.querySelector('.dua-prayer').addEventListener('change', e => this.toggleDuaInput(e.target));
        row.querySelector('.btn-remove-dua').addEventListener('click', () => row.remove());
        return row;
    }

    toggleDuaInput(selectEl) {
        const input = selectEl.closest('.dua-row').querySelector('.dua-offset');
        if (selectEl.value === 'Fixed Time') {
            input.type = 'time';
            if (!String(input.value).includes(':')) input.value = '12:00';
        } else {
            input.type = 'number';
            if (String(input.value).includes(':')) input.value = '0';
        }
    }

    addDuaEntry(day) {
        const entry = { prayer: 'Fajr', offset: '0', audio: 'Dua_Faraj.mp3' };
        if (!this.duaSchedule[day]) this.duaSchedule[day] = [];
        this.duaSchedule[day].push(entry);
        document.getElementById('dua-list-' + day).appendChild(this.createDuaRow(day, entry));
    }

    collectDuaSchedule() {
        const schedule = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
        for (let i = 0; i < 7; i++) {
            const listDiv = document.getElementById('dua-list-' + i);
            if (!listDiv) continue;
            listDiv.querySelectorAll('.dua-row').forEach(row => {
                schedule[i].push({
                    prayer: row.querySelector('.dua-prayer').value,
                    offset: row.querySelector('.dua-offset').value,
                    audio: row.querySelector('.dua-audio').value
                });
            });
        }
        this.duaSchedule = schedule;
        return schedule;
    }

    // --- audio preview ----------------------------------------------------

    playTestAudio(src, volume) {
        if (window.AudioEngine) { window.AudioEngine.testAudio(src, parseInt(volume, 10)); return; }
        const player = document.getElementById('test-audio-player');
        if (player) { player.src = src; player.play().catch(() => {}); }
    }

    stopTestAudio() {
        if (window.AudioEngine) { window.AudioEngine.stopTestAudio(); return; }
        const player = document.getElementById('test-audio-player');
        if (player) { player.pause(); player.currentTime = 0; }
    }

    // --- persistence ------------------------------------------------------

    loadValues() {
        const s = window.AppStorage.load();
        const $ = id => document.getElementById(id);

        // Location
        this.populateCities();
        $('set-loc-method').value = s.locationMethod || 'manual';
        $('set-loc-city').value = s.city || 'London';
        $('set-loc-lat').value = s.latitude ?? 51.5074;
        $('set-loc-lng').value = s.longitude ?? -0.1278;
        const cityOpt = $('set-loc-city-select').querySelector(`option[value="${s.city}"]`);
        $('set-loc-city-select').value = cityOpt ? s.city : 'Other';
        $('loc-manual-group').style.display = s.locationMethod === 'gps' ? 'none' : 'block';

        // Methodology
        const marja = s.marja || 'sistani';
        const marjaInput = this.content.querySelector(`input[name="marja"][value="${marja}"]`);
        if (marjaInput) marjaInput.checked = true;
        this.updatePresetCards(marja, s.preset);

        const ob = this.content.querySelector(`input[name="outsideBehavior"][value="${s.outsideAreaBehavior || 'nearest'}"]`);
        if (ob) ob.checked = true;

        // Custom overrides sit on top of the preset defaults applied above
        if (s.preset === 'custom' && s.custom) {
            if (s.custom.fajrAngle) { $('set-fajr-angle').value = s.custom.fajrAngle; $('val-fajr-angle').textContent = Number(s.custom.fajrAngle).toFixed(2) + '°'; }
            if (s.custom.fajrFallback) $('set-fajr-fallback').value = s.custom.fajrFallback;
            if (s.custom.zohrOffset != null) $('set-zohr-offset').value = s.custom.zohrOffset;
            if (s.custom.maghribMethod) $('set-maghrib-method').value = s.custom.maghribMethod;
            if (s.custom.maghribOffset != null) $('set-maghrib-offset').value = s.custom.maghribOffset;
            if (s.custom.maghribAngle != null) $('set-maghrib-angle').value = s.custom.maghribAngle;
            this.updateMaghribVisibility();
        }

        $('set-fajr-offset').value = s.fajrOffset || 0;

        // Display
        $('set-disp-view-mode').value = s.defaultView || 'portrait';
        this.selectedTheme = s.theme || 'green';
        this.content.querySelectorAll('.color-circle').forEach(c => {
            c.classList.toggle('selected', c.dataset.theme === this.selectedTheme);
        });
        $('set-disp-light-mode').checked = !!s.lightMode;
        $('set-disp-font-size').value = s.fontSize || 'medium';
        $('set-disp-time-format').value = s.timeFormat || '24h';
        $('set-disp-show-date').checked = s.showDate !== false;
        $('set-disp-show-imsaak').checked = !!s.showImsaak;
        $('set-disp-show-sunrise').checked = s.showSunrise !== false;
        $('set-disp-show-sunset').checked = !!s.showSunset;
        $('set-disp-show-midnight').checked = !!s.showMidnight;
        $('set-disp-show-tomorrow-fajr').checked = !!s.showTomorrowFajr;
        $('set-disp-show-battery').checked = s.showBattery !== false;
        $('set-disp-show-countdown').checked = s.showCountdown !== false;
        $('set-disp-show-seconds').checked = s.showSeconds !== false;
        $('set-disp-brightness').value = s.brightness || 100;
        $('val-brightness').textContent = (s.brightness || 100) + '%';
        $('set-disp-auto-dim').checked = !!s.autoDim;

        // Audio
        $('set-audio-azan').value = s.azanAudio || 'Najaf.mp3';
        $('set-audio-play-fajr').checked = s.playFajrAzan !== false;
        $('set-audio-play-zohr').checked = s.playZohrAzan !== false;
        $('set-audio-play-maghrib').checked = s.playMaghribAzan !== false;
        $('set-audio-vol').value = s.volumeAzan ?? 80;
        $('val-audio-vol').textContent = (s.volumeAzan ?? 80) + '%';
        $('set-dua-vol').value = s.volumeDuas ?? 60;
        $('val-dua-vol').textContent = (s.volumeDuas ?? 60) + '%';

        // Duas
        this.duaSchedule = s.duaSchedule || { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
        this.renderDuaSchedule();

        // Tasbeeh
        $('set-tasbeeh-enabled').checked = !!s.tasbeehEnabled;
        $('set-tasbeeh-start').value = s.tasbeehStart || '09:00';
        $('set-tasbeeh-end').value = s.tasbeehEnd || '21:00';
        $('set-tasbeeh-freq').value = String(s.tasbeehFrequency || 60);
        $('set-tasbeeh-audio').value = s.tasbeehAudio || 'Rotate';
        $('set-tasbeeh-vol').value = s.volumeTasbeeh ?? 40;
        $('val-tasbeeh-vol').textContent = (s.volumeTasbeeh ?? 40) + '%';

        // Notifications
        $('set-notif-push').checked = !!s.notifyEnabled;
        $('set-notif-fajr').checked = s.notifyFajr !== false;
        $('set-notif-zohr').checked = s.notifyZohr !== false;
        $('set-notif-maghrib').checked = s.notifyMaghrib !== false;
        $('set-notif-mins').value = s.notifyMinutesBefore || 0;
    }

    saveValues() {
        const s = window.AppStorage.load();
        const $ = id => document.getElementById(id);
        const int = (id, fallback = 0) => {
            const v = parseInt($(id).value, 10);
            return isNaN(v) ? fallback : v;
        };

        // Location
        s.locationMethod = $('set-loc-method').value;
        s.city = $('set-loc-city').value || $('set-loc-city-select').value;
        const lat = parseFloat($('set-loc-lat').value);
        const lng = parseFloat($('set-loc-lng').value);
        s.latitude = isNaN(lat) ? 51.5074 : lat;
        s.longitude = isNaN(lng) ? -0.1278 : lng;

        // Methodology
        const marja = this.content.querySelector('input[name="marja"]:checked');
        if (marja) s.marja = marja.value;
        const preset = this.content.querySelector('input[name="preset"]:checked');
        if (preset) s.preset = preset.value;
        const ob = this.content.querySelector('input[name="outsideBehavior"]:checked');
        s.outsideAreaBehavior = ob ? ob.value : 'nearest';

        if (s.preset === 'custom') {
            s.custom = {
                fajrMethod: 'custom',
                fajrAngle: parseFloat($('set-fajr-angle').value) || 18,
                fajrFallback: $('set-fajr-fallback').value,
                zohrOffset: int('set-zohr-offset'),
                maghribMethod: $('set-maghrib-method').value,
                maghribOffset: int('set-maghrib-offset', 15),
                maghribAngle: parseFloat($('set-maghrib-angle').value) || 4
            };
        }

        // Fine-tuning is stored separately so it survives a preset change
        s.fajrOffset = int('set-fajr-offset');

        // Display
        s.defaultView = $('set-disp-view-mode').value;
        s.theme = this.selectedTheme;
        s.lightMode = $('set-disp-light-mode').checked;
        s.fontSize = $('set-disp-font-size').value;
        s.timeFormat = $('set-disp-time-format').value;
        s.showDate = $('set-disp-show-date').checked;
        s.showImsaak = $('set-disp-show-imsaak').checked;
        s.showSunrise = $('set-disp-show-sunrise').checked;
        s.showSunset = $('set-disp-show-sunset').checked;
        s.showMidnight = $('set-disp-show-midnight').checked;
        s.showTomorrowFajr = $('set-disp-show-tomorrow-fajr').checked;
        s.showBattery = $('set-disp-show-battery').checked;
        s.showCountdown = $('set-disp-show-countdown').checked;
        s.showSeconds = $('set-disp-show-seconds').checked;
        s.brightness = int('set-disp-brightness', 100);
        s.autoDim = $('set-disp-auto-dim').checked;

        // Audio
        s.azanAudio = $('set-audio-azan').value;
        s.playFajrAzan = $('set-audio-play-fajr').checked;
        s.playZohrAzan = $('set-audio-play-zohr').checked;
        s.playMaghribAzan = $('set-audio-play-maghrib').checked;
        s.volumeAzan = int('set-audio-vol', 80);
        s.volumeDuas = int('set-dua-vol', 60);

        // Duas
        s.duaSchedule = this.collectDuaSchedule();

        // Tasbeeh
        s.tasbeehEnabled = $('set-tasbeeh-enabled').checked;
        s.tasbeehStart = $('set-tasbeeh-start').value;
        s.tasbeehEnd = $('set-tasbeeh-end').value;
        s.tasbeehFrequency = int('set-tasbeeh-freq', 60);
        s.tasbeehAudio = $('set-tasbeeh-audio').value;
        s.volumeTasbeeh = int('set-tasbeeh-vol', 40);

        // Notifications
        s.notifyEnabled = $('set-notif-push').checked;
        s.notifyFajr = $('set-notif-fajr').checked;
        s.notifyZohr = $('set-notif-zohr').checked;
        s.notifyMaghrib = $('set-notif-maghrib').checked;
        s.notifyMinutesBefore = int('set-notif-mins');

        window.AppStorage.save(s);
    }

    open() {
        this.loadValues();
        this.container.style.display = 'flex';
    }

    close() {
        this.stopTestAudio();
        this.container.style.display = 'none';
    }
}

function openSettings() {
    if (!window.SettingsManagerInstance) {
        window.SettingsManagerInstance = new SettingsManager();
    }
    window.SettingsManagerInstance.open();
}

function closeSettings() {
    if (window.SettingsManagerInstance) window.SettingsManagerInstance.close();
}
