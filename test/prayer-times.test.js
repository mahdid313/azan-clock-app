import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRemaining, formatTime, isBST, nextPrayer, parseTimetable, timesFor } from '../src/js/prayer-times.js';

const CSV = 'Date,Fajr,Sunrise,Zohr,Maghrib\r\n01/01/2025,06:15,08:06,12:08,16:03\r\n02/01/2025,06:14,08:06,12:09,16:04\r\n28/02/2025,05:00,06:48,12:13,17:50\r\n';

test('reads both timetable layouts', () => {
  assert.equal(parseTimetable(CSV)['01-01'].fajr, 375);
  const t = parseTimetable('\uFEFFMonth,Day,Imsaak,Fajr,Sunrise,Zohr,Sunset,Maghrib\n1,2,6:24:00,6:34:00,8:06:00,12:10:00,16:01:00,16:16:00\n');
  assert.equal(t['01-02'].imsaak, 384);
});

test('explains what is wrong with a bad file', () => {
  assert.throws(() => parseTimetable('hello'), /Date column/);
  assert.throws(() => parseTimetable('Date,Fajr,Sunrise\n'), /missing: zohr, maghrib/);
  assert.throws(() => parseTimetable('Date,Fajr,Sunrise,Zohr,Maghrib\n01/01/2025,a,b,c,d'), /No usable/);
});

test('29 February falls back to the 28th', () => {
  assert.equal(timesFor(parseTimetable(CSV), new Date(2028, 1, 29), true).fajr, 300);
});

test('BST changes on the right Sundays', () => {
  assert.equal(isBST(new Date(2026, 2, 28)), false);
  assert.equal(isBST(new Date(2026, 2, 29)), true);
  assert.equal(isBST(new Date(2026, 9, 24)), true);
  assert.equal(isBST(new Date(2026, 9, 25)), false);
});

test('next prayer rolls over to tomorrow', () => {
  const t = parseTimetable(CSV);
  assert.equal(nextPrayer(t, new Date(2026, 0, 1, 12, 7, 59), true).key, 'zohr');
  assert.equal(nextPrayer(t, new Date(2026, 0, 1, 12, 8), true).key, 'maghrib');
  assert.deepEqual(nextPrayer(t, new Date(2026, 0, 1, 20), true).at, new Date(2026, 0, 2, 6, 14));
  assert.equal(nextPrayer(null, new Date(), true), null);
});

test('formats', () => {
  assert.equal(formatTime(0, true), '12:00');
  assert.equal(formatTime(13 * 60 + 5, true), '1:05');
  assert.equal(formatTime(13 * 60 + 5, false), '13:05');
  assert.equal(formatRemaining(59000), 'under a minute');
  assert.equal(formatRemaining(134 * 60000), '2h 14m');
});
