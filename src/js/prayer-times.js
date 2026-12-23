// Reading timetables and answering "when is the next prayer?".
// Everything here is pure: no DOM, no storage, no clock of its own.

import { PRAYERS } from './catalog.js';

const TIME_COLUMNS = ['imsaak', 'fajr', 'sunrise', 'zohr', 'sunset', 'maghrib'];
const REQUIRED = ['fajr', 'sunrise', 'zohr', 'maghrib'];

const pad = (n) => String(n).padStart(2, '0');

/** "6:34:00" -> 394 minutes after midnight, or null when it is not a time. */
export function parseTime(text) {
  const m = /^\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*$/.exec(text || '');
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[1]) < 24 && Number(m[2]) < 60 ? minutes : null;
}

/**
 * Reads a timetable. Accepts either Month,Day columns or a DD/MM/YYYY Date
 * column, in any order; the year is ignored so a timetable never expires.
 * Returns { "MM-DD": { fajr: minutes, ... } } and throws a readable error.
 */
export function parseTimetable(csv) {
  const rows = String(csv).replace(/^\uFEFF/, '').split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => line.split(',').map((cell) => cell.trim()));
  const header = (rows.shift() || []).map((h) => h.toLowerCase());
  const col = (name) => header.indexOf(name);
  const byDate = col('date') >= 0;

  if (!byDate && (col('month') < 0 || col('day') < 0)) {
    throw new Error('The file needs a Date column, or Month and Day columns.');
  }
  const missing = REQUIRED.filter((name) => col(name) < 0);
  if (missing.length) throw new Error(`The file is missing: ${missing.join(', ')}.`);

  const table = {};
  rows.forEach((row) => {
    const parts = byDate ? row[col('date')].split('/') : [row[col('day')], row[col('month')]];
    const day = Number(parts[0]);
    const month = Number(parts[1]);
    if (!(day >= 1 && day <= 31 && month >= 1 && month <= 12)) return;
    const entry = {};
    TIME_COLUMNS.forEach((name) => {
      const value = col(name) >= 0 ? parseTime(row[col(name)]) : null;
      if (value !== null) entry[name] = value;
    });
    if (REQUIRED.every((name) => name in entry)) table[`${pad(month)}-${pad(day)}`] = entry;
  });
  if (!Object.keys(table).length) throw new Error('No usable prayer times were found in the file.');
  return table;
}

/** UK summer time: last Sunday of March to last Sunday of October. */
export function isBST(date) {
  const lastSunday = (month) => {
    const d = new Date(date.getFullYear(), month, 31, 12);
    return 31 - d.getDay();
  };
  const m = date.getMonth();
  if (m === 2) return date.getDate() >= lastSunday(2);
  if (m === 9) return date.getDate() < lastSunday(9);
  return m > 2 && m < 9;
}

export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

export function atMinute(date, minutes) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, minutes);
}

/** The day's times in minutes after local midnight, summer time included. */
export function timesFor(table, date, adjustBST) {
  if (!table) return null;
  let entry = table[`${pad(date.getMonth() + 1)}-${pad(date.getDate())}`];
  if (!entry && date.getMonth() === 1 && date.getDate() === 29) entry = table['02-28'];
  if (!entry) return null;
  const shift = adjustBST && isBST(date) ? 60 : 0;
  const out = {};
  Object.keys(entry).forEach((key) => { out[key] = entry[key] + shift; });
  return out;
}

/** The next azan after `now`: { key, name, at: Date }, looking into tomorrow. */
export function nextPrayer(table, now, adjustBST) {
  for (let d = 0; d <= 1; d += 1) {
    const day = d ? addDays(now, d) : now;
    const times = timesFor(table, day, adjustBST);
    const found = times && PRAYERS.find((p) => p.azan && atMinute(day, times[p.key]) > now);
    if (found) return { key: found.key, name: found.name, at: atMinute(day, times[found.key]) };
  }
  return null;
}

export function formatTime(minutes, twelveHour) {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return twelveHour ? `${h % 12 || 12}:${pad(m % 60)}` : `${pad(h)}:${pad(m % 60)}`;
}

/** "2h 14m", "14m", "under a minute" */
export function formatRemaining(ms) {
  const minutes = Math.ceil(ms / 60000);
  if (ms < 60000) return 'under a minute';
  const h = Math.floor(minutes / 60);
  return h ? `${h}h ${minutes % 60}m` : `${minutes}m`;
}
