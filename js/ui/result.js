/* Result Screen UI */

import { store, actions, selectors } from '../state.js';
import { scoring } from '../scoring.js';
import { utils } from '../utils.js';

let bound = false;

export function initResult() {
  const scoreData = selectors.getSessionScore(store.state);
  if (!scoreData) {
    actions.navigate('home');
    return;
  }

  // Autosave: finishing a simulado never loses the score, even if the app
  // is closed right after. saveSession() ignores repeated calls.
  const wasSaved = !!store.state.session?.saved;
  if (!wasSaved) {
    actions.saveSession({ silent: true, redirect: false });
  }

  // Bind actions FIRST: a future render error must never leave the
  // result buttons dead (that exact failure shipped once).
  if (!bound) {
    bound = true;
    setupEventListeners();
  }

  renderResult(scoreData);
  syncSavedState();
}

function renderResult(scoreData) {
  // Score circle
  const scoreEl = document.getElementById('score-value');
  const circle = document.getElementById('score-circle');
  scoreEl.textContent = scoreData.score.toFixed(1);
  circle.style.background = `conic-gradient(${getScoreColor(scoreData.score)} ${scoreData.percentage}%, var(--border) ${scoreData.percentage}%)`;
  circle.setAttribute('aria-label', `Nota final ${scoreData.score.toFixed(1)} de 10`);

  const title = scoreData.score >= 7 ? 'Mandou bem!' : scoreData.score >= 5 ? 'Quase lá' : 'Vamos revisar';
  document.getElementById('result-title').textContent = title;
  document.getElementById('result-sub').textContent =
    `${scoreData.correct} de ${store.state.session?.questions?.length || 0} acertos · ${scoreData.percentage}% de aproveitamento`;

  // Stats grid
  const statsGrid = document.getElementById('stats-grid');
  statsGrid.innerHTML = `
    <div class="stat-item ${scoreData.correct > 0 ? 'excellent' : ''}">
      <div class="value">${scoreData.correct}</div>
      <div class="label">Acertos</div>
    </div>
    <div class="stat-item ${scoreData.wrong > 0 ? 'poor' : ''}">
      <div class="value">${scoreData.wrong}</div>
      <div class="label">Erros</div>
    </div>
    <div class="stat-item ${scoreData.skipped > 0 ? 'fair' : ''}">
      <div class="value">${scoreData.skipped}</div>
      <div class="label">Pulados</div>
    </div>
    <div class="stat-item ${scoreData.hintsUsed > 0 ? 'fair' : ''}">
      <div class="value">${scoreData.hintsUsed}</div>
      <div class="label">Dicas</div>
    </div>
    <div class="stat-item">
      <div class="value">${utils.formatLongTime(scoreData.totalTime)}</div>
      <div class="label">Tempo Total</div>
    </div>
    <div class="stat-item">
      <div class="value">${utils.formatTime(scoreData.avgTime)}</div>
      <div class="label">Médio/Questão</div>
    </div>
    <div class="stat-item">
      <div class="value">${scoreData.rawPoints}/${scoreData.maxPoints}</div>
      <div class="label">Pontos</div>
    </div>
    <div class="stat-item">
      <div class="value">${scoreData.percentage}%</div>
      <div class="label">Aproveitamento</div>
    </div>
  `;

  // Subject breakdown
  const breakdown = document.getElementById('breakdown-bars');
  if (scoreData.bySubject && Object.keys(scoreData.bySubject).length) {
    breakdown.innerHTML = Object.entries(scoreData.bySubject).map(([subjId, data]) => {
      const subj = store.state.subjects[subjId];
      const pct = data.total ? Math.round((data.correct / data.total) * 100) : 0;
      const color = subj?.cor || 'var(--primary)';
      return `
        <div class="breakdown-bar">
          <span class="breakdown-label" style="color: ${color}">${subj?.icone || '📚'} ${subj?.nome || subjId}</span>
          <div class="breakdown-track">
            <div class="breakdown-fill" style="width: ${pct}%; background: ${color}"></div>
          </div>
          <span class="breakdown-value">${data.correct}/${data.total} (${pct}%)</span>
        </div>
      `;
    }).join('');
  } else {
    breakdown.innerHTML = '<p class="empty-state">Sem detalhamento por matéria</p>';
  }
}

