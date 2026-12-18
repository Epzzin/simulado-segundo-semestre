/* Performance Screen UI — glanceable summary, per-subject bars you can train
   from, weak tags with a focused drill, and consistency (heatmap + goals). */

import { store, actions } from '../state.js';
import { utils } from '../utils.js';
import { charts } from '../charts.js';

let bound = false;

const STREAK_GOAL = 7;

function validHistory() {
  return (store.state.history || []).filter(h =>
    h && typeof h === 'object' && !Number.isNaN(new Date(h.date).getTime()));
}

function weeklyGoal() {
  const n = Math.floor(Number(store.state.weeklyGoal));
  return Number.isFinite(n) ? Math.min(14, Math.max(1, n)) : 3;
}

function answeredCount(session) {
  if (Array.isArray(session.answers)) return session.answers.filter(Boolean).length;
  return Array.isArray(session.questions) ? session.questions.length : 0;
}

export function initPerformance() {
  renderPerformance();

  if (!bound) {
    bound = true;
    store.subscribe((prop) => {
      if (prop === 'history') renderPerformance();
    });
    window.addEventListener('resize', () => {
      if (store.state.currentScreen === 'performance') renderPerformance();
    });

    // One delegated listener for every "Treinar" subject button (re-render safe).
    const list = document.getElementById('subject-perf-list');
    list?.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-train-subject]');
      if (btn) actions.trainSubject(btn.dataset.trainSubject);
    });
    document.getElementById('btn-train-weak')?.addEventListener('click', () => {
      actions.trainWeakTags(getWeakTags(validHistory()).map(w => w.tag));
    });
    document.getElementById('btn-perf-start')?.addEventListener('click', () => actions.navigate('home'));
  }
}

function renderPerformance() {
  const history = validHistory();
  const goal = weeklyGoal();
  const scored = history.filter(h => typeof h.score === 'number');
  const avg = scored.length ? scored.reduce((sum, h) => sum + h.score, 0) / scored.length : 0;
  const best = scored.length ? Math.max(...scored.map(h => h.score)) : null;
  const totalQuestions = history.reduce((sum, h) => sum + answeredCount(h), 0);
  const weekly = utils.getWeeklyCount(history);

  // Summary strip
  document.getElementById('perf-avg').textContent = scored.length ? avg.toFixed(1) : '—';
  document.getElementById('perf-total').textContent = history.length;
  document.getElementById('perf-questions').textContent = totalQuestions;
  document.getElementById('perf-best').textContent = best === null ? '—' : best.toFixed(1);
  document.getElementById('perf-week').textContent = weekly;

  const emptyCta = document.getElementById('btn-perf-start');
  if (emptyCta) emptyCta.hidden = history.length > 0;

  renderSubjectBars(history);
  renderInsight(history);
  renderWeakAreas(history);

  charts.drawEvolution(document.getElementById('chart-evolution'), history);
  charts.drawHeatmap(document.getElementById('heatmap'), history);

  // Consistency goals
  const streak = utils.getStreak(history);
  document.getElementById('streak-days').textContent = streak;
  document.getElementById('streak-progress').max = STREAK_GOAL;
  document.getElementById('streak-progress').value = Math.min(streak, STREAK_GOAL);
  document.getElementById('weekly-done').textContent = weekly;
  document.getElementById('weekly-goal').textContent = goal;
  document.getElementById('weekly-progress').max = goal;
  document.getElementById('weekly-progress').value = Math.min(weekly, goal);
}

function subjectName(id) {
  const subj = store.state.subjects?.[id];
  return `${subj?.icone || '📚'} ${subj?.nome || id}`;
}

function renderInsight(history) {
  const el = document.getElementById('perf-insight');
  if (!el) return;
  const stats = utils.groupBySubject(history);
  const studied = Object.entries(stats).filter(([, s]) => s.subjectScoreCount > 0 || s.totalQuestions > 0);
  if (!studied.length) {
    el.textContent = 'Termine um simulado para ver seu foco de estudo aqui.';
    return;
  }
  const sorted = [...studied].sort((a, b) => a[1].avgScore - b[1].avgScore);
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];
  const parts = [`Foco agora: ${subjectName(weakest[0]).replace(/^\S+\s/, '')} (${weakest[1].avgScore.toFixed(1)})`];
  if (strongest !== weakest) {
    parts.push(`Destaque: ${subjectName(strongest[0]).replace(/^\S+\s/, '')} (${strongest[1].avgScore.toFixed(1)})`);
  }
  el.textContent = parts.join(' · ');
}

