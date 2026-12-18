/* Performance Screen UI */

import { store } from '../state.js';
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

export function initPerformance() {
  renderPerformance();

  if (!bound) {
    bound = true;
    // Re-render on history changes (uma única assinatura)
    store.subscribe((prop) => {
      if (prop === 'history') renderPerformance();
    });
    window.addEventListener('resize', () => {
      if (store.state.currentScreen === 'performance') renderPerformance();
    });
  }
}

function renderPerformance() {
  const history = validHistory();
  const goal = weeklyGoal();

  if (!history.length) {
    document.getElementById('perf-avg').textContent = '—';
    document.getElementById('streak-days').textContent = '0';
    document.getElementById('weekly-done').textContent = '0';
    document.getElementById('weekly-goal').textContent = goal;
    document.getElementById('streak-progress').max = STREAK_GOAL;
    document.getElementById('streak-progress').value = 0;
    document.getElementById('weekly-progress').max = goal;
    document.getElementById('weekly-progress').value = 0;
    document.getElementById('weak-list').innerHTML = '<li class="empty-state">Faça simulados para ver pontos fracos</li>';
    charts.drawEvolution(document.getElementById('chart-evolution'), []);
    charts.drawRadar(document.getElementById('radar-container'), {}, store.state.subjects, '—');
    charts.drawHeatmap(document.getElementById('heatmap'), []);
    return;
  }

  // Overall average over entries that actually carry a numeric score
  const scored = history.filter(h => typeof h.score === 'number');
  const avg = scored.length ? scored.reduce((sum, h) => sum + h.score, 0) / scored.length : 0;
  document.getElementById('perf-avg').textContent = scored.length ? avg.toFixed(1) : '—';

  // Evolution chart
  charts.drawEvolution(document.getElementById('chart-evolution'), history);

  // Radar chart
  const subjectStats = utils.groupBySubject(history);
  charts.drawRadar(document.getElementById('radar-container'), subjectStats, store.state.subjects, scored.length ? avg.toFixed(1) : '—');

  // Heatmap
  charts.drawHeatmap(document.getElementById('heatmap'), history);

  // Weak areas (tags with lowest accuracy)
  renderWeakAreas(history);

  // Goals
  const streak = utils.getStreak(history);
  const weekly = utils.getWeeklyCount(history);

  document.getElementById('streak-days').textContent = streak;
  document.getElementById('streak-progress').max = STREAK_GOAL;
  document.getElementById('streak-progress').value = Math.min(streak, STREAK_GOAL);

  document.getElementById('weekly-done').textContent = weekly;
  document.getElementById('weekly-goal').textContent = goal;
  document.getElementById('weekly-progress').max = goal;
  document.getElementById('weekly-progress').value = Math.min(weekly, goal);
}

function renderWeakAreas(history) {
  // Collect all tags from answered questions
  const tagStats = {};
  
  history.forEach(session => {
    if (!session.answers || !session.questions) return;
    session.answers.forEach((answer, i) => {
      if (!answer) return;
      const question = session.questions[i];
      if (!question?.tags) return;
      
      question.tags.forEach(tag => {
        if (!tagStats[tag]) tagStats[tag] = { total: 0, correct: 0 };
        tagStats[tag].total++;
        if (answer.correct) tagStats[tag].correct++;
      });
    });
  });

  // Sort by accuracy (lowest first), filter min 2 questions
  const weak = Object.entries(tagStats)
    .filter(([, data]) => data.total >= 2)
    .map(([tag, data]) => ({
      tag,
      total: data.total,
      correct: data.correct,
      accuracy: data.correct / data.total
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 5);

  const list = document.getElementById('weak-list');
  if (!weak.length) {
    list.innerHTML = '<li class="empty-state">Nenhum ponto fraco identificado (mín. 2 questões por tag)</li>';
    return;
  }

  list.innerHTML = weak.map(w => {
    const pct = Math.round(w.accuracy * 100);
    const rateClass = pct < 40 ? 'low' : pct < 70 ? 'medium' : 'high';
    return `
      <li>
        <span class="weak-tag">#${w.tag}</span>
        <span class="weak-rate ${rateClass}">${w.correct}/${w.total} (${pct}%)</span>
      </li>
    `;
  }).join('');
}
