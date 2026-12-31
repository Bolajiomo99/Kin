// Works out whether two copies of Kin have the same native side (Android or iOS code, permissions,
// native packages). Only then can one of them send its JavaScript to phones running the other.
import { createRequire } from 'node:module';
import path from 'node:path';

/** App config settings that never change what is compiled into the app for this platform. */
export function nativeConfig(contents, platform) {
  const c = JSON.parse(contents);
  delete c.runtimeVersion;
  delete c.version;
  delete c.extra;
  delete c[platform === 'android' ? 'ios' : 'android'];
  return JSON.stringify(c);
}

export function simplify(sources, platform) {
  return Object.fromEntries(
    sources.map((s) => [`${s.type}:${s.id ?? s.filePath}`, s.id === 'expoConfig' ? nativeConfig(s.contents, platform) : s.hash]),
  );
}

/** Names of the native pieces that differ. Empty means they match. */
export function differences(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
}

export async function nativeSide(root, platform) {
  const { createFingerprintAsync, SourceSkips } = createRequire(path.join(root, 'package.json'))('@expo/fingerprint');
  const { sources } = await createFingerprintAsync(root, {
    platforms: [platform],
    silent: true,
    sourceSkips: SourceSkips.PackageJsonScriptsAll | SourceSkips.GitIgnore | SourceSkips.EasJson | SourceSkips.ExpoConfigEASProject,
  });
  return simplify(sources, platform);
}

// node native-match.mjs <app folder> <platform> prints the native side as JSON. It runs on its own so
// that each copy reads its app config with its own KIN_FLAVOR.
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1])) && process.argv[2]) {
  process.stdout.write('\n@@' + JSON.stringify(await nativeSide(path.resolve(process.argv[2]), process.argv[3])));
}
