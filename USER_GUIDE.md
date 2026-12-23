# Using the Azan Clock

## Setting up

1. Copy the APK to the phone, open it and allow the install.
2. Keep the phone plugged in, and turn its media volume up.
3. Turn off battery optimisation for Azan Clock in the phone's settings, so Android does not close it.
4. Open Settings (the sliders, top right), go to **Azan** and choose your timetable.

Changes save as you make them.

## The screen

The line under the time counts down to the next prayer. The curve shows the sun through the day, with dots at Fajr, Zohr and Maghrib. Half an hour after Maghrib the list changes to tomorrow's times.

The speaker button mutes everything and stops what is playing. **Azan stays silent too until you unmute.**

## Using another phone as a remote

1. On the clock, tap the phone button and turn on **Control this clock from another device**.
2. Scan the code with the other phone's camera, or type in the address and the PIN.

Both devices must be on the same Wi-Fi. From the remote you can play or stop anything, change the volumes, mute, edit the dua schedule and change every other setting. Add the page to your home screen to open it like an app.

Anyone on your Wi-Fi with the PIN can control the clock. **Change PIN** signs every other device out.

## Using a phone as an extra speaker

Open the remote on the phone, and under **Now** turn on **Play the clock's sound on this phone too**. It then plays every azan, dua and tasbeeh together with the clock, at its own volume. You can do this on several phones at once.

- Keep the page open and the phone plugged in. Some phones, iPhones especially, may stop a page once the screen locks, so set the screen to stay on.
- To hear sound only from the phone, turn the clock's volumes down to 0. Do not mute the clock, as that silences the speakers too.
- After reloading the page, turn the speaker on again. Browsers only allow sound after a tap.

## Adding recordings

- **From a phone:** open the remote on it, go to **Library**, choose Azan, Dua or Tasbeeh, and pick the MP3 files. They are sent straight to the clock.
- **By itself:** the clock can download from a library you keep online. See [LIBRARY.md](LIBRARY.md).

Added recordings then appear in every list, next to the built-in ones.

## Duas

Under **Duas**, choose a day and add a dua. It can play at a set time, or before or after a prayer. **Copy to every day** repeats it through the week.

## Tasbeeh

Under **Tasbeeh**, choose how often and between which times. Tasbeeh never plays over an azan or a dua. It also stays quiet for 5 minutes either side of an azan, which you can change.

## Your own timetable

Under **Azan**, choose **Add a timetable (CSV)**. This is easier from the remote if the file is on your main phone. The file can look like this:

```
Date,Fajr,Sunrise,Zohr,Maghrib
01/01/2025,06:15,08:06,12:08,16:03
```

The year is ignored, so one file lasts for good. If your file already includes summer time, turn off **Add an hour in British Summer Time**.

## If something is wrong

| Problem | Try |
|---|---|
| No sound | Check it is not muted, the volume in Settings, and the phone's own media volume |
| A chime instead of the azan | The recording is missing from the app. Choose another under **Azan** |
| Wrong times | Check the timetable, the summer time switch, and the phone's own clock |
| The remote cannot connect | Check both devices are on the same Wi-Fi. Guest networks often block this |
| The app closes by itself | Turn off battery optimisation for it |
