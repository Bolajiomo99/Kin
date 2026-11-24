// Kin on your laptop: the fox sits in the corner of the screen. Click it for the helper menu.
// Once it's linked to your phone it waits for jobs, keeps your clipboard in step and passes
// files and links both ways.
import { app, BrowserWindow, clipboard, desktopCapturer, dialog, ipcMain, Menu, nativeImage, Notification, screen, shell, Tray } from 'electron';
import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLinked, loadConfig, saveConfig } from './config.js';
import { KinLink, pollForever } from './link.js';
import { execRun, runJob } from './jobs.js';
import { makeInput } from './input.js';
import { MODEL, screenTask } from './screen.js';
import { osName, wakeInfo } from './net.js';
import { ASK_SYSTEM, helperPrompt } from './helper.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const asset = (f) => path.join(here, '..', 'assets', f);
const PET = { w: 110, h: 130 };
const PANEL = { w: 340, h: 560 };
const SYNC_EVERY_MS = 1500;

if (!app.requestSingleInstanceLock()) app.quit();

let config;
let link;
let pet;
let tray;
let open = false;
let lastClip = '';
let syncTimer = null;
let linkState = 'offline';
const running = new Map(); // job id -> { stop }
const input = makeInput();
const dir = () => app.getPath('userData');
const save = (patch) => (config = saveConfig(dir(), { ...config, ...patch }));

// ---- The fox window

function createPet() {
  const area = screen.getPrimaryDisplay().workArea;
  pet = new BrowserWindow({
    width: PET.w,
    height: PET.h,
    x: config.petX ?? area.x + area.width - PET.w - 16,
    y: config.petY ?? area.y + area.height - PET.h - 16,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: !config.hidden,
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  pet.setAlwaysOnTop(true, 'screen-saver');
  pet.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Keeps the fox out of screenshots, so Kin never tries to click itself.
  pet.setContentProtection(true);
  pet.loadFile(path.join(here, 'pet.html'));
  pet.on('moved', () => {
    if (open) return;
    const [x, y] = pet.getPosition();
    save({ petX: x, petY: y });
  });
}

function setPanel(next) {
  open = next;
  const [x, y] = pet.getPosition();
  const area = screen.getDisplayMatching(pet.getBounds()).workArea;
  if (open) {
    const nx = Math.min(Math.max(area.x, x + PET.w - PANEL.w), area.x + area.width - PANEL.w);
    const ny = Math.min(Math.max(area.y, y + PET.h - PANEL.h), area.y + area.height - PANEL.h);
    pet.setBounds({ x: nx, y: ny, width: PANEL.w, height: PANEL.h });
    pet.focus();
  } else {
    pet.setBounds({ x: config.petX ?? x, y: config.petY ?? y, width: PET.w, height: PET.h });
  }
  send('panel', { open, linked: isLinked(config), name: config.name, clipSync: config.clipSync, state: linkState });
}

const send = (channel, data) => pet?.webContents.send(channel, data);
const bubble = (text, opts = {}) => send('bubble', { text, ...opts });

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body: String(body).slice(0, 300), icon: asset('kin.webp') });
  if (onClick) n.on('click', onClick);
  n.show();
}

// ---- Seeing the screen

/**
 * A JPEG of the screen under the fox (or a part of it), no wider than 1440 px, plus how its
 * pixels map onto the screen for clicking.
 */
async function capture(region) {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const sf = display.scaleFactor;
  const physical = { width: Math.round(display.size.width * sf), height: Math.round(display.size.height * sf) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: physical });
  const src = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
  if (!src) throw new Error("couldn't take a screenshot (on a Mac, allow Kin in Screen Recording settings)");
  let img = src.thumbnail;
  const mac = process.platform === 'darwin';
  // Mac clicks are in points; Windows and Linux in real pixels.
  const unit = mac ? 1 : sf;
  const origin = { x: display.bounds.x * unit, y: display.bounds.y * unit };
  if (region) {
    const k = img.getSize().width / (display.size.width * unit);
    img = img.crop({ x: Math.round((region.x - origin.x) * k), y: Math.round((region.y - origin.y) * k), width: Math.round(region.width * k), height: Math.round(region.height * k) });
  }
  const { width } = img.getSize();
  if (width > 1440) img = img.resize({ width: 1440, quality: 'good' });
  const size = img.getSize();
  return {
    jpegBase64: img.toJPEG(80).toString('base64'),
    width: size.width,
    height: size.height,
    origin,
    toScreen: (display.size.width * unit) / size.width,
  };
}

