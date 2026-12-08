/* Home Screen UI */

import { store, actions, selectors } from '../state.js';
import { storage } from '../storage.js';
import { loadQuestionsCached } from '../questions.js';
import { utils } from '../utils.js';

let initialized = false;

export async function initHome() {
  if (initialized) return;
  initialized = true;

  const form = document.getElementById('form-subjects');
  const btnStart = document.getElementById('btn-start');

  // Load subjects
  await loadSubjects();

  // Render subject cards
  renderSubjects();

  // Event listeners
  form.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      const subjId = e.target.dataset.subject;
      actions.toggleSubject(subjId);
      updateStartButton();
    }
  });

  btnStart.addEventListener('click', () => {
    const selected = selectors.getSelectedSubjects(store.state);
    if (selected.length === 0) {
      actions.showToast('Selecione pelo menos uma matéria', 'warning');
      return;
    }
    actions.openModal('presim');
  });

  // Pre-simulado modal
  document.getElementById('btn-presim-cancel').addEventListener('click', () => actions.closeModal());
  document.getElementById('btn-presim-start').addEventListener('click', startSimulado);
  document.querySelector('#modal-presim .modal-close').addEventListener('click', () => actions.closeModal());
  document.getElementById('modal-presim').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) actions.closeModal();
  });

  // Store subscriptions
  store.subscribe((prop) => {
    if (prop === 'selectedSubjects') {
      renderSubjects();
      updateStartButton();
    }
  });

  // Keyboard: Enter on btn-start
  btnStart.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') startSimulado();
  });
}

async function loadSubjects() {
  // Try cache first
  let subjects = await storage.getSubjects();
  
  if (!subjects) {
    subjects = await loadQuestionsCached();
    await storage.saveSubjects(subjects);
  }

  actions.setSubjects(subjects);
  
  // Load settings
  const settings = await storage.getSettings();
  if (settings) {
    Object.entries(settings).forEach(([k, v]) => {
      if (k in store.state) actions[`set${k.charAt(0).toUpperCase() + k.slice(1)}`](v);
    });
  }
}

function renderSubjects() {
  const form = document.getElementById('form-subjects');
  const subjects = store.state.subjects;
  const selected = store.state.selectedSubjects;

  form.innerHTML = Object.values(subjects).map(subj => {
    const isSelected = selected.includes(subj.id);
    const count = subj.questions?.length || 0;
    return `
      <label class="subject-card ${isSelected ? 'selected' : ''}" data-subject="${subj.id}">
        <input type="checkbox" name="subjects" value="${subj.id}" data-subject="${subj.id}" ${isSelected ? 'checked' : ''} aria-label="${subj.nome}">
        <div class="subject-icon">${subj.icone}</div>
        <div class="subject-name">${subj.nome}</div>
        <div class="subject-count">${count} questões</div>
      </label>
    `;
  }).join('');
}

function updateStartButton() {
  const btn = document.getElementById('btn-start');
  const selected = selectors.getSelectedSubjects(store.state);
  btn.disabled = selected.length === 0;
  btn.textContent = selected.length === 0 
    ? 'Selecione uma matéria' 
    : `Iniciar (${selected.length} matéria${selected.length > 1 ? 's' : ''})`;
}

function startSimulado() {
  const shuffle = document.getElementById('opt-shuffle').checked;
  const timer = document.getElementById('opt-timer').checked;
  const qty = document.getElementById('opt-qty').value;

  actions.startSession({ shuffle, timer, qty });
  actions.closeModal();
  actions.navigate('simulator');
  
  // Initialize simulator
  import('./simulator.js').then(m => m.initSimulator());
}
