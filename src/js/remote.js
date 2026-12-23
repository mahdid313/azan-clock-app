// The page another phone, tablet or laptop opens to control the clock.
// It is served by the clock itself (see RemoteServer.java).

import { applyLook } from './clock-view.js';
import { LIBRARY, isRecordingName, trackUrl } from './catalog.js';
import { chimeUrl, silenceUrl } from './chime.js';
import { $, h, icon, setText, toast } from './dom.js';
import { createPanels, mountTabs } from './panels.js';
import { applyCommand } from './settings.js';
import { ClockSync, Speaker } from './speaker.js';

const PIN = 'azanClockPin';
const POLL = 1500;
const SPEAKER_POLL = 400;
const SPEAKER_VOLUME = 'azanClockSpeakerVolume';
// After a change here, trust our own copy for a moment: the clock's next
// report may have been written just before the change reached it.
const SETTLE = 1500;

let pin = window.location.hash.slice(1) || localStorage.getItem(PIN) || '';
let state = null;
let changedAt = 0;
let lastNotice = null;
let misses = 0;
let pollTimer;

function api(path, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  const request = Object.assign({ signal: controller.signal }, options, { headers: { 'X-Azan-Pin': pin } });
  const done = () => clearTimeout(timer);
  return fetch(`/api/${path}`, request).then((res) => {
    done();
    if (res.ok) return res;
    const err = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }, (err) => { done(); throw err; });
}

// --- commands: one at a time and in order; a slider sends only its latest value ---

const outbox = [];
let sending = false;

function send(command) {
  if (state) {
    changedAt = Date.now();
    if (command.type === 'mute') state.muted = command.value;
    else state.settings = applyCommand(state.settings, command);
    draw();
  }
  const last = outbox[outbox.length - 1];
  if (last && command.type === 'set' && last.type === 'set' && last.key === command.key) outbox.pop();
  outbox.push(command);
  flush();
}

function flush() {
  if (sending || !outbox.length) return;
  sending = true;
  const command = outbox.shift();
  api('command', { method: 'POST', body: JSON.stringify(command) }).then(() => {
    sending = false;
    if (outbox.length) flush();
    else schedulePoll(250);
  }).catch((err) => {
    sending = false;
    outbox.length = 0;
    changedAt = 0;
    handleFailure(err);
    if (!err.status) toast('That did not reach the clock. Try again.');
  });
}

// --- this phone as a speaker ---

const sync = new ClockSync();
const speaker = new Speaker({
  audio: new Audio(),
  keepAlive: new Audio(),
  urlFor: (playing) => (playing.chime ? chimeUrl() : `/${trackUrl(playing.kind, playing.file)}`),
  silenceUrl,
  now: () => Date.now() + sync.offset,
  onError: toast,
});
setInterval(() => speaker.align(), 250);

function speakerGroup() {
  const on = h('input', { type: 'checkbox', role: 'switch', id: 'speaker-on' });
  const volume = h('input', { type: 'range', min: 0, max: 100, step: 5, id: 'speaker-volume' });
  const out = h('output', {});
  const saved = parseInt(localStorage.getItem(SPEAKER_VOLUME), 10);
  volume.value = saved >= 0 ? saved : 100;
  const setVolume = () => {
    out.textContent = `${volume.value}%`;
    volume.style.setProperty('--fill', `${volume.value}%`);
    speaker.audio.volume = volume.value / 100;
    localStorage.setItem(SPEAKER_VOLUME, volume.value);
  };
  volume.addEventListener('input', setVolume);
  setVolume();
  const volumeRow = h('div', { class: 'row', hidden: true },
    h('div', { class: 'row-label' }, h('label', { for: 'speaker-volume' }, 'This phone')),
    h('div', { class: 'slider' }, volume, out));
  on.addEventListener('change', () => {
    volumeRow.hidden = !on.checked;
    if (!on.checked) {
      speaker.disable();
      return;
    }
    speaker.enable().then(() => schedulePoll(0)).catch(() => {
      on.checked = false;
      volumeRow.hidden = true;
      toast('This browser would not allow sound. Try again.');
    });
  });
  return h('section', { class: 'group' }, h('h3', {}, 'Speaker'),
    h('div', { class: 'row' },
      h('div', { class: 'row-label' },
        h('label', { for: 'speaker-on' }, 'Play the clock’s sound on this phone too'),
        h('small', {}, 'Keep this page open. Turn it on again if you reload.')),
      h('span', { class: 'switch' }, on, h('i', {}))),
    volumeRow);
}

// --- state ---

function schedulePoll(delay) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, delay);
}

