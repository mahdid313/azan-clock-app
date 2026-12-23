// Where timetables come from: the built-in cities, files the user added, and
// files from the library (library.js).

import { CITIES } from './catalog.js';
import { parseTimetable } from './prayer-times.js';
import { readJSON, writeJSON } from './storage.js';

const ADDED = 'customCSVFiles'; // { "File.csv": "csv text" }
const MAX_BYTES = 200000;

const niceName = (file) => file.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ').trim();

/** Uploads made by version 1 of the app lived under separate keys. */
export function migrateOldUploads() {
  const old = readJSON('customAudioFiles', null);
  if (!old || !Array.isArray(old.timing)) return;
  const added = readJSON(ADDED, {});
  old.timing.forEach((item) => {
    const text = localStorage.getItem(`csv_${item.file}`);
    if (text && !added[item.file]) added[item.file] = text;
  });
  if (!writeJSON(ADDED, added)) return;
  old.timing.forEach((item) => localStorage.removeItem(`csv_${item.file}`));
  localStorage.removeItem('customAudioFiles');
  localStorage.removeItem('prayerCSV');
}

export function listTimetables() {
  const added = Object.keys(readJSON(ADDED, {})).map((file) => ({ file, name: niceName(file) }));
  return CITIES.concat(added);
}

/** Checks and stores a timetable. Returns its file name, throws if unusable. */
export function addTimetable(name, text) {
  if (typeof name !== 'string' || typeof text !== 'string') throw new Error('That is not a CSV file.');
  if (text.length > MAX_BYTES) throw new Error('That file is too large to be a timetable.');
  parseTimetable(text);
  let file = name.replace(/[^\w .()-]/g, '').trim().slice(0, 80) || 'Timetable';
  if (!/\.csv$/i.test(file)) file += '.csv';
  if (CITIES.some((c) => c.file === file)) file = `My ${file}`;
  const added = readJSON(ADDED, {});
  Object.defineProperty(added, file, { value: text, enumerable: true, configurable: true, writable: true });
  if (!writeJSON(ADDED, added)) throw new Error('There is no storage left for another timetable.');
  return file;
}

export function loadTimetable(file) {
  if (CITIES.some((c) => c.file === file)) {
    return fetch(`Timing/${encodeURIComponent(file)}`).then((res) => {
      if (!res.ok) throw new Error(`The timetable ${niceName(file)} is missing from the app.`);
      return res.text();
    }).then(parseTimetable);
  }
  return new Promise((resolve) => {
    const text = readJSON(ADDED, {})[file];
    if (!text) throw new Error(`The timetable ${niceName(file)} is no longer on this phone. Choose another in Settings.`);
    resolve(parseTimetable(text));
  });
}
