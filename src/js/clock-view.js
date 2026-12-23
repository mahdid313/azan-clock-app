// Draws the wall clock. Given the same state it always draws the same screen.

import { PRAYERS } from './catalog.js';
import { addDays, atMinute, formatRemaining, formatTime, nextPrayer, timesFor } from './prayer-times.js';
import { $, h, replaceChildren, setText, svg } from './dom.js';

const SCALE = { small: 0.84, medium: 1, large: 1.1, xlarge: 1.2 };
const ARC = { width: 1000, height: 200, middle: 100, reach: 84 };

const minutesOf = (date) => date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;

/** One unit of the layout: the screen is always 100 wide and at least 50 tall. */
export function fitScreen() {
  const portrait = window.innerHeight > window.innerWidth;
  const unit = portrait
    ? Math.min(window.innerWidth / 62, window.innerHeight / 104)
    : Math.min(window.innerWidth / 100, window.innerHeight / 50);
  document.documentElement.style.setProperty('--u', `${unit}px`);
  document.body.classList.toggle('portrait', portrait);
}

export function applyLook(settings) {
  const { body } = document;
  body.dataset.theme = settings.theme;
  body.classList.toggle('light', settings.lightMode);
  document.documentElement.style.setProperty('--scale', SCALE[settings.fontSize]);
}

function drawTime(now, settings) {
  const text = formatTime(now.getHours() * 60 + now.getMinutes(), settings.timeFormat === '12');
  setText($('time'), text);
  setText($('seconds'), settings.showSeconds ? String(now.getSeconds()).padStart(2, '0') : '');
  setText($('ampm'), settings.timeFormat === '12' ? (now.getHours() < 12 ? 'am' : 'pm') : '');
  fitTime([text, settings.timeFormat, settings.showSeconds, settings.fontSize, window.innerWidth, window.innerHeight, document.fonts.status].join());
}

/** Shrinks the time if it is wider than its column; measured only on a change. */
let fitted = '';
function fitTime(key) {
  if (key === fitted) return;
  fitted = key;
  const row = $('time').parentNode;
  row.style.setProperty('--fit', '1');
  const room = row.parentNode.clientWidth / row.scrollWidth;
  row.style.setProperty('--fit', String(Math.min(1, room * 0.99)));
}

function hijriDate(now, adjust) {
  try {
    return new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(addDays(now, adjust));
  } catch (err) {
    return '';
  }
}

