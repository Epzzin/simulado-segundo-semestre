/* History Screen UI */

import { store, actions, selectors } from '../state.js';
import { storage } from '../storage.js';
import { utils } from '../utils.js';

export function initHistory() {
  renderHistory();
  setupEventListeners();
  setupFilters();
}

function renderHistory() {
  const list = document.getElementById('history-list');
  const empty = document.getElementById('history-empty');
  const filters = getFilters();
  
  const history = selectors.getFilteredHistory(store.state, filters);
  
  if (!history.length) {
    list.innerHTML = '';
    empty.hidden = false;
    return;
  }
  
  empty.hidden = true;
  
  list.innerHTML = history.map(session => {
    const scoreClass = getScoreClass(session.score);
    const date = utils.formatDate(session.date);
    const relative = utils.formatRelative(session.date);
    const subjects = session.subjects.map(id => {
      const subj = store.state.subjects[id];
      return subj?.icone + ' ' + (subj?.nome || id);
    }).join(', ');
    
    const details = session.scoreDetails ? `
      <div class="history-detail-row"><span class="history-detail-label">Acertos</span><span class="history-detail-value">${session.scoreDetails.correct}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Erros</span><span class="history-detail-value">${session.scoreDetails.wrong}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Pulados</span><span class="history-detail-value">${session.scoreDetails.skipped}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Dicas usadas</span><span class="history-detail-value">${session.scoreDetails.hintsUsed}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Tempo total</span><span class="history-detail-value">${utils.formatLongTime(session.scoreDetails.totalTime)}</span></div>
      <div class="history-detail-row"><span class="history-detail-label">Tempo médio</span><span class="history-detail-value">${utils.formatTime(session.scoreDetails.avgTime)}s</span></div>
    ` : '';
    
    return `
      <li class="history-item" data-id="${session.id}">
        <header class="history-item-header">
          <div class="history-meta">
            <span class="history-date">${date} <small>(${relative})</small></span>
            <span class="history-subjects">${subjects}</span>
          </div>
          <div class="history-score">
            <span class="value ${scoreClass}">${session.score.toFixed(1)}</span>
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
    header.addEventListener('click', () => {
      const item = header.closest('.history-item');
      item.classList.toggle('open');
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

function setupFilters() {
  // Populate subject filter
  const select = document.getElementById('filter-subject');
  const subjects = store.state.subjects;
  select.innerHTML = '<option value="">Todas as matérias</option>' + 
    Object.values(subjects).map(s => `<option value="${s.id}">${s.icone} ${s.nome}</option>`).join('');
  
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
  
  // Reuse review modal from result.js
  import('./result.js').then(m => {
    // Create a temporary session state for review
    const originalSession = store.state.session;
    const originalAnswers = store.state.answers;
    store.set({ session, answers: session.answers });
    m.showReview();
    // Restore after modal closes (hack: setTimeout)
    setTimeout(() => {
      store.set({ session: originalSession, answers: originalAnswers });
    }, 100);
  });
}
