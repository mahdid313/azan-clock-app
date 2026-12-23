// The only thing in the app that makes sound. There is one <audio> element and
// one set of rules, so two recordings can never play over or cut off each other
// by accident:
//
//   Azan     always plays, and stops whatever else is playing.
//   Dua      waits its turn behind an azan or another dua; replaces a tasbeeh.
//   Tasbeeh  only plays into silence. If anything is on, it is skipped.
//
// Something started by hand replaces what is playing, but a scheduled azan
// still takes over from it.

const RANK = { tasbeeh: 1, dua: 2, azan: 3 };
const STALL_LIMIT = 30000;

export class AudioPlayer {
  /**
   * @param {object} options
   * @param {HTMLAudioElement} options.audio
   * @param {(item) => string} options.urlFor
   * @param {(kind) => number} options.volumeFor  0..1
   * @param {() => string} [options.fallbackUrl]  used when an azan file will not play
   * @param {() => void} [options.onChange]
   * @param {(message: string) => void} [options.onError]
   */
  constructor(options) {
    this.options = options;
    this.audio = options.audio;
    this.current = null;
    this.queue = [];
    this.audio.addEventListener('ended', () => this.finish(this.current));
    // `audio.error` is cleared as soon as something new loads, so a late error
    // event about the previous file is ignored.
    this.audio.addEventListener('error', () => { if (this.audio.error) this.fail(this.current); });
    this.loads = 0;
  }

  /** A scheduled sound. Returns 'playing', 'queued' or 'skipped'. */
  schedule(item) {
    const busy = this.current ? RANK[this.current.kind] : 0;
    if (item.kind === 'azan' || busy < RANK[item.kind]) {
      this.start(item);
      return 'playing';
    }
    if (item.kind === 'dua') {
      this.queue.push(item);
      this.changed();
      return 'queued';
    }
    return 'skipped';
  }

  /** A sound someone asked for by hand. */
  playNow(item) {
    this.start(Object.assign({}, item, { manual: true }));
  }

  stop() {
    this.queue = [];
    this.halt();
    this.changed();
  }

  refreshVolume() {
    if (this.current) this.audio.volume = this.options.volumeFor(this.current.kind);
  }

  /** Call regularly. Frees the player if playback has silently died. */
  watch(now) {
    if (!this.current) return;
    const position = this.audio.currentTime;
    if (this.progress.position !== position) this.progress = { position, at: now };
    else if (now - this.progress.at > STALL_LIMIT) this.finish(this.current);
  }

  // --- internals ---

  start(item) {
    // A fresh object per playback: late events from a replaced sound compare
    // unequal to `current` and are ignored.
    this.current = Object.assign({}, item);
    this.load(this.current, this.options.urlFor(item));
    this.changed();
  }

  load(item, url) {
    this.loads += 1;
    const load = this.loads;
    this.progress = { position: -1, at: Date.now() };
    this.audio.src = url;
    this.audio.volume = this.options.volumeFor(item.kind);
    const started = this.audio.play();
    if (started) started.catch((err) => { if (load === this.loads) this.fail(item, err); });
  }

  fail(item, err) {
    if (!item || item !== this.current) return;
    const blocked = err && err.name === 'NotAllowedError';
    if (item.kind === 'azan' && !item.fellBack && !blocked && this.options.fallbackUrl) {
      item.fellBack = true;
      this.report(`The recording for ${item.title} could not be played, so a chime is sounding instead.`);
      this.load(item, this.options.fallbackUrl());
      return;
    }
    this.report(blocked
      ? 'The browser is blocking sound. Tap the screen once to allow it.'
      : `${item.title} could not be played. Check that its recording is in the app.`);
    this.finish(item);
  }

  finish(item) {
    if (!item || item !== this.current) return;
    const next = this.queue.shift();
    if (next) {
      this.start(next);
    } else {
      this.halt();
      this.changed();
    }
  }

  halt() {
    this.current = null;
    this.audio.pause();
    this.audio.removeAttribute('src');
  }

  report(message) {
    if (this.options.onError) this.options.onError(message);
  }

  changed() {
    if (this.options.onChange) this.options.onChange();
  }
}
