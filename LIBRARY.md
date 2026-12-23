# A library the clock downloads by itself

Keep your recordings in a GitHub repository, and every clock pointed at it stays up to date. You can add recordings from anywhere, without rebuilding the app or touching the clock.

## Setting it up

1. On GitHub, create a **public** repository, for example `azan-library`.
2. Add your files in these folders. Use only the ones you need:

   ```
   Azan/      MP3 or M4A
   Duas/      MP3 or M4A
   Tasbeeh/   MP3 or M4A
   Timing/    timetables (CSV)
   ```

   To make a folder on the GitHub website, choose **Add file**, **Upload files**, and drag the whole folder in.
3. On the clock or the remote, open **Library** and enter `yourname/azan-library`.

The clock checks when it starts and every 6 hours. **Check now** does it straight away.

## What it does

- Downloads new and changed files. The file name becomes the title: `Dua_Hujjah.mp3` shows as "Dua Hujjah".
- Removes recordings you take out of the library. Recordings sent from a phone are never touched.
- A file with the same name as a built-in recording replaces it.
- Everything is stored on the clock, so it keeps working without internet.

## Good to know

- The repository has to be public, so anyone can find and download what is in it. Only put in recordings you are happy to share.
- The GitHub website accepts files up to 25 MB. That is about 27 minutes at 128 kbps. For longer recordings, use a lower quality (64 kbps is fine for speech), use GitHub Desktop (up to 100 MB), or send them from a phone.
