// Doing what the phone asked. The server already checked the job; it is checked again here,
// because this is the computer that would do it. Commands are built from fixed pieces and
// anything the person typed travels as data (stdin or one argument), never as code.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KINDS = new Set(['open_url', 'open_app', 'type_text', 'media', 'screenshot', 'status', 'say', 'ring', 'lock', 'sleep', 'shutdown', 'restart', 'find_files', 'send_file', 'screen_task']);
export const MAX_SEND = 15 * 1024 * 1024;

export const execRun = (cmd, args = [], input) =>
  new Promise((resolve, reject) => {
    const child = execFile(cmd, args, { timeout: 30_000, windowsHide: true }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
    if (input != null) child.stdin.end(input);
  });

const WIN_VK = `Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class KinKeys { [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e); }
"@
`;
const VK = { play_pause: 0xb3, next: 0xb0, previous: 0xb1, volume_up: 0xaf, volume_down: 0xae, mute: 0xad };

/** The commands for the simple jobs on each system, as [command, args]. */
export function systemCommand(job, platform) {
  const win = platform === 'win32';
  const mac = platform === 'darwin';
  switch (job.do) {
    case 'lock':
      return win ? ['rundll32.exe', ['user32.dll,LockWorkStation']] : mac ? ['pmset', ['displaysleepnow']] : ['loginctl', ['lock-session']];
    case 'sleep':
      return win ? ['rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']] : mac ? ['pmset', ['sleepnow']] : ['systemctl', ['suspend']];
    case 'shutdown':
      return win ? ['shutdown', ['/s', '/t', '30']] : mac ? ['osascript', ['-e', 'tell application "System Events" to shut down']] : ['systemctl', ['poweroff']];
    case 'restart':
      return win ? ['shutdown', ['/r', '/t', '30']] : mac ? ['osascript', ['-e', 'tell application "System Events" to restart']] : ['systemctl', ['reboot']];
    case 'media': {
      if (win) {
        const k = VK[job.key];
        return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `${WIN_VK}[KinKeys]::keybd_event(${k},0,0,[UIntPtr]::Zero); [KinKeys]::keybd_event(${k},0,2,[UIntPtr]::Zero)`]];
      }
      if (mac) {
        const script = {
          play_pause: 'tell application "System Events" to if exists process "Spotify" then tell application "Spotify" to playpause\nif application "Music" is running then tell application "Music" to playpause',
          next: 'if application "Spotify" is running then tell application "Spotify" to next track\nif application "Music" is running then tell application "Music" to next track',
          previous: 'if application "Spotify" is running then tell application "Spotify" to previous track\nif application "Music" is running then tell application "Music" to previous track',
          volume_up: 'set volume output volume ((output volume of (get volume settings)) + 10)',
          volume_down: 'set volume output volume ((output volume of (get volume settings)) - 10)',
          mute: 'set volume output muted (not (output muted of (get volume settings)))',
        }[job.key];
        return ['osascript', ['-e', script]];
      }
      return {
        play_pause: ['playerctl', ['play-pause']],
        next: ['playerctl', ['next']],
        previous: ['playerctl', ['previous']],
        volume_up: ['pactl', ['set-sink-volume', '@DEFAULT_SINK@', '+10%']],
        volume_down: ['pactl', ['set-sink-volume', '@DEFAULT_SINK@', '-10%']],
        mute: ['pactl', ['set-sink-mute', '@DEFAULT_SINK@', 'toggle']],
      }[job.key];
    }
    default:
      return null;
  }
}

/** Speaks out loud with the system's own voice. */
export function speakCommand(text, platform) {
  if (platform === 'win32') return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak([Console]::In.ReadToEnd())'], text];
  if (platform === 'darwin') return ['say', [text]];
  return ['spd-say', ['--', text]];
}

