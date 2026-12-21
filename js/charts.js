// Schlanke SVG-Charts mit Hover-Tooltip (keine externen Bibliotheken)
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Achse mit "runden" Schritten; bei Zählwerten nur ganze Zahlen (sonst stand z. B. 0 · 1 · 1 · 2 · 2 an der Achse)
function niceScale(maxV, intData) {
  if (!(maxV > 0)) return intData ? { top: 4, step: 1 } : { top: 1, step: 0.25 };
  const raw = maxV / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  let step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 && !intData ? 2.5 : m <= 5 ? 5 : 10) * p;
  if (intData) step = Math.max(1, Math.round(step));
  return { top: Math.max(1, Math.ceil(maxV / step - 1e-9)) * step, step };
}
const ticks = ({ top, step }) => Array.from({ length: Math.round(top / step) + 1 }, (_, k) => k * step);

function frame(el, series) {
  el.classList.add('chart');
  const legend = series.length > 1
    ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  el.innerHTML = legend + '<div class="plot"><svg></svg><div class="tip"></div></div>';
  const plot = el.querySelector('.plot');
  const W = Math.max(200, plot.clientWidth), H = Math.max(120, plot.clientHeight);
  const svg = plot.querySelector('svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  return { plot, svg, tip: plot.querySelector('.tip'), W, H };
}

function showTip(tip, plot, x, y, html) {
  tip.innerHTML = html; tip.style.display = 'block';
  const tw = tip.offsetWidth, pw = plot.clientWidth;
  tip.style.left = Math.min(pw - tw - 4, Math.max(4, x + 12)) + 'px';
  tip.style.top = Math.max(0, y - 10) + 'px';
}

// series: [{name, color, values:[number|null], dash?}]
export function lineChart(el, { series, xLabels, yFmt = v => v.toFixed(1), yMax, emptyText = 'Noch keine Daten' }) {
  const n = Math.max(0, ...series.map(s => s.values.length));
  if (!n) { el.innerHTML = `<div class="chart-empty">${emptyText}</div>`; return; }
  const { plot, svg, tip, W, H } = frame(el, series);
  const pad = { l: 38, r: 70, t: 10, b: 22 };
  const all = series.flatMap(s => s.values.filter(v => v != null));
  const sc = yMax ? { top: yMax, step: yMax / 4 } : niceScale(Math.max(...all) * 1.08, all.every(Number.isInteger));
  const top = sc.top;
  const x = i => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = v => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  let g = '';
  for (const v of ticks(sc)) {
    const yy = y(v);
    g += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}"/><text class="axis" x="${pad.l - 6}" y="${yy + 4}" text-anchor="end">${yFmt(v)}</text>`;
  }
  const step = Math.ceil(n / 8);
  for (let i = 0; i < n; i += step) g += `<text class="axis" x="${x(i)}" y="${H - 4}" text-anchor="middle">${esc(xLabels ? xLabels[i] : i + 1)}</text>`;
  const uid = Math.random().toString(36).slice(2, 7);
  g += '<defs>' + series.map((s, si) => `<linearGradient id="ag${uid}${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity="0.22"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`).join('') + '</defs>';
  // Direkte Endlabels: bei Kollision auseinanderschieben (mind. 15 px)
  const ends = series.map((s, si) => ({ si, v: s.values[s.values.length - 1] })).filter(e => e.v != null).map(e => ({ ...e, y: y(e.v) + 4 })).sort((p, q) => p.y - q.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 15) ends[k].y = ends[k - 1].y + 15;
  const labelY = Object.fromEntries(ends.map(e => [e.si, e.y]));
  series.forEach((s, si) => {
    let d = '', started = false;
    const segs = []; let cur = [];
    s.values.forEach((v, i) => {
      if (v == null) { started = false; if (cur.length) segs.push(cur); cur = []; return; }
      d += (started ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); started = true; cur.push(i);
    });
    if (cur.length) segs.push(cur);
    if (!s.noArea) segs.filter(sg => sg.length > 1).forEach(sg => {
      const a = sg.map((i, k) => (k ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(s.values[i]).toFixed(1)).join('');
      g += `<path d="${a}L${x(sg[sg.length - 1]).toFixed(1)},${y(0)}L${x(sg[0]).toFixed(1)},${y(0)}Z" fill="url(#ag${uid}${si})"/>`;
    });
    g += `<path class="line" d="${d}" stroke="${s.color}" ${(s.dash ?? si === 1) ? 'stroke-dasharray="7 4"' : ''} style="filter:drop-shadow(0 0 4px ${s.color}88)"/>`;
    const li = s.values.length - 1, lv = s.values[li];
    if (lv != null) {
      g += `<circle cx="${x(li)}" cy="${y(lv)}" r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`;
      g += `<text class="direct" x="${x(li) + 8}" y="${labelY[si]}">${esc(s.short || s.name)} ${yFmt(lv)}</text>`;
    }
  });
  g += `<line class="cross" y1="${pad.t}" y2="${H - pad.b}" style="display:none"/><g class="dots"></g>`;
  svg.innerHTML = g;
  const cross = svg.querySelector('.cross'), dots = svg.querySelector('.dots');
  plot.onmousemove = e => {
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) * (W / r.width);
    const i = Math.max(0, Math.min(n - 1, Math.round(((mx - pad.l) / (W - pad.l - pad.r)) * (n - 1))));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.style.display = '';
    dots.innerHTML = series.map(s => s.values[i] == null ? '' : `<circle cx="${x(i)}" cy="${y(s.values[i])}" r="5" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`).join('');
    showTip(tip, plot, (x(i) / W) * r.width, (e.clientY - r.top),
      `<b>${esc(xLabels ? xLabels[i] : '#' + (i + 1))}</b>` + series.map(s => `<div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${s.values[i] == null ? '–' : yFmt(s.values[i])}</b></div>`).join(''));
  };
  plot.onmouseleave = () => { cross.style.display = 'none'; dots.innerHTML = ''; tip.style.display = 'none'; };
}

