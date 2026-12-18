/* Performance Screen UI v2 — one focus action on top, a compact strip,
   weekly evolution, trainable subject bars, weak-tag drill, consistency. */

import { store, actions } from '../state.js';
import { utils } from '../utils.js';
import { charts } from '../charts.js';

let bound = false;
let heatExpanded = false;
let focusAction = { type: 'home' };

const STREAK_GOAL = 7;

const $id = (id) => document.getElementById(id);
const setText = (id, text) => { const el = $id(id); if (el) el.textContent = text; };
const setHidden = (id, hidden) => { const el = $id(id); if (el) el.hidden = hidden; };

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

function overallAccuracy(history) {
  let correct = 0, total = 0;
  history.forEach(h => {
    if (Array.isArray(h.answers)) {
      h.answers.forEach(a => { if (a) { total++; if (a.correct) correct++; } });
    }
  });
  return total ? correct / total : 0;
}

export function initPerformance() {
  renderPerformance();

  if (!bound) {
    bound = true;
    store.subscribe((prop) => {
      if (prop === 'history') renderPerformance();
    });
    // Resize only redraws the canvas (full re-render would lose focus/scroll).
    window.addEventListener('resize', () => {
      if (store.state.currentScreen === 'performance') {
        try { charts.drawEvolution($id('chart-evolution'), validHistory()); } catch {}
      }
    });

    $id('subject-perf-list')?.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-train-subject]');
      if (btn) actions.trainSubject(btn.dataset.trainSubject);
    });
    $id('weak-list')?.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-train-tag]');
      if (btn) actions.trainWeakTags([btn.dataset.trainTag]);
    });
    $id('btn-train-weak')?.addEventListener('click', () => {
      actions.trainWeakTags(getWeakTags(validHistory()).map(w => w.tag));
    });
    $id('btn-heatmap-toggle')?.addEventListener('click', () => {
      heatExpanded = !heatExpanded;
      renderPerformance();
    });
    $id('btn-focus-action')?.addEventListener('click', () => {
      if (focusAction.type === 'weak') actions.trainWeakTags([focusAction.value]);
      else if (focusAction.type === 'subject') actions.trainSubject(focusAction.value);
      else actions.navigate('home');
    });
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
  const empty = history.length === 0;

  // --- Focus hero (the ONE primary action on the screen) ---
  renderFocus(history, { scored, avg, weekly, goal, empty });

  // --- Strip (no card) ---
  setHidden('perf-strip', empty);
  setText('perf-avg', scored.length ? avg.toFixed(1) : '—');
  setText('perf-total', history.length);
  setText('perf-questions', totalQuestions);
  setText('perf-delta', deltaText(history, avg));
  setText('perf-best', best === null ? 'Recorde: —' : `Recorde: ${best.toFixed(1)}`);
  setHidden('perf-evolution-note', !(history.length > 0 && history.length < 3));

  // --- Sections exist only with data ---
  setHidden('perf-evolution-card', empty);
  setHidden('perf-subjects-card', empty);
  setHidden('perf-activity-card', empty);

  // Weak card is hidden entirely when there is nothing weak to work on.
  const weak = getWeakTags(history);
  setHidden('perf-weak-card', empty || weak.length === 0);
  renderWeakAreas(weak);

  if (!empty) {
    renderSubjectBars(history);
    try { charts.drawEvolution($id('chart-evolution'), history); } catch {}
    try { charts.drawHeatmap($id('heatmap'), history, heatExpanded ? 52 : 12); } catch {}
  }

  const toggle = $id('btn-heatmap-toggle');
  if (toggle) toggle.textContent = heatExpanded ? 'Ver últimas 12 semanas' : 'Ver ano completo';

  // --- Consistency goals ---
  const streak = utils.getStreak(history);
  setText('streak-days', streak);
  setText('weekly-done', weekly);
  setText('weekly-goal', goal);
  const streakBar = $id('streak-progress');
  if (streakBar) { streakBar.max = STREAK_GOAL; streakBar.value = Math.min(streak, STREAK_GOAL); }
  const weeklyBar = $id('weekly-progress');
  if (weeklyBar) { weeklyBar.max = goal; weeklyBar.value = Math.min(weekly, goal); }

  // SR summaries
  const activeDays = new Set(history.map(h => utils.getLocalDayKey(h.date)).filter(Boolean)).size;
  setText('heatmap-summary', `${activeDays} dias ativos no histórico`);
  const last = scored.length ? `${avg.toFixed(1)} de média geral` : '';
  setText('perf-evolution-summary', last ? `Evolução semanal. ${last}.` : 'Evolução semanal sem dados ainda.');
}

