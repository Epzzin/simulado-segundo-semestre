/* State Management - Simple Proxy-based reactive store */

import { storage } from './storage.js';

export const createStore = (initialState = {}) => {
  const listeners = new Set();
  const state = new Proxy(initialState, {
    set(target, prop, value) {
      const oldValue = target[prop];
      if (oldValue === value) return true;
      target[prop] = value;
      listeners.forEach(fn => fn(prop, value, oldValue));
      return true;
    },
    deleteProperty(target, prop) {
      const oldValue = target[prop];
      delete target[prop];
      listeners.forEach(fn => fn(prop, undefined, oldValue));
      return true;
    }
  });

  return {
    get state() { return state; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    set(partial) { Object.assign(state, partial); },
    reset() { Object.keys(state).forEach(k => delete state[k]); Object.assign(state, initialState); }
  };
};

// Initial App State
export const initialState = {
  // App
  theme: 'system',
  fontFamily: 'system',
  fontSize: 16,
  reduceMotion: false,
  focusVisible: true,
  screenReader: true,
  highContrast: false,

  // Simulator settings
  shuffleDefault: false,
  shuffleAlternatives: false,
  weeklyGoal: 3,
  showTimer: true,
  soundEnabled: true,
  vibrateEnabled: true,

  // Scoring
  scoreCorrect: 10,
  scoreWrong: -2,
  scoreSkip: 0,
  scoreHint: -10,

  // Subjects (populated from data)
  subjects: {},
  selectedSubjects: [],

  // Current Simulator Session
  session: null,
  currentQuestionIndex: 0,
  answers: [],
  questionStartTime: 0,
  totalTime: 0,
  hintsUsed: new Set(),
  skippedQuestions: new Set(),

  // UI
  currentScreen: 'home',
  modalOpen: null,
  toastQueue: [],
  installDismissed: false,

  // History & Performance
  history: [],
  statsCache: null
};

export const store = createStore(initialState);

// The router (app.js) registers itself here, so any module can call
// actions.navigate('screen') and actually change the visible screen.
// Before, navigate() only wrote to the store and the UI never changed.
let navigateHandler = null;
export function setNavigateHandler(fn) {
  navigateHandler = fn;
}

// Derived state helpers
export const selectors = {
  getSelectedSubjects: (state) => state.selectedSubjects,
  getSessionScore: (state) => {
    if (!state.session || !state.answers.length) return null;
    return calculateScore(state);
  },
  getFilteredHistory: (state, filters) => {
    let result = [...state.history].sort((a, b) => new Date(b.date) - new Date(a.date));
    if (filters.subject) result = result.filter(s => Array.isArray(s.subjects) && s.subjects.includes(filters.subject));
    if (filters.period) {
      const now = new Date();
      const cutoff = new Date();
      if (filters.period === 'week') cutoff.setDate(now.getDate() - 7);
      else if (filters.period === 'month') cutoff.setMonth(now.getMonth() - 1);
      else if (filters.period === 'year') cutoff.setFullYear(now.getFullYear() - 1);
      result = result.filter(s => new Date(s.date) >= cutoff);
    }
    return result;
  }
};

// Scoring calculation
// Nota 0-10 = pontos obtidos / teto de acertos. Tempo NÃO entra na nota
// (serve só como informação de desempenho: avgTime/totalTime).
function calculateScore(state) {
  const { session, answers, scoreCorrect, scoreWrong, scoreSkip, scoreHint } = state;
  if (!session) return null;

  let totalPoints = 0;
  let maxPossible = 0;
  let correct = 0, wrong = 0, skipped = 0, hintsUsed = 0;
  let totalTime = 0;
  let answered = 0;

  session.questions.forEach((q, i) => {
    maxPossible += scoreCorrect;

    const answer = answers[i];
    if (!answer) return;

    answered++;
    totalTime += answer.time || 0;

    if (answer.skipped) {
      skipped++;
      totalPoints += scoreSkip;
    } else if (answer.correct) {
      correct++;
      totalPoints += scoreCorrect;
    } else {
      wrong++;
      totalPoints += scoreWrong;
    }

    if (answer.usedHint) {
      hintsUsed++;
      totalPoints += scoreHint;
    }
  });

  const capped = Math.max(0, Math.min(maxPossible, totalPoints));
  const finalScore = maxPossible > 0 ? (capped / maxPossible) * 10 : 0;
  const avgTime = answered ? totalTime / answered : 0;

  return {
    score: Math.round(finalScore * 10) / 10,
    rawPoints: Math.round(capped),
    maxPoints: Math.round(maxPossible),
    percentage: maxPossible > 0 ? Math.round((capped / maxPossible) * 100) : 0,
    correct,
    wrong,
    skipped,
    hintsUsed,
    avgTime: Math.round(avgTime),
    totalTime: Math.round(totalTime),
    bySubject: getSubjectBreakdown(session, answers)
  };
}

function getSubjectBreakdown(session, answers) {
  const breakdown = {};
  session.questions.forEach((q, i) => {
    const ans = answers[i];
    if (!breakdown[q.materia]) breakdown[q.materia] = { total: 0, correct: 0, skipped: 0 };
    breakdown[q.materia].total++;
    if (ans?.correct) breakdown[q.materia].correct++;
    if (ans?.skipped) breakdown[q.materia].skipped++;
  });
  return breakdown;
}

// Actions
export const actions = {
  setTheme: (theme) => store.set({ theme }),
  setFontFamily: (font) => store.set({ fontFamily: font }),
  setFontSize: (size) => store.set({ fontSize: size }),
  setReduceMotion: (v) => store.set({ reduceMotion: v }),
  setFocusVisible: (v) => store.set({ focusVisible: v }),
  setScreenReader: (v) => store.set({ screenReader: v }),
  setHighContrast: (v) => store.set({ highContrast: v }),

  setShuffleDefault: (v) => store.set({ shuffleDefault: v }),
  setShuffleAlternatives: (v) => store.set({ shuffleAlternatives: v === true }),
  setWeeklyGoal: (v) => {
    const n = Math.floor(Number(v));
    store.set({ weeklyGoal: Number.isFinite(n) ? Math.min(14, Math.max(1, n)) : 3 });
  },
  setShowTimer: (v) => store.set({ showTimer: v }),
  setSoundEnabled: (v) => store.set({ soundEnabled: v }),
  setVibrateEnabled: (v) => store.set({ vibrateEnabled: v }),

  setScoreCorrect: (v) => store.set({ scoreCorrect: v }),
  setScoreWrong: (v) => store.set({ scoreWrong: v }),
  setScoreSkip: (v) => store.set({ scoreSkip: v }),
  setScoreHint: (v) => store.set({ scoreHint: v }),

  setSubjects: (subjects) => {
    // Só matérias com banco de questões válido entram na seleção.
    const valid = Object.fromEntries(
      Object.entries(subjects || {}).filter(([, s]) => s && Array.isArray(s.questions))
    );
    store.set({ subjects: valid, selectedSubjects: Object.keys(valid) });
  },
  toggleSubject: (id) => {
    const sel = [...store.state.selectedSubjects];
    const idx = sel.indexOf(id);
    if (idx >= 0) sel.splice(idx, 1);
    else sel.push(id);
    store.set({ selectedSubjects: sel });
  },
  setAllSubjects: (enabled) => {
    const all = Object.keys(store.state.subjects);
    store.set({ selectedSubjects: enabled ? all : [] });
  },

  navigate: (screen) => {
    if (navigateHandler) navigateHandler(screen);
    else store.set({ currentScreen: screen });
  },
  openModal: (name) => {
    const dialog = document.getElementById(`modal-${name}`);
    if (dialog && !dialog.open) dialog.showModal();
    store.set({ modalOpen: name });
  },
  closeModal: () => {
    document.querySelectorAll('dialog.modal[open]').forEach(d => d.close());
    store.set({ modalOpen: null });
  },

  showToast: (message, type = 'info') => {
    const id = Date.now() + Math.random();
    store.set({ toastQueue: [...store.state.toastQueue, { id, message, type }] });
    setTimeout(() => actions.dismissToast(id), 4000);
  },
  dismissToast: (id) => store.set({ toastQueue: store.state.toastQueue.filter(t => t.id !== id) }),

  dismissInstall: () => store.set({ installDismissed: true }),

  startSession: (config) => {
    const selectedIds = store.state.selectedSubjects;
    const questions = [];
    selectedIds.forEach(id => {
      const subj = store.state.subjects[id];
      if (!subj?.questions?.length) return;
      questions.push(...subj.questions.map(q => cloneQuestion(q, id)));
    });
    if (!questions.length) {
      actions.showToast('Nenhuma questão disponível. Selecione outra matéria.', 'warning');
      return false;
    }
    return startWithQuestions(questions, config);
  },

  // Performance shortcuts: train one subject or only weak-tag questions.
  trainSubject: (id) => {
    const subj = store.state.subjects[id];
    if (!subj?.questions?.length) {
      actions.showToast('Sem questões nesta matéria', 'warning');
      return false;
    }
    const ok = startWithQuestions(subj.questions.map(q => cloneQuestion(q, id)), trainingConfig());
    if (ok) actions.navigate('simulator');
    return ok;
  },

  trainWeakTags: (tags) => {
    const wanted = new Set(tags || []);
    if (!wanted.size) return false;
    const questions = [];
    Object.values(store.state.subjects || {}).forEach(subj => {
      (subj.questions || []).forEach(q => {
        if ((q.tags || []).some(t => wanted.has(t))) questions.push(cloneQuestion(q, subj.id));
      });
    });
    if (!questions.length) {
      actions.showToast('Sem questões destes pontos fracos no banco', 'warning');
      return false;
    }
    const ok = startWithQuestions(questions, trainingConfig(), { focusTags: [...wanted] });
    if (ok) actions.navigate('simulator');
    return ok;
  },

  answerQuestion: (questionId, answerLetter, time, usedHint = false, skipped = false) => {
    const { session, currentQuestionIndex, answers, hintsUsed, skippedQuestions } = store.state;
    if (!session) return;

    const question = session.questions[currentQuestionIndex];
    const correct = !skipped && answerLetter === question.correta;

    const newAnswers = [...answers];
    newAnswers[currentQuestionIndex] = {
      questionId,
      answer: answerLetter,
      correct,
      time,
      usedHint,
      skipped,
      materia: question.materia
    };

    const newHints = new Set(hintsUsed);
    if (usedHint) newHints.add(questionId);

    const newSkipped = new Set(skippedQuestions);
    if (skipped) newSkipped.add(questionId);

    store.set({
      answers: newAnswers,
      hintsUsed: newHints,
      skippedQuestions: newSkipped,
      totalTime: store.state.totalTime + time
    });
  },

  nextQuestion: () => {
    const { session, currentQuestionIndex } = store.state;
    if (!session) return;
    if (currentQuestionIndex < session.questions.length - 1) {
      store.set({
        currentQuestionIndex: currentQuestionIndex + 1,
        questionStartTime: Date.now()
      });
    }
  },

  useHint: (questionId) => {
    const { hintsUsed } = store.state;
    const newHints = new Set(hintsUsed);
    newHints.add(questionId);
    store.set({ hintsUsed: newHints });
  },

  saveSession: ({ silent = false, redirect = true } = {}) => {
    const { session, answers, totalTime, hintsUsed, skippedQuestions, scoreCorrect, scoreWrong, scoreSkip, scoreHint } = store.state;
    if (!session) return null;

    if (session.saved) {
      if (!silent) actions.showToast('Este simulado já está no histórico', 'info');
      return null;
    }

    // Marca antes de gravar para impedir duplicata em duplo toque.
    store.set({ session: { ...session, saved: true } });

    const scoreData = calculateScore({
      ...store.state,
      session,
      answers,
      totalTime,
      hintsUsed,
      skippedQuestions,
      scoreCorrect,
      scoreWrong,
      scoreSkip,
      scoreHint
    });

    const historyEntry = {
      ...session,
      saved: true,
      answers,
      totalTime,
      hintsUsed: Array.from(hintsUsed),
      skippedQuestions: Array.from(skippedQuestions),
      score: scoreData?.score || 0,
      scoreDetails: scoreData
    };

    const history = [historyEntry, ...store.state.history].slice(0, 500);
    store.set({ history, statsCache: null });
    storage.saveHistory(history);

    if (!silent) {
      actions.showToast(`Simulado salvo! Nota: ${scoreData?.score ?? '—'}`, 'success');
    }
    if (!silent && redirect) actions.navigate('history');

    return historyEntry;
  },

  deleteHistoryEntry: (id) => {
    const history = store.state.history.filter(h => h.id !== id);
    store.set({ history, statsCache: null });
    storage.saveHistory(history);
  },

  clearHistory: () => {
    store.set({ history: [], statsCache: null });
    storage.clearHistory();
    actions.showToast('Histórico limpo', 'info');
  },

  retryErrors: () => {
    const { session, answers } = store.state;
    if (!session) return;
    const errorIds = answers.filter(a => a && !a.correct && !a.skipped).map(a => a.questionId);
    if (!errorIds.length) {
      actions.showToast('Nenhum erro para refazer', 'info');
      return;
    }
    const errorQuestions = session.questions.filter(q => errorIds.includes(q.id));
    const newSession = {
      ...session,
      id: `sim-${Date.now()}`,
      date: new Date().toISOString(),
      questions: errorQuestions,
      retryOf: session.id,
      startedAt: Date.now(),
      saved: false
    };
    delete newSession.score;
    delete newSession.scoreDetails;
    store.set({
      session: newSession,
      currentQuestionIndex: 0,
      answers: new Array(errorQuestions.length).fill(null),
      questionStartTime: Date.now(),
      totalTime: 0,
      hintsUsed: new Set(),
      skippedQuestions: new Set()
    });
    actions.navigate('simulator');
  }
};


// Clone alternatives/explanation: shuffling must never mutate the bank.
function cloneQuestion(q, materia) {
  return {
    ...q,
    materia,
    alternativas: (q.alternativas || []).map(a => ({ ...a })),
    explicacao: q.explicacao
      ? { ...q.explicacao, por_que_erradas: q.explicacao.por_que_erradas ? { ...q.explicacao.por_que_erradas } : q.explicacao.por_que_erradas }
      : q.explicacao
  };
}

function trainingConfig() {
  return {
    shuffle: store.state.shuffleDefault === true,
    shuffleAlternatives: store.state.shuffleAlternatives === true,
    timer: store.state.showTimer !== false,
    qty: 'all'
  };
}

function startWithQuestions(rawQuestions, config, extra = {}) {
  const { shuffle = false, shuffleAlternatives = false, timer = true, qty = 'all' } = config || {};
  let questions = [...rawQuestions];

  if (shuffleAlternatives) {
    questions = questions.map(shuffleQuestionAlternatives);
  }
  if (shuffle) questions = shuffleArray(questions);

  if (qty !== 'all') {
    if (qty === 'random') {
      const total = Math.min(questions.length, Math.floor(Math.random() * 11) + 10);
      questions = shuffleArray(questions).slice(0, total);
    } else {
      const perSubject = parseInt(qty) || 5;
      const bySubject = {};
      questions.forEach(q => {
        if (!bySubject[q.materia]) bySubject[q.materia] = [];
        bySubject[q.materia].push(q);
      });
      questions = Object.values(bySubject).flatMap(arr => arr.slice(0, perSubject));
    }
  }

  if (!questions.length) {
    actions.showToast('Não foi possível montar o simulado.', 'error');
    return false;
  }

  const sessionSubjects = [...new Set(questions.map(q => q.materia))];
  const session = {
    id: `sim-${Date.now()}`,
    date: new Date().toISOString(),
    subjects: sessionSubjects,
    shuffle,
    shuffleAlternatives,
    qty,
    timer,
    questions,
    startedAt: Date.now(),
    ...extra
  };

  store.set({
    session,
    currentQuestionIndex: 0,
    answers: new Array(questions.length).fill(null),
    questionStartTime: Date.now(),
    totalTime: 0,
    hintsUsed: new Set(),
    skippedQuestions: new Set()
  });

  return true;
}

// Utils
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ALT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Shuffle ONE question's alternatives and relabel A..E in the new order.
// The correct letter and every per-alternative explanation follow their text.
function shuffleQuestionAlternatives(question) {
  const shuffled = shuffleArray(question.alternativas || []);
  const relabel = {};
  const alternativas = shuffled.map((alt, i) => {
    const newLetter = ALT_LETTERS[i];
    relabel[alt.letra] = newLetter;
    return { ...alt, letra: newLetter };
  });

  let explicacao = question.explicacao;
  if (explicacao) {
    let porQueErradas = explicacao.por_que_erradas;
    if (porQueErradas) {
      const remapped = {};
      Object.entries(porQueErradas).forEach(([oldLetter, text]) => {
        if (relabel[oldLetter]) remapped[relabel[oldLetter]] = text;
      });
      porQueErradas = remapped;
    }
    explicacao = {
      ...explicacao,
      correta: relabel[explicacao.correta] || explicacao.correta,
      por_que_erradas: porQueErradas
    };
  }

  return {
    ...question,
    alternativas,
    correta: relabel[question.correta] || question.correta,
    explicacao
  };
}
