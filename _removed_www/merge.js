const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

// 1. Inject the scripts before </body>
const scriptsToInject = `
    <!-- ENGINE SCRIPTS -->
    <script src="openfajr.js"></script>
    <script src="najaf_override.js"></script>
    <script src="icel_override.js"></script>
    <script src="presets.js"></script>
    <script src="js/praytimes.js"></script>
    <script src="js/engine.js"></script>
    <script src="js/settings.js"></script>
    <script src="js/ui.js"></script>
`;
if (!html.includes('<!-- ENGINE SCRIPTS -->')) {
    html = html.replace('</body>', scriptsToInject + '\n</body>');
}

// 2. Inject CSS before </head>
const cssToInject = `
    <!-- ENGINE CSS -->
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="css/style.css">
`;
if (!html.includes('<!-- ENGINE CSS -->')) {
    html = html.replace('</head>', cssToInject + '\n</head>');
}

// 3. We need to overwrite the loadCSV function to use the engine instead of CSV files
const oldLoadCSVRegex = /function loadCSV\(\) \{[\s\S]*?\}\s*\}\s*\}/; 
// Actually, it's safer to just redefine loadCSV at the end of the script, or just find it and replace it.
// Let's replace the whole loadCSV block. Since we don't know exactly where it ends, let's just insert a hook at the start of loadCSV to override it.

const loadCsvOverride = `
        function loadCSV() {
            console.log("Interceptor: Using Engine instead of CSV");
            
            // Wait until presets are loaded
            if (typeof AzanCalculator === 'undefined' || typeof presets === 'undefined') {
                setTimeout(loadCSV, 100);
                return;
            }

            const engine = new AzanCalculator();
            const activePresetId = localStorage.getItem('azan_preset') || 'najaf';
            let presetObj = presets[activePresetId];
            let customSettings = JSON.parse(localStorage.getItem('azan_settings')) || null;
            if (activePresetId === 'custom' && customSettings) {
                presetObj = customSettings;
            }
            const isTravelMode = localStorage.getItem('azan_travel_mode') !== 'false';
            if (!isTravelMode) {
                presetObj = Object.assign({}, presetObj, { overrideDataset: null });
            }

            // Mock user lat/lng for now (Ideally from GPS)
            const lat = 51.5074;
            const lng = -0.1278;

            prayerData = [];
            const year = new Date().getFullYear();
            
            for (let m = 0; m < 12; m++) {
                // Get days in month
                const daysInMonth = new Date(year, m + 1, 0).getDate();
                for (let d = 1; d <= daysInMonth; d++) {
                    const date = new Date(year, m, d);
                    const times = engine.calculate(date, lat, lng, presetObj);
                    
                    // calculate tomorrow's fajr
                    const tomorrow = new Date(year, m, d+1);
                    const nextTimes = engine.calculate(tomorrow, lat, lng, presetObj);
                    
                    // The engine returns times like "04:30". We need to ensure HH:MM format
                    const dayStr = d.toString().padStart(2, '0');
                    const monthStr = (m + 1).toString().padStart(2, '0');
                    
                    prayerData.push({
                        date: \`\${dayStr}/\${monthStr}\`,
                        imsaak: times.fajr, // approx
                        fajr: times.fajr,
                        sunrise: times.sunrise,
                        zohr: times.dhuhr,
                        sunset: times.sunset,
                        maghrib: times.maghrib,
                        midnight: times.midnight,
                        tomorrowFajr: nextTimes.fajr
                    });
                }
            }
            
            console.log("Engine populated 365 days of data");
            
            // Check if we need to call original updatePrayerTimes
            if (typeof updatePrayerTimes === 'function') {
                updatePrayerTimes();
            }
            return; // Exit original function
`;

html = html.replace('function loadCSV() {', loadCsvOverride);

// 4. Replace the old azan-tab content with our new settings HTML
const startAzanTab = html.indexOf('<div id="azan-tab" class="tab-content">');
if (startAzanTab !== -1) {
    const endAzanTab = html.indexOf('<div id="dua-tab" class="tab-content">');
    if (endAzanTab !== -1) {
        
        const newSettingsHTML = `
        <div id="azan-tab" class="tab-content">
            <h3 style="margin-bottom: 20px; color: var(--primary-color);">Methodology Engine</h3>
            
            <!-- 1. PRESET -->
            <div class="setting-group">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <label>1. Official Preset</label>
                    <span title="Select a predefined methodology to automatically lock in all parameters." style="cursor:help;">&#9432;</span>
                </div>
                <select id="preset">
                    <option value="custom">Custom (Manual)</option>
                    <option value="hujjat">KSIMC Hujjat (London/Bham)</option>
                    <option value="najaf" selected>Najaf.org (Ayatollah Sistani)</option>
                    <option value="icel">ICEL (Ayatollah Khamenei)</option>
                    <option value="leva">Leva Research Institute</option>
                </select>
            </div>
            
            <div id="travelModeGroup" class="setting-group" style="display: none;">
                <label>Geographic Override</label>
                <input type="checkbox" id="travelMode" checked>
                <small style="display:block; margin-top: 5px;">Snap to official printed times when traveling in the UK.</small>
            </div>

            <!-- 2. FAJR -->
            <div class="setting-group">
                <label>2. Dawn (Fajr) Method</label>
                <select id="fajrMethod">
                    <option value="12deg">12.15° Angle (Najaf)</option>
                    <option value="16deg">16.0° Angle (Leva)</option>
                    <option value="18deg">18.0° Angle</option>
                    <option value="openfajr">OpenFajr (Geographic Shift)</option>
                </select>
                <label style="margin-top: 10px;">Summer Fallback</label>
                <select id="fajrFallback">
                    <option value="nightmiddle">Middle of the Night</option>
                    <option value="oneseventh">1/7th of the Night</option>
                    <option value="fixed_cap">Fixed Time Cap (02:30 AM)</option>
                    <option value="none">No Fallback</option>
                </select>
            </div>

            <!-- 3. ZOHR -->
            <div class="setting-group">
                <label>3. Zohr (Zawal) Precaution</label>
                <input type="range" id="zohrOffset" min="0" max="15" value="0">
                <span id="zohrVal">+0m</span>
            </div>

            <!-- 4. MAGHRIB -->
            <div class="setting-group">
                <label>4. Dusk (Maghrib) Method</label>
                <select id="maghribMethod">
                    <option value="angle">Geometric Angle</option>
                    <option value="fixed">Fixed Minutes After Sunset</option>
                </select>
                <input type="range" id="maghribValue" min="0" max="30" step="0.5" value="4">
                <span id="maghribVal">4.0°</span>
            </div>

            <button id="btn-save-settings" style="width: 100%; padding: 15px; margin-top: 20px;">Apply & Recalculate</button>

            <!-- 5. METHODOLOGY GUIDE -->
            <details style="margin-top: 20px; padding: 10px; background: rgba(0,0,0,0.2); border-radius: 8px;">
                <summary style="cursor: pointer; font-weight: bold; color: var(--secondary-color);">View Methodology Guide</summary>
                <p id="methodology-text" style="margin-top: 10px; font-size: 0.9em; line-height: 1.4;">Loading methodology rules...</p>
            </details>
        </div>
        `;
        
        html = html.substring(0, startAzanTab) + newSettingsHTML + html.substring(endAzanTab);
    }
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log("Merge completed successfully.");
