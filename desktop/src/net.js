// The network cards' addresses, so the phone can wake this laptop from sleep with a
// "magic packet" when both are on the same Wi-Fi or cable (Wake-on-LAN).
import os from 'node:os';

export function wakeInfo(interfaces = os.networkInterfaces()) {
  const macs = [];
  let broadcast = null;
  for (const list of Object.values(interfaces)) {
    for (const i of list ?? []) {
      if (i.internal || i.family !== 'IPv4' || !i.mac || i.mac === '00:00:00:00:00:00') continue;
      if (!macs.includes(i.mac)) macs.push(i.mac);
      broadcast ??= broadcastOf(i.address, i.netmask);
    }
  }
  return { macs: macs.slice(0, 4), broadcast };
}

export function broadcastOf(address, netmask) {
  const a = address.split('.').map(Number);
  const m = netmask.split('.').map(Number);
  if (a.length !== 4 || m.length !== 4 || [...a, ...m].some((n) => !Number.isInteger(n))) return null;
  return a.map((n, i) => (n & m[i]) | (~m[i] & 255)).join('.');
}

export function osName(platform = process.platform) {
  return { win32: 'windows', darwin: 'mac', linux: 'linux' }[platform] ?? platform;
}
