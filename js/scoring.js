/* Scoring Engine - Calculates score, handles hints, time bonuses */

import { store, selectors } from './state.js';

export const scoring = {
  // Cálculo canônico vive em state.js (selectors.getSessionScore).
  // Aqui só delegamos, para não existirem duas fórmulas divergentes.
  calculate() {
    return selectors.getSessionScore(store.state);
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
