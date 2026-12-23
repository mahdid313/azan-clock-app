import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CITIES } from '../src/js/catalog.js';
import { parseTimetable, timesFor } from '../src/js/prayer-times.js';
import { dueEvents } from '../src/js/scheduler.js';
import { normalizeSettings } from '../src/js/settings.js';

const london = parseTimetable(readFileSync(new URL('../src/Timing/London_yearless.csv', import.meta.url), 'utf8'));
const settings = (changes) => normalizeSettings(Object.assign({}, changes));

/** Runs the clock second by second and lists what came due, as "HH:MM kind". */
function runDay(y, m, d, s, table = london, step = 1000) {
  const start = new Date(y, m - 1, d).getTime();
  const end = new Date(y, m - 1, d + 1).getTime() - 1;
  const log = [];
  for (let t = start; t <= end; t += step) {
    dueEvents(t - step, t, table, s).forEach((e) => {
      log.push(`${new Date(t).toTimeString().slice(0, 5)} ${e.kind}`);
    });
  }
  return log;
}
const only = (log, kind) => log.filter((l) => l.endsWith(kind)).map((l) => l.slice(0, 5));

test('winter day: three azans, at the timetable times, once each', () => {
  assert.deepEqual(only(runDay(2026, 1, 1, settings()), 'azan'), ['06:34', '12:10', '16:16']);
});

test('summer day: azans move forward an hour for BST', () => {
  assert.deepEqual(only(runDay(2026, 6, 21, settings()), 'azan'), ['02:29', '13:09', '21:38']);
  assert.deepEqual(only(runDay(2026, 6, 21, settings({ adjustBST: false })), 'azan'), ['01:29', '12:09', '20:38']);
});

test('duas set relative to a prayer follow BST too', () => {
  const s = settings({ duaSchedule: { 0: [{ prayer: 'Zohr', offset: 15, audio: 'dua_kumayl.mp3' }] } });
  assert.deepEqual(only(runDay(2026, 6, 21, s), 'dua'), ['13:24']); // a Sunday
});

test('tasbeeh is never due within the quiet gap around any azan, all year, in every city', () => {
  CITIES.forEach(({ file }) => {
    const table = parseTimetable(readFileSync(new URL(`../src/Timing/${file}`, import.meta.url), 'utf8'));
    const s = settings({ tasbeehFrequency: 15, tasbeehStart: '00:00', tasbeehEnd: '23:59' });
    for (let day = 0; day < 365; day += 1) {
      const date = new Date(2026, 0, 1 + day);
      const times = timesFor(table, date, true);
      const azans = [times.fajr, times.zohr, times.maghrib];
      const log = runDay(2026, date.getMonth() + 1, date.getDate(), s, table, 60000);
      only(log, 'tasbeeh').forEach((at) => {
        const m = Number(at.slice(0, 2)) * 60 + Number(at.slice(3));
        azans.forEach((a) => assert.ok(Math.abs(a - m) > 5, `${file} day ${day}: tasbeeh ${at}`));
      });
      assert.equal(only(log, 'azan').length, 3);
    }
  });
});

test('tasbeeh keeps to its hours and frequency', () => {
  const s = settings({ tasbeehStart: '09:00', tasbeehEnd: '11:00', tasbeehFrequency: 30 });
  assert.deepEqual(only(runDay(2026, 1, 1, s), 'tasbeeh'), ['09:00', '09:30', '10:00', '10:30', '11:00']);
  assert.deepEqual(only(runDay(2026, 1, 1, Object.assign({}, s, { tasbeehEnabled: false })), 'tasbeeh'), []);
});

test('tasbeeh hours can run past midnight', () => {
  const s = settings({ tasbeehStart: '23:00', tasbeehEnd: '01:00', tasbeehFrequency: 60 });
  assert.deepEqual(only(runDay(2026, 1, 1, s), 'tasbeeh'), ['00:00', '01:00', '23:00']);
});

test('tasbeeh gives way to a dua at the same minute', () => {
  const s = settings({ duaSchedule: { 4: [{ prayer: 'Fixed Time', offset: '10:00', audio: 'dua_kumayl.mp3' }] } });
  const log = runDay(2026, 1, 1, s); // a Thursday
  assert.ok(log.includes('10:00 dua'));
  assert.ok(!log.includes('10:00 tasbeeh'));
});

test('a dua pushed past midnight still plays', () => {
  const s = settings({ duaSchedule: { 0: [{ prayer: 'Maghrib', offset: 180, audio: 'dua_kumayl.mp3' }] } });
  assert.deepEqual(only(runDay(2026, 6, 22, s), 'dua'), ['00:38']); // Sunday's dua, early on Monday
});

test('an azan is not missed when the phone stalls, and not replayed late', () => {
  const at = new Date(2026, 0, 1, 12, 10).getTime();
  const kinds = (from, to) => dueEvents(from, to, london, settings()).map((e) => e.kind);
  assert.deepEqual(kinds(at - 5000, at + 45000), ['azan']);
  assert.deepEqual(kinds(at, at + 1000), []);
  assert.deepEqual(kinds(at - 3600000, at + 900000), []);
  assert.deepEqual(kinds(at + 5000, at - 5000), []); // clock set backwards
});

test('without a timetable, set-time duas and tasbeeh carry on', () => {
  const s = settings({ duaSchedule: { 4: [{ prayer: 'Fixed Time', offset: '10:00', audio: 'dua_kumayl.mp3' }, { prayer: 'Fajr', offset: 0, audio: 'dua_kumayl.mp3' }] } });
  const log = runDay(2026, 1, 1, s, null);
  assert.deepEqual(only(log, 'dua'), ['10:00']);
  assert.deepEqual(only(log, 'azan'), []);
});
