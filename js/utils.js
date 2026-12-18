/* Utility Functions */

import { store } from './state.js';

export const utils = {
  // Format date for display
  formatDate(isoString, options = {}) {
    const date = new Date(isoString);
    const defaultOpts = {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...options
    };
    return date.toLocaleDateString('pt-BR', defaultOpts);
  },

  // Format relative time (e.g., "2h atrás")
  formatRelative(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'agora mesmo';
    if (diffMins < 60) return `${diffMins}min atrás`;
    if (diffHours < 24) return `${diffHours}h atrás`;
    if (diffDays < 7) return `${diffDays}d atrás`;
    return utils.formatDate(isoString, { hour: undefined, minute: undefined });
  },

  // Format time as MM:SS
  formatTime(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  },

  // Format time as H:MM:SS for long sessions
  formatLongTime(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m}:${s.toString().padStart(2, '0')}`;
  },

  // Local calendar day key (YYYY-MM-DD) — nunca UTC: sessão à noite em
  // UTC-3 não pode cair no dia seguinte no streak/heatmap.
  getLocalDayKey(input = new Date()) {
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return null;
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
  },

  // Get day key for heatmap (YYYY-MM-DD, local)
  getDayKey(date = new Date()) {
    return utils.getLocalDayKey(date);
  },

  // Get week start (Monday)
  getWeekStart(date = new Date()) {
    const d = new Date(date);
    const day = d.getDay(); // 0 = Sunday
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
    d.setDate(diff);
    d.setHours(0, 0, 0, 0);
    return d;
  },

  // Generate array of dates for heatmap (last 52 weeks)
  getHeatmapDays() {
    const days = [];
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - 364); // 52 weeks
    start.setHours(0, 0, 0, 0);

    for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
      days.push(utils.getDayKey(d));
    }
    return days;
  },

  // Group history by subject for stats. Per-subject performance comes from
  // scoreDetails.bySubject (correct/total of THAT subject); the whole-session
  // score is only a fallback for legacy entries without the breakdown.
  groupBySubject(history) {
    const result = {};
    (history || []).forEach(session => {
      if (!session || typeof session !== 'object') return;
      const bySubject = session.scoreDetails?.bySubject;
      const ids = Array.isArray(session.subjects) && session.subjects.length
        ? session.subjects
        : (bySubject && typeof bySubject === 'object' ? Object.keys(bySubject) : []);

      ids.forEach(subj => {
        if (!result[subj]) {
          result[subj] = { sessions: 0, totalScore: 0, totalQuestions: 0, correct: 0, subjectScoreSum: 0, subjectScoreCount: 0 };
        }
        const r = result[subj];
        r.sessions++;
        r.totalScore += typeof session.score === 'number' ? session.score : 0;

        const bs = bySubject?.[subj];
        if (bs && bs.total > 0) {
          r.totalQuestions += bs.total;
          r.correct += bs.correct || 0;
          r.subjectScoreSum += ((bs.correct || 0) / bs.total) * 10;
          r.subjectScoreCount++;
        } else if (session.scoreDetails) {
          const sd = session.scoreDetails;
          r.totalQuestions += (sd.correct || 0) + (sd.wrong || 0) + (sd.skipped || 0);
          r.correct += sd.correct || 0;
        }
      });
    });

    Object.keys(result).forEach(subj => {
      const r = result[subj];
      r.avgScore = r.subjectScoreCount
        ? Math.round((r.subjectScoreSum / r.subjectScoreCount) * 10) / 10
        : (r.sessions ? Math.round((r.totalScore / r.sessions) * 10) / 10 : 0);
      r.accuracy = r.totalQuestions ? Math.round((r.correct / r.totalQuestions) * 100) : 0;
    });
    return result;
  },

  // Get streak (consecutive days with activity). The streak stays alive
  // through today even if today's session has not happened yet.
  getStreak(history) {
    if (!history?.length) return 0;
    const days = new Set(
      history.map(h => utils.getLocalDayKey(h?.date)).filter(Boolean)
    );
    if (!days.size) return 0;

    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    if (!days.has(utils.getLocalDayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1); // not studied today yet — streak counts until yesterday
    }

    let streak = 0;
    while (days.has(utils.getLocalDayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  },

  // Get weekly count (local Monday start)
  getWeeklyCount(history) {
    const weekStart = utils.getWeekStart();
    return (history || []).filter(h => {
      const t = new Date(h?.date).getTime();
      return !Number.isNaN(t) && t >= weekStart.getTime();
    }).length;
  },

  // Vibrate (if supported and enabled)
  vibrate(pattern = [50]) {
    if (navigator.vibrate && store.state.vibrateEnabled) {
      navigator.vibrate(pattern);
    }
  },

  // Play sound (using Web Audio API for simplicity)
  playSound(type) {
    if (!store.state.soundEnabled) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    switch (type) {
      case 'correct':
        osc.frequency.value = 523.25; // C5
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
        break;
      case 'wrong':
        osc.frequency.value = 261.63; // C4
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
        break;
      case 'hint':
        osc.frequency.value = 392.00; // G4
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
        break;
      case 'complete':
        [523.25, 659.25, 783.99].forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.connect(g);
          g.connect(ctx.destination);
          o.frequency.value = freq;
          g.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.1);
          g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + i * 0.1 + 0.2);
          o.start(ctx.currentTime + i * 0.1);
          o.stop(ctx.currentTime + i * 0.1 + 0.2);
        });
        break;
    }
  },

  // Share result (Web Share API or fallback)
  async shareResult(scoreData, session) {
    const text = `🏆 Simulado 2º Semestre\nNota: ${scoreData.score}/10\nAcertos: ${scoreData.correct} | Erros: ${scoreData.wrong} | Pulados: ${scoreData.skipped}\nTempo: ${utils.formatTime(scoreData.totalTime)}`;
    
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Meu resultado', text });
        return true;
      } catch {}
    }
    
    // Fallback: copy to clipboard
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {}
    
    return false;
  },

  // Escape HTML
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
};
