/* Main App Entry Point */

import { store, actions } from './state.js';
import { storage } from './storage.js';
import { initHome } from './ui/home.js';
import { initSimulator, cleanupSimulator } from './ui/simulator.js';
import { initResult } from './ui/result.js';
import { initHistory } from './ui/history.js';
import { initPerformance } from './ui/performance.js';
import { initSettings } from './ui/settings.js';
import { utils } from './utils.js';

// Global for install prompt
let deferredPrompt = null;

// Initialize app
async function initApp() {
  // Apply saved theme/font
  await applySavedSettings();
  
  // Setup routing
  setupRouting();
  
  // Setup UI
  setupUI();
  
  // Setup install prompt
  setupInstallPrompt();
  
  // Load history
  const history = await storage.getHistory();
  store.set({ history });
  
  // Initial screen
  actions.navigate('home');
  await initHome();
  
  // Register visibility change for timer persistence
  document.addEventListener('visibilitychange', handleVisibilityChange);
  
  console.log('Simulado 2º Semestre initialized');
}

async function applySavedSettings() {
  const settings = await storage.getSettings();
  if (settings) {
    Object.entries(settings).forEach(([key, value]) => {
      const actionName = `set${key.charAt(0).toUpperCase() + key.slice(1)}`;
      if (actions[actionName]) actions[actionName](value);
    });
    
    // Apply visual settings immediately
    if (settings.theme) document.documentElement.dataset.theme = settings.theme;
    if (settings.fontFamily) document.documentElement.classList.add(`font-${settings.fontFamily}`);
    if (settings.fontSize) document.documentElement.dataset.fontSize = settings.fontSize;
    if (settings.reduceMotion) document.documentElement.dataset.reduceMotion = 'true';
    if (settings.highContrast) document.documentElement.dataset.theme = 'high-contrast';
    if (settings.focusVisible === false) document.documentElement.dataset.focusVisible = 'false';
  }
  
  // Check install dismissed
  const dismissed = await storage.getInstallDismissed();
  if (dismissed) {
    document.getElementById('install-banner').classList.add('hidden');
  }
}

function setupRouting() {
  // Hash-based routing
  window.addEventListener('hashchange', handleRouteChange);
  handleRouteChange(); // Initial
}

function handleRouteChange() {
  const hash = window.location.hash.slice(1) || 'home';
  const screenMap = {
    'home': 'home',
    'simulator': 'simulator',
    'result': 'result',
    'history': 'history',
    'performance': 'performance',
    'settings': 'settings'
  };
  
  const screen = screenMap[hash] || 'home';
  navigateToScreen(screen);
}

function navigateToScreen(screen) {
  // Cleanup previous screen
  const prevScreen = store.state.currentScreen;
  if (prevScreen === 'simulator') cleanupSimulator();
  
  // Update drawer active state
  document.querySelectorAll('.drawer-item').forEach(item => {
    item.classList.toggle('active', item.dataset.route === screen);
    item.setAttribute('aria-current', item.dataset.route === screen ? 'page' : 'false');
  });
  
  // Hide all screens
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  
  // Show target screen
  const targetScreen = document.getElementById(`screen-${screen}`);
  if (targetScreen) {
    targetScreen.classList.add('active');
    targetScreen.focus();
  }
  
  actions.navigate(screen);
  actions.closeDrawer();
  
  // Initialize screen-specific logic
  switch (screen) {
    case 'home':
      initHome();
      break;
    case 'simulator':
      initSimulator();
      break;
    case 'result':
      initResult();
      break;
    case 'history':
      initHistory();
      break;
    case 'performance':
      initPerformance();
      break;
    case 'settings':
      initSettings();
      break;
  }
  
  // Scroll to top
  window.scrollTo(0, 0);
}

function setupUI() {
  // Drawer
  const btnMenu = document.getElementById('btn-menu');
  const drawer = document.getElementById('drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  
  btnMenu.addEventListener('click', () => {
    const isOpen = drawer.classList.toggle('open');
    backdrop.classList.toggle('visible', isOpen);
    btnMenu.setAttribute('aria-expanded', isOpen);
    actions.toggleDrawer();
  });
  
  backdrop.addEventListener('click', () => {
    drawer.classList.remove('open');
    backdrop.classList.remove('visible');
    btnMenu.setAttribute('aria-expanded', 'false');
    actions.closeDrawer();
  });
  
  // Drawer links
  document.querySelectorAll('.drawer-item').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const route = link.dataset.route;
      window.location.hash = route;
    });
  });
  
  // Theme toggle
  document.getElementById('btn-theme').addEventListener('click', toggleTheme);
  
  // Settings button
  document.getElementById('btn-settings').addEventListener('click', () => {
    window.location.hash = 'settings';
  });
  
  // Toast dismiss
  document.getElementById('toast-container').addEventListener('click', (e) => {
    if (e.target.classList.contains('toast-dismiss')) {
      const toast = e.target.closest('.toast');
      if (toast) {
        const id = parseInt(toast.dataset.id);
        actions.dismissToast(id);
      }
    }
  });
  
  // Install button
  document.getElementById('btn-install').addEventListener('click', installApp);
  document.getElementById('btn-install-dismiss').addEventListener('click', dismissInstall);
  
  // Keyboard: Escape closes drawer/modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (drawer.classList.contains('open')) {
        drawer.classList.remove('open');
        backdrop.classList.remove('visible');
        btnMenu.setAttribute('aria-expanded', 'false');
        actions.closeDrawer();
      }
      if (store.state.modalOpen) actions.closeModal();
    }
  });
}

function toggleTheme() {
  const current = store.state.theme;
  const themes = ['system', 'light', 'dark'];
  const next = themes[(themes.indexOf(current) + 1) % themes.length];
  actions.setTheme(next);
  document.documentElement.dataset.theme = next;
  
  // Update icon
  const btn = document.getElementById('btn-theme');
  btn.querySelector('.icon-sun').style.display = next === 'dark' ? 'block' : 'none';
  btn.querySelector('.icon-moon').style.display = next === 'light' ? 'block' : 'none';
}

function handleVisibilityChange() {
  // Could persist timer state here if needed
  if (document.hidden && store.state.currentScreen === 'simulator') {
    // App backgrounded - timer continues via Date.now()
  }
}

// Install Prompt
function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const dismissed = store.state.installDismissed;
    if (!dismissed) {
      setTimeout(() => showInstallBanner(), 10000);
    }
  });
  
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    document.getElementById('install-banner').classList.add('hidden');
    storage.setInstallDismissed(true);
    actions.showToast('App instalado com sucesso!', 'success');
  });
}

function showInstallBanner() {
  if (deferredPrompt && !store.state.installDismissed) {
    document.getElementById('install-banner').classList.remove('hidden');
  }
}

async function installApp() {
  if (!deferredPrompt) return;
  
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  
  if (outcome === 'accepted') {
    actions.showToast('Instalando...', 'info');
  }
  
  deferredPrompt = null;
  document.getElementById('install-banner').classList.add('hidden');
}

async function dismissInstall() {
  document.getElementById('install-banner').classList.add('hidden');
  await storage.setInstallDismissed(true);
  actions.setInstallPrompt(null);
}

// Toast system
store.subscribe((prop) => {
  if (prop === 'toastQueue') {
    renderToasts();
  }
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
window.SimuladoApp = { store, actions, utils };

// Start
initApp().catch(console.error);