async function screenshotPng() {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const sf = display.scaleFactor;
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: display.size.width * sf, height: display.size.height * sf } });
  const src = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
  if (!src) throw new Error("couldn't take a screenshot");
  return src.thumbnail.toPNG();
}

async function battery() {
  if (process.platform === 'win32') {
    const out = await execRun('powershell.exe', ['-NoProfile', '-Command', '$b = Get-CimInstance Win32_Battery; if ($b) { "$($b.EstimatedChargeRemaining) $($b.BatteryStatus)" }']);
    const [p, s] = out.trim().split(' ').map(Number);
    return Number.isFinite(p) ? { percent: p, charging: s === 2 || s === 6 } : null;
  }
  if (process.platform === 'darwin') {
    const out = await execRun('pmset', ['-g', 'batt']);
    const m = /(\d+)%;\s*(\w+)/.exec(out);
    return m ? { percent: Number(m[1]), charging: m[2] === 'charging' || m[2] === 'charged' } : null;
  }
  const base = '/sys/class/power_supply';
  const bat = fs.readdirSync(base).find((d) => d.startsWith('BAT'));
  if (!bat) return null;
  return { percent: Number(fs.readFileSync(path.join(base, bat, 'capacity'), 'utf8')), charging: fs.readFileSync(path.join(base, bat, 'status'), 'utf8').trim() === 'Charging' };
}

// ---- Claude

/** Your own key if you added one on this laptop, otherwise Kin credits through your account. */
function claude() {
  if (config.ownKey) return new Anthropic({ apiKey: config.ownKey, maxRetries: 2, timeout: 180_000 });
  if (!config.token) throw new Error('Link Kin to your phone first.');
  return new Anthropic({ apiKey: null, authToken: config.token, baseURL: `${config.server}/claude`, maxRetries: 1, timeout: 180_000 });
}

async function ask(content, system = ASK_SYSTEM) {
  const res = await claude().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    system,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content }],
  });
  if (res.stop_reason === 'refusal') return "I can't help with that one.";
  return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
}

// ---- What's selected

const mod = process.platform === 'darwin' ? 'cmd' : 'ctrl';

/** The text you have selected, by pressing copy for a moment. Your clipboard is put back. */
async function selection() {
  const before = clipboard.readText();
  clipboard.writeText('');
  await input.key(`${mod}+c`).catch(() => {});
  await new Promise((r) => setTimeout(r, 250));
  const got = clipboard.readText().trim();
  clipboard.writeText(before);
  lastClip = before;
  return got;
}

// ---- Helper menu actions

