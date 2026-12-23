// Settings, and the one function allowed to change them.
// The clock's own screen and the phone remote both send the same small commands
// through applyCommand(), so nothing unchecked ever reaches the saved settings.

import { AZANS, CITIES, DUAS, isRecordingName } from './catalog.js';

export const DUA_ANCHORS = ['Fajr', 'Sunrise', 'Zohr', 'Maghrib'];
export const FIXED_TIME = 'Fixed Time';
const MAX_DUAS_PER_DAY = 40;

const bool = (fallback) => ({ fallback, read: (v) => (typeof v === 'boolean' ? v : undefined) });
const oneOf = (options, fallback) => ({ fallback, read: (v) => (options.includes(v) ? v : undefined) });
const int = (min, max, fallback) => ({
  fallback,
  read: (v) => {
    const n = typeof v === 'number' ? v : parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : undefined;
  },
});
const isClock = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const clock = (fallback) => ({ fallback, read: (v) => (isClock(v) ? v : undefined) });
// Only the form of the name is checked. The file may be one that has not been
// downloaded yet, and a missing recording must not wipe the choice.
const recording = (fallback) => ({ fallback, read: (v) => (v === fallback || isRecordingName(v) ? v : undefined) });

/** Accepts "owner/name" or a pasted GitHub address; an empty text turns the library off. */
function readRepo(v) {
  if (typeof v !== 'string') return undefined;
  if (!v.trim()) return '';
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w-]{1,40}\/[\w.-]{1,100}?)(?:\.git)?(?:\/.*)?$/i.exec(v.trim());
  return m ? m[1] : undefined;
}

const SCHEMA = {
  theme: oneOf(['green', 'blue', 'purple', 'black'], 'green'),
  lightMode: bool(false),
  fontSize: oneOf(['small', 'medium', 'large', 'xlarge'], 'medium'),
  timeFormat: oneOf(['12', '24'], '24'),
  showDate: bool(true),
  showHijri: bool(false),
  hijriAdjust: int(-2, 2, 0),
  showArabic: bool(true),
  showSunrise: bool(true),
  showImsaak: bool(false),
  showSunset: bool(false),
  showTomorrowFajr: bool(false),
  showBattery: bool(true),
  showCountdown: bool(true),
  showSeconds: bool(true),
  brightness: int(10, 100, 100),
  autoDim: bool(false),
  timingCSV: { fallback: CITIES[0].file, read: (v) => (typeof v === 'string' && v && v.length < 200 ? v : undefined) },
  adjustBST: bool(true),
  azanAudio: recording(AZANS[0].file),
  volumeAzan: int(0, 100, 100),
  volumeDuas: int(0, 100, 70),
  volumeTasbeeh: int(0, 100, 70),
  tasbeehEnabled: bool(true),
  tasbeehStart: clock('08:00'),
  tasbeehEnd: clock('21:30'),
  tasbeehFrequency: oneOf([15, 30, 60], 30),
  tasbeehAudio: recording('rotate'),
  azanQuietMinutes: oneOf([0, 5, 10, 15, 30], 5),
  libraryRepo: { fallback: '', read: readRepo },
};

function cleanDua(entry) {
  if (!entry || !isRecordingName(entry.audio)) return null;
  // Older versions marked a fixed time only by its "08:00" offset.
  if (entry.prayer === FIXED_TIME || isClock(entry.offset)) {
    return { prayer: FIXED_TIME, offset: isClock(entry.offset) ? entry.offset : '08:00', audio: entry.audio };
  }
  const offset = parseInt(entry.offset, 10);
  if (!DUA_ANCHORS.includes(entry.prayer)) return null;
  return {
    prayer: entry.prayer,
    offset: Number.isFinite(offset) ? Math.min(180, Math.max(-180, offset)) : 0,
    audio: entry.audio,
  };
}

/** Turns anything (old saves, damaged saves, nothing) into complete, valid settings. */
export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  Object.keys(SCHEMA).forEach((key) => {
    const value = SCHEMA[key].read(source[key]);
    out[key] = value === undefined ? SCHEMA[key].fallback : value;
  });
  // Older versions named the built-in timetables by year.
  const legacy = /^(London|Birmingham|Leicester|Peterborough)[-_](2025|yearless)\.csv$/.exec(out.timingCSV);
  if (legacy) out.timingCSV = `${legacy[1]}_yearless.csv`;

  const schedule = source.duaSchedule || {};
  out.duaSchedule = {};
  for (let day = 0; day < 7; day += 1) {
    const list = Array.isArray(schedule[day]) ? schedule[day] : [];
    out.duaSchedule[day] = list.map(cleanDua).filter(Boolean).slice(0, MAX_DUAS_PER_DAY);
  }
  return out;
}

/** Returns new settings, or the same object when the command is not valid. */
export function applyCommand(settings, command) {
  const cmd = command || {};
  if (cmd.type === 'set') {
    if (!Object.prototype.hasOwnProperty.call(SCHEMA, cmd.key)) return settings;
    const value = SCHEMA[cmd.key].read(cmd.value);
    if (value === undefined || value === settings[cmd.key]) return settings;
    return Object.assign({}, settings, { [cmd.key]: value });
  }

  const day = cmd.day;
  if (!Number.isInteger(day) || day < 0 || day > 6) return settings;
  const list = settings.duaSchedule[day];
  const withDays = (changes) => Object.assign({}, settings, {
    duaSchedule: Object.assign({}, settings.duaSchedule, changes),
  });

  if (cmd.type === 'addDua') {
    const entry = { prayer: 'Fajr', offset: 0, audio: DUAS[0].file };
    return list.length < MAX_DUAS_PER_DAY ? withDays({ [day]: list.concat(entry) }) : settings;
  }
  const current = list[cmd.index];
  if (!current) return settings;
  if (cmd.type === 'removeDua') return withDays({ [day]: list.filter((_, i) => i !== cmd.index) });
  if (cmd.type === 'updateDua') {
    const patch = cmd.patch || {};
    // Switching between "at 08:00" and "after Fajr" needs a fresh offset.
    const kindChanged = patch.prayer && (patch.prayer === FIXED_TIME) !== (current.prayer === FIXED_TIME);
    const base = kindChanged ? { offset: patch.prayer === FIXED_TIME ? '08:00' : 0 } : {};
    const next = cleanDua(Object.assign({}, current, base, patch));
    return next ? withDays({ [day]: list.map((d, i) => (i === cmd.index ? next : d)) }) : settings;
  }
  if (cmd.type === 'copyDuaToAllDays') {
    const same = (d) => d.prayer === current.prayer && d.offset === current.offset && d.audio === current.audio;
    const changes = {};
    Object.keys(settings.duaSchedule).forEach((d) => {
      const other = settings.duaSchedule[d];
      if (!other.some(same) && other.length < MAX_DUAS_PER_DAY) changes[d] = other.concat(Object.assign({}, current));
    });
    return withDays(changes);
  }
  return settings;
}
