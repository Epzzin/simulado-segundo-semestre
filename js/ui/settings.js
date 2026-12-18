/* Settings Screen UI */

import { store, actions } from '../state.js';
import { storage } from '../storage.js';

let bound = false;

export function initSettings() {
  loadSettingsToForm();

  if (!bound) {
    bound = true;
    setupEventListeners();
  }
}

function loadSettingsToForm() {
  const state = store.state;
  
  // Visual
  const themeRadio = document.querySelector(`input[name="theme"][value="${state.theme}"]`);
  if (themeRadio) themeRadio.checked = true;
  document.getElementById('setting-font').value = state.fontFamily;
  document.getElementById('setting-font-size').value = state.fontSize;
  document.getElementById('font-size-value').textContent = `${state.fontSize}px`;
  document.getElementById('setting-reduce-motion').checked = state.reduceMotion;
  
  // Simulado
  document.getElementById('setting-shuffle-default').checked = state.shuffleDefault;
  document.getElementById('setting-shuffle-alternatives').checked = state.shuffleAlternatives === true;
  document.getElementById('setting-weekly-goal').value = state.weeklyGoal ?? 3;
  document.getElementById('setting-show-timer').checked = state.showTimer;
  document.getElementById('setting-sound').checked = state.soundEnabled;
  document.getElementById('setting-vibrate').checked = state.vibrateEnabled;
  
  // Scoring
  document.getElementById('score-correct').value = state.scoreCorrect;
  document.getElementById('score-wrong').value = state.scoreWrong;
  document.getElementById('score-skip').value = state.scoreSkip;
  document.getElementById('score-hint').value = state.scoreHint;
  
  // Accessibility
  document.getElementById('setting-high-contrast').checked = state.highContrast || state.theme === 'high-contrast';
  document.getElementById('setting-focus-visible').checked = state.focusVisible;
  document.getElementById('setting-screen-reader').checked = state.screenReader;
}

function setupEventListeners() {
  const form = document.getElementById('form-settings');

  // Theme radio and the high-contrast toggle are ONE setting with two
  // controls: every change goes through syncContrast() so they never diverge.
  form?.querySelectorAll('input[name="theme"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      syncContrast(e.target.value === 'high-contrast', e.target.value);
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
  document.getElementById('setting-shuffle-alternatives').addEventListener('change', (e) => actions.setShuffleAlternatives(e.target.checked));
  document.getElementById('setting-weekly-goal').addEventListener('change', (e) => {
    actions.setWeeklyGoal(e.target.value);
    e.target.value = store.state.weeklyGoal;
  });
  document.getElementById('setting-show-timer').addEventListener('change', (e) => actions.setShowTimer(e.target.checked));
  document.getElementById('setting-sound').addEventListener('change', (e) => actions.setSoundEnabled(e.target.checked));
  document.getElementById('setting-vibrate').addEventListener('change', (e) => actions.setVibrateEnabled(e.target.checked));

  // Scoring — clamped per field; invalid input reverts to the stored value.
  const scoreField = (id, setter, min, max) => {
    document.getElementById(id).addEventListener('change', (e) => {
      const raw = Number(e.target.value);
      if (!Number.isFinite(raw)) {
        e.target.value = store.state[{'score-correct':'scoreCorrect','score-wrong':'scoreWrong','score-skip':'scoreSkip','score-hint':'scoreHint'}[id]];
        actions.showToast('Valor inválido — mantido o anterior', 'warning');
        return;
      }
      const clamped = Math.min(max, Math.max(min, Math.round(raw)));
      if (clamped !== raw) actions.showToast(`Valor ajustado para ${clamped}`, 'info');
      e.target.value = clamped;
      setter(clamped);
    });
  };
  scoreField('score-correct', v => actions.setScoreCorrect(v), 1, 100);
  scoreField('score-wrong', v => actions.setScoreWrong(v), -100, 0);
  scoreField('score-skip', v => actions.setScoreSkip(v), -100, 100);
  scoreField('score-hint', v => actions.setScoreHint(v), -100, 0);
  
  // Accessibility
  document.getElementById('setting-high-contrast').addEventListener('change', (e) => {
    syncContrast(e.target.checked, e.target.checked ? 'high-contrast' : 'system');
  });
  document.getElementById('setting-focus-visible').addEventListener('change', (e) => {
    actions.setFocusVisible(e.target.checked);
    document.documentElement.dataset.focusVisible = e.target.checked ? 'true' : 'false';
  });
  document.getElementById('setting-screen-reader').addEventListener('change', (e) => {
    actions.setScreenReader(e.target.checked);
    document.documentElement.dataset.screenReader = e.target.checked ? 'true' : 'false';
  });
  
  // Data buttons
  document.getElementById('btn-export-backup').addEventListener('click', exportBackup);
  document.getElementById('btn-import-backup').addEventListener('click', () => document.getElementById('file-import').click());
  document.getElementById('file-import').addEventListener('change', importBackup);
  document.getElementById('btn-clear-history').addEventListener('click', clearHistory);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  window.SimuladoApp?.syncThemeIcon?.();
}

// Single path for theme + high-contrast: state, dataset, radio and toggle
// always agree. selectTheme is applied when turning contrast ON ('high-contrast')
// or OFF ('system' unless a radio chose another theme).
function syncContrast(enabled, selectTheme) {
  actions.setHighContrast(enabled);
  actions.setTheme(enabled ? 'high-contrast' : selectTheme);
  applyTheme(enabled ? 'high-contrast' : selectTheme);

  const toggle = document.getElementById('setting-high-contrast');
  if (toggle) toggle.checked = enabled;
  const radio = document.querySelector(`input[name="theme"][value="${enabled ? 'high-contrast' : selectTheme}"]`);
  if (radio) radio.checked = true;
}

function applyFontFamily(font) {
  document.documentElement.classList.remove('font-system', 'font-sans', 'font-serif', 'font-mono');
  document.documentElement.classList.add(`font-${font}`);
}

function applyFontSize(size) {
  document.documentElement.dataset.fontSize = size;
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
}