async function helper(kind, typed = '') {
  setPanel(false);
  try {
    if (kind === 'send_clip') {
      const text = clipboard.readText().trim();
      if (!text) return bubble('Your clipboard is empty.');
      await link.send(/^https?:\/\/\S+$/.test(text) ? 'link' : 'text', text);
      return bubble('Sent to your phone.');
    }
    if (kind === 'send_screen') {
      await link.upload(await screenshotPng(), 'screen.png', 'image/png');
      return bubble('Sent a picture of the screen to your phone.');
    }
    if (kind === 'send_files') {
      const pick = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] });
      if (pick.canceled) return;
      for (const f of pick.filePaths) {
        const st = fs.statSync(f);
        if (st.size > 15 * 1024 * 1024) {
          bubble(`${path.basename(f)} is over 15 MB, too big to send.`);
          continue;
        }
        bubble(`Sending ${path.basename(f)}…`, { busy: true });
        await link.upload(fs.readFileSync(f), path.basename(f));
      }
      return bubble('Sent to your phone.');
    }
    if (kind === 'do') {
      bubble('Working on it…', { busy: true });
      const r = await screenTask(typed, { client: claude(), capture, input, progress: (t) => bubble(t, { busy: true }), stopped: () => false });
      return bubble(r.result);
    }
    // Copy, act, analyze, solve, translate, draft, ask: about what's selected, or the screen.
    const picked = kind === 'ask' ? '' : await selection();
    bubble({ ask: 'Thinking…', draft: 'Writing a reply…', translate: 'Translating…', solve: 'Working it out…' }[kind] ?? 'Looking…', { busy: true });
    const content = [];
    if (!picked && kind !== 'ask') content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: (await capture()).jpegBase64 } });
    content.push({ type: 'text', text: helperPrompt(kind, { picked, typed }) });
    const answer = await ask(content);
    clipboard.writeText(answer);
    lastClip = answer;
    if (kind === 'draft') {
      await input.key(`${mod}+v`).catch(() => {});
      return bubble(`${answer}\n\nPasted where your cursor was and copied. Read it, then send it yourself.`);
    }
    bubble(answer, { copied: kind !== 'ask' });
  } catch (e) {
    bubble(`Sorry, ${e.message}`);
  }
}

// ---- Jobs and things from the phone

async function onItem(item) {
  if (item.kind === 'job') return doJob(item);
  if (item.kind === 'clip') {
    lastClip = item.body.text;
    clipboard.writeText(item.body.text);
    return bubble('Your phone’s clipboard is here now. Paste away.');
  }
  if (item.kind === 'link') {
    bubble(`From your phone: ${item.body.text}`);
    return notify('Link from your phone', item.body.text, () => shell.openExternal(item.body.text));
  }
  if (item.kind === 'text') {
    clipboard.writeText(item.body.text);
    lastClip = item.body.text;
    bubble(`From your phone (copied): ${item.body.text}`);
    return notify('From your phone', item.body.text);
  }
  if (item.kind === 'file') {
    try {
      const folder = path.join(app.getPath('downloads'), 'Kin');
      fs.mkdirSync(folder, { recursive: true });
      const name = String(item.body.name ?? 'file').replace(/[\\/:*?"<>|]/g, '_');
      let file = path.join(folder, name);
      for (let n = 2; fs.existsSync(file); n++) file = path.join(folder, `${path.parse(name).name} (${n})${path.extname(name)}`);
      fs.writeFileSync(file, await link.download(item.id));
      bubble(`Got ${name} from your phone. It's in Downloads › Kin.`);
      notify('File from your phone', name, () => shell.showItemInFolder(file));
    } catch (e) {
      bubble(`I couldn't save the file: ${e.message}`);
    }
  }
}

async function doJob(item) {
  const job = item.body;
  const state = { stopped: false };
  running.set(item.id, state);
  const report = async (s, result, data) => {
    const r = await link.report(item.id, s, result, data).catch(() => ({}));
    if (r.stop) state.stopped = true;
  };
  await report('working', job.do === 'screen_task' ? 'Looking at the screen…' : null);
  bubble(job.do === 'screen_task' ? `On it: ${job.goal}` : 'Doing what your phone asked…', { busy: true });
  const r = await runJob(job, {
    shell,
    input,
    screenshot: screenshotPng,
    battery,
    notify,
    report: (s, result) => report(s, result),
    upload: (bytes, name, type) => link.upload(bytes, name, type, item.id),
    mime: (f) => ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.pdf': 'application/pdf', '.txt': 'text/plain', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })[path.extname(f).toLowerCase()],
    screenTask: (goal) =>
      screenTask(goal, {
        client: claude(),
        capture,
        input,
        progress: (t) => {
          bubble(t, { busy: true });
          report('working', t);
        },
        stopped: () => state.stopped,
      }),
  });
  running.delete(item.id);
  await report(r.state, r.result, r.data);
  bubble(r.result);
}

// ---- Clipboard sync

function setClipSync(on) {
  save({ clipSync: on });
  clearInterval(syncTimer);
  syncTimer = null;
  if (!on || !isLinked(config)) return;
  lastClip = clipboard.readText(); // what's already there stays here
  syncTimer = setInterval(() => {
    const text = clipboard.readText();
    if (!text || text === lastClip || text.length > 20_000) return;
    lastClip = text;
    link.send('clip', text).catch(() => {});
  }, SYNC_EVERY_MS);
  buildTray();
}

// ---- Linking

async function linkWith(code) {
  const info = { name: os.hostname().replace(/\.local$/, '').slice(0, 60), os: osName(), ...wakeInfo() };
  const r = await new KinLink({ ...config, token: null }).hello(code, info);
  save({ token: r.token, deviceId: r.device.id, name: r.device.name });
  start();
  return r.device;
}

let polling = false;
function start() {
  link = new KinLink(config);
  if (!isLinked(config) || polling) return;
  polling = true;
  link.update({ os: osName(), ...wakeInfo() }).catch(() => {});
  setClipSync(config.clipSync);
  pollForever(link, onItem, {
    stopped: () => !isLinked(config),
    onState: (s) => {
      linkState = s;
      send('state', s);
      if (s === 'unlinked') {
        save({ token: null, deviceId: null });
        bubble('This laptop was unlinked from your phone. Click me to link again.');
      }
    },
  }).finally(() => (polling = false));
}

function buildTray() {
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(asset('kin.webp')).resize({ width: 18, height: 18 }));
    tray.setToolTip('Kin');
    tray.on('click', () => (pet.isVisible() ? setPanel(!open) : pet.show()));
  }
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: pet?.isVisible() ? 'Hide Kin' : 'Show Kin', click: () => toggleHidden() },
      { label: 'Clipboard sync', type: 'checkbox', checked: !!config.clipSync, enabled: isLinked(config), click: (i) => setClipSync(i.checked) },
      { type: 'separator' },
      { label: isLinked(config) ? `Linked as ${config.name ?? 'this laptop'}` : 'Not linked yet', enabled: false },
      { label: 'Unlink from my phone', enabled: isLinked(config), click: () => unlink() },
      { label: 'Quit Kin', click: () => app.quit() },
    ]),
  );
}

