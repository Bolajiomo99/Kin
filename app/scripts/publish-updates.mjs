// Sends the JavaScript on this commit to phones, without a new download.
//
// For every build profile in eas.json it looks at the builds people have installed, compares their
// native side with this commit, and publishes only to the ones that match. A build that does not
// match is left alone: those phones need a new app file instead.
//
//   node scripts/publish-updates.mjs --check     only say what would happen
//   node scripts/publish-updates.mjs             publish
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { differences } from './native-match.mjs';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: app, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'], ...opts });
const eas = (args, env = {}) => JSON.parse(run('npx', ['--yes', 'eas-cli@latest', ...args, '--json', '--non-interactive'], { env: { ...process.env, ...env } }));

function profile(all, name) {
  const p = all[name];
  const base = p.extends ? profile(all, p.extends) : {};
  return { ...base, ...p, env: { ...base.env, ...p.env } };
}

const cache = new Map();
/** The app folder as it was at an older commit, with its packages installed. */
function checkout(commit) {
  if (!cache.has(commit)) {
    const dir = mkdtempSync(path.join(tmpdir(), 'kin-build-'));
    run('git', ['worktree', 'add', '--force', '--detach', dir, commit]);
    run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: path.join(dir, 'app') });
    // Our own install step still has to run, or the packages would not match a real build's.
    if (existsSync(path.join(dir, 'app/scripts/fix-smileid.js'))) run('node', ['scripts/fix-smileid.js'], { cwd: path.join(dir, 'app') });
    cache.set(commit, path.join(dir, 'app'));
  }
  return cache.get(commit);
}

function side(root, platform, env) {
  const out = run('node', [path.join(app, 'scripts/native-match.mjs'), root, platform], { env: { ...process.env, ...env } });
  return JSON.parse(out.slice(out.lastIndexOf('\n@@') + 3));
}

const report = [];
const say = (line) => {
  console.log(line);
  report.push(`- ${line}`);
};

const profiles = JSON.parse(readFileSync(path.join(app, 'eas.json'), 'utf8')).build;
const message = run('git', ['log', '-1', '--format=%s']).trim().slice(0, 200);
let failed = false;

for (const name of Object.keys(profiles)) {
  const p = profile(profiles, name);
  if (!p.channel || p.developmentClient || p.ios?.simulator) continue;
  const builds = eas(['build:list', '--build-profile', name, '--status', 'finished', '--limit', '20']);
  const groups = new Map();
  for (const b of builds) {
    const runtime = b.runtimeVersion ?? b.runtime?.version;
    const channel = b.channel ?? b.updateChannel?.name;
    // Builds from before updates were switched on have neither, and can't receive any.
    if (!runtime || channel !== p.channel || !b.gitCommitHash) continue;
    const platform = b.platform.toLowerCase();
    const key = `${platform} ${runtime}`;
    if (!groups.has(key)) groups.set(key, { platform, runtime, commits: new Map() });
    groups.get(key).commits.set(b.gitCommitHash, b.appBuildVersion);
  }
  if (!groups.size) say(`${name}: no installed build can receive updates yet`);

  for (const { platform, runtime, commits } of groups.values()) {
    const label = `${name} build ${[...commits.values()].join(', ')} (${platform})`;
    try {
      const mine = side(app, platform, p.env);
      const diff = [...new Set([...commits.keys()].flatMap((c) => differences(side(checkout(c), platform, p.env), mine)))];
      if (diff.length) {
        say(`${label}: needs a new app, because these changed: ${diff.slice(0, 8).join(', ')}`);
        continue;
      }
      if (check) {
        say(`${label}: matches, would be updated`);
        continue;
      }
      eas(['update', '--channel', p.channel, '--platform', platform, '--environment', 'production', '--message', message], { ...p.env, KIN_RUNTIME: runtime });
      say(`${label}: updated`);
    } catch (e) {
      failed = true;
      say(`${label}: could not be updated (${String(e.message).split('\n')[0]})`);
    }
  }
}

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Updates sent to phones\n${report.join('\n')}\n`);
if (failed) process.exit(1);
