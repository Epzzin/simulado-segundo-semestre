/* Simulator Screen UI */

import { store, actions, selectors } from '../state.js';
import { scoring } from '../scoring.js';
import { utils } from '../utils.js';

let timerInterval = null;
let questionStartTime = 0;
let bound = false;
let unsubscribe = null;

export function initSimulator() {
  const session = store.state.session;
  if (!session?.questions?.length) {
    actions.navigate('home');
    return;
  }

  // Per-session timer option (falls back to the saved preference)
  const timerEl = document.getElementById('sim-timer');
  timerEl.hidden = !(session.timer ?? store.state.showTimer);

  // Render first question
  renderQuestion();

  if (!bound) {
    bound = true;

    // Event listeners (elementos são estáticos: bind só na primeira vez)
    document.getElementById('btn-hint').addEventListener('click', showHint);
    document.getElementById('btn-skip').addEventListener('click', skipQuestion);
    document.getElementById('btn-confirm').addEventListener('click', confirmAnswer);
    document.getElementById('btn-next').addEventListener('click', nextQuestion);
    document.getElementById('btn-hint-confirm').addEventListener('click', useHint);
    document.getElementById('btn-hint-cancel').addEventListener('click', () => actions.closeModal());

    // Modal backdrop clicks
    document.getElementById('modal-hint').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) actions.closeModal();
    });
    document.querySelector('#modal-hint .modal-close').addEventListener('click', () => actions.closeModal());

    // Feedback overlay
    document.getElementById('feedback-overlay').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) nextQuestion();
    });
  }

  // Keyboard shortcuts: cleanupSimulator remove, então re-registra a cada visita
  document.removeEventListener('keydown', handleKeydown);
  document.addEventListener('keydown', handleKeydown);

  // Store subscription: garante uma só (re-assina a cada visita)
  if (unsubscribe) unsubscribe();
  unsubscribe = store.subscribe((prop) => {
    if (prop === 'currentQuestionIndex' || prop === 'session') {
      renderQuestion();
    }
    if (prop === 'showTimer') {
      timerEl.hidden = !(store.state.session?.timer ?? store.state.showTimer);
    }
  });

  // Start timer
  startTimer();
}

function handleKeydown(e) {
  if (store.state.currentScreen !== 'simulator') return;
  if (store.state.modalOpen || document.getElementById('feedback-overlay').classList.contains('hidden') === false) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
  if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return; // native activation, no double action

  // 1-5 or A-E for alternatives
  if (e.key >= '1' && e.key <= '5') {
    const alternatives = document.querySelectorAll('.alternative input');
    const idx = parseInt(e.key) - 1;
    if (alternatives[idx]) {
      alternatives[idx].checked = true;
      alternatives[idx].dispatchEvent(new Event('change'));
    }
  } else if (e.key.toLowerCase() >= 'a' && e.key.toLowerCase() <= 'e') {
    const letter = e.key.toUpperCase();
    const alternatives = document.querySelectorAll('.alternative input');
    alternatives.forEach(a => {
      if (a.value === letter) {
        a.checked = true;
        a.dispatchEvent(new Event('change'));
      }
    });
  } else if (e.key === 'Enter') {
    // Confirm if alternative selected
    const checked = document.querySelector('.alternative input:checked');
    if (checked) confirmAnswer();
  } else if (e.key === ' ') {
    // Space = skip
    e.preventDefault();
    skipQuestion();
  } else if (e.key === 'h' || e.key === 'H') {
    // H = hint
    showHint();
  }
}