function toggleHidden() {
  if (pet.isVisible()) pet.hide();
  else pet.show();
  save({ hidden: !pet.isVisible() });
  buildTray();
}

async function unlink() {
  await link?.unlink().catch(() => {});
  save({ token: null, deviceId: null, clipSync: false });
  clearInterval(syncTimer);
  buildTray();
  bubble('Unlinked. Click me to link again.');
}

// ---- Wiring

ipcMain.on('pet-click', () => setPanel(!open));
ipcMain.on('close-panel', () => setPanel(false));
ipcMain.on('helper', (_e, kind, typed) => helper(String(kind), String(typed ?? '').slice(0, 2000)));
ipcMain.on('clip-sync', (_e, on) => setClipSync(!!on));
ipcMain.on('hide', () => toggleHidden());
ipcMain.on('copy', (_e, text) => {
  clipboard.writeText(String(text ?? ''));
  lastClip = String(text ?? '');
});
ipcMain.handle('link', async (_e, code) => {
  try {
    const d = await linkWith(code);
    buildTray();
    return { ok: true, name: d.name };
  } catch (e) {
    return { ok: false, error: e.message === 'bad_code' ? 'That code didn’t work. Get a new one on your phone.' : e.message };
  }
});
ipcMain.handle('own-key', (_e, key) => {
  const k = String(key ?? '').trim();
  save({ ownKey: /^sk-ant-/.test(k) ? k : null });
  return { ok: !!config.ownKey };
});

app.on('second-instance', () => {
  pet?.show();
  setPanel(true);
});

app.whenReady().then(() => {
  config = loadConfig(dir());
  if (process.platform === 'darwin') app.dock?.hide();
  app.setLoginItemSettings({ openAtLogin: true });
  createPet();
  buildTray();
  start();
  pet.webContents.once('did-finish-load', () => {
    if (!isLinked(config)) bubble("Hi! I'm Kin. Click me to link this laptop to your phone.");
  });
});

app.on('window-all-closed', (e) => e.preventDefault());
