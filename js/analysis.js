// Wurf-Analyse: wertet alle gespeicherten Pfeile und Aufnahmen aus Matches aus (Dashboard und Spielerprofil)
import { replay, visitComplete } from './game.js';
import { hbarChart } from './charts.js';

const lab = l => (l === 'SB' ? '25' : l === 'DB' ? 'BULL' : l === 'MISS' ? 'MISS' : l);
const numLab = n => (n === 25 ? 'BULL' : String(n));

// matches: fertige Matches; pid: Spieler-ID. Liefert Zähler für Felder, Zahlen, Aufnahme-Summen und Quoten
export function analyse(matches, pid) {
  const A = { darts: 0, visits: 0, busts: 0, miss: 0, single: 0, double: 0, triple: 0, bull: 0, fields: {}, numbers: {}, totals: {}, combos: {}, seg20: 0, t20: 0, sum: 0 };
  for (const m of matches) {
    const i = m.players.findIndex(p => p.id === pid);
    if (i < 0) continue;
    const st = replay(m);
    for (const leg of st.legs) for (const v of leg.visits) {
      if (v.p !== i) continue;
      for (const d of v.darts) {
        A.darts++;
        A.fields[d.label] = (A.fields[d.label] || 0) + 1;
        if (d.label === 'MISS') { A.miss++; continue; }
        A.numbers[d.num] = (A.numbers[d.num] || 0) + 1;
        if (d.num === 25) A.bull++;
        else if (d.mult === 3) A.triple++;
        else if (d.mult === 2) A.double++;
        else A.single++;
        if (d.num === 20) { A.seg20++; if (d.mult === 3) A.t20++; }
      }
      if (!visitComplete(v)) continue; // laufende Aufnahme nicht mitzählen
      if (v.bust) { A.busts++; continue; }
      A.visits++; A.sum += v.score;
      A.totals[v.score] = (A.totals[v.score] || 0) + 1;
      if (v.darts.length === 3) { const k = v.darts.map(d => lab(d.label)).sort().join(' · '); A.combos[k] = (A.combos[k] || 0) + 1; }
    }
  }
  return A;
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
const top = (obj, n, fmt = k => k) => Object.entries(obj).sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0]))).slice(0, n).map(([k, value]) => ({ label: fmt(k), value }));

// Eine Spalte je Spieler; ids: eindeutiges Präfix für die Chart-Container
export function analysisHTML(p, A, id) {
  const q = (k, v, sub) => `<div class="an-q"><small>${k}</small><b class="num">${v}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  return `<div class="an-col" style="--pc:${p.color}">
    <h4>${p.nick}</h4>
    <div class="an-qs">
      ${q('PFEILE', A.darts)}${q('AUFNAHMEN', A.visits, A.busts ? A.busts + ' BUSTS' : '')}${q('Ø AUFNAHME', A.visits ? (A.sum / A.visits).toFixed(1) : '–')}
      ${q('TRIPLE', pct(A.triple, A.darts), A.triple + '×')}${q('DOUBLE', pct(A.double, A.darts), A.double + '×')}${q('BULL', pct(A.bull, A.darts), A.bull + '×')}
      ${q('MISS', pct(A.miss, A.darts), A.miss + '×')}${q('T20-QUOTE', pct(A.t20, A.seg20), 'von ' + A.seg20 + ' in der 20')}
    </div>
    <div class="an-lists">
      <div><h5>MEIST GETROFFENE FELDER</h5><div id="${id}-f"></div></div>
      <div><h5>MEIST GETROFFENE ZAHLEN</h5><div id="${id}-n"></div></div>
      <div><h5>HÄUFIGSTE AUFNAHMEN</h5><div id="${id}-t"></div></div>
      <div><h5>HÄUFIGSTE KOMBIS</h5><div id="${id}-c"></div></div>
    </div></div>`;
}

export function analysisCharts(p, A, id) {
  const c = p.color, $ = s => document.getElementById(s);
  const fields = Object.fromEntries(Object.entries(A.fields).filter(([k]) => k !== 'MISS'));
  hbarChart($(id + '-f'), { rows: top(fields, 10, lab), color: c, fmt: v => v + '×', emptyText: 'Noch keine Pfeile' });
  hbarChart($(id + '-n'), { rows: top(A.numbers, 10, k => numLab(+k)), color: c, fmt: v => v + '×', emptyText: 'Noch keine Pfeile' });
  hbarChart($(id + '-t'), { rows: top(A.totals, 10, k => k + ' PKT'), color: c, fmt: v => v + '×', emptyText: 'Noch keine Aufnahmen' });
  hbarChart($(id + '-c'), { rows: top(A.combos, 8), color: c, fmt: v => v + '×', emptyText: 'Noch keine Aufnahmen' });
}
