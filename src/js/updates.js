// Optional: fetch new timetables from a GitHub repository. See UPDATE_SYSTEM.md.
// Leave UPDATE_URL empty to keep the app fully offline.

import { addTimetable } from './timetables.js';

const UPDATE_URL = '';
// e.g. 'https://raw.githubusercontent.com/YOUR_USERNAME/azan-clock-updates/main/version.json'

const INSTALLED = 'timingsVersion';

export function checkForUpdates() {
  if (!UPDATE_URL) return Promise.resolve(null);
  const getOK = (url) => fetch(url, { cache: 'no-cache' }).then((res) => {
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    return res;
  });
  return getOK(UPDATE_URL).then((res) => res.json()).then((info) => {
    if (!info.version || info.version === localStorage.getItem(INSTALLED)) return null;
    return Promise.all((info.timings || []).map((t) => (
      getOK(t.url).then((res) => res.text()).then((text) => addTimetable(t.name, text))
    ))).then(() => {
      localStorage.setItem(INSTALLED, info.version);
      return info.message || 'New timetables were added.';
    });
  }).catch((err) => {
    console.warn('Update check failed:', err.message);
    return null;
  });
}
