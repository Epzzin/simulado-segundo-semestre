/**
 * The Capacitor template defines NO signingConfigs, so AGP falls back to a
 * default debug keystore that CI runners regenerate on every run — each
 * release then has a different certificate and Android refuses in-place
 * updates ("assinatura diferente"). Pin the debug build explicitly to the
 * stable keystore restored from secrets (ANDROID_DEBUG_KEYSTORE env var,
 * falling back to ~/.android/debug.keystore).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export function patchAndroidSigningSource(source, keystorePath) {
  if (!keystorePath || typeof keystorePath !== 'string') {
    throw new Error('Missing keystore path (set ANDROID_DEBUG_KEYSTORE)');
  }
  if (!/^\s*android\s*\{/m.test(source)) {
    throw new Error('android { block not found in build.gradle');
  }
  if (!/^\s*buildTypes\s*\{/m.test(source)) {
    throw new Error('buildTypes { block not found in build.gradle');
  }

  const escaped = keystorePath.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const signingBlock = `    signingConfigs {
        debug {
            storeFile file("${escaped}")
            storePassword "android"
            keyAlias "androiddebugkey"
            keyPassword "android"
        }
    }
`;

  let patched = source;
  if (!/signingConfigs\s*\{/.test(patched)) {
    patched = patched.replace(/^(\s*android\s*\{[^\n]*\n)/m, `$1${signingBlock}`);
  } else {
    // Re-point an existing block at the stable keystore.
    patched = patched.replace(/storeFile\s+file\("[^"]*"\)/, `storeFile file("${escaped}")`);
  }

  if (!/buildTypes\s*\{\s*debug\s*\{/.test(patched)) {
    patched = patched.replace(/^(\s*buildTypes\s*\{[^\n]*\n)/m, `$1        debug {
            signingConfig signingConfigs.debug
        }
`);
  }

  return patched;
}

async function patchAndroidSigning() {
  const keystorePath = process.env.ANDROID_DEBUG_KEYSTORE || join(homedir(), '.android', 'debug.keystore');
  const gradlePath = join(ROOT, 'android', 'app', 'build.gradle');
  const original = await readFile(gradlePath, 'utf8');
  const patched = patchAndroidSigningSource(original, keystorePath);
  if (patched !== original) await writeFile(gradlePath, patched);
  console.log(`Android debug signing pinned to: ${keystorePath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await patchAndroidSigning();
}
