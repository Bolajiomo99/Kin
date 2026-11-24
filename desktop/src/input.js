// Moving the mouse, clicking and typing, with what each system already has:
//   Windows: PowerShell (user32 for the mouse, SendKeys for the keyboard)
//   Mac:     osascript (CoreGraphics for the mouse, System Events for the keyboard)
//   Linux:   xdotool (install it once: sudo apt install xdotool)
// Every command is built from fixed pieces. Text to type is passed as data, never as code.
import { execFile } from 'node:child_process';

const run = (cmd, args, input) =>
  new Promise((resolve, reject) => {
    const child = execFile(cmd, args, { timeout: 20_000, windowsHide: true }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
    if (input != null) child.stdin.end(input);
  });

// ---- Windows

const WIN_MOUSE = `
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class KinMouse {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, int d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
[KinMouse]::SetProcessDPIAware() | Out-Null
`;
const WIN_FLAGS = { left: [0x2, 0x4], right: [0x8, 0x10], middle: [0x20, 0x40] };

/** SendKeys spelling for xdotool-style names like "ctrl+shift+t" or "Return". */
export function winKeys(combo) {
  const mods = { ctrl: '^', control: '^', alt: '%', shift: '+', cmd: '^', super: '^', meta: '^' };
  const named = {
    return: '{ENTER}', enter: '{ENTER}', tab: '{TAB}', escape: '{ESC}', esc: '{ESC}', backspace: '{BACKSPACE}', delete: '{DELETE}', space: ' ',
    up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}', home: '{HOME}', end: '{END}', page_up: '{PGUP}', page_down: '{PGDN}', prior: '{PGUP}', next: '{PGDN}',
  };
  const parts = String(combo).toLowerCase().split('+').map((p) => p.trim()).filter(Boolean);
  let out = '';
  for (const p of parts.slice(0, -1)) out += mods[p] ?? '';
  const last = parts.at(-1) ?? '';
  if (named[last]) out += named[last];
  else if (/^f([1-9]|1[0-2])$/.test(last)) out += `{${last.toUpperCase()}}`;
  else out += last.replace(/[+^%~(){}[\]]/g, (c) => `{${c}}`);
  return out;
}

const winText = (t) => String(t).replace(/[+^%~(){}[\]]/g, (c) => `{${c}}`).replace(/\r?\n/g, '{ENTER}');

// ---- Mac

const MAC_KEYCODES = { return: 36, enter: 36, tab: 48, space: 49, backspace: 51, delete: 117, escape: 53, esc: 53, left: 123, right: 124, down: 125, up: 126, home: 115, end: 119, page_up: 116, page_down: 121 };

export function macKeyScript(combo) {
  const parts = String(combo).toLowerCase().split('+').map((p) => p.trim()).filter(Boolean);
  const mods = { ctrl: 'control down', control: 'control down', alt: 'option down', option: 'option down', shift: 'shift down', cmd: 'command down', super: 'command down', meta: 'command down' };
  const using = parts.slice(0, -1).map((p) => mods[p]).filter(Boolean);
  const last = parts.at(-1) ?? '';
  const u = using.length ? ` using {${using.join(', ')}}` : '';
  if (MAC_KEYCODES[last] != null) return `tell application "System Events" to key code ${MAC_KEYCODES[last]}${u}`;
  return `tell application "System Events" to keystroke ${JSON.stringify(last.slice(0, 1))}${u}`;
}

const macMouse = (kind, x, y, button = 'left', clicks = 1) => `
ObjC.import('CoreGraphics');
const p = $.CGPointMake(${x}, ${y});
const B = { left: [$.kCGEventLeftMouseDown, $.kCGEventLeftMouseUp, $.kCGMouseButtonLeft], right: [$.kCGEventRightMouseDown, $.kCGEventRightMouseUp, $.kCGMouseButtonRight], middle: [$.kCGEventOtherMouseDown, $.kCGEventOtherMouseUp, $.kCGMouseButtonCenter] }['${button}'];
const post = (t) => { const e = $.CGEventCreateMouseEvent(null, t, p, B[2]); $.CGEventSetIntegerValueField(e, $.kCGMouseEventClickState, ${clicks}); $.CGEventPost($.kCGHIDEventTap, e); };
${kind === 'move' ? 'post($.kCGEventMouseMoved);' : kind === 'down' ? 'post(B[0]);' : kind === 'up' ? 'post(B[1]);' : `for (let i = 0; i < ${clicks}; i++) { post(B[0]); post(B[1]); }`}
`;

// ---- Everyone

