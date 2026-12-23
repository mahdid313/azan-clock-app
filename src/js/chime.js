// Sounds made in code: a soft three-note bell, so prayer time is never silent
// even if the azan recording is missing, and a silent loop for speaker.js.

const RATE = 11025;
const urls = {};

function soundUrl(name, seconds, sampleAt) {
  if (urls[name]) return urls[name];
  const count = RATE * seconds;
  const view = new DataView(new ArrayBuffer(44 + count * 2));
  const text = (at, s) => s.split('').forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, count * 2, true);

  for (let i = 0; i < count; i += 1) {
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sampleAt(i / RATE))) * 32000, true);
  }
  urls[name] = URL.createObjectURL(new Blob([view.buffer], { type: 'audio/wav' }));
  return urls[name];
}

export function chimeUrl() {
  const strikes = [[0, 392], [1.4, 493.88], [2.8, 587.33], [5, 392]];
  return soundUrl('chime', 9, (t) => strikes.reduce((sum, [at, hz]) => {
    const dt = t - at;
    if (dt < 0) return sum;
    const wave = Math.sin(2 * Math.PI * hz * dt) + 0.35 * Math.sin(2 * Math.PI * hz * 2.76 * dt) * Math.exp(-3 * dt);
    return sum + 0.3 * Math.min(1, dt * 200) * Math.exp(-1.3 * dt) * wave;
  }, 0));
}

/** Far too low and faint to hear, but browsers slow down pages that play true silence. */
export function silenceUrl() {
  return soundUrl('silence', 10, (t) => 0.0015 * Math.sin(2 * Math.PI * 30 * t));
}
