# Simulado 2º Semestre

> App de simulados para Enfermagem/Saúde — PWA offline-first, instala no celular, gera APK via GitHub Actions.

[![Deploy](https://img.shields.io/badge/deploy-GitHub%20Pages-blue)](https://github.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![PWA](https://img.shields.io/badge/PWA-ready-purple)](https://web.dev/progressive-web-apps/)

## 📱 Funcionalidades

- **6 matérias** (todas ON por padrão): Legislação do SUS, Administração Aplicada à Enfermagem, Primeiros Socorros, Saúde Ribeirinha/Quilombola, Saúde Mental, Informática Aplicada à Enfermagem
- **Simulado configurável**: embaralhar, timer, nº de questões por matéria
- **Feedback imediato**: explicação do porquê acertou/errou/pulou
- **Dicas com penalidade** (-10 pts): 4 tipos de dica por questão
- **Pontuação**: nota 0–10 pelo acerto (acertos ÷ total) — o tempo não altera a nota, só aparece no resultado como tempo médio. Dica custa −10, erro −2 (ajustável)
- **Histórico persistente** (localStorage + IndexedDB): exporta/importa JSON
- **Dashboard de desempenho**: evolução temporal, radar por matéria, heatmap GitHub-style, pontos fracos, metas (streak/semanal)
- **Personalização completa**: tema (claro/escuro/alto contraste), fonte, tamanho, pesos de pontuação, sons, vibração, acessibilidade
- **PWA**: instala na tela inicial, funciona offline, service worker
- **APK automático**: GitHub Actions builda e sobe no Releases a cada push

## 🚀 Como usar (para usuários)

1. Acesse o link do GitHub Pages
2. Toque no menu do navegador (⋮) → "Adicionar à tela inicial" / "Instalar app"
3. Pronto! Ícone na tela inicial, abre fullscreen, funciona offline

## 🛠️ Desenvolvimento

### Estrutura
```
.
├── index.html           # Entry point
├── manifest.json        # PWA manifest
├── sw.js                # Service Worker
├── capacitor.config.ts  # Capacitor config
├── css/
│   ├── variables.css    # Design tokens
│   ├── reset.css
│   ├── components.css
│   ├── layout.css
│   └── themes.css
├── js/
│   ├── app.js           # Main entry, routing
│   ├── state.js         # Reactive store (Proxy)
│   ├── storage.js       # localStorage + IndexedDB
│   ├── questions.js     # Question loader
│   ├── scoring.js       # Scoring engine
│   ├── charts.js        # SVG/Canvas charts
│   ├── utils.js         # Helpers
│   └── ui/
│       ├── home.js
│       ├── simulator.js
│       ├── result.js
│       ├── history.js
│       ├── performance.js
│       └── settings.js
├── data/
│   ├── subjects.json
│   └── questions_*.json # 6 question banks
├── tools/
│   ├── build-web.mjs        # gera www/ (webDir do Capacitor)
│   ├── make_icons.py        # gera ícones PWA/Android (Pillow)
│   └── patch-android-icons.mjs
├── resources/android/   # mipmaps + splash gerados (versionados)
├── assets/icons/        # PWA icons
└── .github/workflows/
    └── build-apk.yml    # GitHub Actions → APK
```

### Rodar localmente
```bash
# Qualquer servidor estático
npx serve .
# ou
python3 -m http.server 8080
# Abra http://localhost:8080
```

### Deploy no GitHub Pages
1. Crie repo público no GitHub
2. Faça push da pasta `simulado-segundo-semestre` para `main`
3. Settings → Pages → Source: "Deploy from branch" → `main` / `/ (root)`
4. Aguarde ~2 min → seu app em `https://SEU_USUARIO.github.io/simulado-segundo-semestre/`

### Build do APK (GitHub Actions)
O workflow `.github/workflows/build-apk.yml` roda a cada push na `main`:
1. `npm ci` (Capacitor 7) + Java 21 + Android SDK 35
2. `npm run build:web` → gera `www/`
3. `npx cap add android` + `tools/patch-android-icons.mjs` (ícones e splash)
4. `npx cap sync android`
5. `./gradlew assembleDebug`
6. Sobe `app-debug.apk` como **artifact** da run (`simulado-apk-debug`)

Baixar o APK da última run:
```bash
gh run download --name simulado-apk-debug
```

### Publicar uma versão (Release)
Push na `main` gera **artifact** (não cria Release, para não poluir). Release sai por tag:

```bash
git tag v1.0.1 -m "correções de questões"
git push origin v1.0.1
```

O workflow então publica em **Releases** o `simulado-2semestre-v1.0.1-debug.apk` + `checksum.txt`
(SHA-256) com notas geradas automaticamente.

Releases publicadas: <https://github.com/Epzzin/simulado-segundo-semestre/releases>

O APK é assinado com a chave de **debug** do Android: instala normalmente
(CONFIGURAÇÕES → instalar apps desconhecidos), serve para uso pessoal e para
distribuir com a turma. Não serve para publicar na Play Store.

> **Publicar na Play Store** exige release assinado com chave própria. Nesse caso:
> gere `keystore.jks` (`keytool -genkeypair ...`), guarde as senhas, adicione os
> secrets `KEYSTORE_PASSWORD` / `KEY_ALIAS` / `KEY_PASSWORD` (e a keystore em
> base64) e troque `assembleDebug` por `assembleRelease` com
> `android.injected.signing.*`. **Nunca** commite a keystore em repo público.

### Scripts
```bash
npm run build:web        # copia PWA para www/
npm run icons            # regenera ícones (precisa de Python + Pillow)
npm run android:sync     # build:web + ícones + cap sync
npm run android:apk      # gera o APK localmente (precisa de Android SDK + JDK 21)
```

## 📦 Adicionar/Editar Questões

Cada matéria tem seu `data/questions_<id>.json`:
```json
[
  {
    "id": "sus-1",
    "materia": "sus",
    "enunciado": "Pergunta...",
    "alternativas": [
      {"letra": "A", "texto": "Opção A"},
      {"letra": "B", "texto": "Opção B"}
    ],
    "correta": "B",
    "explicacao": {
      "correta": "B",
      "justificativa": "Explicação...",
      "por_que_erradas": {"A": "Por que A está errada"},
      "referencia": "Lei X, Art. Y"
    },
    "dificuldade": "facil",
    "tags": ["tag1", "tag2"],
    "tempoIdeal": 60,
    "dicas": ["Dica 1", "Dica 2"]
  }
]
```

Recarregue a página — o cache invalida em 7 dias ou limpe `localStorage`.

## 🎨 Personalização (CSS Variables)

Edite `css/variables.css`:
```css
:root {
  --primary: #0066cc;        /* Cor principal */
  --bg: #fafafa;             /* Fundo */
  --font-family: system-ui;  /* Fonte */
  --radius: 10px;            /* Border radius */
  --space-4: 16px;           /* Espaçamento base */
}
```

Temas automáticos: `prefers-color-scheme: dark` + `data-theme="high-contrast"`.

## ♿ Acessibilidade

- WCAG 2.1 AA: contraste, foco visível, navegação teclado
- ARIA labels, live regions, landmarks
- Leitor de tela: textos alternativos, anúncios de estado
- Reduzir movimento: `prefers-reduced-motion` + toggle
- Alto contraste forçado: `data-theme="high-contrast"`

## 📄 Licença

MIT — use, modifique, distribua, venda. Mantenha o crédito.

## 🤝 Contribuição

1. Fork
2. Crie branch: `git checkout -b feature/nova-funcionalidade`
3. Commit: `git commit -m "feat: descrição"`
4. Push: `git push origin feature/nova-funcionalidade`
5. Abra Pull Request

---

**Desenvolvido para estudos de Enfermagem/Saúde** 🩺
