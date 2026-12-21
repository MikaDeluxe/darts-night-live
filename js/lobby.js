// Lobby (Startseite): Spieler treffen, persönliche Stats ansehen, Match oder Training starten
import { S, show, hexHTML, fmt1, profile, updatePlayers, shortName } from './app.js';
import { replay, modeShort } from './game.js';
import { emptyStats, playerStats, avg, f9, coPct, DIST_LABELS } from './stats.js';
import { lineChart, barChart, hbarChart } from './charts.js';
import { renderBoard } from './board.js';
import { analyse, analysisHTML, analysisCharts } from './analysis.js';
import { getMatches, getTrainings, fileToAvatar } from './store.js';
import { ring, avgSwitch } from './views.js';
import { DRILLS, MAIN, variantKey, variantText, bestRecord, preselectTraining } from './training.js';

const $ = id => document.getElementById(id);
const brackets = '<i class="br tl"></i><i class="br tr"></i><i class="br bl"></i><i class="br bri"></i>';
const dfmt = iso => new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
const tfmt = iso => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const rankOf = a => (a >= 80 ? 'PRO TOUR' : a >= 60 ? 'CHALLENGER' : a >= 40 ? 'PUB LEGEND' : 'ROOKIE');

export const LB = { pid: null }; // geöffnetes Spielerprofil (null = Übersicht)

// Alle fertigen Matches eines Spielers mit Statistik je Match und gesamt
function agg(pid) {
  const matches = getMatches().filter(m => m.winner && !m.abandoned && m.players.some(p => p.id === pid))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const tot = emptyStats(), per = [];
  matches.forEach(m => {
    const st = replay(m), i = m.players.findIndex(p => p.id === pid);
    per.push({ m, s: playerStats(st, i) });
    playerStats(st, i, tot);
  });
  const trainings = getTrainings().filter(t => t.player?.id === pid && t.result).sort((a, b) => a.endedAt.localeCompare(b.endedAt));
  return { matches, per, tot, wins: matches.filter(m => m.winner === pid).length, trainings };
}

const players = () => [...S.players].sort((x, y) => (x.regular === y.regular ? (x.id === 'p1' ? -1 : y.id === 'p1' ? 1 : 0) : x.regular ? -1 : 1));

