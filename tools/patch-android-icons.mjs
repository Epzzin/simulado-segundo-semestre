/**
 * Aplica os ícones gerados (resources/android) dentro do projeto Android
 * criado pelo `npx cap add android`.
 *
 * Roda depois de `cap add android`/`cap sync android`. Não sobrescreve nada
 * fora de res/, e é idempotente (pode rodar quantas vezes quiser).
 */
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, 'resources', 'android');
const RES = join(ROOT, 'android', 'app', 'src', 'main', 'res');

if (!existsSync(RES)) {
  console.error('android/app/src/main/res não existe. Rode `npx cap add android` antes.');
  process.exit(1);
}

// 1. mipmaps (launcher legado + foreground adaptativo)
for (const dir of await readdir(SRC)) {
  if (!dir.startsWith('mipmap-')) continue;
  const target = join(RES, dir);
  await mkdir(target, { recursive: true });
  for (const file of await readdir(join(SRC, dir))) {
    await cp(join(SRC, dir, file), join(target, file));
    console.log(`icon  ${dir}/${file}`);
  }
}

// 2. logo do splash
const nodpi = join(RES, 'drawable-nodpi');
await mkdir(nodpi, { recursive: true });
await cp(join(SRC, 'drawable-nodpi', 'splash_logo.png'), join(nodpi, 'splash_logo.png'));
console.log('icon  drawable-nodpi/splash_logo.png');

// 3. cor de fundo do ícone adaptativo
const values = join(RES, 'values');
await mkdir(values, { recursive: true });
await writeFile(
  join(values, 'ic_launcher_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="iconBackground">#0066CC</color>
</resources>
`,
);

// 4. ícone adaptativo (API 26+) apontando para o foreground gerado
const anydpi = join(RES, 'mipmap-anydpi-v26');
await mkdir(anydpi, { recursive: true });
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/iconBackground" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
await writeFile(join(anydpi, 'ic_launcher.xml'), adaptive);
await writeFile(join(anydpi, 'ic_launcher_round.xml'), adaptive);
console.log('icon  mipmap-anydpi-v26/{ic_launcher,ic_launcher_round}.xml');

// 5. splash com a marca sobre o azul da app
//    O template do Capacitor traz drawable/splash.png — removemos para não
//    conflitar com o splash.xml (mesmo nome de recurso = "Duplicate resources").
for (const dir of await readdir(RES)) {
  if (!dir.startsWith('drawable')) continue;
  const png = join(RES, dir, 'splash.png');
  if (existsSync(png)) {
    await rm(png);
    console.log(`icon  removido ${dir}/splash.png (conflito)`);
  }
}

const drawable = join(RES, 'drawable');
await mkdir(drawable, { recursive: true });
await writeFile(
  join(drawable, 'splash.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/iconBackground" />
    <item
        android:width="180dp"
        android:height="180dp"
        android:gravity="center">
        <bitmap android:gravity="fill" android:src="@drawable/splash_logo" />
    </item>
</layer-list>
`,
);
console.log('icon  drawable/splash.xml');

// 6. garante que o tema de launch use @drawable/splash
const stylesPath = join(values, 'styles.xml');
if (existsSync(stylesPath)) {
  const styles = await readFile(stylesPath, 'utf8');
  if (styles.includes('AppTheme.NoActionBarLaunch') && !styles.includes('@drawable/splash')) {
    console.warn(
      'AVISO: styles.xml não referencia @drawable/splash — o splash usará o fundo padrão.',
    );
  }
}

console.log('\nÍcones Android aplicados.');
