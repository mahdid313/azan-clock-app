import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioPlayer } from '../src/js/audio-player.js';

class FakeAudio extends EventTarget {
  constructor() { super(); this.log = []; this.currentTime = 0; this.error = null; this.missing = []; }

  set src(url) { this.url = url; this.error = null; this.currentTime = 0; }

  play() {
    this.log.push(this.url);
    if (this.missing.includes(this.url)) {
      this.error = { code: 4 };
      // A browser reports a missing file twice: a rejected play() and an event.
      this.dispatchEvent(new Event('error'));
      return Promise.reject(new Error('NotSupportedError'));
    }
    return Promise.resolve();
  }

  pause() {}

  removeAttribute() { this.url = null; }

  end() { this.dispatchEvent(new Event('ended')); }
}

function setup(missing = []) {
  const audio = new FakeAudio();
  audio.missing = missing;
  const errors = [];
  const player = new AudioPlayer({
    audio, urlFor: (i) => i.file, volumeFor: () => 0.5, fallbackUrl: () => 'chime', onError: (m) => errors.push(m),
  });
  return { audio, player, errors };
}
const azan = { kind: 'azan', file: 'azan', title: 'Zohr azan' };
const dua = { kind: 'dua', file: 'dua', title: 'Dua' };
const tasbeeh = { kind: 'tasbeeh', file: 'tasbeeh', title: 'Tasbeeh' };
const settle = () => new Promise((r) => { setTimeout(r, 5); });

test('tasbeeh cannot interrupt an azan', () => {
  const { audio, player } = setup();
  player.schedule(azan);
  assert.equal(player.schedule(tasbeeh), 'skipped');
  assert.equal(player.current.kind, 'azan');
  audio.end();
  assert.equal(player.current, null, 'and it is not saved up for afterwards');
  assert.deepEqual(audio.log, ['azan']);
});

test('tasbeeh cannot interrupt a dua, or another tasbeeh', () => {
  const { player } = setup();
  player.schedule(dua);
  assert.equal(player.schedule(tasbeeh), 'skipped');
  player.stop();
  player.schedule(tasbeeh);
  assert.equal(player.schedule(tasbeeh), 'skipped');
});

test('azan takes over from tasbeeh and from a dua', () => {
  [tasbeeh, dua].forEach((other) => {
    const { player } = setup();
    player.schedule(other);
    assert.equal(player.schedule(azan), 'playing');
    assert.equal(player.current.kind, 'azan');
  });
});

test('azan takes over from something played by hand', () => {
  const { player } = setup();
  player.playNow(dua);
  player.schedule(azan);
  assert.equal(player.current.file, 'azan');
});

test('duas wait for the azan and then play in order', () => {
  const { audio, player } = setup();
  player.schedule(azan);
  assert.equal(player.schedule(dua), 'queued');
  player.schedule(Object.assign({}, dua, { file: 'dua2' }));
  audio.end();
  audio.end();
  audio.end();
  assert.deepEqual(audio.log, ['azan', 'dua', 'dua2']);
  assert.equal(player.current, null);
});

test('stop clears everything that was waiting', () => {
  const { player } = setup();
  player.schedule(azan);
  player.schedule(dua);
  player.stop();
  assert.equal(player.current, null);
  assert.equal(player.queue.length, 0);
});

test('a missing azan recording plays one chime and reports one problem', async () => {
  const { audio, player, errors } = setup(['azan']);
  player.schedule(azan);
  await settle();
  assert.deepEqual(audio.log, ['azan', 'chime']);
  assert.equal(errors.length, 1);
  assert.equal(player.current.kind, 'azan');
  audio.end();
  assert.equal(player.current, null);
});

test('a missing dua does not block the next one', async () => {
  const { audio, player, errors } = setup(['dua']);
  player.schedule(azan);
  player.schedule(dua);
  player.schedule(Object.assign({}, dua, { file: 'dua2' }));
  audio.end();
  await settle();
  assert.equal(player.current.file, 'dua2');
  assert.equal(errors.length, 1);
});

test('frees itself if playback silently dies', () => {
  const { audio, player } = setup();
  player.schedule(dua);
  const t = Date.now();
  player.watch(t);
  audio.currentTime = 1;
  player.watch(t + 40000);
  assert.ok(player.current, 'still moving, so still playing');
  player.watch(t + 80000);
  assert.equal(player.current, null);
});
