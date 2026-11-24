// Where Kin on the laptop keeps its settings: one small JSON file in the user's own app-data
// folder, readable only by them. The device token in it is what lets this laptop act for the
// phone, so it never leaves this file except to talk to Kin's server.
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_SERVER = 'https://api.kinmi.me';

const defaults = { server: DEFAULT_SERVER, token: null, deviceId: null, name: null, clipSync: false, ownKey: null, petX: null, petY: null, hidden: false };

export function loadConfig(dir) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'kin.json'), 'utf8'));
    return { ...defaults, ...raw, server: cleanServer(raw.server) };
  } catch {
    return { ...defaults };
  }
}

export function saveConfig(dir, config) {
  fs.mkdirSync(dir, { recursive: true });
  const next = { ...defaults, ...config, server: cleanServer(config.server) };
  fs.writeFileSync(path.join(dir, 'kin.json'), JSON.stringify(next, null, 2), { mode: 0o600 });
  return next;
}

export function cleanServer(s) {
  const v = String(s ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s/]+(\/[^\s]*)?$/.test(v) ? v : DEFAULT_SERVER;
}

export const isLinked = (c) => !!(c.token && c.deviceId);
