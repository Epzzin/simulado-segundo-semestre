/* Main App Entry Point + Router */

import { store, actions, setNavigateHandler } from './state.js';
import { storage } from './storage.js';
import { initHome, ensureSubjects } from './ui/home.js';
import { initSimulator, cleanupSimulator } from './ui/simulator.js';
import { initResult } from './ui/result.js';
import { initHistory } from './ui/history.js';
import { initPerformance } from './ui/performance.js';
import { initSettings } from './ui/settings.js';
import { utils } from './utils.js';

const SCREENS = ['home', 'simulator', 'result', 'history', 'performance', 'settings'];

const SCREEN_META = {
  home:        { eyebrow: 'Enfermagem · 2º semestre', title: 'Simulado' },
  simulator:   { eyebrow: 'Em andamento',            title: 'Simulado' },
  result:      { eyebrow: 'Concluído',               title: 'Resultado' },
  history:     { eyebrow: 'Seus registros',          title: 'Histórico' },
  performance: { eyebrow: 'Evolução',                title: 'Desempenho' },
  settings:    { eyebrow: 'Preferências',            title: 'Ajustes' }
};

const SETTING_KEYS = [
  'theme', 'fontFamily', 'fontSize', 'reduceMotion', 'focusVisible',
  'screenReader', 'highContrast', 'shuffleDefault', 'shuffleAlternatives', 'weeklyGoal', 'showTimer',
  'soundEnabled', 'vibrateEnabled', 'scoreCorrect', 'scoreWrong',
  'scoreSkip', 'scoreHint'
];

let currentScreen = null;
let deferredPrompt = null;
let settingsTimer = null;
let historyTimer = null;

// Initialize app
async function initApp() {
  await applySavedSettings();

  setupUI();
  setupInstallPrompt();
  setupServiceWorker();

  const history = await storage.getHistory();
  store.set({ history });

  setupPersistence();

  setNavigateHandler(go);
  window.addEventListener('hashchange', handleRouteChange);
  handleRouteChange();

  document.addEventListener('visibilitychange', handleVisibilityChange);

  console.log('Simulado 2º Semestre initialized');
}

