/* Settings Screen UI */

import { store, actions } from '../state.js';
import { storage } from '../storage.js';
import { utils } from '../utils.js';

export function initSettings() {
  loadSettingsToForm();
  setupEventListeners();
}

function loadSettingsToForm() {
  const state = store.state;
  
  // Visual
  document.querySelector(`input[name="theme"][value="${state.theme}"]`).checked = true;
  document.getElementById('setting-font').value = state.fontFamily;
  document.getElementById('setting-font-size').value = state.fontSize;
  document.getElementById('font-size-value').textContent = `${state.fontSize}px`;
  document.getElementById('setting-reduce-motion').checked = state.reduceMotion;
  
  // Simulado
  document.getElementById('setting-shuffle-default').checked = state.shuffleDefault;
  document.getElementById('setting-show-timer').checked = state.showTimer;
  document.getElementById('setting-sound').checked = state.soundEnabled;
  document.getElementById('setting-vibrate').checked = state.vibrateEnabled;
  
  // Scoring
  document.getElementById('score-correct').value = state.scoreCorrect;
  document.getElementById('score-wrong').value = state.scoreWrong;
  document.getElementById('score-skip').value = state.scoreSkip;
  document.getElementById('score-hint').value = state.scoreHint;
  document.getElementById('score-time-bonus').value = state.scoreTimeBonus;
  
  // Accessibility
  document.getElementById('setting-high-contrast').checked = state.highContrast;
  document.getElementById('setting-focus-visible').checked = state.focusVisible;
  document.getElementById('setting-screen-reader').checked = state.screenReader;
}

function setupEventListeners() {
  const form = document.getElementById('form-settings');
  
  // Theme
  form.querySelectorAll('input[name="theme"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      actions.setTheme(e.target.value);
      applyTheme(e.target.value);
    });
  });
  
  // Font family
  document.getElementById('setting-font').addEventListener('change', (e) => {
    actions.setFontFamily(e.target.value);
    applyFontFamily(e.target.value);
  });
  
  // Font size
  document.getElementById('setting-font-size').addEventListener('input', (e) => {
    const size = parseInt(e.target.value);
    document.getElementById('font-size-value').textContent = `${size}px`;
    actions.setFontSize(size);
    applyFontSize(size);
  });
  
  // Reduce motion
  document.getElementById('setting-reduce-motion').addEventListener('change', (e) => {
    actions.setReduceMotion(e.target.checked);
    document.documentElement.dataset.reduceMotion = e.target.checked ? 'true' : 'false';
  });
  
  // Simulado settings
  document.getElementById('setting-shuffle-default').addEventListener('change', (e) => actions.setShuffleDefault(e.target.checked));
  document.getElementById('setting-show-timer').addEventListener('change', (e) => actions.setShowTimer(e.target.checked));
  document.getElementById('setting-sound').addEventListener('change', (e) => actions.setSoundEnabled(e.target.checked));
  document.getElementById('setting-vibrate').addEventListener('change', (e) => actions.setVibrateEnabled(e.target.checked));
  
  // Scoring
  document.getElementById('score-correct').addEventListener('change', (e) => actions.setScoreCorrect(parseInt(e.target.value) || 0));
  document.getElementById('score-wrong').addEventListener('change', (e) => actions.setScoreWrong(parseInt(e.target.value) || 0));
  document.getElementById('score-skip').addEventListener('change', (e) => actions.setScoreSkip(parseInt(e.target.value) || 0));
  document.getElementById('score-hint').addEventListener('change', (e) => actions.setScoreHint(parseInt(e.target.value) || 0));
  document.getElementById('score-time-bonus').addEventListener('change', (e) => actions.setScoreTimeBonus(parseInt(e.target.value) || 0));
  
  // Accessibility
  document.getElementById('setting-high-contrast').addEventListener('change', (e) => {
    actions.setHighContrast(e.target.checked);
    document.documentElement.dataset.theme = e.target.checked ? 'high-contrast' : store.state.theme;
  });
  document.getElementById('setting-focus-visible').addEventListener('change', (e) => actions.setFocusVisible(e.target.checked));
  document.getElementById('setting-screen-reader').addEventListener('change', (e) => actions.setScreenReader(e.target.checked));
  
  // Data buttons
  document.getElementById('btn-export-backup').addEventListener('click', exportBackup);
  document.getElementById('btn-import-backup').addEventListener('click', () => document.getElementById('file-import').click());
  document.getElementById('file-import').addEventListener('change', importBackup);
  document.getElementById('btn-clear-history').addEventListener('click', clearHistory);
  
  // Save all settings on any change
  form.addEventListener('change', debounce(saveAllSettings, 500));
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

function applyFontFamily(font) {
  document.documentElement.classList.remove('font-system', 'font-sans', 'font-serif', 'font-mono');
  document.documentElement.classList.add(`font-${font}`);
}

function applyFontSize(size) {
  document.documentElement.dataset.fontSize = size;
}

async function saveAllSettings() {
  const settings = {
    theme: store.state.theme,
    fontFamily: store.state.fontFamily,
    fontSize: store.state.fontSize,
    reduceMotion: store.state.reduceMotion,
    focusVisible: store.state.focusVisible,
    screenReader: store.state.screenReader,
    highContrast: store.state.highContrast,
    shuffleDefault: store.state.shuffleDefault,
    showTimer: store.state.showTimer,
    soundEnabled: store.state.soundEnabled,
    vibrateEnabled: store.state.vibrateEnabled,
    scoreCorrect: store.state.scoreCorrect,
    scoreWrong: store.state.scoreWrong,
    scoreSkip: store.state.scoreSkip,
    scoreHint: store.state.scoreHint,
    scoreTimeBonus: store.state.scoreTimeBonus
  };
  await storage.saveSettings(settings);
}

async function exportBackup() {
  const json = await storage.exportAll();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `simulado-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  actions.showToast('Backup exportado', 'success');
}

async function importBackup(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  const text = await file.text();
  const success = await storage.importAll(text);
  
  if (success) {
    actions.showToast('Backup importado com sucesso! Recarregue a página.', 'success');
    setTimeout(() => location.reload(), 1500);
  } else {
    actions.showToast('Erro ao importar: formato inválido', 'error');
  }
  
  e.target.value = '';
}

function clearHistory() {
  if (!confirm('Tem certeza? Isso apaga TODO o histórico permanentemente.')) return;
  if (!confirm('Confirma novamente? Não há como desfazer.')) return;
  
  actions.clearHistory();
  actions.showToast('Histórico limpo', 'info');
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
