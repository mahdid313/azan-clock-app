// Turns the remote into an extra speaker: it plays whatever the clock plays,
// lined up with the clock so two rooms do not echo.
//
// The clock reports when a sound started, by its own time. ClockSync works out
// how far apart the two devices' clocks are, and Speaker keeps nudging its
// position until both agree.

const JUMP = 0.3; // seconds out of step before skipping straight to the right place
const CLOSE = 0.03; // near enough; anything between is fixed by playing slightly faster or slower

export class ClockSync {
  constructor() {
    this.samples = [];
  }

  /** @param {number} clockTime the clock's time, read between `sent` and `received` here */
  add(clockTime, sent, received) {
    if (!Number.isFinite(clockTime)) return;
    this.samples.push({ trip: received - sent, offset: clockTime - (sent + received) / 2 });
    if (this.samples.length > 8) this.samples.shift();
  }

  /** The quickest reply had the least room for error. */
  get offset() {
    if (!this.samples.length) return 0;
    return this.samples.reduce((a, b) => (b.trip < a.trip ? b : a)).offset;
  }
}

export class Speaker {
  /**
   * @param {object} options
   * @param {HTMLAudioElement} options.audio
   * @param {HTMLAudioElement} options.keepAlive  loops a silent sound; see enable()
   * @param {(playing) => string} options.urlFor
   * @param {() => string} options.silenceUrl
   * @param {() => number} options.now  the clock's time in ms
   * @param {(message: string) => void} options.onError
   */
  constructor(options) {
    this.options = options;
    this.audio = options.audio;
    this.on = false;
    this.id = null;
    this.playing = null;
    this.audio.addEventListener('loadedmetadata', () => this.align());
    this.audio.addEventListener('error', () => {
      if (this.audio.error && this.id !== null) options.onError('This phone could not play that recording.');
    });
  }

  /**
   * Must be called from a tap: browsers only allow sound after one. The silent
   * loop keeps the page awake between sounds, and lets later ones start by themselves.
   */
  enable() {
    this.on = true;
    const silence = this.options.silenceUrl();
    this.options.keepAlive.src = silence;
    this.options.keepAlive.loop = true;
    this.audio.src = silence;
    return Promise.all([this.options.keepAlive.play(), this.audio.play()]).then(() => {
      if (this.id === null) this.audio.pause();
      this.update(this.playing);
    }).catch((err) => {
      // A real sound starting straight away replaces the silent one; that is fine.
      if (err.name === 'AbortError') return;
      this.disable();
      throw err;
    });
  }

  disable() {
    this.on = false;
    this.options.keepAlive.pause();
    this.silence();
  }

  silence() {
    this.id = null;
    this.audio.pause();
  }

  /** @param playing the clock's report: { id, kind, file, chime, startedAt } or null */
  update(playing) {
    this.playing = playing;
    if (!this.on) return;
    if (!playing) {
      if (this.id !== null) this.silence();
      return;
    }
    if (!playing.startedAt) return; // the clock is still loading it
    if (playing.id !== this.id) {
      this.id = playing.id;
      this.audio.src = this.options.urlFor(playing);
      this.audio.playbackRate = 1;
      const started = this.audio.play();
      if (started) {
        started.catch((err) => {
          if (err.name === 'NotAllowedError') this.options.onError('Turn the speaker off and on again to allow sound.');
        });
      }
    }
    this.align();
  }

  /** Call a few times a second while something is playing. */
  align() {
    const { audio, playing } = this;
    if (!this.on || !playing || !playing.startedAt || playing.id !== this.id) return;
    if (audio.readyState < 1 || audio.seeking || audio.ended) return;
    const target = (this.options.now() - playing.startedAt) / 1000;
    if (target < 0 || target >= audio.duration) return;
    const behind = target - audio.currentTime;
    if (Math.abs(behind) > JUMP) {
      audio.currentTime = target;
      audio.playbackRate = 1;
    } else {
      audio.playbackRate = Math.abs(behind) < CLOSE ? 1 : 1 + Math.max(-0.05, Math.min(0.05, behind * 0.5));
    }
  }
}