function renderQuestion() {
  const { session, currentQuestionIndex, answers, hintsUsed, skippedQuestions } = store.state;
  if (!session || !session.questions.length) return;

  const question = session.questions[currentQuestionIndex];
  const answer = answers[currentQuestionIndex];
  const isAnswered = !!answer;

  // Update header
  document.getElementById('sim-counter').textContent = `${currentQuestionIndex + 1} / ${session.questions.length}`;
  const progress = ((currentQuestionIndex + 1) / session.questions.length) * 100;
  document.getElementById('progress-fill').style.width = `${progress}%`;
  const progressBar = document.getElementById('sim-progress');
  if (progressBar) {
    progressBar.setAttribute('aria-valuenow', Math.round(progress));
    progressBar.setAttribute('aria-valuetext', `${currentQuestionIndex + 1} de ${session.questions.length}`);
  }
  const srStatus = document.getElementById('sim-sr-status');
  if (srStatus) {
    const subjName = store.state.subjects[question.materia]?.nome || question.materia;
    srStatus.textContent = `Questão ${currentQuestionIndex + 1} de ${session.questions.length}: ${subjName}`;
  }

  // Subject badge
  const subjMeta = store.state.subjects[question.materia];
  const badge = document.getElementById('sim-subject-badge');
  badge.textContent = `${subjMeta?.icone || '📚'} ${subjMeta?.nome || question.materia}`;
  badge.style.background = `var(--primary-light)`;
  badge.style.color = `var(--primary)`;

  // Question
  document.getElementById('q-number').textContent = `Questão ${currentQuestionIndex + 1}`;
  document.getElementById('q-text').textContent = question.enunciado;

  // Difficulty
  const diffEl = document.getElementById('q-difficulty');
  if (question.dificuldade) {
    diffEl.textContent = question.dificuldade.charAt(0).toUpperCase() + question.dificuldade.slice(1);
    diffEl.dataset.diff = question.dificuldade;
    diffEl.hidden = false;
  } else {
    diffEl.hidden = true;
  }

  // Alternatives
  const altContainer = document.getElementById('alternatives');
  altContainer.innerHTML = question.alternativas.map((alt, i) => `
    <label class="alternative ${isAnswered && answer.answer === alt.letra ? 'selected' : ''} ${isAnswered && answer.skipped ? 'skipped' : ''}" data-letter="${alt.letra}">
      <input type="radio" name="answer" value="${alt.letra}" ${isAnswered && answer.answer === alt.letra ? 'checked' : ''} ${isAnswered ? 'disabled' : ''} aria-label="Alternativa ${alt.letra}">
      <span class="alternative-letter">${alt.letra}</span>
      <span class="alternative-text">${utils.escapeHtml(alt.texto)}</span>
    </label>
  `).join('');

  // Add click listeners
  altContainer.querySelectorAll('.alternative').forEach(label => {
    label.addEventListener('click', () => {
      if (isAnswered) return;
      const input = label.querySelector('input');
      input.checked = true;
      input.dispatchEvent(new Event('change'));
    });
    label.querySelector('input').addEventListener('change', (e) => {
      if (isAnswered) return;
      altContainer.querySelectorAll('.alternative').forEach(l => l.classList.remove('selected'));
      label.classList.add('selected');
    });
  });

  // Update buttons
  const btnConfirm = document.getElementById('btn-confirm');
  const btnSkip = document.getElementById('btn-skip');
  const btnHint = document.getElementById('btn-hint');

  if (isAnswered) {
    btnConfirm.disabled = true;
    btnConfirm.textContent = answer.skipped ? 'Pulado' : 'Respondido';
    btnSkip.disabled = true;
    btnHint.disabled = true;
    btnHint.classList.add('hidden');
  } else {
    btnConfirm.disabled = false;
    btnConfirm.textContent = 'Confirmar';
    btnSkip.disabled = false;
    btnHint.disabled = false;
    btnHint.classList.remove('hidden');
  }

  // Hint button state
  if (hintsUsed.has(question.id)) {
    btnHint.classList.add('used');
    btnHint.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/></svg><span>Dica usada</span>`;
  } else {
    btnHint.classList.remove('used');
    btnHint.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/></svg><span>Dica</span>`;
  }

  // Hide feedback overlay; every question starts with its explanation minimized.
  document.getElementById('feedback-overlay').classList.add('hidden');
  resetExplanation();

  // Reset question timer
  questionStartTime = Date.now();
}

function startTimer() {
  if (timerInterval) clearInterval(timerInterval);

  const session = store.state.session;
  if (!session) return;
  if (!(session.timer ?? store.state.showTimer)) return;

  const startTime = session.startedAt;
  timerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    document.getElementById('timer-display').textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, 1000);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function getElapsedTime() {
  return Math.floor((Date.now() - questionStartTime) / 1000);
}

function showHint() {
  const { session, currentQuestionIndex, hintsUsed } = store.state;
  if (!session) return;

  const question = session.questions[currentQuestionIndex];
  const hint = scoring.getHint(question);
  
  if (!hint) {
    actions.showToast('Nenhuma dica disponível para esta questão', 'info');
    return;
  }

  document.getElementById('hint-text').textContent = hint;
  const alreadyUsed = hintsUsed.has(question.id);
  document.getElementById('hint-warning').hidden = !alreadyUsed;

  // Costs come from the CURRENT scoring settings, never hardcoded text.
  const cost = Math.abs(Number(store.state.scoreHint) || 0);
  const costValue = document.getElementById('hint-cost-value');
  if (costValue) costValue.textContent = `${cost} ${cost === 1 ? 'ponto' : 'pontos'}`;
  const confirmBtn = document.getElementById('btn-hint-confirm');
  if (confirmBtn) {
    confirmBtn.disabled = alreadyUsed;
    confirmBtn.textContent = alreadyUsed ? 'Dica já usada' : `Usar dica (${store.state.scoreHint} pts)`;
  }
  const hintBtn = document.getElementById('btn-hint');
  if (hintBtn) hintBtn.setAttribute('aria-label', `Pedir dica (${store.state.scoreHint} pts)`);

  actions.openModal('hint');
}

