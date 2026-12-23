# Sending new timetables to clocks

This is optional and off by default. When it is on, each clock looks at a GitHub repository when it starts and once a day, and downloads any new timetables.

1. Create a public repository, for example `azan-clock-updates`, and upload the contents of `github-update-template/`.
2. In `src/js/updates.js`, set `UPDATE_URL` to the address of its `version.json`:
   `https://raw.githubusercontent.com/YOUR_USERNAME/azan-clock-updates/main/version.json`
3. Rebuild the app.

To send a timetable, upload the CSV to the repository, add it to `timings` in `version.json` and change `version`. A clock downloads the files whenever `version` differs from the last one it installed. Files that are not valid timetables are refused.