export function renderLobby() {
  if (LB.pid && !S.players.find(p => p.id === LB.pid)) LB.pid = null;
  if (LB.pid) return renderProfile(profile(LB.pid));
  const el = $('view-lobby');
  const running = S.match && !S.match.endedAt && S.match.events.length;
  const cards = players().map((p, k) => {
    const a = agg(p.id), n = a.matches.length;
    return `<div class="card profile lob-card ${k % 2 ? 'side-r' : 'side-l'}" data-pid="${p.id}" style="--pc:${p.color}">${brackets}
      ${hexHTML(p, 'prof')}
      <div class="prof-body">
        <div class="meta"><span class="rank">${n ? rankOf(avg(a.tot)) : 'NEU'}</span>${(p.regular ? p.name : 'GAST').toUpperCase()} · ${n} ${n === 1 ? 'MATCH' : 'MATCHES'} · ${a.trainings.length} TRAINING${a.trainings.length === 1 ? '' : 'S'}</div>
        <div class="nick">${p.nick}</div>
        <div class="rings">
          ${ring(avg(a.tot) / 100, p.color, fmt1(avg(a.tot)), 'Ø GESAMT')}
          ${ring(coPct(a.tot) / 100, p.color, coPct(a.tot).toFixed(0) + '%', 'Checkout')}
          ${ring(n ? a.wins / n : 0, p.color, n ? Math.round((a.wins / n) * 100) + '%' : '–', 'Siegquote')}
          ${ring(Math.min(1, a.tot.c180 / 10), '#FFFFFF', a.tot.c180, '180er')}
        </div>
        <div class="lob-open">PROFIL &amp; STATS <span>›</span></div>
      </div></div>`;
  }).join('');
  // Letzte Aktivität: Matches und Trainings gemischt
  const recent = [...getMatches().filter(m => m.events.length && (m.endedAt || !m.abandoned)).map(m => ({ t: m.startedAt, m })),
    ...getTrainings().filter(t => t.result).map(t => ({ t: t.endedAt, tr: t }))].sort((a, b) => b.t.localeCompare(a.t)).slice(0, 8);
  const rows = recent.map(({ m, tr }) => {
    if (tr) {
      const M = MAIN[tr.drill];
      return `<tr><td>${dfmt(tr.endedAt)}</td><td>${tfmt(tr.endedAt)}</td><td class="kind">TRAINING</td><td><span style="color:${profile(tr.player.id).color || tr.player.color}">${shortName(tr.player)}</span></td>
        <td>${DRILLS[tr.drill].name}${variantText(tr.drill, tr.opts) ? ' · ' + variantText(tr.drill, tr.opts) : ''}</td><td class="w">${M.label} ${M.fmt(tr.result)}</td></tr>`;
    }
    const st = replay(m);
    const res = m.abandoned ? 'ABGEBROCHEN' : m.endedAt ? st.legsWon.join(' : ') : 'LÄUFT';
    const w = m.players.find(p => p.id === m.winner);
    return `<tr data-mid="${m.id}"><td>${dfmt(m.startedAt)}</td><td>${tfmt(m.startedAt)}</td><td class="kind">MATCH</td>
      <td>${m.players.map(p => `<span style="color:${p.color}">${shortName(p)}</span>`).join(' · ')}</td>
      <td>${m.mode.start} · ${modeShort(m.mode)}</td><td class="w" style="${w ? 'color:' + w.color : ''}">${res}${w ? ' · ' + shortName(w) : ''}</td></tr>`;
  }).join('');
  el.innerHTML = `<div class="pg dash lobby">
    <header class="pg-head"><div><span class="pg-kicker">DARTS NIGHT LIVE</span><h2>LOBBY</h2>
      <p class="pg-meta">Spieler anklicken = persönliche Stats und Trainingswerte</p></div>
      <div class="pg-tools">${running ? '<button class="btn" data-a="resume">LAUFENDES MATCH FORTSETZEN</button>' : ''}</div></header>
    <div class="profiles">${cards}</div>
    <div class="lob-cta">
      <button class="go-cta" data-a="match">NEUES MATCH</button>
      <button class="go-cta alt" data-a="train">TRAINING</button>
    </div>
    <div class="card mod mod-cut-r"><h3><span class="lbl">LETZTE AKTIVITÄT</span><span class="hint">Klick auf ein Match = Match-Stats</span></h3>
      ${rows ? `<table class="history"><tr><th>Datum</th><th>Zeit</th><th>Art</th><th>Spieler</th><th>Modus</th><th>Ergebnis</th></tr>${rows}</table>` : '<div class="chart-empty">Noch nichts gespielt. Startet ein Match oder ein Training.</div>'}
    </div>
  </div>`;
  el.onclick = e => {
    const t = e.target;
    const a = t.closest('[data-a]')?.dataset.a;
    if (a === 'match') { show('setup'); return; }
    if (a === 'train') { show('train'); return; }
    if (a === 'resume') { show('live'); return; }
    const row = t.closest('tr[data-mid]');
    if (row) { S.statsMatchId = row.dataset.mid; show('stats'); return; }
    const card = t.closest('[data-pid]');
    if (card) { LB.pid = card.dataset.pid; renderLobby(); $('view-lobby').scrollTop = 0; }
  };
}

