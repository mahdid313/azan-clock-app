const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

// 1. Rename the 'Azan' tab button to 'Methodology'
html = html.replace('<button class="tab" onclick="switchTab(\'azan\')">Azan</button>', '<button class="tab" onclick="switchTab(\'azan\')">Methodology</button>');

// 2. Fix the App View gear icon to open the original settings modal and switch to the methodology tab
html = html.replace('onclick="document.getElementById(\'settings-overlay\').style.display=\'flex\'"', 'onclick="openSettings(); switchTab(\'azan\');"');

// 3. Prefix all IDs in the App View container to prevent conflicts with the original Clock View
// The App view HTML is inside <div id="app-view-container"...
// We will replace 'current-time' -> 'app-current-time' inside this block.
// Since we know the exact HTML we injected, we can just replace them directly.
const idReplacements = {
    'id="current-time"': 'id="app-current-time"',
    'id="current-date"': 'id="app-current-date"',
    'id="next-prayer-countdown"': 'id="app-next-prayer-countdown"',
    'id="prayer-fajr"': 'id="app-prayer-fajr"',
    'id="time-fajr"': 'id="app-time-fajr"',
    'id="prayer-sunrise"': 'id="app-prayer-sunrise"',
    'id="time-sunrise"': 'id="app-time-sunrise"',
    'id="prayer-zohr"': 'id="app-prayer-zohr"',
    'id="time-zohr"': 'id="app-time-zohr"',
    'id="prayer-sunset"': 'id="app-prayer-sunset"',
    'id="time-sunset"': 'id="app-time-sunset"',
    'id="prayer-maghrib"': 'id="app-prayer-maghrib"',
    'id="time-maghrib"': 'id="app-time-maghrib"',
    'id="prayer-midnight"': 'id="app-prayer-midnight"',
    'id="time-midnight"': 'id="app-time-midnight"'
};

// We only want to replace these inside the app-view-container.
const startIdx = html.indexOf('<div id="app-view-container"');
const endIdx = html.indexOf('<!-- ENGINE SCRIPTS -->');

if (startIdx !== -1 && endIdx !== -1) {
    let appViewBlock = html.substring(startIdx, endIdx);
    for (const [oldId, newId] of Object.entries(idReplacements)) {
        appViewBlock = appViewBlock.replace(oldId, newId);
    }
    html = html.substring(0, startIdx) + appViewBlock + html.substring(endIdx);
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log("Bug fixes applied to index.html successfully.");
