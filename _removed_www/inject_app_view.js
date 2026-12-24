const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

const appViewHTML = `
    <div id="app-view-container" style="display: none; height: 100vh; width: 100vw; background-color: var(--bg-main, #0a0a0a); position: absolute; top: 0; left: 0; z-index: 50;">
        <div id="main-ui">
            <!-- App View specific settings button -->
            <button id="btn-settings-open" class="icon-btn" aria-label="Settings" onclick="document.getElementById('settings-overlay').style.display='flex'">
                <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="3"></circle>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                </svg>
            </button>

            <div class="clock-container">
                <div id="current-time" class="time-display">00:00</div>
                <div id="current-date" class="date-display">Loading...</div>
                <div id="next-prayer-countdown" class="countdown-display">Calculating times...</div>
            </div>

            <div class="prayers-bar">
                <div class="prayer-item" id="prayer-fajr">
                    <span class="prayer-name">Fajr</span>
                    <span class="prayer-time" id="time-fajr">--:--</span>
                </div>
                <div class="prayer-item" id="prayer-sunrise">
                    <span class="prayer-name">Sunrise</span>
                    <span class="prayer-time" id="time-sunrise">--:--</span>
                </div>
                <div class="prayer-item" id="prayer-zohr">
                    <span class="prayer-name">Zohr</span>
                    <span class="prayer-time" id="time-zohr">--:--</span>
                </div>
                <div class="prayer-item" id="prayer-sunset">
                    <span class="prayer-name">Sunset</span>
                    <span class="prayer-time" id="time-sunset">--:--</span>
                </div>
                <div class="prayer-item" id="prayer-maghrib">
                    <span class="prayer-name">Maghrib</span>
                    <span class="prayer-time" id="time-maghrib">--:--</span>
                </div>
                <div class="prayer-item" id="prayer-midnight">
                    <span class="prayer-name">Midnight</span>
                    <span class="prayer-time" id="time-midnight">--:--</span>
                </div>
            </div>
        </div>
    </div>
`;

const toggleBtnHTML = `
    <button id="view-toggle-btn" style="position: absolute; top: 10px; left: 10px; z-index: 1000; padding: 8px 12px; background: rgba(0,0,0,0.5); color: white; border: 1px solid #555; border-radius: 5px; cursor: pointer;">Switch to App View (Portrait)</button>
    <script>
        document.getElementById('view-toggle-btn').addEventListener('click', function() {
            const clockView = document.getElementById('clock-view-container');
            const appView = document.getElementById('app-view-container');
            if (appView.style.display === 'none') {
                clockView.style.display = 'none';
                appView.style.display = 'block';
                this.innerText = 'Switch to Clock View (Landscape)';
            } else {
                clockView.style.display = 'block';
                appView.style.display = 'none';
                this.innerText = 'Switch to App View (Portrait)';
            }
        });
    </script>
`;

// Wrap the original body content in #clock-view-container
html = html.replace('<body>', '<body>\\n<div id="clock-view-container">');
html = html.replace('<!-- ENGINE SCRIPTS -->', '</div>\\n' + appViewHTML + '\\n' + toggleBtnHTML + '\\n<!-- ENGINE SCRIPTS -->');

fs.writeFileSync(indexPath, html, 'utf8');
console.log("App View injected successfully.");