async function applySavedSettings() {
  const settings = await storage.getSettings();
  if (settings && typeof settings === 'object') {
    // Only known keys with sane values reach the store (imports are untrusted).
    const THEMES = ['system', 'light', 'dark', 'high-contrast'];
    const FONTS = ['system', 'sans', 'serif', 'mono'];
    Object.entries(settings).forEach(([key, value]) => {
      if (!SETTING_KEYS.includes(key)) return;
      if (key === 'theme' && !THEMES.includes(value)) return;
      if (key === 'fontFamily' && !FONTS.includes(value)) return;
      if (key === 'fontSize' && !(Number(value) >= 14 && Number(value) <= 22)) return;
      const actionName = `set${key.charAt(0).toUpperCase() + key.slice(1)}`;
      if (typeof actions[actionName] === 'function') actions[actionName](value);
    });

    document.documentElement.dataset.theme = THEMES.includes(settings.theme) ? settings.theme : 'system';
    if (FONTS.includes(settings.fontFamily)) {
      document.documentElement.classList.remove('font-system', 'font-sans', 'font-serif', 'font-mono');
      document.documentElement.classList.add(`font-${settings.fontFamily}`);
    }
    if (settings.fontSize) document.documentElement.dataset.fontSize = settings.fontSize;
    if (settings.reduceMotion) document.documentElement.dataset.reduceMotion = 'true';
    if (settings.highContrast) document.documentElement.dataset.theme = 'high-contrast';
    document.documentElement.dataset.focusVisible = settings.focusVisible === false ? 'false' : 'true';
    document.documentElement.dataset.screenReader = settings.screenReader === false ? 'false' : 'true';
  }

  syncThemeIcon();

  const dismissed = await storage.getInstallDismissed();
  if (dismissed) {
    store.set({ installDismissed: true });
    document.getElementById('install-banner')?.classList.add('hidden');
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

function normalizeRoute(hash) {
  const route = (hash || '').replace(/^#\/?/, '');
  return SCREENS.includes(route) ? route : 'home';
}

function handleRouteChange() {
  renderScreen(normalizeRoute(window.location.hash));
}

function go(screen) {
  const target = SCREENS.includes(screen) ? screen : 'home';
  if (normalizeRoute(window.location.hash) !== target || !window.location.hash) {
    window.location.hash = target;
    return;
  }
  renderScreen(target);
}

function renderScreen(screen) {
  if (screen === 'simulator' && !store.state.session) return go('home');
  if (screen === 'result' && !store.state.session) return go('home');

  if (currentScreen === 'simulator' && screen !== 'simulator') cleanupSimulator();
  currentScreen = screen;

  document.querySelectorAll('.screen').forEach(el => {
    el.classList.toggle('active', el.id === `screen-${screen}`);
  });

  updateAppBar(screen);
  store.set({ currentScreen: screen });

  switch (screen) {
    case 'home':        initHome(); break;
    case 'simulator':   initSimulator(); break;
    case 'result':      initResult(); break;
    case 'history':     ensureSubjects().then(() => initHistory()); break;
    case 'performance': ensureSubjects().then(() => initPerformance()); break;
    case 'settings':    initSettings(); break;
  }

  window.scrollTo(0, 0);
}

function updateAppBar(screen) {
  const meta = SCREEN_META[screen] || SCREEN_META.home;
  document.getElementById('app-bar-eyebrow').textContent = meta.eyebrow;
  document.getElementById('app-bar-title').textContent = meta.title;

  document.getElementById('btn-back').hidden = screen === 'home';
  document.getElementById('app-bar-mark').hidden = screen !== 'home';
  document.getElementById('btn-settings').hidden = screen !== 'home';
  document.body.dataset.screen = screen;
}

function handleBack() {
  if (store.state.currentScreen === 'simulator' && store.state.session) {
    actions.openModal('exit');
    return;
  }
  go('home');
}

/* ------------------------------------------------------------------ */
/* UI wiring                                                           */
/* ------------------------------------------------------------------ */

function setupUI() {
  document.getElementById('btn-back').addEventListener('click', handleBack);

  // Exit simulator confirmation
  document.getElementById('btn-exit-cancel').addEventListener('click', () => actions.closeModal());
  document.getElementById('btn-exit-confirm').addEventListener('click', () => {
    actions.closeModal();
    store.set({ session: null, answers: [], currentQuestionIndex: 0 });
    go('home');
    actions.showToast('Simulado encerrado. Toque em começar para um novo.', 'info');
  });
  document.querySelector('#modal-exit .modal-close').addEventListener('click', () => actions.closeModal());
  document.getElementById('modal-exit').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) actions.closeModal();
  });

  // Theme toggle
  document.getElementById('btn-theme').addEventListener('click', toggleTheme);

  // Settings shortcut
  document.getElementById('btn-settings').addEventListener('click', () => actions.navigate('settings'));

  // Every element with data-route navigates (quick cards, links)
  document.querySelectorAll('[data-route]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      actions.navigate(link.dataset.route);
    });
  });

  // Toasts
  document.getElementById('toast-container').addEventListener('click', (e) => {
    if (e.target.classList.contains('toast-dismiss')) {
      const toast = e.target.closest('.toast');
      if (toast) actions.dismissToast(Number(toast.dataset.id));
    }
  });

  // Install service-worker prompt
  document.getElementById('btn-install')?.addEventListener('click', installApp);
  document.getElementById('btn-install-dismiss')?.addEventListener('click', dismissInstall);

  // Escape: close any open dialog
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (store.state.modalOpen) actions.closeModal();
  });

  // Keep store.modalOpen in sync when a dialog closes natively
  document.querySelectorAll('dialog.modal').forEach(dialog => {
    dialog.addEventListener('close', () => {
      if (store.state.modalOpen) store.set({ modalOpen: null });
    });
  });

  // Soft shadow on the app bar after scrolling
  const bar = document.getElementById('app-bar');
  const onScroll = () => bar.classList.toggle('scrolled', window.scrollY > 4);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