function renderSubjectBars(history) {
  const list = document.getElementById('subject-perf-list');
  if (!list) return;
  const stats = utils.groupBySubject(history);
  const meta = store.state.subjects || {};
  const ids = [...Object.keys(meta), ...Object.keys(stats).filter(id => !(id in meta))];

  if (!ids.length) {
    list.innerHTML = '<li class="empty-state">Matérias ainda não carregadas.</li>';
    return;
  }

  const rows = ids.map(id => {
    const s = stats[id];
    const studied = s && (s.subjectScoreCount > 0 || s.totalQuestions > 0);
    return { id, s, studied };
  });
  // Weakest first (what to study), never-studied last.
  rows.sort((a, b) => {
    if (a.studied !== b.studied) return a.studied ? -1 : 1;
    return (a.s?.avgScore || 0) - (b.s?.avgScore || 0);
  });

  list.innerHTML = rows.map(({ id, s, studied }) => {
    const pct = Math.round((s?.avgScore || 0) * 10);
    const score = studied ? s.avgScore.toFixed(1) : '—';
    const metaLine = studied
      ? `${s.correct}/${s.totalQuestions} acertos · ${s.sessions} ${s.sessions === 1 ? 'simulado' : 'simulados'}`
      : 'Sem dados ainda';
    return `
      <li class="subject-perf-row${studied ? '' : ' is-unstudied'}">
        <div class="subject-perf-head">
          <span class="subject-perf-name">${utils.escapeHtml(subjectName(id))}</span>
          <span class="subject-perf-score">${score}</span>
        </div>
        <div class="subject-perf-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${utils.escapeHtml(subjectName(id))}">
          <span style="width:${pct}%"></span>
        </div>
        <div class="subject-perf-meta">
          <span>${metaLine}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-train-subject="${id}">Treinar</button>
        </div>
      </li>`;
  }).join('');
}

function getWeakTags(history) {
  const tagStats = {};
  history.forEach(session => {
    if (!Array.isArray(session.answers) || !Array.isArray(session.questions)) return;
    session.answers.forEach((answer, i) => {
      if (!answer) return;
      const question = session.questions[i];
      if (!question?.tags?.length) return;
      question.tags.forEach(tag => {
        if (!tagStats[tag]) tagStats[tag] = { total: 0, correct: 0 };
        tagStats[tag].total++;
        if (answer.correct) tagStats[tag].correct++;
      });
    });
  });

  return Object.entries(tagStats)
    .filter(([, data]) => data.total >= 2)
    .map(([tag, data]) => ({
      tag,
      total: data.total,
      correct: data.correct,
      accuracy: data.correct / data.total
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 5);
}

function renderWeakAreas(history) {
  const list = document.getElementById('weak-list');
  const trainBtn = document.getElementById('btn-train-weak');
  const weak = getWeakTags(history);

  if (trainBtn) trainBtn.hidden = weak.length === 0;

  if (!weak.length) {
    list.innerHTML = '<li class="empty-state">Nenhum ponto fraco identificado (mín. 2 questões por tag)</li>';
    return;
  }

  list.innerHTML = weak.map(w => {
    const pct = Math.round(w.accuracy * 100);
    const rateClass = pct < 40 ? 'low' : pct < 70 ? 'medium' : 'high';
    return `
      <li class="weak-item">
        <span class="weak-tag">#${utils.escapeHtml(w.tag)}</span>
        <span class="weak-rate ${rateClass}">${w.correct}/${w.total} (${pct}%)</span>
        <span class="weak-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="#${utils.escapeHtml(w.tag)}">
          <span style="width:${pct}%"></span>
        </span>
      </li>`;
  }).join('');
}
