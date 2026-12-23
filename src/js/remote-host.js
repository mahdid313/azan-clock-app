// The clock's half of the phone remote. The Android plugin runs a small web
// server on the home Wi-Fi; this publishes the clock's state to it and hands
// the commands that come back to the app.

import qrcode from '../vendor/qrcode.js';
import { h, replaceChildren } from './dom.js';
import { remoteControl } from './native.js';
import { readJSON, writeJSON } from './storage.js';

const SAVED = 'remoteControl'; // { enabled, pin }

function newPin() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(n[0] % 1000000).padStart(6, '0');
}

export function createRemoteHost({ onCommand, onError }) {
  const plugin = remoteControl();
  const saved = readJSON(SAVED, {});
  const config = {
    enabled: saved.enabled === true,
    pin: /^\d{6}$/.test(saved.pin) ? saved.pin : newPin(),
  };
  const node = h('div', { class: 'panel', id: 'panel-remote' });
  let address = '';
  let published = '';

  if (plugin) {
    plugin.addListener('command', (event) => {
      try {
        onCommand(JSON.parse(event.json));
      } catch (err) {
        console.warn('Ignored a bad remote command:', err);
      }
    });
  }

  function start() {
    return plugin.start({ pin: config.pin }).then((info) => {
      address = info.url || '';
      published = '';
      render();
    }).catch((err) => {
      config.enabled = false;
      render();
      onError(`The remote could not start: ${err.message || err}`);
    });
  }

  function setEnabled(enabled) {
    config.enabled = enabled;
    writeJSON(SAVED, config);
    if (enabled) start();
    else plugin.stop().then(render);
  }

  function qr(text) {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const box = h('div', { class: 'qr', role: 'img', 'aria-label': 'QR code that opens the remote' });
    box.innerHTML = code.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
    return box;
  }

  function render() {
    const parts = [];
    if (!plugin) {
      parts.push(h('p', { class: 'empty' }, 'The remote works in the Android app. This page is running in a browser.'));
    } else {
      const input = h('input', { type: 'checkbox', role: 'switch', id: 'remote-on', onchange: () => setEnabled(input.checked) });
      input.checked = config.enabled;
      parts.push(h('div', { class: 'row' },
        h('div', { class: 'row-label' },
          h('label', { for: 'remote-on' }, 'Control this clock from another device'),
          h('small', {}, 'Works on your own Wi-Fi. Nothing goes over the internet.')),
        h('span', { class: 'switch' }, input, h('i', {}))));
      if (config.enabled && address) {
        parts.push(h('div', { class: 'pairing' },
          // The PIN follows a #, so the scanning phone never sends it in a web address.
          qr(`${address}/#${config.pin}`),
          h('div', {},
            h('p', {}, 'Scan this with the other device’s camera, or open'),
            h('p', { class: 'address' }, address.replace('http://', '')),
            h('p', {}, 'and enter the PIN'),
            h('p', { class: 'pin' }, `${config.pin.slice(0, 3)} ${config.pin.slice(3)}`),
            h('button', {
              type: 'button', class: 'link', onclick: () => { config.pin = newPin(); setEnabled(true); },
            }, 'Change PIN and sign out other devices'))));
      } else if (config.enabled) {
        parts.push(h('p', { class: 'empty' }, 'Connect this phone to Wi-Fi to use the remote.'));
      }
    }
    replaceChildren(node, [h('section', { class: 'group' }, h('h3', {}, 'Remote'), parts)]);
  }

  render();
  if (plugin && config.enabled) start();

  return {
    section: { id: 'remote', title: 'Remote', node },
    /** Sends the state to the server, but only when it has changed. */
    publish(state) {
      if (!plugin || !config.enabled) return;
      const json = JSON.stringify(state);
      if (json === published) return;
      published = json;
      plugin.publish({ state: json }).catch(() => { published = ''; });
    },
    /** The phone may join Wi-Fi late or be given a new address. */
    refreshAddress() {
      if (!plugin || !config.enabled) return;
      plugin.getInfo().then((info) => {
        if ((info.url || '') === address) return;
        address = info.url || '';
        render();
      }).catch(() => {});
    },
  };
}
