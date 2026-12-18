/* Home Screen UI */

import { store, actions, selectors } from '../state.js';
import { storage } from '../storage.js';
import { loadQuestionsCached } from '../questions.js';
import { utils } from '../utils.js';

let bound = false;
let loading = null;

export async function initHome() {
  if (!bound) {
    bound = true;
    bindEvents();
  }

  await ensureSubjects();
  renderSubjects();
  renderHomeMeta();
  updateStartButton();
}

function bindEvents() {
  const form = document.getElementById('form-subjects');
  const btnStart = document.getElementById('btn-start');

  form.addEventListener('change', (e) => {
    const input = e.target.closest('input[data-subject]');
    if (!input) return;
    actions.toggleSubject(input.dataset.subject);
    input.closest('.subject-card')?.classList.toggle('selected', input.checked);
    updateStartButton();
  });

  document.getElementById('btn-select-all').addEventListener('click', () => {
    actions.setAllSubjects(true);
    syncCardSelection();
    updateStartButton();
  });

  document.getElementById('btn-select-none').addEventListener('click', () => {
    actions.setAllSubjects(false);
    syncCardSelection();
    updateStartButton();
  });

  btnStart.addEventListener('click', () => {
    const selected = selectors.getSelectedSubjects(store.state);
    if (!selected.length) {
      actions.showToast('Selecione pelo menos uma matéria', 'warning');
      return;
    }

    const total = countSelectedQuestions();
    document.getElementById('presim-summary').textContent =
      `${selected.length} ${selected.length === 1 ? 'matéria' : 'matérias'} · até ${total} ${total === 1 ? 'questão' : 'questões'}`;

    // Reflect the saved preferences in the sheet.
    document.getElementById('opt-shuffle').checked = store.state.shuffleDefault === true;
    document.getElementById('opt-shuffle-alternatives').checked = store.state.shuffleAlternatives === true;
    document.getElementById('opt-timer').checked = store.state.showTimer !== false;
    document.getElementById('opt-qty').value = 'all';

    actions.openModal('presim');
  });

  // Pre-simulado modal
  document.getElementById('btn-presim-cancel').addEventListener('click', () => actions.closeModal());
  document.getElementById('btn-presim-start').addEventListener('click', startSimulado);
  document.querySelector('#modal-presim .modal-close').addEventListener('click', () => actions.closeModal());
  document.getElementById('modal-presim').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) actions.closeModal();
  });
}

export async function ensureSubjects() {
  if (Object.keys(store.state.subjects || {}).length) return;

  if (!loading) {
    loading = loadSubjects().finally(() => { loading = null; });
  }
  await loading;
}

async function loadSubjects() {
  const isBank = (data) => data && typeof data === 'object' &&
    Object.keys(data).length > 0 &&
    Object.values(data).every(s => s && Array.isArray(s.questions));

  let subjects = await storage.getSubjects();
  if (!isBank(subjects)) {
    subjects = await loadQuestionsCached();
    // Só cacheia um banco completo — se algum fetch falhou, tenta de novo depois.
    const complete = Object.values(subjects).length > 0 &&
      Object.values(subjects).every(s => s.questions?.length);
    if (complete) await storage.saveSubjects(subjects);
  }

  actions.setSubjects(subjects);
}

function renderSubjects() {
  const form = document.getElementById('form-subjects');
  const subjects = Object.values(store.state.subjects || {});
  const selected = store.state.selectedSubjects;

  if (!subjects.length) {
    form.innerHTML = '<p class="empty-state" style="grid-column: 1 / -1">Não foi possível carregar as matérias.<br><small>Verifique a conexão e reabra o app.</small></p>';
    return;
  }

  form.innerHTML = subjects.map(subj => {
    const isSelected = selected.includes(subj.id);
    const count = subj.questions?.length || 0;
    return `
      <label class="subject-card ${isSelected ? 'selected' : ''}" data-subject="${subj.id}" style="--sc: ${subj.cor || 'var(--primary)'}">
        <input type="checkbox" name="subjects" value="${subj.id}" data-subject="${subj.id}" ${isSelected ? 'checked' : ''} aria-label="${utils.escapeHtml(subj.nome || subj.id)}">
        <span class="subject-check" aria-hidden="true">
          <svg class="icon" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
        </span>
        <span class="subject-icon" aria-hidden="true">${subj.icone || '📚'}</span>
        <span class="subject-name">${utils.escapeHtml(subj.nome || subj.id)}</span>
        <span class="subject-meta">${count} ${count === 1 ? 'questão' : 'questões'}</span>
      </label>
    `;
  }).join('');
}