// Gruppierte Säulen: categories × series
export function barChart(el, { categories, series, yFmt = v => String(Math.round(v)), emptyText = 'Noch keine Daten' }) {
  const all = series.flatMap(s => s.values);
  if (!all.some(v => v > 0)) { el.innerHTML = `<div class="chart-empty">${emptyText}</div>`; return; }
  const { plot, svg, tip, W, H } = frame(el, series);
  const pad = { l: 38, r: 10, t: 16, b: 24 };
  const sc = niceScale(Math.max(...all) * 1.05, all.every(Number.isInteger)), top = sc.top;
  const y = v => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const gw = (W - pad.l - pad.r) / categories.length;
  const bw = Math.min(34, (gw * 0.7) / series.length);
  let g = '';
  for (const v of ticks(sc)) {
    const yy = y(v);
    g += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}"/><text class="axis" x="${pad.l - 6}" y="${yy + 4}" text-anchor="end">${yFmt(v)}</text>`;
  }
  categories.forEach((c, ci) => {
    const gx = pad.l + ci * gw + (gw - bw * series.length - 2 * (series.length - 1)) / 2;
    series.forEach((s, si) => {
      const v = s.values[ci] || 0, bx = gx + si * (bw + 2), by = y(v), bh = Math.max(0, y(0) - by);
      const rr = Math.min(4, bh, bw / 2);
      const d = bh <= 0 ? '' : `M${bx},${y(0)} V${by + rr} Q${bx},${by} ${bx + rr},${by} H${bx + bw - rr} Q${bx + bw},${by} ${bx + bw},${by + rr} V${y(0)} Z`;
      g += `<path class="bar" d="${d}" fill="${s.color}"/>`;
      g += `<rect class="hit" x="${bx - 1}" y="${pad.t}" width="${bw + 2}" height="${y(0) - pad.t}" data-c="${ci}" data-s="${si}"/>`;
    });
    g += `<text class="axis" x="${pad.l + ci * gw + gw / 2}" y="${H - 6}" text-anchor="middle">${esc(c)}</text>`;
  });
  g += `<line class="baseline" x1="${pad.l}" x2="${W - pad.r}" y1="${y(0)}" y2="${y(0)}"/>`;
  svg.innerHTML = g;
  svg.querySelectorAll('.hit').forEach(h => {
    h.onmousemove = e => {
      const r = svg.getBoundingClientRect(), s = series[h.dataset.s], c = categories[h.dataset.c];
      showTip(tip, plot, e.clientX - r.left, e.clientY - r.top, `<b>${esc(c)}</b><div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${yFmt(s.values[h.dataset.c] || 0)}</b></div>`);
    };
    h.onmouseleave = () => { tip.style.display = 'none'; };
  });
}

// Horizontale Balken für Ranglisten (z. B. Lieblings-Doppel)
export function hbarChart(el, { rows, color, fmt = v => v + '×', emptyText = 'Noch keine Daten' }) {
  if (!rows.length) { el.innerHTML = `<div class="chart-empty">${emptyText}</div>`; return; }
  const max = Math.max(...rows.map(r => r.value));
  el.classList.add('chart');
  el.innerHTML = '<div class="hbars">' + rows.map(r => `
    <div class="hrow" title="${esc(r.label)}: ${fmt(r.value)}"><span class="hl">${esc(r.label)}</span>
      <span class="htrack"><span class="hfill" style="width:${(r.value / max) * 100}%;background:${color}"></span></span>
      <span class="hv">${fmt(r.value)}</span></div>`).join('') + '</div>';
}
