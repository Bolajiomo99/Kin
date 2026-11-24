import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanServer, loadConfig, saveConfig, isLinked, DEFAULT_SERVER } from '../src/config.js';
import { broadcastOf, wakeInfo } from '../src/net.js';
import { makeInput, winKeys, macKeyScript } from '../src/input.js';
import { findFiles, runJob, sendable, systemCommand } from '../src/jobs.js';
import { KinLink, pollForever } from '../src/link.js';
import { screenTask, scaler } from '../src/screen.js';
import { helperPrompt } from '../src/helper.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kin-'));

test('settings are saved privately and the server address is cleaned', () => {
  const dir = tmp();
  assert.equal(loadConfig(dir).server, DEFAULT_SERVER);
  saveConfig(dir, { server: 'https://api.kinmi.me/', token: 'kd_x', deviceId: 'd1' });
  const c = loadConfig(dir);
  assert.equal(c.server, 'https://api.kinmi.me');
  assert.ok(isLinked(c));
  assert.equal(cleanServer('javascript:alert(1)'), DEFAULT_SERVER);
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, 'kin.json')).mode & 0o777, 0o600);
});

test('wake-on-LAN details come from the real network card', () => {
  assert.equal(broadcastOf('192.168.1.23', '255.255.255.0'), '192.168.1.255');
  const info = wakeInfo({ lo: [{ internal: true, family: 'IPv4', mac: '00:00:00:00:00:00', address: '127.0.0.1', netmask: '255.0.0.0' }], wlan0: [{ internal: false, family: 'IPv4', mac: 'aa:bb:cc:dd:ee:ff', address: '10.0.0.5', netmask: '255.255.0.0' }] });
  assert.deepEqual(info, { macs: ['aa:bb:cc:dd:ee:ff'], broadcast: '10.0.255.255' });
});

test('key names turn into each system’s spelling', () => {
  assert.equal(winKeys('ctrl+c'), '^c');
  assert.equal(winKeys('Return'), '{ENTER}');
  assert.equal(winKeys('ctrl+shift+t'), '^+t');
  assert.match(macKeyScript('cmd+v'), /keystroke "v" using \{command down\}/);
  assert.match(macKeyScript('Return'), /key code 36/);
});

test('typing passes the text as data, never as code', async () => {
  const calls = [];
  const exec = async (cmd, args, input) => calls.push({ cmd, args, input });
  await makeInput('linux', exec).type('hello; rm -rf ~');
  assert.deepEqual(calls[0].args.slice(-2), ['--', 'hello; rm -rf ~']);
  await makeInput('win32', exec).type('50% off (today)');
  assert.equal(calls[1].input, '50{%} off {(}today{)}');
  await makeInput('darwin', exec).type('"); do shell script "x');
  assert.equal(calls[2].args.at(-1), '"); do shell script "x');
});

test('system commands for each job', () => {
  assert.deepEqual(systemCommand({ do: 'lock' }, 'win32'), ['rundll32.exe', ['user32.dll,LockWorkStation']]);
  assert.deepEqual(systemCommand({ do: 'sleep' }, 'darwin'), ['pmset', ['sleepnow']]);
  assert.deepEqual(systemCommand({ do: 'media', key: 'next' }, 'linux'), ['playerctl', ['next']]);
});

test('only safe files from your own folders can be sent', () => {
  const home = tmp();
  fs.mkdirSync(path.join(home, 'Documents'));
  fs.writeFileSync(path.join(home, 'Documents', 'CV 2026.pdf'), 'cv');
  fs.mkdirSync(path.join(home, '.ssh'));
  fs.writeFileSync(path.join(home, '.ssh', 'id_rsa'), 'secret');
  const hits = findFiles('cv', home);
  assert.equal(hits[0].name, 'CV 2026.pdf');
  assert.equal(sendable(hits[0].path, home).ok, true);
  assert.equal(sendable(path.join(home, '.ssh', 'id_rsa'), home).ok, false);
  assert.equal(sendable('/etc/passwd', home).ok, false);
});

test('jobs: refuse unknown ones, shut down only with a yes, report before sleeping', async () => {
  assert.equal((await runJob({ do: 'format_disk' }, {})).state, 'refused');
  assert.equal((await runJob({ do: 'shutdown' }, { platform: 'linux', exec: async () => '' })).state, 'refused');
  const order = [];
  const r = await runJob({ do: 'sleep' }, { platform: 'linux', exec: async (c) => order.push(`run ${c}`), report: async (s) => order.push(`report ${s}`) });
  assert.equal(r.state, 'done');
  assert.deepEqual(order, ['report done', 'run systemctl']);
  const opened = [];
  await runJob({ do: 'open_url', url: 'https://kinmi.me' }, { shell: { openExternal: async (u) => opened.push(u) } });
  assert.deepEqual(opened, ['https://kinmi.me']);
});

test('the laptop keeps polling and stops when unlinked', async () => {
  const seen = [];
  let n = 0;
  const f = async (url) => {
    n++;
    if (n === 1) return new Response(JSON.stringify({ items: [{ id: 'a', kind: 'clip', body: { text: 'hi' } }] }), { status: 200 });
    if (n === 2) throw new TypeError('offline');
    return new Response(JSON.stringify({ error: 'unknown_device' }), { status: 401 });
  };
  const states = [];
  await pollForever(new KinLink({ server: 'https://x', token: 'kd_1' }, f), async (i) => seen.push(i.id), { onState: (s) => states.push(s), wait: async () => {} });
  assert.deepEqual(seen, ['a']);
  assert.deepEqual(states, ['online', 'offline', 'unlinked']);
});

test('screen task: clicks where Claude points, echoes the toolset, then answers', async () => {
  const shot = { jpegBase64: 'AAAA', width: 1000, height: 600, origin: { x: 0, y: 0 }, toScreen: 2 };
  assert.deepEqual(scaler(shot)([100, 50]), { x: 200, y: 100 });
  const clicks = [];
  const sent = [];
  let turn = 0;
  const client = {
    beta: {
      messages: {
        create: async (req) => {
          sent.push(structuredClone(req.messages));
          turn++;
          if (turn === 1) return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'left_click', input: { coordinate: [100, 50] } }] };
          return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Played the next episode.' }] };
        },
      },
    },
  };
  const r = await screenTask('play next episode', { client, capture: async () => shot, input: { click: async (pt, b, n) => clicks.push([pt, b, n]) }, stopped: () => false });
  assert.equal(r.state, 'done');
  assert.equal(r.result, 'Played the next episode.');
  assert.deepEqual(clicks, [[{ x: 200, y: 100 }, 'left', 1]]);
  const result = sent[1].at(-1).content[0];
  assert.equal(result.toolset_name, 'computer');
  assert.equal(result.tool_use_id, 't1');
});

test('helper prompts say what to do with the selection or the screen', () => {
  assert.match(helperPrompt('translate', { picked: 'Bonjour', typed: 'Yoruba' }), /into Yoruba/);
  assert.match(helperPrompt('draft', {}), /Look at my screen/);
});
