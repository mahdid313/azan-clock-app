// The settings screens. The clock and the phone remote show exactly the same
// ones: each control reads from a `state` object and calls `send(command)`.

import { AZANS, LIBRARY } from './catalog.js';
import { DUA_ANCHORS, FIXED_TIME } from './settings.js';
import { h, icon, replaceChildren } from './dom.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const OFFSETS = [-90, -75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75, 90];
let ids = 0;

/**
 * @param {(command: object) => void} send
 * @param {(kind: string, file: File, onProgress: (percent) => void) => Promise} [upload]
 *   how to send a recording to the clock; left out on the clock itself
 * @returns {{ sections: {id, title, node}[], volume(kind): Node, sync(state): void }}
 */
export function createPanels(send, upload) {
  const syncers = [];
  const onSync = (fn) => syncers.push(fn);
  const set = (key, value) => send({ type: 'set', key, value });

  // --- building blocks ---

  function row(label, control, hint) {
    const id = `c${ids += 1}`;
    const target = control.matches('input,select') ? control : control.querySelector('input,select');
    if (target) target.id = id;
    return h('div', { class: 'row' },
      h('div', { class: 'row-label' },
        target ? h('label', { for: id }, label) : h('span', {}, label),
        hint && h('small', {}, hint)),
      control);
  }

  // Do not overwrite a time while it is being typed.
  function syncValue(el, value) {
    if (document.activeElement === el && el.type === 'time') return;
    if (el.value !== String(value)) el.value = value;
  }

  function toggle(key, label, hint) {
    const input = h('input', { type: 'checkbox', role: 'switch', onchange: () => set(key, input.checked) });
    onSync((s) => { input.checked = s.settings[key]; });
    return row(label, h('span', { class: 'switch' }, input, h('i', {})), hint);
  }

  function options(list) {
    return list.map((o) => h('option', { value: o[0] }, o[1]));
  }

  function select(key, label, list, hint, numeric) {
    const el = h('select', { onchange: () => set(key, numeric ? Number(el.value) : el.value) }, options(list));
    onSync((s) => syncValue(el, s.settings[key]));
    return row(label, el, hint);
  }

  /** Keeps a list of recordings up to date as they are added and removed. */
  function fillTracks(el, kind, state, current, first) {
    const tracks = state.tracks[kind];
    const list = (first || []).concat(tracks.map((t) => [t.file, t.name]));
    // Keep showing a choice whose recording has gone, instead of silently changing it.
    if (current && !list.some((o) => o[0] === current)) list.push([current, `${current} (missing)`]);
    const key = JSON.stringify(list);
    if (el.tracksKey !== key) {
      const kept = el.value;
      el.tracksKey = key;
      replaceChildren(el, options(list));
      if (!current && kept) el.value = kept;
      if (el.selectedIndex < 0) el.selectedIndex = 0;
    }
    if (current) syncValue(el, current);
  }

  function trackSelect(key, kind, label, first) {
    const el = h('select', { onchange: () => set(key, el.value) });
    onSync((s) => fillTracks(el, kind, s, s.settings[key], first));
    return row(label, el);
  }

  function choice(key, label, list) {
    const buttons = list.map(([value, text, attrs]) => h('button', Object.assign({
      type: 'button', onclick: () => set(key, value),
    }, attrs), text));
    onSync((s) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(s.settings[key] === list[i][0]))));
    return row(label, h('div', { class: 'choice', role: 'group', 'aria-label': label }, buttons));
  }

  function slider(key, label, min) {
    const out = h('output', {});
    const input = h('input', {
      type: 'range', min, max: 100, step: 5, 'aria-label': label,
      oninput: () => { paint(); set(key, Number(input.value)); },
    });
    // Nor move a slider out from under the finger that is dragging it.
    let dragging = false;
    input.addEventListener('touchstart', () => { dragging = true; }, { passive: true });
    input.addEventListener('mousedown', () => { dragging = true; });
    ['touchend', 'touchcancel', 'mouseup', 'change'].forEach((type) => input.addEventListener(type, () => { dragging = false; }));
    function paint() {
      out.textContent = `${input.value}%`;
      input.style.setProperty('--fill', `${((input.value - min) / (100 - min)) * 100}%`);
    }
    onSync((s) => { if (!dragging) syncValue(input, s.settings[key]); paint(); });
    return row(label, h('div', { class: 'slider' }, input, out));
  }

  function timeInput(key, label) {
    const el = h('input', { type: 'time', required: true, onchange: () => el.value && set(key, el.value) });
    onSync((s) => syncValue(el, s.settings[key]));
    return row(label, el);
  }

  function playButton(kind, getFile, text) {
    const el = h('button', { type: 'button', class: 'button' });
    let playing = false;
    el.addEventListener('click', () => send(playing ? { type: 'stop' } : { type: 'play', kind, file: getFile() }));
    let shown;
    onSync((s) => {
      playing = Boolean(s.playing && s.playing.kind === kind);
      if (shown === playing) return;
      shown = playing;
      replaceChildren(el, [icon(playing ? 'stop' : 'play'), document.createTextNode(playing ? 'Stop' : text)]);
    });
    return el;
  }

  const volume = {
    azan: () => slider('volumeAzan', 'Azan volume', 0),
    dua: () => slider('volumeDuas', 'Dua volume', 0),
    tasbeeh: () => slider('volumeTasbeeh', 'Tasbeeh volume', 0),
  };
  const group = (title, ...children) => h('section', { class: 'group' }, h('h3', {}, title), children);

  // --- Display ---

  function display() {
    const swatch = (value, name) => [value, name, { class: `swatch swatch-${value}` }];
    return [
      group('Look',
        choice('theme', 'Colour', [swatch('green', 'Green'), swatch('blue', 'Blue'), swatch('purple', 'Purple'), swatch('black', 'Black')]),
        toggle('lightMode', 'Light background'),
        choice('fontSize', 'Size', [['small', 'S'], ['medium', 'M'], ['large', 'L'], ['xlarge', 'XL']]),
        slider('brightness', 'Brightness', 10),
        toggle('autoDim', 'Dim at night', 'Half brightness from Maghrib until sunrise')),
      group('Clock',
        choice('timeFormat', 'Time format', [['12', '12 hour'], ['24', '24 hour']]),
        toggle('showSeconds', 'Seconds'),
        toggle('showCountdown', 'Countdown to the next prayer'),
        toggle('showDate', 'Date'),
        toggle('showHijri', 'Islamic date', 'Calculated, so it can differ from local moon sighting'),
        select('hijriAdjust', 'Adjust Islamic date', [[-2, '2 days earlier'], [-1, '1 day earlier'], [0, 'No change'], [1, '1 day later'], [2, '2 days later']], null, true),
        toggle('showBattery', 'Battery')),
      group('Prayer list',
        toggle('showArabic', 'Arabic names'),
        toggle('showImsaak', 'Imsaak'),
        toggle('showSunrise', 'Sunrise'),
        toggle('showSunset', 'Sunset'),
        toggle('showTomorrowFajr', 'Tomorrow’s Fajr', 'Always shown after Maghrib')),
    ];
  }

  // --- Azan ---

  function azan() {
    const city = h('select', { onchange: () => set('timingCSV', city.value) });
    let listed = '';
    onSync((s) => {
      const key = JSON.stringify(s.timetables);
      if (key !== listed) {
        listed = key;
        replaceChildren(city, options(s.timetables.map((t) => [t.file, t.name])));
      }
      syncValue(city, s.settings.timingCSV);
    });
    const file = h('input', {
      type: 'file', accept: '.csv,text/csv', class: 'visually-hidden', tabindex: '-1',
      onchange: () => {
        const chosen = file.files[0];
        if (!chosen) return;
        const reader = new FileReader();
        reader.onload = () => send({ type: 'addTimetable', name: chosen.name, text: reader.result });
        reader.readAsText(chosen);
        file.value = '';
      },
    });
    let voice = AZANS[0].file;
    onSync((s) => { voice = s.settings.azanAudio; });
    return [
      group('Prayer times',
        row('Timetable', city),
        toggle('adjustBST', 'Add an hour in British Summer Time', 'Turn off if your own timetable already includes it'),
        h('div', { class: 'actions' }, file,
          h('button', { type: 'button', class: 'button', onclick: () => file.click() }, icon('add'), 'Add a timetable (CSV)'))),
      group('Azan',
        trackSelect('azanAudio', 'azan', 'Recording'),
        volume.azan(),
        h('div', { class: 'actions' }, playButton('azan', () => voice, 'Play azan'))),
    ];
  }

  // --- Duas ---

  function duas() {
    let day = new Date().getDay();
    let state = null;
    const pick = h('select', { 'aria-label': 'Dua to play' });
    onSync((s) => fillTracks(pick, 'dua', s));
    const tabs = DAYS.map((name, i) => h('button', {
      type: 'button', onclick: () => { day = i; render(); },
    }, name.slice(0, 3)));
    const list = h('div', { class: 'duas' });
    let shape = '';
    let rows = [];

    function duaRow(index) {
      const update = (patch) => send({ type: 'updateDua', day, index, patch });
      const entry = () => state.settings.duaSchedule[day][index];
      const fixed = entry().prayer === FIXED_TIME;
      const audio = h('select', { 'aria-label': 'Dua', onchange: () => update({ audio: audio.value }) });
      const anchor = h('select', { 'aria-label': 'When', onchange: () => update({ prayer: anchor.value }) },
        options([[FIXED_TIME, 'At a set time']].concat(DUA_ANCHORS.map((a) => [a, a]))));
      const offset = fixed
        ? h('input', { type: 'time', 'aria-label': 'Time', onchange: () => offset.value && update({ offset: offset.value }) })
        : h('select', { 'aria-label': 'Minutes before or after', onchange: () => update({ offset: Number(offset.value) }) },
          options(OFFSETS.map((o) => [o, o === 0 ? 'on time' : `${Math.abs(o)} min ${o < 0 ? 'before' : 'after'}`])));
      return {
        node: h('div', { class: 'dua' }, audio, h('div', { class: 'dua-when' }, anchor, offset),
          h('div', { class: 'dua-actions' },
            h('button', { type: 'button', class: 'link', onclick: () => send({ type: 'copyDuaToAllDays', day, index }) }, 'Copy to every day'),
            h('button', { type: 'button', class: 'link danger', onclick: () => send({ type: 'removeDua', day, index }) }, 'Remove'))),
        sync() {
          fillTracks(audio, 'dua', state, entry().audio);
          syncValue(anchor, entry().prayer);
          syncValue(offset, entry().offset);
        },
      };
    }

    function render() {
      const schedule = state.settings.duaSchedule;
      tabs.forEach((tab, i) => {
        tab.classList.toggle('has', schedule[i].length > 0);
        tab.setAttribute('aria-pressed', String(i === day));
        tab.setAttribute('aria-label', `${DAYS[i]}, ${schedule[i].length} scheduled`);
      });
      // Rebuild only when rows appear, vanish or change type; otherwise just
      // refresh values, so a field keeps focus while it is being edited.
      const nextShape = `${day}:${schedule[day].map((d) => (d.prayer === FIXED_TIME ? 'f' : 'r')).join('')}`;
      if (nextShape !== shape) {
        shape = nextShape;
        rows = schedule[day].map((_, i) => duaRow(i));
        replaceChildren(list, rows.length ? rows.map((r) => r.node)
          : [h('p', { class: 'empty' }, `Nothing scheduled on ${DAYS[day]}.`)]);
      }
      rows.forEach((r) => r.sync());
    }
    onSync((s) => { state = s; render(); });

    return [
      group('Play now', h('div', { class: 'play-now' }, pick, playButton('dua', () => pick.value, 'Play'))),
      group('Volume', volume.dua()),
      group('Weekly schedule',
        h('div', { class: 'choice days', role: 'group', 'aria-label': 'Day' }, tabs),
        list,
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'button', onclick: () => send({ type: 'addDua', day }) }, icon('add'), 'Add a dua'))),
    ];
  }

  // --- Tasbeeh ---

  function tasbeeh() {
    let file = 'rotate';
    onSync((s) => { file = s.settings.tasbeehAudio; });
    return [
      group('Reminders',
        toggle('tasbeehEnabled', 'Tasbeeh reminders'),
        choice('tasbeehFrequency', 'Every', [[15, '15 min'], [30, '30 min'], [60, 'hour']]),
        timeInput('tasbeehStart', 'From'),
        timeInput('tasbeehEnd', 'Until'),
        select('azanQuietMinutes', 'Keep quiet around azan',
          [[0, 'Only during azan'], [5, '5 min either side'], [10, '10 min either side'], [15, '15 min either side'], [30, '30 min either side']],
          'Tasbeeh never plays over an azan or a dua', true)),
      group('Sound',
        trackSelect('tasbeehAudio', 'tasbeeh', 'Recording', [['rotate', 'Take turns']]),
        volume.tasbeeh(),
        h('div', { class: 'actions' }, playButton('tasbeeh', () => file, 'Play tasbeeh'))),
    ];
  }

  // --- Library ---

  const KIND_NAMES = { azan: 'Azan', dua: 'Dua', tasbeeh: 'Tasbeeh' };

  function addRecording() {
    let kind = 'dua';
    const kinds = Object.keys(KIND_NAMES).map((k) => h('button', {
      type: 'button', 'aria-pressed': String(k === kind), onclick: () => {
        kind = k;
        kinds.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(KIND_NAMES)[i] === k)));
      },
    }, KIND_NAMES[k]));
    const progress = h('p', { class: 'note', role: 'status' });
    const file = h('input', {
      type: 'file', accept: '.mp3,.m4a,audio/mpeg,audio/mp4', multiple: true, class: 'visually-hidden', tabindex: '-1',
      onchange: async () => {
        const chosen = Array.from(file.files);
        const target = kind;
        file.value = '';
        button.disabled = true;
        const failed = [];
        for (let i = 0; i < chosen.length; i += 1) {
          const { name } = chosen[i];
          try {
            await upload(target, chosen[i], (percent) => { progress.textContent = `Sending ${name}: ${percent}%`; });
          } catch (err) {
            failed.push(`${name} was not added. ${err.message}`);
          }
        }
        const sent = chosen.length - failed.length;
        progress.textContent = (sent ? [`${sent} added to the clock.`] : []).concat(failed).join(' ');
        button.disabled = false;
      },
    });
    const button = h('button', { type: 'button', class: 'button', onclick: () => file.click() }, icon('add'), 'Choose recordings');
    return [
      row('Add as', h('div', { class: 'choice', role: 'group', 'aria-label': 'Add as' }, kinds)),
      h('div', { class: 'actions' }, file, button, progress),
    ];
  }

  function library() {
    const list = h('div', {});
    let shown = '';
    const repo = h('input', {
      type: 'text', placeholder: 'yourname/azan-library', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false',
      onchange: () => { set('libraryRepo', repo.value); },
    });
    const note = h('p', { class: 'note', role: 'status' });
    const check = h('button', { type: 'button', class: 'button', onclick: () => send({ type: 'syncLibrary' }) }, 'Check now');
    onSync((s) => {
      if (document.activeElement !== repo && repo.value !== s.settings.libraryRepo) repo.value = s.settings.libraryRepo;
      note.textContent = s.library.note;
      check.disabled = s.library.busy || !s.settings.libraryRepo;
      const added = Object.keys(KIND_NAMES).reduce((all, kind) => all.concat(
        s.tracks[kind].filter((t) => t.url).map((t) => Object.assign({ kind }, t))), []);
      const key = JSON.stringify(added);
      if (key === shown) return;
      shown = key;
      replaceChildren(list, added.length ? added.map((t) => h('div', { class: 'row' },
        h('div', { class: 'row-label' }, h('span', {}, t.name),
          h('small', {}, KIND_NAMES[t.kind] + (t.fromLibrary ? ', from your library' : ''))),
        !t.fromLibrary && h('button', {
          type: 'button', class: 'link', 'aria-label': `Remove ${t.name}`,
          onclick: () => send({ type: 'removeRecording', kind: t.kind, file: t.file }),
        }, 'Remove'))) : [h('p', { class: 'empty' }, 'Nothing added yet.')]);
    });
    const parts = [
      group(upload ? 'Add from this phone' : 'Add from another phone', upload ? addRecording()
        : h('p', { class: 'empty' }, 'Open the remote on the phone that has the recordings, and send them from its Library tab.')),
      group('Automatic downloads',
        row('GitHub library', repo, 'Every 6 hours the clock fetches what is new'),
        h('div', { class: 'actions' }, check, note)),
      group('Added recordings', list),
    ];
    const unavailable = group('Library', h('p', { class: 'empty' }, 'Adding recordings works in the Android app. This page is running in a browser.'));
    onSync((s) => {
      parts.forEach((p) => { p.hidden = !s.library.available; });
      unavailable.hidden = s.library.available;
    });
    return parts.concat(unavailable);
  }

  const section = (id, title, children) => ({ id, title, node: h('div', { class: 'panel', id: `panel-${id}` }, children) });
  return {
    sections: [
      section('display', 'Display', display()),
      section('azan', 'Azan', azan()),
      section('duas', 'Duas', duas()),
      section('tasbeeh', 'Tasbeeh', tasbeeh()),
      section('library', 'Library', library()),
    ],
    volumes: () => Object.keys(LIBRARY).map((kind) => volume[kind]()),
    sync: (state) => syncers.forEach((fn) => fn(state)),
  };
}

/** Wires a row of tab buttons to the panels they show. */
export function mountTabs(tabBar, body, sections) {
  const buttons = sections.map((s) => h('button', {
    type: 'button', role: 'tab', id: `tab-${s.id}`, 'aria-controls': `panel-${s.id}`, onclick: () => show(s.id),
  }, s.title));
  function show(id) {
    sections.forEach((s, i) => {
      const on = s.id === id;
      s.node.hidden = !on;
      buttons[i].setAttribute('aria-selected', String(on));
    });
    body.scrollTop = 0;
  }
  sections.forEach((s) => {
    s.node.setAttribute('role', 'tabpanel');
    s.node.setAttribute('aria-labelledby', `tab-${s.id}`);
    body.appendChild(s.node);
  });
  buttons.forEach((b) => tabBar.appendChild(b));
  show(sections[0].id);
  return show;
}
