// Starts the clock and connects the pieces.
//
//   scheduler.js  what is due now?   ->  audio-player.js  what may sound?
//   panels.js / remote -> handleCommand() -> settings.js -> clock-view.js

import { LIBRARY, findTrack, trackUrl } from './catalog.js';
import { AudioPlayer } from './audio-player.js';
import { chimeUrl } from './chime.js';
import { applyLook, boardRows, drawClock, fitScreen } from './clock-view.js';
import { $, icon, toast } from './dom.js';
import { keepScreenOn, watchBattery } from './native.js';
import { createPanels, mountTabs } from './panels.js';
import { nextPrayer } from './prayer-times.js';
import { createRemoteHost } from './remote-host.js';
import { dueEvents } from './scheduler.js';
import { applyCommand, normalizeSettings } from './settings.js';
import { readJSON, writeJSON } from './storage.js';
import { addTimetable, listTimetables, loadTimetable, migrateOldUploads } from './timetables.js';
import { checkForUpdates } from './updates.js';

const SETTINGS = 'azanClockSettings';
const HOUR = 3600000;

migrateOldUploads();

const state = {
  settings: normalizeSettings(readJSON(SETTINGS, null)),
  table: null,
  timetables: listTimetables(),
  muted: false,
  playing: null,
  battery: null,
  notice: null,
};
let lastCheck = Date.now();
let nextTasbeeh = 0;

function notify(message) {
  state.notice = { text: message, id: Date.now() };
  toast(message);
}

// --- sound ---

const VOLUME = { azan: 'volumeAzan', dua: 'volumeDuas', tasbeeh: 'volumeTasbeeh' };
const player = new AudioPlayer({
  audio: $('audio'),
  urlFor: (item) => trackUrl(item.kind, item.file),
  volumeFor: (kind) => state.settings[VOLUME[kind]] / 100,
  fallbackUrl: chimeUrl,
  onError: notify,
  onChange() {
    const item = player.current;
    state.playing = item && { kind: item.kind, title: item.title, prayer: item.prayer, queued: player.queue.length };
    trackPosition();
    refresh();
  },
});

/** Notes when the current sound began, so phones acting as speakers can line up with it. */
function trackPosition() {
  const item = player.current;
  if (!item || !state.playing) return;
  const { audio } = player;
  const id = player.loads;
  let { startedAt } = state.playing;
  if (state.playing.id !== id) startedAt = null;
  if (!audio.paused && audio.currentTime > 0) {
    const began = Math.round(Date.now() - audio.currentTime * 1000);
    if (!startedAt || Math.abs(began - startedAt) > 60) startedAt = began;
  }
  Object.assign(state.playing, { id, startedAt, file: item.file, chime: Boolean(item.fellBack) });
}

/** Fills in the real file and title, e.g. which tasbeeh's turn it is. */
function prepare(event) {
  let { file } = event;
  if (event.kind === 'tasbeeh' && file === 'rotate') {
    const { tracks } = LIBRARY.tasbeeh;
    file = tracks[nextTasbeeh % tracks.length].file;
  }
  const track = findTrack(event.kind, file);
  return track && Object.assign({ title: track.name }, event, { file });
}

function playDueEvents(now) {
  const due = dueEvents(lastCheck, now, state.table, state.settings);
  lastCheck = now;
  if (state.muted) return;
  due.forEach((event) => {
    const result = player.schedule(prepare(event));
    if (event.kind === 'tasbeeh' && result === 'playing') nextTasbeeh += 1;
  });
}

// --- commands, from this screen or from the remote ---

