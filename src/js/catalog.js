// What ships with the app: recordings and built-in timetables.
// More recordings can be added on the clock itself: see library.js.

const track = (file, name) => ({ file, name });

export const AZANS = ['Kadhmain', 'Karbala', 'Mashhad', 'Najaf', 'Qom'].map((n) => track(`${n}.mp3`, n));

export const DUAS = [
  track('dua-ahad.mp3', 'Dua Ahad'),
  track('Dua for Sunday.mp3', 'Dua for Sunday'),
  track('Dua for Monday.mp3', 'Dua for Monday'),
  track('Dua for Tuesday.mp3', 'Dua for Tuesday'),
  track('Dua for Wednesday.mp3', 'Dua for Wednesday'),
  track('Dua for Thursday.mp3', 'Dua for Thursday'),
  track('Dua for Friday.mp3', 'Dua for Friday'),
  track('Dua for Saturday.mp3', 'Dua for Saturday'),
  track('Dua_Faraj.mp3', 'Dua Faraj'),
  track('Dua_Iftitah.mp3', 'Dua Iftitah'),
  track('dua_kumayl.mp3', 'Dua Kumayl'),
  track('dua_mashlool.mp3', 'Dua Mashlool'),
  track('dua_mujeer.mp3', 'Dua Mujeer'),
  track('Dua_Nudba.mp3', 'Dua Nudba'),
  track('dua_sabah.mp3', 'Dua Sabah'),
  track('dua_samaat.mp3', 'Dua Samaat'),
  track('dua_tawassul.mp3', 'Dua Tawassul'),
  track('dua_yastasheer.mp3', 'Dua Yastasheer'),
  track('Juz 30.mp3', 'Juz 30'),
  track('Surah Mulk.mp3', 'Surah Mulk'),
  track('Surah Rahman.mp3', 'Surah Rahman'),
  track('Surah Waqiah.mp3', 'Surah Waqiah'),
  track('Surah Yaseen.mp3', 'Surah Yaseen'),
  track('Tasbihaat alAshar.mp3', 'Tasbihaat al-Ashar'),
  track('Ziyarat Jamia Kabeer.mp3', 'Ziyarat Jamia Kabeer'),
  track('Ziyarat_Ashura.mp3', 'Ziyarat Ashura'),
];

export const TASBEEHS = ['Alhamdulillah', 'Salawat', 'Subhanallah', 'Takbeer'].map((n) => track(`${n}.mp3`, n));

export const LIBRARY = {
  azan: { folder: 'Azan', tracks: AZANS },
  dua: { folder: 'Duas', tracks: DUAS },
  tasbeeh: { folder: 'Tasbeeh', tracks: TASBEEHS },
};

export const CITIES = [
  track('London_yearless.csv', 'London (Hujjat Stanmore)'),
  track('Birmingham_yearless.csv', 'Birmingham (Al Abbas Islamic Centre)'),
  track('Leicester_yearless.csv', 'Leicester (Masjid al Husayn)'),
  track('Peterborough_yearless.csv', 'Peterborough (Husaini Islamic Centre)'),
];

export const PRAYERS = [
  { key: 'imsaak', name: 'Imsaak', arabic: 'إمساك', setting: 'showImsaak' },
  { key: 'fajr', name: 'Fajr', arabic: 'الفجر', azan: true },
  { key: 'sunrise', name: 'Sunrise', arabic: 'الشروق', setting: 'showSunrise' },
  { key: 'zohr', name: 'Zohr', arabic: 'الظهر', azan: true },
  { key: 'sunset', name: 'Sunset', arabic: 'الغروب', setting: 'showSunset' },
  { key: 'maghrib', name: 'Maghrib', arabic: 'المغرب', azan: true },
];

/** Must agree with Recordings.java. */
export function isRecordingName(file) {
  return typeof file === 'string' && file.length <= 100
    && /^[^./\\\x00-\x1f\x7f%?#"<>|:*][^/\\\x00-\x1f\x7f%?#"<>|:*]*\.(mp3|m4a)$/i.test(file);
}

/** "dua_kumayl.mp3" -> "dua kumayl" */
export function niceName(file) {
  return file.replace(/\.\w{3}$/, '').replace(/_+/g, ' ').trim();
}

/**
 * Built-in recordings plus the ones added on this phone.
 * An added file with a built-in name takes its place in the list.
 * @param added { azan: [{ file, ... }], ... } from library.js
 */
export function allTracks(added) {
  const out = {};
  Object.keys(LIBRARY).forEach((kind) => {
    const extra = (added && added[kind]) || [];
    const find = (list, file) => list.find((t) => t.file === file);
    out[kind] = LIBRARY[kind].tracks.map((t) => Object.assign({}, t, find(extra, t.file)))
      .concat(extra.filter((t) => !find(LIBRARY[kind].tracks, t.file))
        .map((t) => Object.assign({ name: niceName(t.file) }, t)));
  });
  return out;
}

export function trackUrl(kind, file) {
  return `${LIBRARY[kind].folder}/${encodeURIComponent(file)}`;
}
