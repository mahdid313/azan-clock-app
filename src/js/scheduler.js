// Decides what should sound, and when. Pure functions; audio-player.js decides
// what happens if two things want to sound at once.

import { PRAYERS } from './catalog.js';
import { FIXED_TIME } from './settings.js';
import { addDays, atMinute, parseTime, timesFor } from './prayer-times.js';

const MINUTE = 60000;
// If the phone stalls for a moment, still sound what was missed. Anything
// older than this (phone asleep, clock changed) is stale and is skipped.
const CATCH_UP = 2 * MINUTE;

/** Azans and duas for one calendar day, as { at, kind, ... } */
export function eventsForDay(date, table, settings) {
  const times = timesFor(table, date, settings.adjustBST);
  const events = [];
  if (times) {
    PRAYERS.filter((p) => p.azan).forEach((p) => {
      events.push({
        kind: 'azan', prayer: p.key, at: atMinute(date, times[p.key]).getTime(),
        file: settings.azanAudio, title: `${p.name} azan`,
      });
    });
  }
  settings.duaSchedule[date.getDay()].forEach((dua) => {
    let minutes;
    if (dua.prayer === FIXED_TIME) minutes = parseTime(dua.offset);
    else if (times) minutes = times[dua.prayer.toLowerCase()] + dua.offset;
    else return;
    events.push({ kind: 'dua', at: atMinute(date, minutes).getTime(), file: dua.audio });
  });
  return events;
}

function tasbeehSlots(from, to, settings) {
  const start = parseTime(settings.tasbeehStart);
  const end = parseTime(settings.tasbeehEnd);
  const slots = [];
  for (let at = Math.floor(from / MINUTE) * MINUTE + MINUTE; at <= to; at += MINUTE) {
    const d = new Date(at);
    const m = d.getHours() * 60 + d.getMinutes();
    const inside = start <= end ? m >= start && m <= end : m >= start || m <= end;
    if (inside && m % settings.tasbeehFrequency === 0) slots.push(at);
  }
  return slots;
}

/**
 * Everything that falls due in the window (previous, now], most important first.
 * Tasbeeh is left out near an azan and at the same minute as a dua.
 */
export function dueEvents(previous, now, table, settings) {
  const from = Math.max(previous, now - CATCH_UP);
  if (from >= now) return [];
  const today = new Date(now);
  // Offsets can push a dua over midnight, so look at the neighbouring days too.
  const nearby = [-1, 0, 1].reduce(
    (all, d) => all.concat(eventsForDay(addDays(today, d), table, settings)), []);
  const due = nearby.filter((e) => e.at > from && e.at <= now)
    .sort((a, b) => (a.kind === b.kind ? a.at - b.at : a.kind === 'azan' ? -1 : 1));

  if (settings.tasbeehEnabled) {
    const quiet = settings.azanQuietMinutes * MINUTE;
    const clear = tasbeehSlots(from, now, settings).filter((at) => !nearby.some((e) => (
      e.kind === 'azan' ? Math.abs(e.at - at) <= quiet : e.at === at)));
    if (clear.length) due.push({ kind: 'tasbeeh', at: clear[clear.length - 1], file: settings.tasbeehAudio });
  }
  return due;
}
