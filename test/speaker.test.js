import test from 'node:test';
import assert from 'node:assert/strict';
import { ClockSync, Speaker } from '../src/js/speaker.js';

class FakeAudio extends EventTarget {
  constructor() { super(); Object.assign(this, { currentTime: 0, readyState: 4, duration: 100, paused: true, playbackRate: 1 }); }

  play() { this.paused = false; return Promise.resolve(); }

  pause() { this.paused = true; }
}

async function setup() {
  const time = { now: 10000 };
  const audio = new FakeAudio();
  const speaker = new Speaker({
    audio, keepAlive: new FakeAudio(), urlFor: (p) => p.file, silenceUrl: () => 'silence', now: () => time.now, onError() {},
  });
  await speaker.enable();
  return { audio, speaker, time };
}

test('works out the time difference from the quickest reply', () => {
  const sync = new ClockSync();
  assert.equal(sync.offset, 0);
  sync.add(5900, 1000, 1400);
  sync.add(6010, 1000, 1020);
  sync.add(NaN, 0, 0);
  assert.equal(sync.offset, 5000);
});

test('joins part way through, in step, and stops when the clock stops', async () => {
  const { audio, speaker } = await setup();
  assert.equal(audio.paused, true, 'quiet until the clock plays something');
  speaker.update({ id: 1, file: 'azan', startedAt: null });
  assert.equal(audio.paused, true, 'waits until the clock has really started');
  speaker.update({ id: 1, file: 'azan', startedAt: 4000 });
  assert.equal(audio.src, 'azan');
  assert.equal(audio.currentTime, 6);
  speaker.update(null);
  assert.equal(audio.paused, true);
});

test('corrects a small drift by speed and a large one by jumping', async () => {
  const { audio, speaker } = await setup();
  speaker.update({ id: 1, file: 'azan', startedAt: 4000 });
  audio.currentTime = 5.9;
  speaker.align();
  assert.ok(audio.playbackRate > 1);
  audio.currentTime = 6.1;
  speaker.align();
  assert.ok(audio.playbackRate < 1);
  audio.currentTime = 6.01;
  speaker.align();
  assert.equal(audio.playbackRate, 1);
  audio.currentTime = 2;
  speaker.align();
  assert.equal(audio.currentTime, 6);
});

test('does nothing while turned off', async () => {
  const { audio, speaker } = await setup();
  speaker.disable();
  speaker.update({ id: 1, file: 'azan', startedAt: 4000 });
  assert.equal(audio.paused, true);
});