function drawDates(now, settings) {
  setText($('date'), settings.showDate
    ? now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
  setText($('hijri'), settings.showHijri ? hijriDate(now, settings.hijriAdjust) : '');
}

function drawNext(now, state, next) {
  const { settings, playing } = state;
  $('stop').hidden = !playing;
  if (playing) {
    setText($('now-text'), playing.title + (playing.queued ? `, then ${playing.queued} more` : ''));
  } else {
    const missing = state.table && !timesFor(state.table, now, settings.adjustBST);
    if (missing) setText($('now-text'), 'This timetable has no times for today');
    else setText($('now-text'), settings.showCountdown && next ? `${next.name} in ${formatRemaining(next.at - now)}` : '');
  }
}

/** The rows of the timetable. After Maghrib the board turns over to tomorrow. */
export function boardRows(now, table, settings) {
  const today = timesFor(table, now, settings.adjustBST);
  const tomorrow = timesFor(table, addDays(now, 1), settings.adjustBST);
  if (!today) return { rows: [], tomorrow: false };
  const next = nextPrayer(table, now, settings.adjustBST);
  const over = Boolean(tomorrow) && now >= atMinute(now, today.maghrib + 30);
  const times = over ? tomorrow : today;
  const twelve = settings.timeFormat === '12';
  const rows = PRAYERS.filter((p) => p.key in times && (!p.setting || settings[p.setting])).map((p) => ({
    key: p.key, name: p.name, arabic: p.arabic, time: formatTime(times[p.key], twelve),
    next: Boolean(next) && next.key === p.key && (over || next.at.getDate() === now.getDate()),
    past: !over && atMinute(now, times[p.key]) <= now,
  }));
  if (settings.showTomorrowFajr && !over && tomorrow) {
    rows.push({
      key: 'tomorrow', name: 'Fajr tomorrow', arabic: '', time: formatTime(tomorrow.fajr, twelve),
      next: Boolean(next) && next.at.getDate() !== now.getDate(), past: false,
    });
  }
  return { rows, tomorrow: over };
}

let drawnBoard = '';
function drawBoard(now, state) {
  const board = boardRows(now, state.table, state.settings);
  const playingPrayer = state.playing && state.playing.prayer;
  const key = JSON.stringify([board, state.settings.showArabic, playingPrayer]);
  if (key === drawnBoard) return;
  drawnBoard = key;
  const el = $('board');
  el.classList.toggle('dense', board.rows.length > 5);
  setText($('board-title'), board.tomorrow ? 'Tomorrow' : 'Today');
  replaceChildren($('rows'), board.rows.map((r) => h('li', {
    class: ['prayer', r.next && !playingPrayer && 'next', r.past && 'past', playingPrayer === r.key && 'sounding'].filter(Boolean).join(' '),
    'aria-current': r.next ? 'true' : null,
  },
  h('span', { class: 'prayer-name' }, r.name),
  state.settings.showArabic && r.arabic && h('span', { class: 'prayer-arabic', lang: 'ar', dir: 'rtl' }, r.arabic),
  h('span', { class: 'prayer-time' }, r.time))));
}

// The sun's height through the day. The horizon line is placed so the curve
// crosses it exactly at today's sunrise; the marker is where the sun is now.
let drawnArc = '';
function drawArc(now, state) {
  const times = timesFor(state.table, now, state.settings.adjustBST);
  const el = $('arc');
  el.style.visibility = times ? 'visible' : 'hidden';
  if (!times) return;
  const heightAt = (m) => Math.cos(((m - times.zohr) / 720) * Math.PI);
  const x = (m) => (m / 1440) * ARC.width;
  const y = (m) => ARC.middle - heightAt(m) * ARC.reach;
  const horizon = y(times.sunrise);
  const dayEnd = 2 * times.zohr - times.sunrise;

  const key = `${times.fajr},${times.sunrise},${times.zohr},${times.maghrib}`;
  if (key !== drawnArc) {
    drawnArc = key;
    const curve = (from, to) => {
      const points = [];
      for (let m = from; m < to; m += 10) points.push(`${x(m).toFixed(1)},${y(m).toFixed(1)}`);
      points.push(`${x(to).toFixed(1)},${y(to).toFixed(1)}`);
      return `M${points.join('L')}`;
    };
    replaceChildren(el, [
      svg('path', { class: 'arc-fill', d: `${curve(times.sunrise, dayEnd)}Z` }),
      svg('path', { class: 'arc-night', d: curve(0, 1440) }),
      svg('path', { class: 'arc-day', d: curve(times.sunrise, dayEnd) }),
      svg('path', { class: 'arc-horizon', d: `M0,${horizon}H${ARC.width}` }),
    ].concat(PRAYERS.filter((p) => p.azan).map((p) => (
      svg('circle', { class: 'arc-prayer', r: 6, cx: x(times[p.key]), cy: y(times[p.key]) })
    )), svg('circle', { id: 'sun', r: 15 })));
  }
  const m = minutesOf(now);
  const up = m >= times.sunrise && m <= dayEnd;
  const sun = $('sun');
  sun.setAttribute('cx', x(m).toFixed(1));
  sun.setAttribute('cy', y(m).toFixed(1));
  sun.setAttribute('class', up ? 'up' : 'down');
}

function drawDimmer(now, state) {
  const { settings, table } = state;
  let light = settings.brightness;
  const times = timesFor(table, now, settings.adjustBST);
  if (settings.autoDim && times) {
    const m = minutesOf(now);
    if (m >= times.maghrib || m < times.sunrise) light = Math.min(light, 50);
  }
  $('dimmer').style.opacity = String(1 - light / 100);
}

function drawBattery(el, level) {
  if (el.dataset.level === String(level)) return;
  el.dataset.level = level;
  replaceChildren(el, [
    svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-label': 'Battery' }, [
      svg('path', { d: 'M4 8h14v8H4zM21 11v2' }),
      svg('rect', { class: 'level', x: 5.5, y: 9.5, height: 5, width: (11 * level) / 100 }),
    ]),
    document.createTextNode(`${level}%`),
  ]);
}

export function drawClock(now, state) {
  const next = nextPrayer(state.table, now, state.settings.adjustBST);
  drawTime(now, state.settings);
  drawDates(now, state.settings);
  drawNext(now, state, next);
  drawBoard(now, state);
  drawArc(now, state);
  drawDimmer(now, state);
  const battery = $('battery');
  battery.hidden = !(state.settings.showBattery && state.battery) || Boolean(state.playing);
  if (!battery.hidden) drawBattery(battery, state.battery.level);
  // This screen never turns off, so drift a little to protect it from burn-in.
  const step = Math.floor(now / 60000) % 8;
  const drift = [[0, 0], [1, 0], [2, 1], [2, 2], [1, 3], [0, 3], [-1, 2], [-1, 1]][step];
  $('stage').style.transform = `translate(${drift[0]}px, ${drift[1]}px)`;
}
