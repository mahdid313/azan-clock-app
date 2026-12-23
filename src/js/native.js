// The Android side of the app. In an ordinary browser these do nothing.

function plugin(name) {
  const cap = window.Capacitor;
  return (cap && cap.Plugins && cap.Plugins[name]) || null;
}

export const remoteControl = () => plugin('RemoteControl');

let browserLock = null;
export function keepScreenOn() {
  if (window.Capacitor) return; // MainActivity.java already does this
  const request = () => {
    if (!('wakeLock' in navigator) || document.hidden || (browserLock && !browserLock.released)) return;
    navigator.wakeLock.request('screen').then((lock) => { browserLock = lock; }).catch(() => {});
  };
  request();
  document.addEventListener('visibilitychange', request);
}

/** Calls back with { level, charging } now and on every change. */
export function watchBattery(onChange) {
  if (!navigator.getBattery) return;
  navigator.getBattery().then((battery) => {
    const report = () => onChange({ level: Math.round(battery.level * 100), charging: battery.charging });
    battery.addEventListener('levelchange', report);
    battery.addEventListener('chargingchange', report);
    report();
  }).catch(() => {});
}