function getScoreColor(score) {
  if (score >= 7) return 'var(--success)';
  if (score >= 5) return 'var(--primary)';
  if (score >= 3) return 'var(--warning)';
  return 'var(--error)';
}

function syncSavedState() {
  const saved = !!store.state.session?.saved;
  const pill = document.getElementById('result-saved');
  const btn = document.getElementById('btn-save-history');
  if (pill) pill.hidden = !saved;
  if (btn) {
    // Autosave already stored the session, so the button never stays dead:
    // unsaved -> save now; saved -> jump to the history.
    btn.disabled = false;
    btn.textContent = saved ? 'Ver histórico' : 'Salvar no histórico';
  }
}

function setupEventListeners() {
  document.getElementById('btn-review').addEventListener('click', () => showReview());
  document.getElementById('btn-retry-errors').addEventListener('click', () => actions.retryErrors());
  document.getElementById('btn-save-history').addEventListener('click', () => {
    if (store.state.session?.saved) {
      actions.navigate('history');
      return;
    }
    actions.saveSession({ redirect: false });
    syncSavedState();
  });
  document.getElementById('btn-share')?.addEventListener('click', shareResult);
  document.getElementById('btn-new-sim').addEventListener('click', () => actions.navigate('home'));
}

async function shareResult() {
  const scoreData = selectors.getSessionScore(store.state);
  if (!scoreData) return;
  const outcome = await utils.shareResult(scoreData, store.state.session);
  if (outcome === true) actions.showToast('Resultado compartilhado', 'success');
  else if (outcome === 'copied') actions.showToast('Resultado copiado', 'success');
  else actions.showToast('Não foi possível compartilhar', 'warning');
}

export function showReview(sessionData, answersData) {
  const session = sessionData || store.state.session;
  const answers = answersData || store.state.answers;
  if (!session) return;

  // Create review modal
  const modal = document.createElement('dialog');
  modal.className = 'modal';
  modal.innerHTML = `
    <div class="modal-content" style="max-width: 90vw; max-height: 90vh;">
      <header class="modal-header">
        <h3>Gabarito Completo</h3>
        <button class="icon-btn modal-close" aria-label="Fechar">&times;</button>
      </header>
      <div class="modal-body" style="max-height: 60vh; overflow-y: auto;">
        ${session.questions.map((q, i) => {
          const answer = answers[i];
          const correct = answer?.correct;
          const skipped = answer?.skipped;
          const userAns = answer?.answer;
          const isCorrect = correct && !skipped;
          
          return `
            <details class="review-item" style="margin-bottom: var(--space-4); padding: var(--space-3); background: var(--bg); border-radius: var(--radius); border: 1px solid var(--border);">
              <summary style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer; font-weight: 600;">
                <span style="color: ${isCorrect ? 'var(--success)' : skipped ? 'var(--warning)' : 'var(--error)'};">
                  ${isCorrect ? '✓' : skipped ? '⊘' : '✗'}
                </span>
                <span>Q${i + 1}: ${utils.escapeHtml(q.enunciado.substring(0, 80))}...</span>
                <span class="review-answer" style="margin-left: auto; font-size: var(--text-sm); color: var(--fg-muted);">
                  ${skipped ? 'Pulado' : userAns ? `Sua: ${userAns} | Correta: ${q.correta}` : 'Não respondida'}
                </span>
              </summary>
              <div style="margin-top: var(--space-3); padding-top: var(--space-3); border-top: 1px solid var(--border); font-size: var(--text-sm);">
                ${scoring.getFullExplanation(q)}
              </div>
            </details>
          `;
        }).join('')}
      </div>
      <footer class="modal-footer">
        <button type="button" class="btn btn-primary" id="btn-review-close">Fechar</button>
      </footer>
    </div>
  `;

  document.body.appendChild(modal);
  modal.showModal();

  modal.querySelector('.modal-close').addEventListener('click', () => modal.close());
  modal.querySelector('#btn-review-close').addEventListener('click', () => modal.close());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });
  modal.addEventListener('close', () => modal.remove());
}
