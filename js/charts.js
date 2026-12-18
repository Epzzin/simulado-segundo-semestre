/* Charts - SVG/Canvas based, no external dependencies */

import { utils } from './utils.js';

export const charts = {
  // Evolution line chart (Canvas) — one point per WEEK (average score),
  // fixed 0-10 axis, dashed overall-average line, last point highlighted.
  drawEvolution(canvas, history) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return; // screen hidden: caller redraws when visible
    canvas.width = rect.width * dpr;
    canvas.height = (rect.height || 160) * dpr;
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height || 160;

    const muted = getComputedStyle(document.documentElement).getPropertyValue('--fg-muted')?.trim() || '#999';
    const border = getComputedStyle(document.documentElement).getPropertyValue('--border')?.trim() || '#e5e5e5';
    const subtle = getComputedStyle(document.documentElement).getPropertyValue('--fg-subtle')?.trim() || '#aaa';
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary')?.trim() || '#0066cc';

    if (!history.length) {
      ctx.fillStyle = muted;
      ctx.font = '14px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Nenhum dado para exibir', w / 2, h / 2);
      return;
    }

    // Aggregate numeric-score sessions by Monday week (local).
    const weeks = new Map();
    history
      .filter(session => typeof session?.score === 'number' && !Number.isNaN(new Date(session.date).getTime()))
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .forEach(session => {
        const monday = utils.getWeekStart(new Date(session.date));
        const key = utils.getLocalDayKey(monday);
        if (!weeks.has(key)) weeks.set(key, { date: monday, sum: 0, count: 0 });
        const entry = weeks.get(key);
        entry.sum += session.score;
        entry.count++;
      });

    const points = [...weeks.values()]
      .sort((a, b) => a.date - b.date)
      .map(entry => ({ date: entry.date, score: Math.round((entry.sum / entry.count) * 10) / 10 }));

    if (!points.length) {
      ctx.fillStyle = muted;
      ctx.font = '14px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Nenhum dado para exibir', w / 2, h / 2);
      return;
    }

    const overallAvg = history.filter(h => typeof h.score === 'number')
      .reduce((sum, h, _i, arr) => sum + h.score / arr.length, 0);

    const padL = 34, padR = 14, padT = 18, padB = 26;
    const chartW = Math.max(10, w - padL - padR);
    const chartH = Math.max(10, h - padT - padB);
    const getY = (score) => padT + (1 - score / 10) * chartH;
    const t0 = points[0].date.getTime();
    const tRange = points[points.length - 1].date.getTime() - t0;
    const getX = (i) => tRange > 0
      ? padL + ((points[i].date.getTime() - t0) / tRange) * chartW
      : w / 2;

    // Fixed grid: 0 / 5 / 10 only.
    ctx.lineWidth = 1;
    [0, 5, 10].forEach(val => {
      const y = getY(val);
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = subtle;
      ctx.font = '11px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(String(val), padL - 8, y + 4);
    });

    // Overall average (dashed).
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([4, 4]);
    ctx.strokeStyle = muted;
    ctx.beginPath();
    ctx.moveTo(padL, getY(overallAvg));
    ctx.lineTo(w - padR, getY(overallAvg));
    ctx.stroke();
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

    // Date labels: at most ~6, always including the last point.
    const labelIdx = new Set();
    const step = Math.max(1, Math.ceil(points.length / 6));
    for (let i = 0; i < points.length; i += step) labelIdx.add(i);
    labelIdx.add(points.length - 1);
    ctx.fillStyle = subtle;
    ctx.font = '11px system-ui';
    ctx.textAlign = 'center';
    [...labelIdx].sort((a, b) => a - b).forEach(i => {
      const d = points[i].date;
      ctx.fillText(`${d.getDate()}/${d.getMonth() + 1}`, getX(i), h - 8);
    });

    if (points.length > 1) {
      // Area under the line
      const gradient = ctx.createLinearGradient(0, padT, 0, h - padB);
      gradient.addColorStop(0, 'rgba(0, 102, 204, 0.15)');
      gradient.addColorStop(1, 'rgba(0, 102, 204, 0)');
      ctx.beginPath();
      ctx.moveTo(getX(0), h - padB);
      points.forEach((p, i) => ctx.lineTo(getX(i), getY(p.score)));
      ctx.lineTo(getX(points.length - 1), h - padB);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();

      // Line
      ctx.beginPath();
      points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(getX(i), getY(p.score));
        else ctx.lineTo(getX(i), getY(p.score));
      });
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Points: small for history, highlighted for the latest week.
    points.forEach((p, i) => {
      const last = i === points.length - 1;
      ctx.beginPath();
      ctx.arc(getX(i), getY(p.score), last ? 5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = last ? '#fff' : primary;
      ctx.fill();
      if (last) {
        ctx.beginPath();
        ctx.arc(getX(i), getY(p.score), 5, 0, Math.PI * 2);
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(getX(i), getY(p.score), 2.5, 0, Math.PI * 2);
        ctx.fillStyle = primary;
        ctx.fill();
      }
    });

    // Latest value ABOVE the point, clamped inside the plot.
    const lastPoint = points[points.length - 1];
    const lx = Math.min(Math.max(getX(points.length - 1), padL + 22), w - padR - 22);
    ctx.fillStyle = primary;
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(lastPoint.score.toFixed(1), lx, Math.max(padT + 2, getY(lastPoint.score) - 10));
  },

  // Heatmap (GitHub-style): CSS grid, 7 rows (Sun-Sat) x week columns,
  // activity counted by LOCAL calendar day. Default: last 12 weeks.
  drawHeatmap(container, history, weekCount = 12) {
    const activity = {};
    (history || []).forEach(h => {
      const dayKey = utils.getLocalDayKey(h?.date);
      if (dayKey) activity[dayKey] = (activity[dayKey] || 0) + 1;
    });

    const maxCount = Math.max(1, ...Object.values(activity));

    // Build full weeks (Sun-Sat) covering the requested span, padded at both ends.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(today.getDate() - (weekCount * 7 - 1));
    const padStart = start.getDay(); // backfill to previous Sunday
    start.setDate(start.getDate() - padStart);
    const end = new Date(today);
    end.setDate(today.getDate() + (6 - today.getDay())); // forward to Saturday

    const weeks = [];
    for (let weekStart = new Date(start); weekStart <= end; weekStart.setDate(weekStart.getDate() + 7)) {
      const week = [];
      for (let dow = 0; dow < 7; dow++) {
        const d = new Date(weekStart);
        d.setDate(weekStart.getDate() + dow);
        week.push(d);
      }
      weeks.push(week);
    }

    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const monthLabels = [];
    let lastMonth = -1;
    weeks.forEach((week, w) => {
      const firstOfMonth = week.find(d => d.getDate() <= 7 && d.getMonth() !== lastMonth);
      const candidate = week.find(d => d.getDate() === 1) || firstOfMonth;
      if (candidate && candidate.getMonth() !== lastMonth) {
        lastMonth = candidate.getMonth();
        monthLabels.push({ col: w + 1, label: monthNames[candidate.getMonth()] });
      }
    });

    let html = `<div class="heatmap" style="--weeks:${weeks.length}">`;
    html += '<div class="heatmap-months">';
    monthLabels.forEach(({ col, label }) => {
      html += `<span class="heatmap-month-label" style="grid-column:${col}">${label}</span>`;
    });
    html += '</div>';

    html += '<div class="heatmap-grid">';
    const todayKey = utils.getLocalDayKey(new Date());
    weeks.forEach(week => {
      week.forEach(date => {
        const key = utils.getLocalDayKey(date);
        const count = activity[key] || 0;
        const level = count ? Math.min(4, Math.max(1, Math.ceil((count / maxCount) * 4))) : 0;
        const formatted = date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
        html += `<div class="heatmap-day level-${level}${key === todayKey ? ' is-today' : ''}" title="${formatted}: ${count} simulado${count !== 1 ? 's' : ''}" data-count="${count}"></div>`;
      });
    });
    html += '</div>';

    html += '<div class="heatmap-legend">';
    html += '<span>Menos</span>';
    for (let i = 1; i <= 4; i++) {
      html += `<span class="heatmap-day level-${i}"></span>`;
    }
    html += '<span>Mais</span>';
    html += '</div>';

    html += '</div>';
    container.innerHTML = html;
    // Recents live at the right edge: open scrolled to them.
    if (container && typeof container.scrollWidth === 'number') {
      container.scrollLeft = container.scrollWidth;
    }
  }
};
