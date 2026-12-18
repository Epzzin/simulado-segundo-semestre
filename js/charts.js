/* Charts - SVG/Canvas based, no external dependencies */

import { utils } from './utils.js';

export const charts = {
  // Evolution line chart (Canvas) — x is proportional to TIME, not index.
  drawEvolution(canvas, history) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return; // screen hidden: caller redraws when visible
    canvas.width = rect.width * dpr;
    canvas.height = (rect.height || 160) * dpr;
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height || 160;

    if (!history.length) {
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--fg-muted')?.trim() || '#999';
      ctx.font = '14px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Nenhum dado para exibir', w / 2, h / 2);
      return;
    }

    // Sort by date; ties keep real order (history is newest-first, so the
    // older entry has the larger original index and must come first).
    const data = history
      .map((session, idx) => ({ session, idx }))
      .filter(({ session }) => !Number.isNaN(new Date(session?.date).getTime()))
      .sort((a, b) => (new Date(a.session.date) - new Date(b.session.date)) || (b.idx - a.idx))
      .map(({ session }) => session);
    const scores = data.map(d => d.score || 0);
    const dates = data.map(d => new Date(d.date));

    const minScore = Math.max(0, Math.min(...scores) - 1);
    const maxScore = Math.min(10, Math.max(...scores) + 1);
    const padding = 40;
    const chartW = w - padding * 2;
    const chartH = h - padding * 2;

    const t0 = dates[0].getTime();
    const tRange = dates[dates.length - 1].getTime() - t0;
    const xScale = chartW / Math.max(1, scores.length - 1);
    const yScale = chartH / (maxScore - minScore);

    const getX = (i) => tRange > 0
      ? padding + ((dates[i].getTime() - t0) / tRange) * chartW
      : padding + i * xScale;
    const getY = (score) => h - padding - (score - minScore) * yScale;

    // Grid
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border')?.trim() || '#e5e5e5';
    ctx.lineWidth = 1;
    
    // Horizontal lines
    for (let i = 0; i <= 5; i++) {
      const y = padding + (i / 5) * chartH;
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(w - padding, y);
      ctx.stroke();
      
      // Labels
      const val = maxScore - (i / 5) * (maxScore - minScore);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--fg-subtle')?.trim() || '#aaa';
      ctx.font = '11px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(val.toFixed(1), padding - 8, y + 4);
    }

    // Vertical lines (dates)
    const step = Math.max(1, Math.ceil(scores.length / 6));
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--fg-subtle')?.trim() || '#aaa';
    ctx.font = '11px system-ui';
    ctx.textAlign = 'center';
    for (let i = 0; i < scores.length; i += step) {
      const x = getX(i);
      ctx.beginPath();
      ctx.moveTo(x, padding);
      ctx.lineTo(x, h - padding);
      ctx.stroke();
      ctx.fillText(`${dates[i].getDate()}/${dates[i].getMonth() + 1}`, x, h - padding + 18);
    }

    // Area under line
    const gradient = ctx.createLinearGradient(0, padding, 0, h - padding);
    gradient.addColorStop(0, 'rgba(0, 102, 204, 0.15)');
    gradient.addColorStop(1, 'rgba(0, 102, 204, 0)');
    
    ctx.beginPath();
    ctx.moveTo(getX(0), h - padding);
    scores.forEach((s, i) => ctx.lineTo(getX(i), getY(s)));
    ctx.lineTo(getX(scores.length - 1), h - padding);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.moveTo(getX(0), getY(scores[0]));
    scores.forEach((s, i) => ctx.lineTo(getX(i), getY(s)));
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary')?.trim() || '#0066cc';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Points
    scores.forEach((s, i) => {
      const x = getX(i);
      const y = getY(s);
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary')?.trim() || '#0066cc';
      ctx.fill();
    });

    // Latest score label (clamped inside the chart on the right edge)
    const lastScore = scores[scores.length - 1];
    const lastX = getX(scores.length - 1);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary')?.trim() || '#0066cc';
    ctx.font = 'bold 14px system-ui';
    if (lastX > w - padding - 28) {
      ctx.textAlign = 'right';
      ctx.fillText(`${lastScore.toFixed(1)}`, lastX - 8, getY(lastScore) + 4);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(`${lastScore.toFixed(1)}`, lastX + 8, getY(lastScore) + 4);
    }
  },

  // Radar chart (SVG) — canonical subject order (all loaded subjects, 0 when
  // never studied); extra subjects from history are appended.
  drawRadar(container, subjectStats, subjectsMeta, centerAverage) {
    const meta = subjectsMeta || {};
    const stats = subjectStats || {};
    const subjects = [...Object.keys(meta), ...Object.keys(stats).filter(id => !(id in meta))];
    if (!subjects.length) {
      container.innerHTML = '<p class="empty-state">Nenhum dado por matéria</p>';
      return;
    }

    const shortName = (name) => {
      const flat = String(name || '').trim();
      return flat.length > 14 ? `${flat.slice(0, 13).trimEnd()}…` : flat;
    };

    const n = subjects.length;
    const size = 320;
    const center = size / 2;
    const maxRadius = center - 48;
    const levels = 5;

    const maxVal = 10;

    let svg = `<svg class="radar-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Desempenho por matéria">`;

    // Grid circles
    for (let i = 1; i <= levels; i++) {
      const r = (i / levels) * maxRadius;
      svg += `<circle cx="${center}" cy="${center}" r="${r}" fill="none" stroke="var(--border)" stroke-width="1"/>`;
    }
    svg += `<text x="${center + 4}" y="${center - maxRadius - 4}" font-size="9" fill="var(--fg-muted)">10</text>`;

    const point = (val, i) => {
      const r = (Math.min(maxVal, Math.max(0, val || 0)) / maxVal) * maxRadius;
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      return { x: center + r * Math.cos(angle), y: center + r * Math.sin(angle), angle };
    };

    // Axes + labels
    subjects.forEach((subjId, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = center + maxRadius * Math.cos(angle);
      const y = center + maxRadius * Math.sin(angle);
      svg += `<line x1="${center}" y1="${center}" x2="${x}" y2="${y}" stroke="var(--border)" stroke-width="1"/>`;

      const labelR = maxRadius + 16;
      const lx = center + labelR * Math.cos(angle);
      const ly = center + labelR * Math.sin(angle);
      const subj = meta[subjId];
      const name = shortName(subj?.nome || subjId);
      const icon = subj?.icone || '📚';
      svg += `<text x="${lx}" y="${ly}" text-anchor="${Math.cos(angle) > 0.1 ? 'start' : Math.cos(angle) < -0.1 ? 'end' : 'middle'}" dominant-baseline="${Math.sin(angle) > 0.1 ? 'hanging' : Math.sin(angle) < -0.1 ? 'auto' : 'middle'}" font-size="11" fill="var(--fg)" font-weight="500">${icon} ${name}</text>`;
    });

    // Data polygon (only meaningful with 3+ axes; 1-2 axes draw points only)
    const points = subjects.map((subjId, i) => {
      const { x, y } = point(stats[subjId]?.avgScore || 0, i);
      return `${x},${y}`;
    }).join(' ');

    if (n >= 3) {
      svg += `<polygon points="${points}" fill="var(--primary-light)" stroke="var(--primary)" stroke-width="2" opacity="0.7"/>`;
    }

    subjects.forEach((subjId, i) => {
      const val = stats[subjId]?.avgScore || 0;
      const { x, y } = point(val, i);
      svg += `<circle cx="${x}" cy="${y}" r="4" fill="var(--primary)" stroke="#fff" stroke-width="2"/>`;
      svg += `<text x="${x}" y="${y - 10}" text-anchor="middle" font-size="10" fill="var(--fg)" font-weight="600">${(val || 0).toFixed(1)}</text>`;
    });

    if (centerAverage) {
      svg += `<text x="${center}" y="${center - 2}" text-anchor="middle" font-size="20" fill="var(--fg)" font-weight="700">${centerAverage}</text>`;
      svg += `<text x="${center}" y="${center + 14}" text-anchor="middle" font-size="9" fill="var(--fg-muted)">média</text>`;
    }

    svg += '</svg>';
    container.innerHTML = svg;
  },

  // Heatmap (GitHub-style): CSS grid, 7 rows (Sun-Sat) x week columns,
  // activity counted by LOCAL calendar day.
  drawHeatmap(container, history) {
    const activity = {};
    (history || []).forEach(h => {
      const dayKey = utils.getLocalDayKey(h?.date);
      if (dayKey) activity[dayKey] = (activity[dayKey] || 0) + 1;
    });

    const maxCount = Math.max(1, ...Object.values(activity));

    // Build full weeks (Sun-Sat) covering the last ~52 weeks, padded at both ends.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(today.getDate() - 364);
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
  }
};