/** Files whose names match, in the person's usual folders, newest first. */
export function findFiles(query, home = os.homedir(), limit = 15) {
  const want = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  const roots = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos', 'OneDrive'].map((d) => path.join(home, d)).filter((d) => fs.existsSync(d));
  const found = [];
  let seen = 0;
  const walk = (dir, depth) => {
    if (depth > 6 || seen > 40_000) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      seen++;
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'AppData') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (want.every((w) => e.name.toLowerCase().includes(w))) {
        try {
          const st = fs.statSync(full);
          found.push({ path: full, name: e.name, size: st.size, modified: st.mtimeMs });
        } catch {}
      }
    }
  };
  for (const r of roots) walk(r, 0);
  return found.sort((a, b) => b.modified - a.modified).slice(0, limit);
}

/** A file the phone may have: inside the home folder, a real file, not too big, not a secret. */
export function sendable(file, home = os.homedir()) {
  const full = path.resolve(file);
  const rel = path.relative(home, full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return { ok: false, why: 'I only send files from your own folders.' };
  if (/(^|[\\/])\.(ssh|gnupg|aws|config|kube)([\\/]|$)/i.test(rel) || /\.(pem|key|kdbx|keychain)$/i.test(full)) return { ok: false, why: "That looks like a key or password file, so I won't send it." };
  let st;
  try {
    st = fs.statSync(full);
  } catch {
    return { ok: false, why: "I couldn't find that file." };
  }
  if (!st.isFile()) return { ok: false, why: "That's a folder, not a file." };
  if (st.size > MAX_SEND) return { ok: false, why: 'That file is bigger than 15 MB, too big to send through Kin.' };
  return { ok: true, path: full, size: st.size };
}

/** Finds an app's shortcut in the Windows Start menu. */
function winShortcut(name) {
  const want = name.toLowerCase();
  const dirs = [path.join(process.env.ProgramData ?? 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs'), path.join(process.env.APPDATA ?? '', 'Microsoft\\Windows\\Start Menu\\Programs')];
  const hits = [];
  const walk = (d, depth) => {
    if (depth > 4) return;
    let list = [];
    try {
      list = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of list) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (/\.(lnk|url)$/i.test(e.name) && e.name.toLowerCase().includes(want)) hits.push(full);
    }
  };
  dirs.forEach((d) => walk(d, 0));
  return hits.sort((a, b) => path.basename(a).length - path.basename(b).length)[0] ?? null;
}

/** Finds an app's launcher on Linux. */
function linuxDesktopId(name) {
  const want = name.toLowerCase();
  const dirs = ['/usr/share/applications', '/var/lib/flatpak/exports/share/applications', path.join(os.homedir(), '.local/share/applications')];
  for (const d of dirs) {
    let list = [];
    try {
      list = fs.readdirSync(d).filter((f) => f.endsWith('.desktop'));
    } catch {
      continue;
    }
    for (const f of list) {
      try {
        const text = fs.readFileSync(path.join(d, f), 'utf8');
        const n = /^Name=(.*)$/m.exec(text)?.[1]?.toLowerCase() ?? '';
        if (n.includes(want) || f.toLowerCase().includes(want)) return f.replace(/\.desktop$/, '');
      } catch {}
    }
  }
  return null;
}

/**
 * Runs one job and says how it went: { state: 'done' | 'failed' | 'refused', result, data? }.
 * `d` gives the parts that need Electron: shell, screenshots, uploads, the screen helper.
 */
export async function runJob(job, d) {
  const platform = d.platform ?? process.platform;
  const exec = d.exec ?? execRun;
  const done = (result, data) => ({ state: 'done', result, data });
  const fail = (result) => ({ state: 'failed', result });
  if (!job || !KINDS.has(job.do)) return { state: 'refused', result: "That isn't something I do on the laptop." };
  try {
    switch (job.do) {
      case 'open_url':
        if (!/^https?:\/\/\S+$/i.test(job.url ?? '')) return { state: 'refused', result: 'Not a web address.' };
        await d.shell.openExternal(job.url);
        return done(`Opened ${job.url}`);
      case 'open_app': {
        const name = String(job.name ?? '').trim();
        if (platform === 'win32') {
          const lnk = winShortcut(name);
          if (lnk) {
            const err = await d.shell.openPath(lnk);
            if (!err) return done(`Opened ${path.basename(lnk).replace(/\.(lnk|url)$/i, '')}`);
          }
          await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Start-Process -FilePath ([Console]::In.ReadToEnd().Trim())'], name);
          return done(`Opened ${name}`);
        }
        if (platform === 'darwin') {
          await exec('open', ['-a', name]);
          return done(`Opened ${name}`);
        }
        const id = linuxDesktopId(name);
        if (!id) return fail(`I couldn't find an app called ${name}.`);
        await exec('gtk-launch', [id]);
        return done(`Opened ${name}`);
      }
      case 'type_text':
        await d.input.type(String(job.text ?? ''));
        return done('Typed it where your cursor was.');
      case 'screenshot': {
        const png = await d.screenshot();
        await d.upload(png, `screen-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`, 'image/png');
        return done('Sent a picture of the screen to your phone.');
      }
      case 'status': {
        const battery = await d.battery().catch(() => null);
        const hours = Math.round(os.uptime() / 360) / 10;
        const parts = [battery?.percent != null ? `battery ${battery.percent}%${battery.charging ? ', charging' : ''}` : null, `on for ${hours} hours`];
        return done(`Your laptop is awake: ${parts.filter(Boolean).join(', ')}.`, { battery, uptimeHours: hours });
      }
      case 'say':
      case 'ring': {
        const text = job.do === 'ring' ? "I'm here! I'm here! Over here!" : String(job.text ?? '');
        d.notify?.(job.do === 'ring' ? 'Kin is ringing' : 'Kin', text);
        const [cmd, args, input] = speakCommand(text, platform);
        await exec(cmd, args, input).catch(() => {});
        if (job.do === 'ring') for (let i = 0; i < 2; i++) await exec(cmd, args, input).catch(() => {});
        return done(job.do === 'ring' ? 'Rang the laptop.' : 'Said it on the laptop.');
      }
      case 'lock':
      case 'sleep':
      case 'shutdown':
      case 'restart':
      case 'media': {
        if ((job.do === 'shutdown' || job.do === 'restart') && job.confirmed !== true) return { state: 'refused', result: 'That needs a yes first.' };
        const c = systemCommand(job, platform);
        if (!c) return { state: 'refused', result: 'Unknown key.' };
        // Report first: after sleeping or shutting down there is no one left to report.
        if (job.do !== 'media' && job.do !== 'lock') await d.report?.('done', { sleep: 'Going to sleep now.', shutdown: 'Shutting down in 30 seconds.', restart: 'Restarting in 30 seconds.' }[job.do]);
        await exec(c[0], c[1]);
        return done({ lock: 'Locked the screen.', sleep: 'Going to sleep now.', shutdown: 'Shutting down in 30 seconds.', restart: 'Restarting in 30 seconds.', media: 'Done.' }[job.do]);
      }
      case 'find_files': {
        const files = findFiles(job.query ?? '');
        if (!files.length) return done(`I found no files with "${job.query}" in the name.`, { files: [] });
        return done(`Found ${files.length}: ${files.slice(0, 5).map((f) => f.name).join(', ')}${files.length > 5 ? '…' : ''}`, { files: files.map(({ path: p, name, size }) => ({ path: p, name, size })) });
      }
      case 'send_file': {
        const s = sendable(job.path ?? '');
        if (!s.ok) return { state: 'refused', result: s.why };
        await d.upload(fs.readFileSync(s.path), path.basename(s.path), d.mime?.(s.path));
        return done(`Sent ${path.basename(s.path)} to your phone.`);
      }
      case 'screen_task':
        return await d.screenTask(String(job.goal ?? ''));
    }
  } catch (e) {
    return fail(friendly(e, platform));
  }
  return fail('Something went wrong.');
}

function friendly(e, platform) {
  const msg = String(e?.message ?? e);
  if (/ENOENT/.test(msg) && platform === 'linux') {
    const tool = /xdotool|playerctl|pactl|spd-say|gtk-launch/.exec(msg)?.[0];
    if (tool) return `This needs ${tool} on the laptop. Install it with: sudo apt install ${tool === 'spd-say' ? 'speech-dispatcher' : tool === 'pactl' ? 'pulseaudio-utils' : tool === 'gtk-launch' ? 'libgtk-3-bin' : tool}`;
  }
  return msg.split('\n')[0].slice(0, 300);
}
