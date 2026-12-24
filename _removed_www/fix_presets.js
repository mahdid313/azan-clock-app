const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

const selectHTML = `<select id="preset">
                    <option value="custom">Custom (Manual)</option>
                    <option value="hujjat">KSIMC Hujjat (London/Bham)</option>
                    <option value="najaf" selected>Najaf.org (Ayatollah Sistani)</option>
                    <option value="icel">ICEL (Ayatollah Khamenei)</option>
                    <option value="leva">Leva Research Institute</option>
                </select>`;

const radioHTML = `
                <div class="preset-cards">
                    <label class="preset-card">
                        <input type="radio" name="preset" value="hujjat">
                        <div class="preset-info">
                            <h4>KSIMC Hujjat (Stanmore)</h4>
                            <small>OpenFajr curves mapped to London sunrise. Maghrib sunset+16m.</small>
                        </div>
                    </label>
                    <label class="preset-card">
                        <input type="radio" name="preset" value="najaf" checked>
                        <div class="preset-info">
                            <h4>Najaf.org (Sistani)</h4>
                            <small>12.15° Fajr with NightMiddle fallback. 4° Maghrib angle.</small>
                        </div>
                    </label>
                    <label class="preset-card">
                        <input type="radio" name="preset" value="icel">
                        <div class="preset-info">
                            <h4>ICEL (Khamenei)</h4>
                            <small>1/7th of the Night Fajr fallback. Geometric Maghrib angle.</small>
                        </div>
                    </label>
                    <label class="preset-card">
                        <input type="radio" name="preset" value="leva">
                        <div class="preset-info">
                            <h4>Leva Research Institute</h4>
                            <small>Standard 16° Fajr and 4° Maghrib angles.</small>
                        </div>
                    </label>
                    <label class="preset-card">
                        <input type="radio" name="preset" value="custom">
                        <div class="preset-info">
                            <h4>Custom (Manual)</h4>
                            <small>Select this if you manually adjust the sliders below.</small>
                        </div>
                    </label>
                </div>
                
                <style>
                    .preset-cards { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
                    .preset-card { display: flex; align-items: flex-start; gap: 10px; padding: 12px; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; cursor: pointer; transition: 0.2s; }
                    .preset-card:hover { border-color: var(--secondary-color); background: rgba(0,212,255,0.05); }
                    .preset-card input:checked + .preset-info h4 { color: var(--secondary-color); }
                    .preset-info h4 { margin: 0 0 4px 0; font-size: 0.95em; color: var(--text-primary, #fff); }
                    .preset-info small { color: var(--text-secondary, #aaa); font-size: 0.8em; line-height: 1.3; display: block; }
                    .preset-card input { margin-top: 4px; }
                </style>
`;

html = html.replace(selectHTML, radioHTML);
fs.writeFileSync(indexPath, html, 'utf8');
console.log("Presets updated to radio cards.");