function handleCommand(command) {
  if (!command || typeof command !== 'object') return;
  switch (command.type) {
    case 'play': {
      const item = prepare({ kind: command.kind, file: command.file });
      if (!item) return;
      if (item.kind === 'tasbeeh') nextTasbeeh += 1;
      player.playNow(item);
      return;
    }
    case 'stop':
      player.stop();
      return;
    case 'mute':
      state.muted = command.value === true;
      if (state.muted) player.stop();
      refresh();
      return;
    case 'addTimetable':
      try {
        const file = addTimetable(command.name, command.text);
        state.timetables = listTimetables();
        updateSettings(applyCommand(state.settings, { type: 'set', key: 'timingCSV', value: file }));
        useTimetable();
        notify(`${file.replace(/\.csv$/i, '')} was added and is now in use.`);
      } catch (err) {
        notify(err.message);
      }
      return;
    default:
      updateSettings(applyCommand(state.settings, command));
  }
}

function updateSettings(settings) {
  if (settings === state.settings) return;
  const cityChanged = settings.timingCSV !== state.settings.timingCSV;
  state.settings = settings;
  if (!writeJSON(SETTINGS, settings)) notify('This change could not be saved. The phone’s storage is full.');
  applyLook(settings);
  player.refreshVolume();
  if (cityChanged) useTimetable();
  refresh();
}

function useTimetable() {
  const file = state.settings.timingCSV;
  loadTimetable(file).then((table) => {
    if (file !== state.settings.timingCSV) return;
    state.table = table;
    refresh();
  }).catch((err) => {
    // Keep the times already on screen: an old timetable beats an empty one.
    console.error(err);
    notify(err.message);
  });
}

// --- screen ---

const panels = createPanels(handleCommand);
const remote = createRemoteHost({ onCommand: handleCommand, onError: notify });
const showTab = mountTabs($('tabs'), $('panels'), panels.sections.concat(remote.section));

function remoteState(now) {
  const next = nextPrayer(state.table, now, state.settings.adjustBST);
  const board = boardRows(now, state.table, state.settings);
  return {
    settings: state.settings,
    timetables: state.timetables,
    muted: state.muted,
    playing: state.playing,
    battery: state.battery,
    notice: state.notice,
    // Minutes, not a timestamp: the two devices' clocks may disagree.
    next: next && { name: next.name, minutes: Math.ceil((next.at - now) / 60000) },
    board,
  };
}

function refresh() {
  const now = new Date();
  drawClock(now, state);
  $('mute').setAttribute('aria-pressed', String(state.muted));
  panels.sync(state);
  remote.publish(remoteState(now));
}

function tick() {
  const now = Date.now();
  playDueEvents(now);
  player.watch(now);
  trackPosition();
  refresh();
}

function openSettings(tab) {
  if (tab) showTab(tab);
  $('settings').hidden = false;
  remote.refreshAddress();
  $('close-settings').focus();
}

function closeSettings() {
  $('settings').hidden = true;
  $('open-settings').focus();
}

$('mute').append(icon('sound'), icon('muted'));
$('open-remote').append(icon('phone'));
$('open-settings').append(icon('settings'));
$('close-settings').append(icon('close'));
$('stop').prepend(icon('stop'));
$('mute').addEventListener('click', () => handleCommand({ type: 'mute', value: !state.muted }));
$('stop').addEventListener('click', () => player.stop());
$('open-settings').addEventListener('click', () => openSettings());
$('open-remote').addEventListener('click', () => openSettings('remote'));
$('close-settings').addEventListener('click', closeSettings);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('settings').hidden) closeSettings(); });
window.addEventListener('resize', () => { fitScreen(); refresh(); });

// Tell the speakers the moment a sound is really under way, not a second later.
$('audio').addEventListener('timeupdate', () => {
  if (!state.playing || state.playing.startedAt) return;
  trackPosition();
  refresh();
});

fitScreen();
applyLook(state.settings);
useTimetable();
refresh();
keepScreenOn();
watchBattery((battery) => { state.battery = battery; refresh(); });
setInterval(tick, 1000);
setInterval(remote.refreshAddress, 60000);

function lookForUpdates() {
  checkForUpdates().then((message) => {
    if (!message) return;
    state.timetables = listTimetables();
    useTimetable();
    notify(message);
  });
}
lookForUpdates();
setInterval(lookForUpdates, 24 * HOUR);