function useHint() {
  const { session, currentQuestionIndex } = store.state;
  if (!session) return;

  const question = session.questions[currentQuestionIndex];
  if (store.state.hintsUsed.has(question.id)) {
    actions.closeModal();
    return; // no double charge: state.useHint keeps a Set, but never re-offer it
  }
  actions.useHint(question.id);
  actions.closeModal();
  
  // Update hint button
  const btnHint = document.getElementById('btn-hint');
  btnHint.classList.add('used');
  btnHint.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/></svg><span>Dica usada</span>`;
  
  utils.vibrate([30, 20, 30]);
  utils.playSound('hint');
}

function skipQuestion() {
  const { session, currentQuestionIndex, answers } = store.state;
  if (!session) return;
  if (answers[currentQuestionIndex]) return;

  const question = session.questions[currentQuestionIndex];
  const time = getElapsedTime();
  
  actions.answerQuestion(question.id, null, time, false, true);
  utils.vibrate([50]);
  // No "wrong" sound on skip: it is neither a hit nor a miss.

  showFeedback(question, null, false, true);
}

function confirmAnswer() {
  const { session, currentQuestionIndex, answers } = store.state;
  if (!session) return;
  if (answers[currentQuestionIndex]) return;

  const checked = document.querySelector('.alternative input:checked');
  if (!checked) {
    actions.showToast('Selecione uma alternativa', 'warning');
    return;
  }

  const question = session.questions[currentQuestionIndex];
  const answerLetter = checked.value;
  const time = getElapsedTime();
  const usedHint = store.state.hintsUsed.has(question.id);
  const correct = scoring.isCorrect(question, answerLetter);

  actions.answerQuestion(question.id, answerLetter, time, usedHint, false);
  
  if (correct) {
    utils.vibrate([30, 20, 30]);
    utils.playSound('correct');
  } else {
    utils.vibrate([100]);
    utils.playSound('wrong');
  }

  showFeedback(question, answerLetter, correct, false);
}

function showFeedback(question, userAnswer, correct, skipped) {
  const overlay = document.getElementById('feedback-overlay');
  const icon = document.getElementById('feedback-icon');
  const title = document.getElementById('feedback-title');
  const explanation = document.getElementById('feedback-explanation');
  const full = document.getElementById('feedback-full');

  resetExplanation();

  if (skipped) {
    icon.className = 'feedback-icon skipped';
    icon.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/></svg>`;
    title.textContent = 'Questão Pulada';
    title.style.color = 'var(--warning)';
  } else if (correct) {
    icon.className = 'feedback-icon correct';
    icon.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>`;
    title.textContent = 'Correto! ✓';
    title.style.color = 'var(--success)';
  } else {
    icon.className = 'feedback-icon incorrect';
    icon.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>`;
    title.textContent = 'Incorreto ✗';
    title.style.color = 'var(--error)';
  }

  // Short explanation
  if (skipped) {
    explanation.textContent = `A resposta correta era: ${question.correta}) ${question.alternativas.find(a => a.letra === question.correta)?.texto || ''}`;
  } else {
    explanation.innerHTML = scoring.getExplanation(question, userAnswer, correct);
  }

  // Full explanation
  full.innerHTML = scoring.getFullExplanation(question);

  const isLast = store.state.currentQuestionIndex >= store.state.session.questions.length - 1;
  document.getElementById('btn-next').textContent = isLast ? 'Ver resultado' : 'Próxima';

  overlay.classList.remove('hidden');
  overlay.querySelector('.feedback-content').focus();
}

function resetExplanation() {
  const details = document.getElementById('feedback-details');
  if (!details) return;
  details.open = false;
  details.removeAttribute?.('open');
}

function nextQuestion() {
  const { session, currentQuestionIndex } = store.state;
  if (!session) return;

  if (currentQuestionIndex < session.questions.length - 1) {
    // store.set dispara a subscription e renderiza a próxima questão.
    actions.nextQuestion();
  } else {
    // Finished — the router opens the result screen (and it autosaves).
    stopTimer();
    actions.navigate('result');
  }
}

// Cleanup on navigation away
export function cleanupSimulator() {
  stopTimer();
  document.removeEventListener('keydown', handleKeydown);
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
}
