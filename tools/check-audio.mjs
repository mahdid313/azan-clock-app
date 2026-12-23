// `npm run check`: are all the recordings the app expects in place?
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LIBRARY } from '../src/js/catalog.js';

const problems = [];
let total = 0;
for (const { folder, tracks } of Object.values(LIBRARY)) {
  for (const { file } of tracks) {
    total += 1;
    const info = await stat(fileURLToPath(new URL(`../src/${folder}/${encodeURIComponent(file)}`, import.meta.url))).catch(() => null);
    if (!info) problems.push(`missing      src/${folder}/${file}`);
    else if (info.size < 2048) problems.push(`placeholder  src/${folder}/${file}`);
  }
}
if (problems.length) {
  console.warn(`${problems.length} of ${total} recordings need attention. Without them those sounds will not play (azan falls back to a chime):`);
  console.warn(problems.map((p) => `  ${p}`).join('\n'));
} else {
  console.log(`All ${total} recordings are in place.`);
}