function deltaText(history, avg) {
  const scored = history.filter(h => typeof h.score === 'number')
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  if (scored.length < 4) return '';
  const last3 = scored.slice(-3).reduce((s, h) => s + h.score, 0) / 3;
  const prev = scored.slice(0, -3);
  const prevAvg = prev.reduce((s, h) => s + h.score, 0) / prev.length;
  const diff = Math.round((last3 - prevAvg) * 10) / 10;
  if (diff === 0) return 'estável';
  return diff > 0 ? `▲ +${diff.toFixed(1)}` : `▼ ${diff.toFixed(1)}`;
}

function subjectName(id) {
  const subj = store.state.subjects?.[id];
  return `${subj?.icone || '📚'} ${subj?.nome || id}`;
}

function renderFocus(history, { scored, avg, weekly, goal, empty }) {
  const eyebrow = $id('perf-focus-eyebrow');
  const title = $id('perf-focus-title');
  const reason = $id('perf-focus-reason');
  const positive = $id('perf-focus-positive');
  const btn = $id('btn-focus-action');
  if (!title || !btn) return;

  if (empty) {
    focusAction = { type: 'home' };
    if (eyebrow) eyebrow.textContent = 'Comece agora';
    title.textContent = 'Faça seu primeiro simulado';
    if (reason) reason.textContent = '30 questões das 6 matérias, com dicas e explicação no fim.';
    btn.textContent = 'Começar';
    if (positive) positive.textContent = '';
    return;
  }

  const avgPct = Math.round(overallAccuracy(history) * 100);
  const weak = getWeakTags(history);
  const stats = utils.groupBySubject(history);
  const studiedSubjects = Object.entries(stats)
    .filter(([, s]) => s.subjectScoreCount > 0 || s.totalQuestions > 0)
    .sort((a, b) => a[1].accuracy - b[1].accuracy);
  const weakestSubject = studiedSubjects[0];
  const strongestSubject = studiedSubjects[studiedSubjects.length - 1];

  if (positive) {
    positive.textContent = strongestSubject && strongestSubject !== weakestSubject
      ? `✓ Também vai bem: ${subjectName(strongestSubject[0]).replace(/^\S+\s/, '')} (${strongestSubject[1].accuracy}%)`
      : '';
  }

  const weakestTag = weak.find(w => w.accuracy < 0.6 && w.total >= 4) || null;
  const daysLeftInWeek = 6 - new Date().getDay();
  const metaAtRisk = weekly < goal && daysLeftInWeek <= 1;

  if (weakestTag) {
    focusAction = { type: 'weak', value: weakestTag.tag };
    if (eyebrow) eyebrow.textContent = 'Foco agora';
    title.textContent = `#${weakestTag.tag}`;
    if (reason) reason.textContent = `${Math.round(weakestTag.accuracy * 100)}% em ${weakestTag.total} questões — abaixo da sua média de ${avgPct}%.`;
    btn.textContent = 'Treinar agora';
  } else if (weakestSubject && weakestSubject[1].accuracy < 65) {
    focusAction = { type: 'subject', value: weakestSubject[0] };
    if (eyebrow) eyebrow.textContent = 'Foco agora';
    title.textContent = subjectName(weakestSubject[0]).replace(/^\S+\s/, '');
    if (reason) reason.textContent = `${weakestSubject[1].accuracy}% em ${weakestSubject[1].totalQuestions} questões — abaixo da sua média de ${avgPct}%.`;
    btn.textContent = 'Treinar agora';
  } else if (metaAtRisk) {
    focusAction = { type: 'home' };
    if (eyebrow) eyebrow.textContent = 'Quase lá';
    title.textContent = 'Complete sua meta semanal';
    if (reason) reason.textContent = `${weekly} de ${goal} simulados esta semana — um hoje fecha a meta.`;
    btn.textContent = 'Fazer simulado agora';
  } else {
    focusAction = { type: 'home' };
    if (eyebrow) eyebrow.textContent = 'Manutenção';
    title.textContent = 'Simulado misto';
    if (reason) reason.textContent = 'Você está bem em tudo — manter o ritmo com um simulado completo.';
    btn.textContent = 'Treinar agora';
  }
}