function renderProfile(p) {
  const el = $('view-lobby');
  const a = agg(p.id), s = a.tot, n = a.matches.length;
  const AN = analyse(a.matches, p.id);
  const kpi = (label, v, sub = '') => `<div class="card pp-kpi"><small>${label}</small><b class="num">${v}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const kpis = [
    kpi('MATCHES', n), kpi('SIEGE', a.wins, n ? Math.round((a.wins / n) * 100) + '% SIEGQUOTE' : ''), kpi('3-DART Ø', fmt1(avg(s))), kpi('FIRST 9 Ø', fmt1(f9(s))),
    kpi('CHECKOUT', coPct(s).toFixed(0) + '%', s.coAtt ? `${s.coHit} / ${s.coAtt}` : ''), kpi('HÖCHSTES FINISH', s.highCo || '–'), kpi('HÖCHSTE AUFNAHME', s.highScore || '–'), kpi('180ER', s.c180),
    kpi('140+', s.c140), kpi('100+', s.c100), kpi('BESTES LEG', s.bestLeg ?? '–', s.bestLeg ? 'DARTS' : ''), kpi('LEGS GEWONNEN', s.legsWon),
  ].join('');
  // Trainingswerte je Variante
  const keys = [...new Set(a.trainings.map(variantKey))];
  const trRows = Object.keys(DRILLS).flatMap(dk => keys.filter(k => k.startsWith(dk + '|')).map(k => {
    const list = a.trainings.filter(t => variantKey(t) === k), M = MAIN[dk];
    const best = bestRecord(p.id, k, list), last = list[list.length - 1];
    const vals = list.slice(-14).map(t => M.val(t.result)), mx = Math.max(...vals, 1), mn = Math.min(...vals);
    const h = v => (M.better === 'min' ? (mx === mn ? 60 : 20 + ((mx - v) / (mx - mn)) * 80) : (v / mx) * 100);
    return `<tr><td class="w">${DRILLS[dk].name}</td><td>${variantText(dk, last.opts) || '–'}</td><td>${list.length}</td><td><b>${M.fmt(best.result)}</b></td><td>${M.fmt(last.result)}</td>
      <td><div class="spark mini" title="Verlauf ${M.label}">${vals.map(v => `<i style="height:${Math.max(6, h(v))}%"></i>`).join('')}</div></td></tr>`;
  }));
  el.innerHTML = `<div class="pg dash lobby prof-page" style="--pc:${p.color}">
    <header class="pg-head"><div><button class="btn ghost back" data-a="back">‹ LOBBY</button>
      <span class="pg-kicker">SPIELERPROFIL</span><h2 style="color:${p.color}">${p.nick}</h2>
      <p class="pg-meta">${(p.regular ? p.name : 'GAST').toUpperCase()} · <b>${n ? rankOf(avg(s)) : 'NEU'}</b> · ${n} ${n === 1 ? 'MATCH' : 'MATCHES'} · ${a.trainings.length} ${a.trainings.length === 1 ? 'TRAINING' : 'TRAININGS'}</p></div>
      <div class="pg-tools">${avgSwitch()}<button class="btn" data-a="photo">FOTO ÄNDERN</button><button class="btn primary" data-a="train">TRAINIEREN</button></div></header>
    <div class="pp-top">
      <div class="card profile pp-hero" style="--pc:${p.color}">${brackets}${hexHTML(p, 'pp')}</div>
      <div class="pp-kpis">${kpis}</div>
    </div>
    <div class="grid2">
      <div class="card mod mod-cut-l"><h3><span class="lbl">3-DART Ø PRO MATCH</span><span class="hint">die letzten ${Math.min(20, n)} Matches</span></h3><div class="chart" id="pp-trend"></div></div>
      <div class="card mod mod-cut-r"><h3><span class="lbl">WO LANDEN DIE PFEILE?</span><span class="hint">alle Matches</span></h3><div class="pp-heat"><div class="boardbox" id="pp-heat"></div></div></div>
    </div>
    <div class="grid2">
      <div class="card mod mod-cut-l"><h3><span class="lbl">SCORING-VERTEILUNG</span><span class="hint">Wie viel Prozent der Aufnahmen landen in welchem Punktebereich?</span></h3><div class="chart" id="pp-dist"></div></div>
      <div class="card mod mod-cut-r"><h3><span class="lbl">LIEBLINGS-FINISH</span><span class="hint">Feld des letzten Pfeils beim Checkout</span></h3><div id="pp-dbl"></div></div>
    </div>
    <div class="card mod mod-cut-l"><h3><span class="lbl">WURF-ANALYSE</span><span class="hint">alle Pfeile und Aufnahmen aus allen Matches</span></h3>${analysisHTML(p, AN, 'pp-an')}</div>
    <div class="card mod mod-cut-r"><h3><span class="lbl">TRAINING</span><span class="hint">Bestwert und Verlauf je Spiel und Variante</span></h3>
      ${trRows.length ? `<table class="history"><tr><th>Spiel</th><th>Variante</th><th>Anzahl</th><th>Bestwert</th><th>Zuletzt</th><th>Verlauf</th></tr>${trRows.join('')}</table>`
        : '<div class="chart-empty">Noch keine Trainings. Über „Trainieren“ geht es los.</div>'}
    </div>
    <input type="file" id="pp-file" accept="image/*" hidden>
  </div>`;
  const last = a.per.slice(-20);
  lineChart($('pp-trend'), { series: [{ name: p.nick, short: shortName(p), color: p.color, values: last.map(x => avg(x.s)) }],
    xLabels: last.map(x => dfmt(x.m.startedAt).slice(4)), emptyText: 'Noch keine fertigen Matches' });
  renderBoard($('pp-heat'), { counts: s.segHits, color: p.color });
  barChart($('pp-dist'), { categories: DIST_LABELS, yFmt: v => v.toFixed(0) + '%', series: [{ name: p.nick, color: p.color, values: s.dist.map(v => (s.visits ? (v / s.visits) * 100 : 0)) }] });
  analysisCharts(p, AN, 'pp-an');
  hbarChart($('pp-dbl'), { rows: Object.entries(s.finishDoubles).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([label, value]) => ({ label, value })), color: p.color });
  el.onclick = e => {
    const act = e.target.closest('[data-a]')?.dataset.a;
    if (act === 'back') { LB.pid = null; renderLobby(); }
    else if (act === 'photo') $('pp-file').click();
    else if (act === 'train') { preselectTraining(p.id); show('train'); }
  };
  $('pp-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const data = await fileToAvatar(f);
    updatePlayers(S.players.map(x => (x.id === p.id ? { ...x, avatar: data } : x)));
    renderLobby();
  };
}
