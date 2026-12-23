// Recordings added after installing: sent from a phone, or fetched from the
// owner's library, a public GitHub repository laid out like this:
//
//   Azan/*.mp3   Duas/*.mp3   Tasbeeh/*.mp3   Timing/*.csv
//
// The clock keeps itself the same as the library: new and changed files are
// downloaded, and files taken out of the library are removed. Recordings sent
// from a phone are left alone. See LIBRARY.md.

import { LIBRARY, isRecordingName } from './catalog.js';
import { androidApp, fileUrl } from './native.js';
import { readJSON, writeJSON } from './storage.js';
import { addTimetable } from './timetables.js';

const INDEX = 'libraryIndex'; // { repo, files: { "Duas/Name.mp3": version } }
const KINDS = Object.keys(LIBRARY);

export const canAddRecordings = () => Boolean(androidApp());

function readIndex(repo) {
  const index = readJSON(INDEX, null);
  return index && index.repo === repo && index.files ? index : { repo, files: {} };
}

/** What is stored on this phone: { azan: [{ file, url, fromLibrary }], ... } */
export function listRecordings() {
  const app = androidApp();
  if (!app) return Promise.resolve({});
  return app.listRecordings().then((found) => {
    const index = readJSON(INDEX, null);
    const known = (index && index.files) || {};
    const out = {};
    KINDS.forEach((kind) => {
      const { folder } = LIBRARY[kind];
      out[kind] = found[folder].map((file) => ({
        file,
        url: `${fileUrl(`${found.root}/${folder}/`)}${encodeURIComponent(file)}`,
        fromLibrary: `${folder}/${file}` in known,
      }));
    });
    return out;
  });
}

export function deleteRecording(kind, file) {
  return androidApp().deleteRecording({ folder: LIBRARY[kind].folder, name: file });
}

/** The files in one folder, or null if the library has no such folder. */
function listFolder(repo, folder) {
  return fetch(`https://api.github.com/repos/${repo}/contents/${folder}`, { cache: 'no-cache' }).then((res) => {
    if (res.status === 404) return null;
    if (res.status === 403 || res.status === 429) throw new Error('GitHub asked the clock to wait. It will try again later.');
    if (!res.ok) throw new Error(`GitHub answered ${res.status}. The clock will try again later.`);
    return res.json();
  }, () => { throw new Error('The clock could not reach the internet. It will try again later.'); });
}

/**
 * Brings this phone in line with the library.
 * @param {string} repo "owner/name"
 * @param {(message: string) => void} onProgress
 * @returns {Promise<{ added: number, removed: number, failed: string[] }>}
 */
export async function syncLibrary(repo, onProgress) {
  const app = androidApp();
  const folders = KINDS.map((kind) => LIBRARY[kind].folder);
  const listings = {};
  await Promise.all(folders.concat('Timing').map(async (folder) => { listings[folder] = await listFolder(repo, folder); }));
  if (Object.keys(listings).every((folder) => !listings[folder])) {
    // Also what a renamed or private repository looks like, so remove nothing.
    throw new Error(`No library was found at ${repo}. It must be public and have an Azan, Duas, Tasbeeh or Timing folder.`);
  }

  const index = readIndex(repo);
  const present = await app.listRecordings();
  const result = { added: 0, removed: 0, failed: [] };
  const todo = [];
  const wanted = {};
  folders.concat('Timing').forEach((folder) => {
    (listings[folder] || []).filter((f) => f.type === 'file').forEach((f) => {
      const recording = folder !== 'Timing';
      if (recording ? !/\.(mp3|m4a)$/i.test(f.name) : !/\.csv$/i.test(f.name)) return;
      const path = `${folder}/${f.name}`;
      if (recording && !isRecordingName(f.name)) {
        result.failed.push(f.name);
        return;
      }
      wanted[path] = true;
      const have = index.files[path] === f.sha && (!recording || present[folder].includes(f.name));
      if (!have) todo.push({ folder, path, recording, f });
    });
  });

  // One at a time: an old phone on slow Wi-Fi also has a clock to run.
  for (let i = 0; i < todo.length; i += 1) {
    const { folder, path, recording, f } = todo[i];
    onProgress(`Downloading ${i + 1} of ${todo.length}: ${f.name}`);
    try {
      if (recording) {
        await app.downloadRecording({ folder, name: f.name, url: f.download_url, size: f.size });
      } else {
        const res = await fetch(f.download_url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        addTimetable(f.name, await res.text());
      }
      index.files[path] = f.sha;
      writeJSON(INDEX, index);
      result.added += 1;
    } catch (err) {
      console.warn(`Could not download ${path}:`, err);
      result.failed.push(f.name);
    }
  }

  const gone = Object.keys(index.files).filter((path) => !wanted[path]);
  for (let i = 0; i < gone.length; i += 1) {
    const [folder, name] = gone[i].split('/');
    // A timetable may be in use, so those stay until replaced.
    if (folder !== 'Timing') {
      await app.deleteRecording({ folder, name });
      result.removed += 1;
    }
    delete index.files[gone[i]];
  }
  writeJSON(INDEX, index);
  return result;
}
