import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, normalizeSettings } from '../src/js/settings.js';

test('nothing saved, or rubbish saved, gives working defaults', () => {
  [null, undefined, 'x', 7, [], { theme: 'neon', brightness: 'abc', duaSchedule: 'no' }].forEach((raw) => {
    const s = normalizeSettings(raw);
    assert.equal(s.theme, 'green');
    assert.equal(s.brightness, 100);
    assert.deepEqual(Object.keys(s.duaSchedule).length, 7);
  });
});

test('settings saved by version 1 carry over', () => {
  const s = normalizeSettings({
    theme: 'purple', brightness: '80', timingCSV: 'Leicester_2025.csv', duasMigrated: false,
    duaSchedule: { 1: [{ prayer: 'Maghrib', offset: 15, audio: 'dua_kumayl.mp3' }], 5: [{ prayer: 'Fajr', offset: '08:30', audio: 'dua-ahad.mp3' }] },
  });
  assert.equal(s.theme, 'purple');
  assert.equal(s.brightness, 80);
  assert.equal(s.timingCSV, 'Leicester_yearless.csv');
  assert.deepEqual(s.duaSchedule[1], [{ prayer: 'Maghrib', offset: 15, audio: 'dua_kumayl.mp3' }]);
  assert.deepEqual(s.duaSchedule[5], [{ prayer: 'Fixed Time', offset: '08:30', audio: 'dua-ahad.mp3' }]);
});

test('the library accepts a name or a pasted address', () => {
  const read = (value) => applyCommand(normalizeSettings(null), { type: 'set', key: 'libraryRepo', value }).libraryRepo;
  ['me/azan-library', 'https://github.com/me/azan-library', 'github.com/me/azan-library.git', ' https://github.com/me/azan-library/tree/main/Duas '].forEach((v) => {
    assert.equal(read(v), 'me/azan-library', v);
  });
  ['me', 'https://evil.example/a/b', '../..', 'a/b?x=1'].forEach((v) => assert.equal(read(v), '', v));
});

test('a chosen recording is kept even if it is not downloaded yet', () => {
  assert.equal(normalizeSettings({ azanAudio: 'New one.mp3' }).azanAudio, 'New one.mp3');
  assert.equal(normalizeSettings({ azanAudio: '../x.mp3' }).azanAudio, 'Kadhmain.mp3');
});

test('bad commands change nothing', () => {
  const s = normalizeSettings(null);
  [
    null, {}, { type: 'set', key: 'theme', value: 'x' }, { type: 'set', key: '__proto__', value: {} },
    { type: 'set', key: 'duaSchedule', value: {} }, { type: 'set', key: 'tasbeehFrequency', value: 0 },
    { type: 'set', key: 'tasbeehStart', value: '25:00' }, { type: 'addDua', day: 7 },
    { type: 'removeDua', day: 1, index: 0 }, { type: 'updateDua', day: '1', index: 0 },
  ].forEach((c) => assert.equal(applyCommand(s, c), s, JSON.stringify(c)));
  assert.equal(applyCommand(s, { type: 'set', key: 'volumeAzan', value: 900 }), s, 'clamped to 100, its current value');
});

test('duas can be added, changed, copied and removed', () => {
  let s = normalizeSettings(null);
  const send = (c) => { s = applyCommand(s, c); };
  send({ type: 'addDua', day: 4 });
  send({ type: 'updateDua', day: 4, index: 0, patch: { audio: 'dua_kumayl.mp3' } });
  send({ type: 'updateDua', day: 4, index: 0, patch: { prayer: 'Fixed Time' } });
  assert.deepEqual(s.duaSchedule[4], [{ prayer: 'Fixed Time', offset: '08:00', audio: 'dua_kumayl.mp3' }]);
  send({ type: 'updateDua', day: 4, index: 0, patch: { prayer: 'Maghrib' } });
  assert.equal(s.duaSchedule[4][0].offset, 0);
  send({ type: 'updateDua', day: 4, index: 0, patch: { offset: -30 } });
  send({ type: 'copyDuaToAllDays', day: 4, index: 0 });
  send({ type: 'copyDuaToAllDays', day: 4, index: 0 });
  Object.values(s.duaSchedule).forEach((d) => assert.equal(d.length, 1));
  send({ type: 'removeDua', day: 4, index: 0 });
  assert.equal(s.duaSchedule[4].length, 0);
});
