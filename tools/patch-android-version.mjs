/**
 * Capacitor creates Android with versionCode 1 / versionName "1.0".
 * Keep those values in sync with package.json for reproducible releases.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export function patchAndroidVersionSource(source, version) {
  if (typeof source !== 'string' || typeof version !== 'string') {
    throw new Error('source and version must be strings');
  }

  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/.exec(version);
  if (!match) throw new Error(`Invalid semantic version: ${version}`);

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (minor > 99 || patch > 99) throw new Error(`Version component too large for versionCode: ${version}`);

  const versionCode = major * 10000 + minor * 100 + patch;
  if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
    throw new Error(`Invalid Android versionCode for version: ${version}`);
  }

  const versionCodePattern = /\bversionCode(\s+)\d+\b/;
  if (!versionCodePattern.test(source)) throw new Error('versionCode entry not found in Android build.gradle');
  let patched = source.replace(versionCodePattern, (_, space) => `versionCode${space}${versionCode}`);

  const versionNamePattern = /\bversionName(\s+)"[^"]*"/;
  if (!versionNamePattern.test(patched)) throw new Error('versionName entry not found in Android build.gradle');
  patched = patched.replace(versionNamePattern, (_, space) => `versionName${space}"${version}"`);

  return { source: patched, versionName: version, versionCode };
}

async function patchAndroidVersion() {
  const packageJson = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  const gradlePath = join(ROOT, 'android', 'app', 'build.gradle');
  const original = await readFile(gradlePath, 'utf8');
  const result = patchAndroidVersionSource(original, packageJson.version);

  if (result.source !== original) await writeFile(gradlePath, result.source);
  console.log(`Android versionName=${result.versionName} versionCode=${result.versionCode}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await patchAndroidVersion();
}
