// SVG-Dartboard: Heatmap und klickbarer Simulator
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
// Softdart-Proportionen (Radius 200)
const R = { db: 13, sb: 30, tIn: 104, tOut: 126, dIn: 170, dOut: 192, num: 216 };
const RINGS = [
  { key: n => 'S' + n + 'i', r0: R.sb, r1: R.tIn, inner: true },
  { key: n => 'T' + n, r0: R.tIn, r1: R.tOut },
  { key: n => 'S' + n, r0: R.tOut, r1: R.dIn },
  { key: n => 'D' + n, r0: R.dIn, r1: R.dOut },
];

function pt(r, deg) { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; }
function sector(r0, r1, a0, a1) {
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r1},${r1} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} L${x2.toFixed(2)},${y2.toFixed(2)} A${r0},${r0} 0 0 0 ${x3.toFixed(2)},${y3.toFixed(2)}Z`;
}

// Sequentielle Glut-Skala (monoton heller werdend): tiefes Violett → Rot → Orange → Gold
const HEAT = ['#3b0f70', '#8c2981', '#de4968', '#fe9f6d', '#fcfdbf'];
function heatColor(t) {
  const x = Math.max(0, Math.min(1, t)) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(x)), f = x - i;
  const a = HEAT[i], b = HEAT[i + 1];
  const c = k => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - f) + parseInt(b.slice(k, k + 2), 16) * f).toString(16).padStart(2, '0');
  return '#' + c(1) + c(3) + c(5);
}

// counts: { 'T20': 3, 'S20i': 1, 'S20': 2, 'SB': 1, ... }  (null = normales Board)
// color: Heatmap im Design-System-Stil (Filterfarbe mit 22 % + 16 % je Treffer, max. 85 %)
export function renderBoard(el, { counts = null, onHit = null, size = '100%', color = null } = {}) {
  if (counts && color) return renderHeatDS(el, counts, color, size);
  const heat = !!counts;
  const max = heat ? Math.max(1, ...Object.values(counts)) : 1;
  const cells = [];
  const fill = (key, base) => {
    if (!heat) return base;
    const c = counts[key] || 0;
    return c ? heatColor(0.15 + 0.85 * (c / max)) : base;
  };
  ORDER.forEach((n, i) => {
    const a0 = i * 18 - 9, a1 = i * 18 + 9, dark = i % 2 === 0;
    RINGS.forEach((rg, ri) => {
      const key = rg.key(n);
      const isRing = ri === 1 || ri === 3;
      const base = heat ? (dark ? '#141a26' : '#1c2433') : isRing ? (dark ? '#d42e3c' : '#1f9d55') : (dark ? '#161616' : '#ece3cf');
      const label = key.replace('i', '');
      cells.push(`<path d="${sector(rg.r0, rg.r1, a0, a1)}" fill="${fill(key, base)}" data-key="${key}" data-label="${label}" data-inner="${rg.inner ? 1 : 0}"><title>${label}${rg.inner ? ' (innen)' : ''}${heat ? ': ' + (counts[key] || 0) + '×' : ''}</title></path>`);
    });
  });
  const sbBase = heat ? '#1c2433' : '#1f9d55', dbBase = heat ? '#141a26' : '#d42e3c';
  cells.push(`<circle r="${R.sb}" fill="${fill('SB', sbBase)}" data-key="SB" data-label="SB"><title>Single Bull${heat ? ': ' + (counts.SB || 0) + '×' : ''}</title></circle>`);
  cells.push(`<circle r="${R.db}" fill="${fill('DB', dbBase)}" data-key="DB" data-label="DB"><title>Bullseye${heat ? ': ' + (counts.DB || 0) + '×' : ''}</title></circle>`);
  const nums = ORDER.map((n, i) => { const [x, y] = pt(R.num, i * 18); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${n}</text>`; }).join('');
  el.innerHTML = `<svg class="board ${heat ? 'heat' : ''} ${onHit ? 'clickable' : ''}" viewBox="-235 -235 470 470" width="${size}" height="${size}">
    <circle r="232" class="board-rim"/>
    <g class="cells">${cells.join('')}</g>
    <g class="wires">${ORDER.map((_, i) => { const [x0, y0] = pt(R.sb, i * 18 - 9), [x1, y1] = pt(R.dOut, i * 18 - 9); return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`; }).join('')}
      ${[R.sb, R.tIn, R.tOut, R.dIn, R.dOut].map(r => `<circle r="${r}"/>`).join('')}</g>
    <g class="nums">${nums}</g>
  </svg>`;
  if (onHit) {
    el.querySelector('.cells').addEventListener('click', e => {
      const t = e.target.closest('[data-label]');
      if (!t) return;
      t.classList.remove('pop'); void t.getBBox(); t.classList.add('pop');
      onHit(t.dataset.label, t.dataset.inner === '1');
    });
  }
}

function renderHeatDS(el, counts, color, size) {
  const cells = [], hits = [];
  const op = c => Math.min(0.85, 0.22 + 0.16 * c).toFixed(2);
  ORDER.forEach((n, i) => {
    const a0 = i * 18 - 9, a1 = i * 18 + 9, alt = i % 2 === 0;
    RINGS.forEach((rg, ri) => {
      const key = rg.key(n), ring = ri === 1 || ri === 3, d = sector(rg.r0, rg.r1, a0, a1);
      const base = ring ? (alt ? '#1E2535' : '#2B3346') : (alt ? '#0D121C' : '#141A27');
      const c = counts[key] || 0, label = key.replace('i', '');
      cells.push(`<path d="${d}" fill="${base}"><title>${label}${rg.inner ? ' (innen)' : ''}: ${c}×</title></path>`);
      if (c) hits.push(`<path d="${d}" fill="${color}" fill-opacity="${op(c)}"/>`);
    });
  });
  cells.push(`<circle r="${R.sb}" fill="#1D5B3A"><title>Single Bull: ${counts.SB || 0}×</title></circle>`);
  if (counts.SB) hits.push(`<circle r="${R.sb}" fill="${color}" fill-opacity="${op(counts.SB)}"/>`);
  cells.push(`<circle r="${R.db}" fill="#8E1F35"><title>Bullseye: ${counts.DB || 0}×</title></circle>`);
  if (counts.DB) hits.push(`<circle r="${R.db}" fill="${color}" fill-opacity="${op(counts.DB)}"/>`);
  const nums = ORDER.map((n, i) => { const [x, y] = pt(R.num, i * 18); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${n}</text>`; }).join('');
  el.innerHTML = `<svg class="board heat ds" viewBox="-235 -235 470 470" width="${size}" height="${size}">
    <g class="cells">${cells.join('')}</g><g class="hits" style="filter:drop-shadow(0 0 6px ${color})">${hits.join('')}</g>
    <g class="wires">${ORDER.map((_, i) => { const [x0, y0] = pt(R.sb, i * 18 - 9), [x1, y1] = pt(R.dOut, i * 18 - 9); return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`; }).join('')}
      ${[R.sb, R.tIn, R.tOut, R.dIn, R.dOut].map(r => `<circle r="${r}"/>`).join('')}</g>
    <g class="nums">${nums}</g></svg>`;
}

export function mergeCounts(...maps) {
  const out = {};
  for (const m of maps) for (const k in m) out[k] = (out[k] || 0) + m[k];
  return out;
}
