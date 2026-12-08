/**
 * Copia os arquivos estáticos do PWA para www/ (webDir do Capacitor).
 * O repo raiz continua sendo a fonte única de verdade — www/ é descartável.
 */
import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT = join(ROOT, 'www');

const ENTRIES = [
  'index.html',
  'manifest.json',
  'sw.js',
  'css',
  'js',
  'data',
  'assets',
];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const entry of ENTRIES) {
  await cp(join(ROOT, entry), join(OUT, entry), { recursive: true });
  console.log(`copiado: ${entry}`);
}

console.log(`\nwww/ pronto em ${OUT}`);
