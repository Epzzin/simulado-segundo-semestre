/* Utility Functions */

import { store } from './state.js';

export const utils = {
  // Generate unique ID
  uid() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  },

  // Debounce
  debounce(fn, ms) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  },

  // Throttle
  throttle(fn, ms) {
    let last = 0;
    return (...args) => {
      const now = Date.now();
      if (now - last >= ms) {
        last = now;
        fn(...args);
      }
    };
  },

  // Deep clone
  clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  },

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

  // Get day key for heatmap (YYYY-MM-DD)
  getDayKey(date = new Date()) {
    return date.toISOString().split('T')[0];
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

  // Group history by subject for stats
  groupBySubject(history) {
    const result = {};
    history.forEach(session => {
      session.subjects.forEach(subj => {
        if (!result[subj]) result[subj] = { sessions: 0, totalScore: 0, totalQuestions: 0, correct: 0 };
        result[subj].sessions++;
        result[subj].totalScore += session.score || 0;
        if (session.scoreDetails) {
          result[subj].totalQuestions += session.scoreDetails.correct + session.scoreDetails.wrong + session.scoreDetails.skipped;
          result[subj].correct += session.scoreDetails.correct;
        }
      });
    });
    // Calculate averages
    Object.keys(result).forEach(subj => {
      const r = result[subj];
      r.avgScore = r.sessions ? Math.round((r.totalScore / r.sessions) * 10) / 10 : 0;
      r.accuracy = r.totalQuestions ? Math.round((r.correct / r.totalQuestions) * 100) : 0;
    });
    return result;
  },

  // Get streak (consecutive days with activity)
  getStreak(history) {
    if (!history.length) return 0;
    const days = new Set(history.map(h => h.date.split('T')[0]));
    let streak = 0;
    const today = utils.getDayKey();
    let checkDate = new Date(today);
    
    while (days.has(utils.getDayKey(checkDate))) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    }
    return streak;
  },

  // Get weekly count
  getWeeklyCount(history) {
    const weekStart = utils.getWeekStart();
    return history.filter(h => new Date(h.date) >= weekStart).length;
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

  // Generate result image (canvas)
  async generateResultImage(scoreData, session, subjects) {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    
    // Background
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#0066cc');
    gradient.addColorStop(1, '#004499');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Title
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Simulado 2º Semestre', canvas.width / 2, 80);
    
    // Score circle
    const cx = canvas.width / 2;
    const cy = 250;
    const radius = 120;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, (scoreData.score / 10) * 2 * Math.PI - Math.PI / 2);
    ctx.lineWidth = 20;
    ctx.strokeStyle = scoreData.score >= 7 ? '#22c55e' : scoreData.score >= 5 ? '#60a5fa' : scoreData.score >= 3 ? '#fbbf24' : '#ef4444';
    ctx.stroke();
    
    ctx.font = 'bold 72px system-ui';
    ctx.fillText(scoreData.score.toFixed(1), cx, cy + 24);
    ctx.font = '24px system-ui';
    ctx.fillText('/ 10', cx, cy + 60);
    
    // Stats
    ctx.font = '20px system-ui';
    ctx.textAlign = 'left';
    const statsX = 100;
    let statsY = 420;
    const stats = [
      `Acertos: ${scoreData.correct}`,
      `Erros: ${scoreData.wrong}`,
      `Pulados: ${scoreData.skipped}`,
      `Dicas usadas: ${scoreData.hintsUsed}`,
      `Tempo total: ${utils.formatLongTime(scoreData.totalTime)}`,
      `Tempo médio: ${utils.formatTime(scoreData.avgTime)}s`
    ];
    
    stats.forEach(s => {
      ctx.fillText(s, statsX, statsY);
      statsY += 40;
    });
    
    // Subject breakdown
    statsY += 20;
    ctx.font = 'bold 24px system-ui';
    ctx.fillText('Por matéria:', statsX, statsY);
    statsY += 35;
    
    ctx.font = '18px system-ui';
    if (scoreData.bySubject) {
      Object.entries(scoreData.bySubject).forEach(([subjId, data]) => {
        const subj = subjects[subjId];
        const name = subj?.nome || subjId;
        const pct = data.total ? Math.round((data.correct / data.total) * 100) : 0;
        ctx.fillText(`${subj.icone || '📚'} ${name}: ${data.correct}/${data.total} (${pct}%)`, statsX + 20, statsY);
        statsY += 30;
      });
    }
    
    // Footer
    ctx.font = '14px system-ui';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textAlign = 'center';
    ctx.fillText(`Gerado em ${utils.formatDate(new Date().toISOString())}`, canvas.width / 2, canvas.height - 40);
    
    return canvas.toDataURL('image/png');
  },

  // Escape HTML
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  // Parse HTML safely (for explanations)
  parseHtml(html) {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content;
  }
};