/**
 * The input actions the screen helper uses. `pt` is a point on screen: { x, y } in the units
 * the system expects (Windows: real pixels, Mac: points, Linux: pixels).
 */
export function makeInput(platform = process.platform, exec = run) {
  const ps = (script) => exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
  const osa = (script, js = false) => exec('osascript', js ? ['-l', 'JavaScript', '-e', script] : ['-e', script]);
  const xdo = (...args) => exec('xdotool', args.map(String));

  if (platform === 'win32') {
    const click = (pt, button = 'left', clicks = 1) => {
      const [down, up] = WIN_FLAGS[button] ?? WIN_FLAGS.left;
      const one = `[KinMouse]::mouse_event(${down},0,0,0,[UIntPtr]::Zero); [KinMouse]::mouse_event(${up},0,0,0,[UIntPtr]::Zero);`;
      return ps(`${WIN_MOUSE}[KinMouse]::SetCursorPos(${pt.x},${pt.y}) | Out-Null; ${Array(clicks).fill(one).join(' Start-Sleep -Milliseconds 60; ')}`);
    };
    const sendKeys = (s) => exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait([Console]::In.ReadToEnd())'], s);
    return {
      move: (pt) => ps(`${WIN_MOUSE}[KinMouse]::SetCursorPos(${pt.x},${pt.y}) | Out-Null`),
      click,
      down: (pt) => ps(`${WIN_MOUSE}[KinMouse]::SetCursorPos(${pt.x},${pt.y}) | Out-Null; [KinMouse]::mouse_event(2,0,0,0,[UIntPtr]::Zero)`),
      up: (pt) => ps(`${WIN_MOUSE}[KinMouse]::SetCursorPos(${pt.x},${pt.y}) | Out-Null; [KinMouse]::mouse_event(4,0,0,0,[UIntPtr]::Zero)`),
      scroll: (pt, dir, amount) => ps(`${WIN_MOUSE}[KinMouse]::SetCursorPos(${pt.x},${pt.y}) | Out-Null; [KinMouse]::mouse_event(${dir === 'left' || dir === 'right' ? 0x1000 : 0x800},0,0,${(dir === 'down' || dir === 'left' ? -120 : 120) * amount},[UIntPtr]::Zero)`),
      type: (text) => sendKeys(winText(text)),
      key: (combo) => sendKeys(winKeys(combo)),
    };
  }
  if (platform === 'darwin') {
    return {
      move: (pt) => osa(macMouse('move', pt.x, pt.y), true),
      click: (pt, button = 'left', clicks = 1) => osa(macMouse('click', pt.x, pt.y, button, clicks), true),
      down: (pt) => osa(macMouse('down', pt.x, pt.y), true),
      up: (pt) => osa(macMouse('up', pt.x, pt.y), true),
      scroll: (pt, dir, amount) =>
        osa(`ObjC.import('CoreGraphics'); $.CGWarpMouseCursorPosition($.CGPointMake(${pt.x}, ${pt.y})); const e = $.CGEventCreateScrollWheelEvent(null, 0, 2, ${dir === 'up' ? amount * 3 : dir === 'down' ? -amount * 3 : 0}, ${dir === 'left' ? amount * 3 : dir === 'right' ? -amount * 3 : 0}); $.CGEventPost($.kCGHIDEventTap, e);`, true),
      // keystroke reads the text as an AppleScript string, passed as an argument rather than spliced into the script.
      type: (text) => exec('osascript', ['-e', 'on run argv', '-e', 'tell application "System Events" to keystroke (item 1 of argv)', '-e', 'end run', String(text)]),
      key: (combo) => osa(macKeyScript(combo)),
    };
  }
  const btn = { left: 1, middle: 2, right: 3 };
  return {
    move: (pt) => xdo('mousemove', pt.x, pt.y),
    click: (pt, button = 'left', clicks = 1) => xdo('mousemove', pt.x, pt.y, 'click', '--repeat', clicks, btn[button] ?? 1),
    down: (pt) => xdo('mousemove', pt.x, pt.y, 'mousedown', 1),
    up: (pt) => xdo('mousemove', pt.x, pt.y, 'mouseup', 1),
    scroll: (pt, dir, amount) => xdo('mousemove', pt.x, pt.y, 'click', '--repeat', amount, { up: 4, down: 5, left: 6, right: 7 }[dir] ?? 5),
    type: (text) => xdo('type', '--delay', 12, '--', text),
    key: (combo) => xdo('key', '--', String(combo).replace(/\bctrl\b/gi, 'ctrl').replace(/\bcmd\b/gi, 'super')),
  };
}