function poll() {
  const sent = Date.now();
  api('state').then((res) => {
    sync.add(parseInt(res.headers.get('X-Clock-Time'), 10), sent, Date.now());
    return res.json();
  }).then((next) => {
    speaker.update(next.playing);
    misses = 0;
    $('offline').hidden = true;
    const settling = state && (sending || outbox.length || Date.now() - changedAt < SETTLE);
    state = settling ? Object.assign({}, next, { settings: state.settings, muted: state.muted }) : next;
    localStorage.setItem(PIN, pin);
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
    if (lastNotice !== null && next.notice && next.notice.id !== lastNotice) toast(next.notice.text);
    lastNotice = next.notice ? next.notice.id : 0;
    $('pairing').hidden = true;
    $('remote').hidden = false;
    draw();
    schedulePoll(speaker.on ? SPEAKER_POLL : POLL);
  }).catch(handleFailure);
}

function handleFailure(err) {
  if (err.status === 401 || err.status === 429) {
    clearTimeout(pollTimer);
    speaker.update(null);
    const message = err.status === 429 ? 'Too many wrong PINs. Wait a minute, then try again.'
      : pin ? 'That PIN is not right. Check the clock and try again.' : '';
    if (err.status === 401) { pin = ''; localStorage.removeItem(PIN); }
    $('remote').hidden = true;
    $('pairing').hidden = false;
    $('pin-error').textContent = message;
    return;
  }
  misses += 1;
  if (misses > 5) speaker.update(null);
  if (misses > 1) {
    $('offline').hidden = false;
    if (!state) { $('remote').hidden = false; }
  }
  schedulePoll(POLL);
}

// --- screen ---

/** XMLHttpRequest, because fetch cannot report how much has been sent. */
function upload(kind, file, onProgress) {
  let name = file.name.replace(/[/\\\x00-\x1f\x7f%?#"<>|:*]/g, '-').replace(/^\.+/, '');
  if (name.length > 80) name = name.slice(0, 70).trim() + name.slice(name.lastIndexOf('.'));
  if (!isRecordingName(name)) return Promise.reject(new Error('Only MP3 and M4A recordings work.'));
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', `/api/recordings/${LIBRARY[kind].folder}/${encodeURIComponent(name)}`);
    request.setRequestHeader('X-Azan-Pin', pin);
    request.upload.onprogress = (e) => onProgress(Math.floor((e.loaded / file.size) * 100));
    request.onload = () => {
      if (request.status === 204) resolve();
      else reject(new Error(request.status === 422 ? `${request.responseText}.` : `The clock refused it (${request.status}).`));
    };
    request.onerror = () => reject(new Error('The connection to the clock was lost.'));
    request.send(file);
  });
}

const panels = createPanels(send, upload);

function homePanel() {
  const board = h('ol', { id: 'remote-board' });
  const node = h('div', { class: 'panel', id: 'panel-home' },
    h('section', { class: 'group' }, h('h3', { id: 'remote-day' }, 'Today'), board),
    h('section', { class: 'group' }, h('h3', {}, 'Clock volume'), panels.volumes()),
    speakerGroup());
  return { id: 'home', title: 'Now', node };
}

function drawBoard() {
  const board = $('remote-board');
  setText($('remote-day'), state.board.tomorrow ? 'Tomorrow' : 'Today');
  const key = JSON.stringify(state.board);
  if (board.dataset.key === key) return;
  board.dataset.key = key;
  board.textContent = '';
  state.board.rows.forEach((r) => board.appendChild(
    h('li', { class: r.next ? 'next' : r.past ? 'past' : '' }, h('span', {}, r.name), h('span', {}, r.time))));
}

function draw() {
  applyLook(state.settings);
  const { next, playing } = state;
  const hours = next ? Math.floor(next.minutes / 60) : 0;
  setText($('next-name'), next ? next.name : 'No times');
  setText($('next-time'), next ? `in ${hours ? `${hours}h ` : ''}${next.minutes % 60}m` : 'for today in this timetable');
  $('mute').setAttribute('aria-pressed', String(state.muted));
  setText($('mute-label'), state.muted ? 'Muted' : 'Sound on');
  $('playing').hidden = !playing;
  if (playing) setText($('playing-title'), playing.title + (playing.queued ? `, then ${playing.queued} more` : ''));
  drawBoard();
  panels.sync(state);
}

$('mute').append(icon('sound'), icon('muted'), h('span', { id: 'mute-label' }, 'Sound on'));
$('stop').prepend(icon('stop'));
mountTabs($('tabs'), $('panels'), [homePanel()].concat(panels.sections));
$('mute').addEventListener('click', () => send({ type: 'mute', value: !state.muted }));
$('stop').addEventListener('click', () => send({ type: 'stop' }));
$('pairing').addEventListener('submit', (e) => {
  e.preventDefault();
  pin = $('pin').value.replace(/\D/g, '');
  $('pin-error').textContent = pin.length === 6 ? '' : 'The PIN has six digits.';
  if (pin.length === 6) poll();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && state) schedulePoll(0); });

if (pin) poll();
else $('pairing').hidden = false;
