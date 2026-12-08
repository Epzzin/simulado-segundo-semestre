/* Scoring Engine - Calculates score, handles hints, time bonuses */

import { store, selectors } from './state.js';

export const scoring = {
  // Calculate score for current session
  calculate() {
    const state = store.state;
    const { session, answers, scoreCorrect, scoreWrong, scoreSkip, scoreHint, scoreTimeBonus } = state;
    if (!session || !answers.length) return null;

    let totalPoints = 0;
    let maxPossible = 0;
    let correct = 0, wrong = 0, skipped = 0, hintsUsed = 0;
    let totalTime = 0;
    const bySubject = {};

    session.questions.forEach((q, i) => {
      const answer = answers[i];
      const idealTime = q.tempoIdeal || 60;
      const maxForQuestion = scoreCorrect * (1 + scoreTimeBonus / 100);
      maxPossible += maxForQuestion;

      if (!answer) return;

      totalTime += answer.time || 0;

      if (answer.skipped) {
        skipped++;
        totalPoints += scoreSkip;
      } else if (answer.correct) {
        correct++;
        const timeRatio = Math.max(0, (idealTime - (answer.time || idealTime)) / idealTime);
        const timeBonus = timeRatio * (scoreTimeBonus / 100);
        totalPoints += scoreCorrect * (1 + timeBonus);
      } else {
        wrong++;
        totalPoints += scoreWrong;
      }

      if (answer.usedHint) {
        hintsUsed++;
        totalPoints += scoreHint;
      }

      // By subject breakdown
      const subj = q.materia;
      if (!bySubject[subj]) bySubject[subj] = { total: 0, correct: 0, skipped: 0, points: 0 };
      bySubject[subj].total++;
      if (answer.correct) bySubject[subj].correct++;
      if (answer.skipped) bySubject[subj].skipped++;
    });

    const avgTime = answers.filter(a => a).length ? totalTime / answers.filter(a => a).length : 0;
    const finalScore = maxPossible > 0 ? Math.max(0, Math.min(10, (totalPoints / maxPossible) * 10)) : 0;

    return {
      score: Math.round(finalScore * 10) / 10,
      rawPoints: Math.round(totalPoints),
      maxPoints: Math.round(maxPossible),
      correct,
      wrong,
      skipped,
      hintsUsed,
      avgTime: Math.round(avgTime),
      totalTime: Math.round(totalTime),
      bySubject,
      percentage: maxPossible > 0 ? Math.round((totalPoints / maxPossible) * 100) : 0
    };
  },

  // Get score color class
  getScoreClass(score) {
    if (score >= 7) return 'excellent';
    if (score >= 5) return 'good';
    if (score >= 3) return 'fair';
    return 'poor';
  },

  // Format time as MM:SS
  formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  },

  // Format time as H:MM:SS for long sessions
  formatLongTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m}:${s.toString().padStart(2, '0')}`;
  },

  // Get hint for a question (random from available)
  getHint(question) {
    if (!question.dicas || !question.dicas.length) return null;
    const idx = Math.floor(Math.random() * question.dicas.length);
    return question.dicas[idx];
  },

  // Check if answer is correct
  isCorrect(question, answerLetter) {
    return answerLetter === question.correta;
  },

  // Get explanation text for feedback
  getExplanation(question, userAnswer, correct) {
    const exp = question.explicacao;
    if (!exp) return 'Explicação não disponível.';

    if (correct) {
      return exp.justificativa || 'Correto!';
    } else {
      const wrongExp = exp.por_que_erradas?.[userAnswer];
      return wrongExp || exp.justificativa || 'Incorreto.';
    }
  },

  // Get full explanation for details panel
  getFullExplanation(question) {
    const exp = question.explicacao;
    if (!exp) return '';

    let html = `<p><strong>Resposta correta: ${exp.correta}</strong></p>`;
    html += `<p>${exp.justificativa}</p>`;
    
    if (exp.por_que_erradas) {
      html += '<p><strong>Por que as outras estão erradas:</strong></p><ul>';
      for (const [letra, texto] of Object.entries(exp.por_que_erradas)) {
        html += `<li><strong>${letra})</strong> ${texto}</li>`;
      }
      html += '</ul>';
    }

    if (exp.referencia) {
      html += `<p class="reference"><em>Referência: ${exp.referencia}</em></p>`;
    }

    return html;
  }
};

// Helper for UI
export function getScoreColor(score) {
  if (score >= 7) return 'var(--success)';
  if (score >= 5) return 'var(--primary)';
  if (score >= 3) return 'var(--warning)';
  return 'var(--error)';
}