function syncCardSelection() {
  const selected = store.state.selectedSubjects;
  document.querySelectorAll('.subject-card').forEach(card => {
    const isSelected = selected.includes(card.dataset.subject);
    card.classList.toggle('selected', isSelected);
    const input = card.querySelector('input');
    if (input) input.checked = isSelected;
  });
}

function countSelectedQuestions() {
  return selectors.getSelectedSubjects(store.state).reduce((sum, id) => {
    return sum + (store.state.subjects[id]?.questions?.length || 0);
  }, 0);
}

function updateStartButton() {
  const btn = document.getElementById('btn-start');
  const label = btn.querySelector('.dock-label');
  const meta = document.getElementById('start-meta');
  const selected = selectors.getSelectedSubjects(store.state);
  const total = countSelectedQuestions();
  const subjectCount = Object.keys(store.state.subjects || {}).length;

  const blocked = selected.length === 0 || total === 0;
  btn.disabled = blocked;

  if (subjectCount === 0) {
    label.textContent = 'Sem matérias carregadas';
    meta.textContent = 'Verifique a conexão e reabra o app';
  } else if (selected.length === 0) {
    label.textContent = 'Selecione uma matéria';
    meta.textContent = 'Toque em uma matéria acima';
  } else if (total === 0) {
    label.textContent = 'Sem questões disponíveis';
    meta.textContent = 'Escolha outra matéria';
  } else {
    label.textContent = 'Começar simulado';
    meta.textContent = `${selected.length} ${selected.length === 1 ? 'matéria' : 'matérias'} · ${total} ${total === 1 ? 'questão' : 'questões'}`;
  }

  const summary = document.getElementById('subjects-summary');
  if (summary) {
    summary.textContent = selected.length === subjectCount
      ? 'Todas selecionadas'
      : `${selected.length} de ${subjectCount} selecionadas`;
  }
}

function renderHomeMeta() {
  const subjects = Object.values(store.state.subjects || {});
  const totalQuestions = subjects.reduce((sum, s) => sum + (s.questions?.length || 0), 0);
  const history = store.state.history || [];

  document.getElementById('home-summary').textContent = subjects.length
    ? `${subjects.length} matérias · ${totalQuestions} questões disponíveis`
    : 'Não foi possível carregar as matérias. Verifique a conexão.';

  document.getElementById('home-questions').textContent = totalQuestions || '—';
  document.getElementById('home-total-sims').textContent = history.length;

  const last = history
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  document.getElementById('home-last-score').textContent =
    last && typeof last.score === 'number' ? last.score.toFixed(1) : '—';

  const quickSub = document.getElementById('quick-history-sub');
  if (quickSub) {
    quickSub.textContent = history.length
      ? `${history.length} ${history.length === 1 ? 'simulado salvo' : 'simulados salvos'}`
      : 'Nenhum simulado ainda';
  }

  const streak = utils.getStreak(history);
  const badge = document.getElementById('home-streak');
  if (badge) {
    badge.hidden = streak < 2;
    badge.textContent = streak >= 2 ? `🔥 ${streak} dias` : '';
  }
}

function startSimulado() {
  const config = {
    shuffle: document.getElementById('opt-shuffle').checked,
    shuffleAlternatives: document.getElementById('opt-shuffle-alternatives').checked,
    timer: document.getElementById('opt-timer').checked,
    qty: document.getElementById('opt-qty').value
  };

  if (!actions.startSession(config)) return;

  actions.closeModal();
  actions.navigate('simulator');
}
