import test from 'node:test';
import assert from 'node:assert/strict';
import { syncLibrary } from '../src/js/library.js';

/** A pretend clock and a pretend GitHub. */
function world(repo) {
  const store = {};
  const phone = { Azan: [], Duas: [], Tasbeeh: [] };
  const log = [];
  const state = { repo, broken: [] };
  globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  globalThis.window = {
    Capacitor: {
      Plugins: {
        RemoteControl: {
          listRecordings: async () => Object.assign({ root: '/r' }, JSON.parse(JSON.stringify(phone))),
          async downloadRecording({ folder, name }) {
            log.push(`get ${name}`);
            if (state.broken.includes(name)) throw new Error('lost connection');
            if (!phone[folder].includes(name)) phone[folder].push(name);
          },
          async deleteRecording({ folder, name }) { log.push(`delete ${name}`); phone[folder] = phone[folder].filter((n) => n !== name); },
        },
      },
    },
  };
  globalThis.fetch = async (url) => {
    const folder = url.split('/contents/')[1];
    if (!folder) return { ok: true, text: async () => 'Date,Fajr,Sunrise,Zohr,Maghrib\n01/01/2025,06:00,08:00,12:00,16:00' };
    const files = state.repo && state.repo[folder];
    if (!files) return { ok: false, status: 404 };
    return { ok: true, status: 200, json: async () => Object.keys(files).map((name) => ({ name, sha: files[name], size: 5, type: 'file', download_url: `https://raw/${name}` })) };
  };
  return { phone, state, store, log, sync: () => { log.length = 0; return syncLibrary('me/lib', () => {}); } };
}

test('downloads what is new, then only what changed', async () => {
  const w = world({ Duas: { 'a.mp3': '1', 'b.mp3': '1', 'notes.txt': '1' }, Timing: { 'Leeds.csv': '1' } });
  assert.deepEqual(await w.sync(), { added: 3, removed: 0, failed: [] });
  assert.deepEqual(w.phone.Duas, ['a.mp3', 'b.mp3']);
  assert.ok(JSON.parse(w.store.customCSVFiles)['Leeds.csv']);
  assert.equal((await w.sync()).added, 0);
  w.state.repo.Duas['b.mp3'] = '2';
  await w.sync();
  assert.deepEqual(w.log, ['get b.mp3']);
});

test('removes what left the library, but not what was sent from a phone', async () => {
  const w = world({ Duas: { 'a.mp3': '1' }, Azan: { 'x.mp3': '1' } });
  w.phone.Duas.push('mine.mp3');
  await w.sync();
  delete w.state.repo.Duas;
  assert.equal((await w.sync()).removed, 1);
  assert.deepEqual(w.phone.Duas, ['mine.mp3']);
});

test('a library that has vanished removes nothing', async () => {
  const w = world({ Duas: { 'a.mp3': '1' } });
  await w.sync();
  w.state.repo = null;
  await assert.rejects(w.sync(), /No library was found at me\/lib/);
  assert.deepEqual(w.phone.Duas, ['a.mp3']);
});

test('one failed download does not stop the rest, and is tried again', async () => {
  const w = world({ Duas: { 'a.mp3': '1', 'b.mp3': '1' } });
  w.state.broken = ['a.mp3'];
  assert.deepEqual(await w.sync(), { added: 1, removed: 0, failed: ['a.mp3'] });
  w.state.broken = [];
  await w.sync();
  assert.deepEqual(w.log, ['get a.mp3']);
});