function renderSubjectBars(history) {
  const list = $id('subject-perf-list');
  const note = $id('perf-unstyled-note');
  if (!list) return;
  const stats = utils.groupBySubject(history);
  const meta = store.state.subjects || {};
  const ids = [...Object.keys(meta), ...Object.keys(stats).filter(id => !(id in meta))];

  if (!ids.length) {
    list.innerHTML = '<li class="empty-state">Matérias ainda não carregadas.</li>';
    if (note) note.hidden = true;
    return;
  }

  const studied = [];
  const unstudied = [];
  ids.forEach(id => {
    const s = stats[id];
    const isStudied = s && (s.subjectScoreCount > 0 || s.totalQuestions > 0);
    (isStudied ? studied : unstudied).push({ id, s });
  });
  studied.sort((a, b) => a.s.accuracy - b.s.accuracy);

  list.innerHTML = studied.map(({ id, s }) => {
    const pct = Math.round(s.avgScore * 10);
    const fillClass = s.accuracy < 50 ? 'low' : s.accuracy < 70 ? 'medium' : 'high';
    return `
      <li class="subject-perf-row">
        <div class="subject-perf-head">
          <span class="subject-perf-name">${utils.escapeHtml(subjectName(id))}</span>
          <span class="subject-perf-score">${s.avgScore.toFixed(1)}</span>
        </div>
        <div class="subject-perf-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${utils.escapeHtml(subjectName(id))}">
          <span class="${fillClass}" style="width:${pct}%"></span>
        </div>
        <div class="subject-perf-meta">
          <span>${s.correct}/${s.totalQuestions} acertos · ${s.sessions} ${s.sessions === 1 ? 'simulado' : 'simulados'}</span>
          <button type="button" class="btn btn-ghost btn-sm subject-perf-train" data-train-subject="${id}">Treinar</button>
        </div>
      </li>`;
  }).join('') || '<li class="empty-state">Nenhuma matéria praticada ainda.</li>';

  if (note) {
    note.hidden = unstudied.length === 0;
    if (unstudied.length) {
      note.textContent = `${unstudied.length} ${unstudied.length === 1 ? 'matéria ainda não praticada' : 'matérias ainda não praticadas'} — comece pela lista acima ou pela tela inicial.`;
    }
  }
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

function renderWeakAreas(weak) {
  const list = $id('weak-list');
  const trainBtn = $id('btn-train-weak');
  const title = $id('perf-weak-title');
  if (!list) return;

  if (trainBtn) trainBtn.hidden = weak.length === 0;

  // Name the card after the weakest subject when we have one.
  if (title) {
    const stats = utils.groupBySubject(validHistory());
    const studied = Object.entries(stats)
      .filter(([, s]) => s.subjectScoreCount > 0 || s.totalQuestions > 0)
      .sort((a, b) => a[1].accuracy - b[1].accuracy);
    title.textContent = studied.length
      ? `Pontos fracos em ${subjectName(studied[0][0]).replace(/^\S+\s/, '')}`
      : 'Pontos fracos';
  }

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
          <span class="${rateClass}" style="width:${pct}%"></span>
        </span>
        <button type="button" class="btn btn-ghost btn-sm weak-train" data-train-tag="${utils.escapeHtml(w.tag)}">Treinar</button>
      </li>`;
  }).join('');
}
