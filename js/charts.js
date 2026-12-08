/* Charts - SVG/Canvas based, no external dependencies */

export const charts = {
  // Evolution line chart (Canvas)
  drawEvolution(canvas, history) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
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

    // Sort by date
    const data = [...history].sort((a, b) => new Date(a.date) - new Date(b.date));
    const scores = data.map(d => d.score || 0);
    const dates = data.map(d => new Date(d.date));
    
    const minScore = Math.max(0, Math.min(...scores) - 1);
    const maxScore = Math.min(10, Math.max(...scores) + 1);
    const padding = 40;
    const chartW = w - padding * 2;
    const chartH = h - padding * 2;

    const xScale = chartW / Math.max(1, scores.length - 1);
    const yScale = chartH / (maxScore - minScore);

    const getX = (i) => padding + i * xScale;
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

    // Latest score label
    const lastScore = scores[scores.length - 1];
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary')?.trim() || '#0066cc';
    ctx.font = 'bold 14px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`${lastScore.toFixed(1)}`, getX(scores.length - 1) + 8, getY(lastScore) + 4);
  },

  // Radar chart (SVG)
  drawRadar(container, subjectStats, subjectsMeta) {
    const subjects = Object.keys(subjectStats);
    if (!subjects.length) {
      container.innerHTML = '<p class="empty-state">Nenhum dado por matéria</p>';
      return;
    }

    const n = subjects.length;
    const size = 280;
    const center = size / 2;
    const maxRadius = center - 30;
    const levels = 5;

    // Determine max value for scaling
    const values = subjects.map(s => subjectStats[s].avgScore || 0);
    const maxVal = Math.max(10, ...values);

    let svg = `<svg class="radar-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Desempenho por matéria">`;
    
    // Grid circles
    for (let i = 1; i <= levels; i++) {
      const r = (i / levels) * maxRadius;
      svg += `<circle cx="${center}" cy="${center}" r="${r}" fill="none" stroke="var(--border)" stroke-width="1"/>`;
    }
    
    // Axes
    subjects.forEach((subjId, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = center + maxRadius * Math.cos(angle);
      const y = center + maxRadius * Math.sin(angle);
      svg += `<line x1="${center}" y1="${center}" x2="${x}" y2="${y}" stroke="var(--border)" stroke-width="1"/>`;
      
      // Label
      const labelR = maxRadius + 20;
      const lx = center + labelR * Math.cos(angle);
      const ly = center + labelR * Math.sin(angle);
      const subj = subjectsMeta[subjId];
      const name = subj?.nome || subjId;
      const icon = subj?.icone || '📚';
      svg += `<text x="${lx}" y="${ly}" text-anchor="${Math.cos(angle) > 0.1 ? 'start' : Math.cos(angle) < -0.1 ? 'end' : 'middle'}" dominant-baseline="${Math.sin(angle) > 0.1 ? 'hanging' : Math.sin(angle) < -0.1 ? 'auto' : 'middle'}" font-size="11" fill="var(--fg)" font-weight="500">${icon} ${name}</text>`;
    });

    // Data polygon
    const points = subjects.map((subjId, i) => {
      const val = subjectStats[subjId].avgScore || 0;
      const r = (val / maxVal) * maxRadius;
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = center + r * Math.cos(angle);
      const y = center + r * Math.sin(angle);
      return `${x},${y}`;
    }).join(' ');

    svg += `<polygon points="${points}" fill="var(--primary-light)" stroke="var(--primary)" stroke-width="2" opacity="0.7"/>`;
    
    // Points
    subjects.forEach((subjId, i) => {
      const val = subjectStats[subjId].avgScore || 0;
      const r = (val / maxVal) * maxRadius;
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = center + r * Math.cos(angle);
      const y = center + r * Math.sin(angle);
      svg += `<circle cx="${x}" cy="${y}" r="4" fill="var(--primary)" stroke="#fff" stroke-width="2"/>`;
      // Value label
      svg += `<text x="${x}" y="${y - 10}" text-anchor="middle" font-size="10" fill="var(--fg)" font-weight="600">${val.toFixed(1)}</text>`;
    });

    svg += '</svg>';
    container.innerHTML = svg;
  },

  // Heatmap (GitHub-style)
  drawHeatmap(container, history) {
    const days = utils.getHeatmapDays();
    const activity = {};
    
    history.forEach(h => {
      const day = h.date.split('T')[0];
      activity[day] = (activity[day] || 0) + 1;
    });

    const maxCount = Math.max(1, ...Object.values(activity));
    
    // Group by week
    const weeks = [];
    let currentWeek = [];
    days.forEach((day, i) => {
      const date = new Date(day + 'T00:00:00');
      const dayOfWeek = date.getDay(); // 0 = Sunday
      
      if (dayOfWeek === 0 && currentWeek.length) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
      currentWeek.push(day);
      if (i === days.length - 1) weeks.push(currentWeek);
    });

    // Month labels
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const months = {};
    days.forEach(day => {
      const d = new Date(day + 'T00:00:00');
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!months[key]) months[key] = { name: monthNames[d.getMonth()], year: d.getFullYear(), index: weeks.findIndex(w => w.includes(day)) };
    });

    let html = '<div class="heatmap">';
    
    // Month headers
    Object.values(months).forEach(m => {
      if (m.index >= 0) {
        html += `<div class="heatmap-year" style="grid-column: ${m.index + 1}">${m.name}${m.year !== new Date().getFullYear() ? ' ' + m.year : ''}</div>`;
      }
    });

    // Days grid (7 rows = days of week, columns = weeks)
    for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
      html += '<div class="heatmap-month">';
      weeks.forEach((week, w) => {
        const day = week[dayOfWeek];
        if (!day) {
          html += '<div class="heatmap-day empty"></div>';
          return;
        }
        const count = activity[day] || 0;
        let level = 0;
        if (count > 0) {
          if (count === 1) level = 1;
          else if (count <= 3) level = 2;
          else if (count <= 5) level = 3;
          else level = 4;
        }
        const date = new Date(day + 'T00:00:00');
        const formatted = date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
        html += `<div class="heatmap-day level-${level}" title="${formatted}: ${count} simulado${count !== 1 ? 's' : ''}" data-count="${count}"></div>`;
      });
      html += '</div>';
    }

    // Legend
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

// Import utils
import { utils } from './utils.js';
