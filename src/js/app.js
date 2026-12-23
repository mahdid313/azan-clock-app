// Starts the clock and connects the pieces.
//
//   scheduler.js  what is due now?   ->  audio-player.js  what may sound?
//   panels.js / remote -> handleCommand() -> settings.js -> clock-view.js

import { LIBRARY, allTracks, isRecordingName, niceName, trackUrl } from './catalog.js';
import { AudioPlayer } from './audio-player.js';
import { chimeUrl } from './chime.js';
import { applyLook, boardRows, drawClock, fitScreen } from './clock-view.js';
import { $, icon, toast } from './dom.js';
import { canAddRecordings, deleteRecording, listRecordings, syncLibrary } from './library.js';
import { androidApp, keepScreenOn, watchBattery } from './native.js';
import { createPanels, mountTabs } from './panels.js';
import { nextPrayer } from './prayer-times.js';
import { createRemoteHost } from './remote-host.js';
import { dueEvents } from './scheduler.js';
import { applyCommand, normalizeSettings } from './settings.js';
import { readJSON, writeJSON } from './storage.js';
import { addTimetable, listTimetables, loadTimetable, migrateOldUploads } from './timetables.js';

const SETTINGS = 'azanClockSettings';
const LIBRARY_CHECK = 6 * 3600000;

migrateOldUploads();

const state = {
  settings: normalizeSettings(readJSON(SETTINGS, null)),
  table: null,
  timetables: listTimetables(),
  tracks: allTracks(),
  library: { available: canAddRecordings(), busy: false, note: '' },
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
  urlFor: (item) => (findTrack(item) || {}).url || trackUrl(item.kind, item.file),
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

const findTrack = (item) => state.tracks[item.kind].find((t) => t.file === item.file);

/** Fills in the real file and title, e.g. which tasbeeh's turn it is. */
function prepare(event) {
  let { file } = event;
  if (event.kind === 'tasbeeh' && file === 'rotate') {
    const tracks = state.tracks.tasbeeh;
    file = tracks[nextTasbeeh % tracks.length].file;
  }
  // A recording that has since been removed still goes to the player: an azan
  // falls back to the chime there, and anything else says what is missing.
  const track = findTrack({ kind: event.kind, file });
  return Object.assign({ title: track ? track.name : niceName(file) }, event, { file });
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
      const known = Object.prototype.hasOwnProperty.call(LIBRARY, command.kind);
      if (!known || !(command.file === 'rotate' || isRecordingName(command.file))) return;
      const item = prepare({ kind: command.kind, file: command.file });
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
    case 'syncLibrary':
      updateLibrary(true);
      return;
    case 'removeRecording': {
      const track = Object.prototype.hasOwnProperty.call(LIBRARY, command.kind) && findTrack(command);
      if (!track || !track.url || track.fromLibrary) return;
      deleteRecording(command.kind, command.file).then(reloadRecordings).catch((err) => notify(err.message));
      return;
    }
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
  const libraryChanged = settings.libraryRepo !== state.settings.libraryRepo;
  state.settings = settings;
  if (!writeJSON(SETTINGS, settings)) notify('This change could not be saved. The phone’s storage is full.');
  applyLook(settings);
  player.refreshVolume();
  if (cityChanged) useTimetable();
  if (libraryChanged) updateLibrary(true);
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

// --- recordings ---

function reloadRecordings() {
  return listRecordings().then((added) => {
    state.tracks = allTracks(added);
    refresh();
  });
}

let checkAgain = false;
/** @param {boolean} asked whether someone is waiting for the answer */
function updateLibrary(asked) {
  const repo = state.settings.libraryRepo;
  if (!canAddRecordings()) return;
  if (state.library.busy) {
    checkAgain = checkAgain || asked;
    return;
  }
  const note = (text, busy) => {
    state.library = Object.assign({}, state.library, { note: text, busy: Boolean(busy) });
    refresh();
  };
  if (!repo) {
    note('');
    return;
  }
  note('Checking the library', true);
  syncLibrary(repo, (text) => note(text, true)).then((done) => {
    state.timetables = listTimetables();
    if (done.added || done.removed) useTimetable();
    const parts = [
      done.added && `${done.added} downloaded`,
      done.removed && `${done.removed} removed`,
      done.failed.length && `could not get ${done.failed.join(', ')}`,
    ].filter(Boolean);
    const at = new Date().toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    note(`Checked ${at}: ${parts.join('; ') || 'nothing new'}.`);
    if (done.added) notify(`${done.added} new from your library.`);
  }).catch((err) => note(err.message)).then(reloadRecordings).then(() => {
    if (!checkAgain) return;
    checkAgain = false;
    updateLibrary(true);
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
    tracks: state.tracks,
    library: state.library,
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

if (canAddRecordings()) {
  androidApp().addListener('recordingAdded', reloadRecordings);
  reloadRecordings();
}
updateLibrary(false);
setInterval(() => updateLibrary(false), LIBRARY_CHECK);
