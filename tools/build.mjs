// `npm run build` (or `npm run build -- release`): makes the APK on Windows, Mac or Linux.
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const android = fileURLToPath(new URL('../android', import.meta.url));
const release = process.argv.includes('release');
const run = (command, cwd = root) => execSync(command, { cwd, stdio: 'inherit' });

try {
  run('npm test');
  run('npm run check');
  run('npx cap sync android');
  run(`${process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'} ${release ? 'assembleRelease' : 'assembleDebug'}`, android);
} catch (err) {
  console.error('\nThe build stopped. The reason is just above this line.');
  process.exit(1);
}
const apk = release ? 'release/app-release-unsigned.apk' : 'debug/app-debug.apk';
console.log(`\nDone: android/app/build/outputs/apk/${apk}`);
