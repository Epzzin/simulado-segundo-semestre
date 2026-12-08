/* State Management - Simple Proxy-based reactive store */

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
  shuffleDefault: true,
  showTimer: true,
  soundEnabled: true,
  vibrateEnabled: true,

  // Scoring
  scoreCorrect: 10,
  scoreWrong: -2,
  scoreSkip: 0,
  scoreHint: -10,
  scoreTimeBonus: 50,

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
  drawerOpen: false,
  modalOpen: null,
  toastQueue: [],
  installPrompt: null,
  installDismissed: false,

  // History & Performance
  history: [],
  statsCache: null
};

export const store = createStore(initialState);

// Derived state helpers
export const selectors = {
  getSelectedSubjects: (state) => state.selectedSubjects,
  getSubjects: (state) => state.subjects,
  getCurrentQuestion: (state) => {
    if (!state.session?.questions?.length) return null;
    return state.session.questions[state.currentQuestionIndex];
  },
  getProgress: (state) => {
    if (!state.session?.questions?.length) return 0;
    return ((state.currentQuestionIndex + 1) / state.session.questions.length) * 100;
  },
  getSessionScore: (state) => {
    if (!state.session || !state.answers.length) return null;
    return calculateScore(state);
  },
  isAnswered: (state, qId) => state.answers.some(a => a.questionId === qId),
  getAnswer: (state, qId) => state.answers.find(a => a.questionId === qId),
  getHistory: (state) => state.history,
  getFilteredHistory: (state, filters) => {
    let result = [...state.history].sort((a, b) => new Date(b.date) - new Date(a.date));
    if (filters.subject) result = result.filter(s => s.subjects.includes(filters.subject));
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
function calculateScore(state) {
  const { session, answers, scoreCorrect, scoreWrong, scoreSkip, scoreHint, scoreTimeBonus } = state;
  if (!session) return null;

  let totalPoints = 0;
  let maxPossible = 0;
  let correct = 0, wrong = 0, skipped = 0, hintsUsed = 0;
  let totalTime = 0;

  session.questions.forEach((q, i) => {
    const answer = answers[i];
    const idealTime = q.tempoIdeal || 60;
    maxPossible += scoreCorrect * (1 + scoreTimeBonus / 100);

    if (!answer) return;

    totalTime += answer.time || 0;

    if (answer.skipped) {
      skipped++;
      totalPoints += scoreSkip;
    } else if (answer.correct) {
      correct++;
      const timeBonus = Math.max(0, (idealTime - (answer.time || idealTime)) / idealTime) * (scoreTimeBonus / 100);
      totalPoints += scoreCorrect * (1 + timeBonus);
    } else {
      wrong++;
      totalPoints += scoreWrong;
    }

    if (answer.usedHint) {
      hintsUsed++;
      totalPoints += scoreHint;
    }
  });

  const avgTime = answers.length ? totalTime / answers.length : 0;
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
  setShowTimer: (v) => store.set({ showTimer: v }),
  setSoundEnabled: (v) => store.set({ soundEnabled: v }),
  setVibrateEnabled: (v) => store.set({ vibrateEnabled: v }),

  setScoreCorrect: (v) => store.set({ scoreCorrect: v }),
  setScoreWrong: (v) => store.set({ scoreWrong: v }),
  setScoreSkip: (v) => store.set({ scoreSkip: v }),
  setScoreHint: (v) => store.set({ scoreHint: v }),
  setScoreTimeBonus: (v) => store.set({ scoreTimeBonus: v }),

  setSubjects: (subjects) => store.set({ subjects, selectedSubjects: Object.keys(subjects) }),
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

  navigate: (screen) => store.set({ currentScreen: screen }),
  toggleDrawer: () => store.set({ drawerOpen: !store.state.drawerOpen }),
  closeDrawer: () => store.set({ drawerOpen: false }),
  openModal: (name) => store.set({ modalOpen: name }),
  closeModal: () => store.set({ modalOpen: null }),

  showToast: (message, type = 'info') => {
    const id = Date.now() + Math.random();
    store.set({ toastQueue: [...store.state.toastQueue, { id, message, type }] });
    setTimeout(() => actions.dismissToast(id), 4000);
  },
  dismissToast: (id) => store.set({ toastQueue: store.state.toastQueue.filter(t => t.id !== id) }),

  setInstallPrompt: (e) => store.set({ installPrompt: e }),
  dismissInstall: () => store.set({ installDismissed: true }),

  startSession: (config) => {
    const { shuffle, timer, qty } = config;
    const selectedIds = store.state.selectedSubjects;
    let questions = [];
    selectedIds.forEach(id => {
      const subjQuestions = store.state.subjects[id]?.questions || [];
      questions.push(...subjQuestions.map(q => ({ ...q, materia: id })));
    });

    if (shuffle) questions = shuffleArray(questions);

    if (qty !== 'all') {
      const perSubject = parseInt(qty) || 5;
      if (qty === 'random') {
        const total = Math.floor(Math.random() * 11) + 10; // 10-20
        questions = questions.slice(0, total);
      } else {
        const bySubject = {};
        questions.forEach(q => {
          if (!bySubject[q.materia]) bySubject[q.materia] = [];
          bySubject[q.materia].push(q);
        });
        questions = Object.values(bySubject).flatMap(arr => arr.slice(0, perSubject));
      }
    }

    const session = {
      id: `sim-${Date.now()}`,
      date: new Date().toISOString(),
      subjects: selectedIds,
      shuffle,
      qty,
      questions,
      startedAt: Date.now()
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

  prevQuestion: () => {
    const { currentQuestionIndex } = store.state;
    if (currentQuestionIndex > 0) {
      store.set({ currentQuestionIndex: currentQuestionIndex - 1 });
    }
  },

  useHint: (questionId) => {
    const { hintsUsed } = store.state;
    const newHints = new Set(hintsUsed);
    newHints.add(questionId);
    store.set({ hintsUsed: newHints });
  },

  saveSession: () => {
    const { session, answers, totalTime, hintsUsed, skippedQuestions, scoreCorrect, scoreWrong, scoreSkip, scoreHint, scoreTimeBonus } = store.state;
    if (!session) return;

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
      scoreHint,
      scoreTimeBonus
    });

    const historyEntry = {
      ...session,
      answers,
      totalTime,
      hintsUsed: Array.from(hintsUsed),
      skippedQuestions: Array.from(skippedQuestions),
      score: scoreData?.score || 0,
      scoreDetails: scoreData
    };

    const history = [historyEntry, ...store.state.history].slice(0, 500);
    store.set({ history, statsCache: null });
    actions.showToast(`Simulado salvo! Nota: ${scoreData?.score ?? '—'}`, 'success');
    actions.navigate('history');
  },

  deleteHistoryEntry: (id) => {
    store.set({ history: store.state.history.filter(h => h.id !== id), statsCache: null });
  },

  clearHistory: () => {
    store.set({ history: [], statsCache: null });
    actions.showToast('Histórico limpo', 'info');
  },

  exportHistory: () => {
    return JSON.stringify(store.state.history, null, 2);
  },

  importHistory: (json) => {
    try {
      const data = JSON.parse(json);
      if (Array.isArray(data)) {
        store.set({ history: data, statsCache: null });
        actions.showToast(`${data.length} registros importados`, 'success');
      } else {
        actions.showToast('Formato inválido', 'error');
      }
    } catch {
      actions.showToast('Erro ao importar', 'error');
    }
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
      retryOf: session.id
    };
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

// Utils
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
