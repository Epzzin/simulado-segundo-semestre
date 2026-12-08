/* History Screen UI */

import { store, actions, selectors } from '../state.js';
import { storage } from '../storage.js';
import { utils } from '../utils.js';

let bound = false;

export function initHistory() {
  populateFilters();
  renderHistory();

  if (!bound) {
    bound = true;
    setupEventListeners();
    setupFilters();
  }
}

function renderHistory() {
  const list = document.getElementById('history-list');
  const empty = document.getElementById('history-empty');
  const filters = getFilters();
  
  const history = selectors.getFilteredHistory(store.state, filters);

  const summary = document.getElementById('history-summary');
  if (summary) {
    const all = store.state.history.length;
    summary.textContent = all
      ? `${history.length} de ${all} ${all === 1 ? 'simulado' : 'simulados'}`
      : 'Nenhum simulado salvo';
  }

  if (!history.length) {
    list.innerHTML = '';
    empty.hidden = false;
    return;
  }
  
  empty.hidden = true;
  
  list.innerHTML = history.map(session => {
    const score = Number(session.score) || 0;
    const scoreClass = getScoreClass(score);
    const date = utils.formatDate(session.date);
    const relative = utils.formatRelative(session.date);
    const subjects = (session.subjects || [])
      .filter(id => store.state.subjects[id])
      .map(id => {
        const subj = store.state.subjects[id];
        return `${subj.icone || '📚'} ${subj.nome || id}`;
      })
      .join(', ') || 'Simulado';
    
    const details = session.scoreDetails ? `
      <div class="history-detail-row"><span class="history-detail-label">Acertos</span><span class="history-detail-value">${session.scoreDetails.correct}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Erros</span><span class="history-detail-value">${session.scoreDetails.wrong}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Pulados</span><span class="history-detail-value">${session.scoreDetails.skipped}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Dicas usadas</span><span class="history-detail-value">${session.scoreDetails.hintsUsed}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Tempo total</span><span class="history-detail-value">${utils.formatLongTime(session.scoreDetails.totalTime)}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Tempo médio</span><span class="history-detail-value">${utils.formatTime(session.scoreDetails.avgTime)}</span></div>
    ` : '';
    
    return `
      <li class="history-item" data-id="${session.id}">
        <header class="history-item-header" role="button" tabindex="0" aria-expanded="false">
          <div class="history-meta">
            <span class="history-date">${date} <small>(${relative})</small></span>
            <span class="history-subjects">${subjects}</span>
          </div>
          <div class="history-score">
            <span class="value ${scoreClass}">${score.toFixed(1)}</span>
            <span class="label">/ 10</span>
          </div>
        </header>
        <div class="history-item-body">
          ${details}
          <div style="display: flex; gap: var(--space-2); margin-top: var(--space-3);">
            <button type="button" class="btn btn-secondary btn-sm btn-review-session" data-id="${session.id}">Ver gabarito</button>
            <button type="button" class="btn btn-danger btn-sm btn-delete-session" data-id="${session.id}">Excluir</button>
          </div>
        </div>
      </li>
    `;
  }).join('');
  
  // Add click listeners for expandable items
  list.querySelectorAll('.history-item-header').forEach(header => {
    const item = header.closest('.history-item');
    const toggle = () => {
      const open = item.classList.toggle('open');
      header.setAttribute('aria-expanded', String(open));
    };
    header.addEventListener('click', toggle);
    header.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });
  
  list.querySelectorAll('.btn-review-session').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      showSessionReview(btn.dataset.id);
    });
  });
  
  list.querySelectorAll('.btn-delete-session').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm('Excluir este simulado do histórico?')) {
        actions.deleteHistoryEntry(btn.dataset.id);
        renderHistory();
      }
    });
  });
}

function getScoreClass(score) {
  if (score >= 7) return 'excellent';
  if (score >= 5) return 'good';
  if (score >= 3) return 'fair';
  return 'poor';
}

function getFilters() {
  return {
    subject: document.getElementById('filter-subject').value,
    period: document.getElementById('filter-period').value
  };
}

function populateFilters() {
  const select = document.getElementById('filter-subject');
  if (!select) return;
  const current = select.value;
  const subjects = Object.values(store.state.subjects || {}).filter(s => s?.id && s?.nome);
  select.innerHTML = '<option value="">Todas as matérias</option>' +
    subjects.map(s => `<option value="${s.id}">${utils.escapeHtml(`${s.icone || '📚'} ${s.nome}`)}</option>`).join('');
  if (current && subjects.some(s => s.id === current)) select.value = current;
}

function setupFilters() {
  document.getElementById('filter-subject').addEventListener('change', renderHistory);
  document.getElementById('filter-period').addEventListener('change', renderHistory);
}

function setupEventListeners() {
  document.getElementById('btn-export').addEventListener('click', exportHistory);
}

function exportHistory() {
  const filters = getFilters();
  const history = selectors.getFilteredHistory(store.state, filters);
  
  if (!history.length) {
    actions.showToast('Nada para exportar', 'warning');
    return;
  }
  
  const json = JSON.stringify(history, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `simulado-historico-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  
  actions.showToast(`${history.length} registros exportados`, 'success');
}

function showSessionReview(sessionId) {
  const session = store.state.history.find(h => h.id === sessionId);
  if (!session) return;

  // result.js exporta showReview(session, answers) — funciona com histórico
  import('./result.js').then(m => m.showReview(session, session.answers || []));
}