function toggleTheme() {
  const order = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(store.state.theme) + 1) % order.length];
  actions.setTheme(next);
  actions.setHighContrast(false); // cycling themes always leaves high-contrast
  document.documentElement.dataset.theme = next;
  syncThemeIcon();
  actions.showToast(
    next === 'system' ? 'Tema do sistema' : next === 'dark' ? 'Tema escuro' : 'Tema claro',
    'info'
  );
}

function syncThemeIcon() {
  const btn = document.getElementById('btn-theme');
  const theme = document.documentElement.dataset.theme;
  const dark = theme === 'dark' ||
    (theme !== 'light' && theme !== 'high-contrast' &&
      (window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false));

  const meta = document.getElementById('meta-theme-color');
  if (meta) {
    meta.content = theme === 'high-contrast' ? '#000000' : dark ? '#0b0d12' : '#f4f5f8';
  }

  if (!btn) return;
  const sun = btn.querySelector('.icon-sun');
  const moon = btn.querySelector('.icon-moon');
  if (sun) sun.style.display = dark ? 'block' : 'none';
  if (moon) moon.style.display = dark ? 'none' : 'block';
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

function setupPersistence() {
  store.subscribe((prop) => {
    if (prop === 'history') {
      clearTimeout(historyTimer);
      historyTimer = setTimeout(() => storage.saveHistory(store.state.history), 150);
    }
    if (SETTING_KEYS.includes(prop)) {
      clearTimeout(settingsTimer);
      settingsTimer = setTimeout(persistSettings, 400);
    }
  });
}

function persistSettings() {
  const settings = Object.fromEntries(SETTING_KEYS.map(key => [key, store.state[key]]));
  storage.saveSettings(settings);
}

function handleVisibilityChange() {
  // Timer uses Date.now(), so it keeps correct while backgrounded.
}

/* ------------------------------------------------------------------ */
/* PWA install                                                         */
/* ------------------------------------------------------------------ */

// Register the SW and keep it fresh: force update checks (installed PWAs
// otherwise throttle them for ~24h) and reload once when a new SW takes
// control, so HTML/JS/CSS never mix versions on screen.
function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    let last = 0;
    try { last = Number(sessionStorage.getItem('sw-reload-at') || 0); } catch {}
    if (Date.now() - last < 10000) return;
    try { sessionStorage.setItem('sw-reload-at', String(Date.now())); } catch {}
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker.register('sw.js')
    .then((reg) => {
      reg.update().catch(() => {});
      setInterval(() => { reg.update().catch(() => {}); }, 30 * 60 * 1000);
    })
    .catch(() => {});
}

function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!store.state.installDismissed) {
      setTimeout(showInstallBanner, 12000);
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    document.getElementById('install-banner')?.classList.add('hidden');
    storage.setInstallDismissed(true);
    actions.showToast('App instalado com sucesso!', 'success');
  });
}

function showInstallBanner() {
  if (deferredPrompt && !store.state.installDismissed) {
    document.getElementById('install-banner')?.classList.remove('hidden');
  }
}

async function installApp() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === 'accepted') actions.showToast('Instalando...', 'info');
  deferredPrompt = null;
  document.getElementById('install-banner')?.classList.add('hidden');
}

async function dismissInstall() {
  document.getElementById('install-banner')?.classList.add('hidden');
  actions.dismissInstall();
  deferredPrompt = null;
  await storage.setInstallDismissed(true);
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

store.subscribe((prop) => {
  if (prop === 'toastQueue') renderToasts();
});

function renderToasts() {
  const container = document.getElementById('toast-container');
  container.innerHTML = store.state.toastQueue.map(toast => `
    <div class="toast ${toast.type}" data-id="${toast.id}" role="alert">
      <span>${utils.escapeHtml(toast.message)}</span>
      <button class="toast-dismiss" aria-label="Fechar">
        <svg class="icon" viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
      </button>
    </div>
  `).join('');
}

// Export for debugging
window.SimuladoApp = { store, actions, utils, syncThemeIcon };

// Start
initApp().catch(console.error);
