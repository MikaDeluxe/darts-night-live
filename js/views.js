// Setup-, Match-Stats- und Dashboard-Ansichten
import { S, startMatch, show, hexHTML, toast, fmt1, updatePlayers, profile, leftIndex, shortName } from './app.js';
import { newMatch, replay, modeText, modeShort, legsNeeded } from './game.js';
import { checkoutRoutes } from './checkout.js';
import { makeDart } from './ble.js';
import { emptyStats, playerStats, avg, f9, coPct, statsCfg, legAvg, DIST_LABELS } from './stats.js';
import { lineChart, barChart, hbarChart } from './charts.js';
import { renderBoard } from './board.js';
import { analyse, analysisHTML, analysisCharts } from './analysis.js';
import { voiceList, currentVoice, setVoice, announce, unlockAudio, hype, ask } from './fx.js';
import { editPlayerDialog } from './dialogs.js';
import { saveSettings, GUEST_COLORS, fileToAvatar, getMatches, saveMatch, deleteMatch, exportAll, importAll } from './store.js';

const $ = id => document.getElementById(id);
const OUT_TXT = { double: 'Double Out', single: 'Single Out', master: 'Master Out' };
const dfmt = iso => new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' });
const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  play: ico('<polygon points="6 3 20 12 6 21 6 3"/>'),
  down: ico('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>'),
  up: ico('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>'),
  flask: ico('<path d="M10 2v7.31"/><path d="M14 9.3V1.99"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/>'),
  trash: ico('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>'),
  x: ico('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  pen: ico('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
};
const brackets = '<i class="br tl"></i><i class="br tr"></i><i class="br bl"></i><i class="br bri"></i>';
// Spieler 1 immer links, Spieler 2 immer rechts (Design-Regel); sonst Reihenfolge des Matches
const sideOrder = ps => (ps.length === 2 && leftIndex(ps) === 1 ? [1, 0] : ps.map((_, i) => i));
const tfmt = iso => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

// =====================================================================
// SETUP
// =====================================================================
let sel = null;
const LEG_OPTS = { first: [1, 2, 3, 4, 5, 7], best: [3, 5, 7, 9, 11] };
// Schalter für die Bust-Wertung im Average (wirkt sofort auf Live, Match-Stats und Dashboard)
export const avgSwitch = () => `<button class="avg-switch ${statsCfg.bust}" data-avgmode title="Wie werden Busts im Average gezählt?">
  <span>Ø-Wertung</span><b class="${statsCfg.bust === 'karella' ? 'on' : ''}">KARELLA</b><i><u></u></i><b class="${statsCfg.bust === 'pdc' ? 'on' : ''}">PDC</b></button>`;

export function renderSetup() {
  if (!sel) sel = { ids: ['p1', 'p2'], start: S.settings.start, out: S.settings.out, format: S.settings.format || 'first', legs: S.settings.legs ?? S.settings.legsToWin ?? 3, starter: 0 };
  sel.ids = sel.ids.filter(id => S.players.find(p => p.id === id));
  const el = $('view-setup');
  const running = S.match && !S.match.endedAt;
  const chip = (group, val, label) => `<button data-g="${group}" data-v="${val}" class="${String(sel[group]) === String(val) ? 'on' : ''}">${label}</button>`;
  el.innerHTML = `<div class="pg setup">
    <header class="pg-head"><div><span class="pg-kicker">MATCH-SETUP</span><h2>NEUES MATCH</h2></div>
      <div class="pg-tools">${running ? `<button class="btn" data-a="resume">${I.play}LAUFENDES MATCH FORTSETZEN</button>` : ''}</div></header>
    <section class="card mod"><h3><span class="lbl">SPIELER</span><span class="hint">Klick = dabei / nicht dabei · Klick aufs Bild = Foto hochladen · Stift = Profil ändern · max. 4</span></h3>
      <div class="roster">
        ${[...S.players].sort((x, y) => (x.regular === y.regular ? (x.id === 'p1' ? -1 : y.id === 'p1' ? 1 : 0) : x.regular ? -1 : 1)).map(p => {
          const idx = sel.ids.indexOf(p.id);
          return `<div class="pick ${idx >= 0 ? 'on' : ''}" data-id="${p.id}" style="--pc:${p.color}">${brackets}
            ${idx >= 0 ? `<span class="order">P${idx + 1}</span>` : ''}
            ${p.regular ? `<button class="x edit" data-edit="${p.id}" title="Profil bearbeiten">${I.pen}</button>` : `<button class="x" data-del="${p.id}" title="Gast entfernen">${I.x}</button>`}
            <div class="pick-av" data-avatar="${p.id}" title="Foto hochladen">${hexHTML(p)}</div>
            ${p.regular ? `<div class="nick">${p.nick}</div><div class="pname">${p.name}</div>`
              : `<input data-nick="${p.id}" value="${p.nick}" maxlength="22"><div class="pname">GAST</div>`}
          </div>`;
        }).join('')}
        ${S.players.filter(p => !p.regular).length < 2 ? '<div class="pick add" data-a="guest"><b>+</b>GAST HINZUFÜGEN</div>' : ''}
      </div>
    </section>
    <section class="card mod opts"><h3><span class="lbl">MODUS</span></h3>
      <div class="opt"><label>Startpunkte</label><div class="chips">${chip('start', 301, '301')}${chip('start', 501, '501')}${chip('start', 701, '701')}</div></div>
      <div class="opt"><label>Finish</label><div class="chips">${chip('out', 'double', 'Double Out')}${chip('out', 'single', 'Single Out')}${chip('out', 'master', 'Master Out')}</div></div>
      <div class="opt"><label>Format</label><div class="chips">${chip('format', 'first', 'First to')}${chip('format', 'best', 'Best of')}</div></div>
      <div class="opt"><label>${sel.format === 'best' ? 'Legs angesetzt' : 'Legs zum Sieg'}</label><div class="chips">${LEG_OPTS[sel.format].map(n => chip('legs', n, n)).join('')}</div>
        <p class="opt-hint">${sel.format === 'best' ? `Best of ${sel.legs}: Wer ${legsNeeded('best', sel.legs)} Legs hat, gewinnt.${sel.legs > 1 ? ` Bei ${legsNeeded('best', sel.legs) - 1} : ${legsNeeded('best', sel.legs) - 1} gibt es einen Decider.` : ''}` : `First to ${sel.legs}: Wer zuerst ${sel.legs} ${sel.legs === 1 ? 'Leg' : 'Legs'} gewinnt, gewinnt das Match.`}</p></div>
      <div class="opt"><label>Wer wirft an?</label><div class="chips">${sel.ids.map((id, i) => chip('starter', i, shortName(profile(id)))).join('')}${chip('starter', 'random', 'Zufall')}</div></div>
      <div class="opt"><label>Bust im Average</label><div>${avgSwitch()}</div></div>
      <div class="opt"><label>Sprecher-Stimme · eigene MP3s in audio/ haben Vorrang</label><div class="voice-row">
        <select id="voice-pick" class="field">${voiceList().map(v => `<option ${v.name === currentVoice() ? 'selected' : ''}>${v.name}</option>`).join('') || '<option>Keine Stimme gefunden</option>'}</select>
        <button class="btn" data-a="voice-test">${I.play}TEST</button></div></div>
    </section>
    <footer class="go">
      <div class="tools">
        <button class="btn ghost" data-a="export">${I.down}BACKUP SPEICHERN</button>
        <button class="btn ghost" data-a="import">${I.up}BACKUP LADEN</button>
        <button class="btn ghost" data-a="demo">${I.flask}DEMO-MATCHES</button>
      </div>
      <button class="go-cta" data-a="go">GAME ON</button>
    </footer>
    <input type="file" id="file-avatar" accept="image/*" hidden>
    <input type="file" id="file-import" accept="application/json" hidden>
  </div>`;

  let avatarFor = null;
  el.onchange = e => {
    if (e.target.id === 'voice-pick') { setVoice(e.target.value); S.settings.voice = e.target.value; saveSettings(S.settings); }
  };
  el.onclick = async e => {
    const t = e.target;
    const a = t.closest('[data-a]')?.dataset.a;
    if (t.closest('input')) return;
    if (t.closest('[data-edit]')) { editPlayerDialog(t.closest('[data-edit]').dataset.edit).then(ch => ch && renderSetup()); return; }
    if (t.closest('[data-del]')) {
      const id = t.closest('[data-del]').dataset.del;
      updatePlayers(S.players.filter(p => p.id !== id)); sel.ids = sel.ids.filter(x => x !== id); renderSetup(); return;
    }
    if (t.closest('[data-avatar]')) { avatarFor = t.closest('[data-avatar]').dataset.avatar; $('file-avatar').click(); return; }
    if (t.closest('[data-g]')) {
      const b = t.closest('[data-g]'); const g = b.dataset.g; const v = b.dataset.v;
      sel[g] = g === 'out' || g === 'format' || v === 'random' ? v : +v;
      if (g === 'format' && !LEG_OPTS[sel.format].includes(sel.legs)) sel.legs = sel.format === 'best' ? 5 : 3;
      renderSetup(); return;
    }
    if (a === 'voice-test') {
      unlockAudio();
      announce([{ k: 'ladies-and-gentlemen', t: 'Ladies and gentlemen!' }, { k: 'introducing', t: 'Introducing' }, { k: 'name-p1', t: hype(profile('p1').nick || 'Player One'), rate: 0.85 }, { k: 'n-180', t: 'One hundred and eighty!' }]);
      return;
    }
    if (a === 'guest') {
      const used = S.players.map(p => p.color);
      const color = GUEST_COLORS.find(c => !used.includes(c)) || GUEST_COLORS[0];
      const n = S.players.filter(p => !p.regular).length + 1;
      const g = { id: 'g' + Date.now().toString(36), name: 'Gast ' + n, nick: 'GAST ' + n, color, avatar: null, regular: false };
      updatePlayers([...S.players, g]);
      if (sel.ids.length < 4) sel.ids.push(g.id);
      renderSetup(); return;
    }
    if (a === 'resume') { show('live'); return; }
    if (a === 'export') {
      const blob = new Blob([exportAll()], { type: 'application/json' });
      const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = 'darts-night-backup-' + new Date().toISOString().slice(0, 10) + '.json'; l.click();
      return;
    }
    if (a === 'import') { $('file-import').click(); return; }
    if (a === 'demo') { makeDemo(); toast('8 Demo-Matches erzeugt – schau ins Dashboard'); return; }
    if (a === 'go') {
      if (sel.ids.length < 1) { toast('Mindestens einen Spieler auswählen'); return; }
      const players = sel.ids.map(id => profile(id));
      const starter = sel.starter === 'random' ? Math.floor(Math.random() * players.length) : Math.min(+sel.starter || 0, players.length - 1);
      if (sel.starter === 'random') toast('Zufall: ' + players[starter].nick + ' wirft an!');
      startMatch({ players, start: sel.start, out: sel.out, format: sel.format, legs: sel.legs, legsToWin: legsNeeded(sel.format, sel.legs), starter });
      return;
    }
    const pick = t.closest('.pick[data-id]');
    if (pick) {
      const id = pick.dataset.id, i = sel.ids.indexOf(id);
      if (i >= 0) sel.ids.splice(i, 1); else if (sel.ids.length < 4) sel.ids.push(id); else toast('Maximal 4 Spieler');
      if (sel.starter !== 'random' && sel.starter >= sel.ids.length) sel.starter = 0;
      renderSetup();
    }
  };
  el.querySelectorAll('[data-nick]').forEach(inp => inp.onchange = () => {
    const v = inp.value.trim().toUpperCase() || 'GAST';
    updatePlayers(S.players.map(p => p.id === inp.dataset.nick ? { ...p, nick: v, name: inp.value.trim() || 'Gast' } : p));
    renderSetup();
  });
  $('file-avatar').onchange = async e => {
    const f = e.target.files[0]; if (!f || !avatarFor) return;
    const data = await fileToAvatar(f);
    updatePlayers(S.players.map(p => p.id === avatarFor ? { ...p, avatar: data } : p));
    renderSetup();
  };
  $('file-import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { importAll(await f.text()); toast('Backup geladen'); setTimeout(() => location.reload(), 800); }
    catch (err) { toast('Backup konnte nicht gelesen werden'); }
  };
}

// =====================================================================
// SPIELBOGEN: jede Aufnahme mit Pfeilen, Punkten und Rest (Live und Match-Stats)
// =====================================================================
const dlab = d => (d.label === 'MISS' ? '–' : d.label === 'SB' ? '25' : d.label === 'DB' ? 'BULL' : d.label);
function cells(v, cur) {
  if (!v) return { d: '', s: '', r: '', c: 'none' };
  const open = cur && v === cur && !v.bust && !v.checkout && v.darts.length < 3;
  const c = v.bust ? 'bust' : v.checkout ? 'co' : open ? 'cur' : v.score === 180 ? 'max' : v.score >= 100 ? 'ton' : '';
  return { d: v.darts.map(dlab).join(' '), s: v.bust ? 'BUST' : v.checkout ? '✓ ' + v.score : v.score, r: v.checkout ? '0' : v.restAfter, c };
}
// st = replay(match), li = Leg-Index, ord = Spieler-Reihenfolge, newest = neueste Runde oben (Live)
export function sheetHTML(match, st, li, ord, { newest = false, foot = true, rest = true } = {}) {
  const leg = st.legs[li], ps = match.players;
  const per = ps.map(() => []);
  leg.visits.forEach(v => per[v.p].push(v));
  const R = Math.max(0, ...per.map(a => a.length));
  let rounds = Array.from({ length: R }, (_, k) => ({ k: k + 1, vs: per.map(a => a[k] || null) }));
  if (newest) rounds = rounds.reverse();
  const cur = st.visit;
  if (ord.length === 2) {
    const [L, Rr] = ord, pl = ps[L], pr = ps[Rr];
    const row = ({ k, vs }) => {
      const a = cells(vs[L], cur), b = cells(vs[Rr], cur);
      return `<tr><td class="d ${a.c}">${a.d}</td><td class="s ${a.c}">${a.s}</td>${rest ? `<td class="r">${a.r}</td>` : ''}<th>${k}</th>${rest ? `<td class="r">${b.r}</td>` : ''}<td class="s ${b.c}">${b.s}</td><td class="d ${b.c}">${b.d}</td></tr>`;
    };
    const fa = legAvg(leg, L), fb = legAvg(leg, Rr);
    const cs = rest ? 3 : 2, RH = rest ? '<th class="r">REST</th>' : '';
    return `<table class="sheet duo ${rest ? '' : 'norest'}" style="--l:${pl.color};--r:${pr.color}">
      <thead><tr class="who"><th colspan="${cs}" style="color:${pl.color}">${shortName(pl)}</th><th></th><th colspan="${cs}" style="color:${pr.color}">${shortName(pr)}</th></tr>
      <tr class="sub"><th class="d">PFEILE</th><th class="s">PUNKTE</th>${RH}<th>#</th>${RH}<th class="s">PUNKTE</th><th class="d">PFEILE</th></tr></thead>
      <tbody>${rounds.map(row).join('') || `<tr><td colspan="${cs * 2 + 1}" class="empty">Noch keine Aufnahme in diesem Leg</td></tr>`}</tbody>
      ${foot ? `<tfoot><tr><td colspan="${cs}">Ø <b>${fmt1(fa.avg)}</b> · ${fa.darts} DARTS</td><th></th><td colspan="${cs}">Ø <b>${fmt1(fb.avg)}</b> · ${fb.darts} DARTS</td></tr></tfoot>` : ''}</table>`;
  }
  return `<table class="sheet many"><thead><tr class="who"><th>#</th>${ord.map(i => `<th style="color:${ps[i].color}">${shortName(ps[i])}</th>`).join('')}</tr></thead>
    <tbody>${rounds.map(({ k, vs }) => `<tr><th>${k}</th>${ord.map(i => { const c = cells(vs[i], cur); return `<td class="s ${c.c}">${c.s}<small>${c.d}</small></td>`; }).join('')}</tr>`).join('')}</tbody>
    ${foot ? `<tfoot><tr><th></th>${ord.map(i => `<td>Ø <b>${fmt1(legAvg(leg, i).avg)}</b></td>`).join('')}</tr></tfoot>` : ''}</table>`;
}

// =====================================================================
// MATCH-STATS
// =====================================================================
export function renderStats(match) {
  const el = $('view-stats');
  const all = getMatches().filter(m => m.events.length).reverse();
  if (!match) { el.innerHTML = `<div class="pg"><header class="pg-head"><div><span class="pg-kicker">MATCH-STATS</span><h2>NOCH KEIN MATCH</h2></div></header><div class="card mod chart-empty">Spielt ein Match, dann erscheinen hier die Zahlen.</div></div>`; return; }
  const st = replay(match);
  const ord = sideOrder(match.players);
  const allStats = match.players.map((_, i) => playerStats(st, i));
  const stats = ord.map(i => allStats[i]);
  const ps = ord.map(i => match.players[i]);
  const legsIn = ord.map(i => st.legsWon[i]);
  const status = match.abandoned ? 'ABGEBROCHEN' : st.finished
    ? `${match.players[st.winner].nick} GEWINNT ${[st.legsWon[st.winner], ...st.legsWon.filter((_, k) => k !== st.winner)].join(' : ')}`
    : `LÄUFT · ${legsIn.join(' : ')}`;

  const rows = [
    ['Legs gewonnen', s => s.legsWon, v => v, 'max'],
    ['3-Dart Average', s => avg(s), fmt1, 'max'],
    ['First 9 Average', s => f9(s), fmt1, 'max'],
    ['Checkout-Quote', s => coPct(s), (v, s) => `${v.toFixed(1)}% <small>${s.coHit}/${s.coAtt}</small>`, 'max'],
    ['Höchstes Finish', s => s.highCo, v => v || '–', 'max'],
    ['Höchste Aufnahme', s => s.highScore, v => v || '–', 'max'],
    ['180er', s => s.c180, v => v, 'max'],
    ['140+', s => s.c140, v => v, 'max'],
    ['100+', s => s.c100, v => v, 'max'],
    ['60+', s => s.c60, v => v, 'max'],
    ['Bestes Leg (Darts)', s => s.bestLeg ?? 0, v => v || '–', 'min'],
    ['Ø Darts / gew. Leg', s => (s.legsWon ? s.wonLegDarts / s.legsWon : 0), v => (v ? v.toFixed(1) : '–'), 'min'],
    ['Busts', s => s.busts, v => v, 'none'],
    ['Darts geworfen', s => s.darts, v => v, 'none'],
  ];
  const mid = Math.max(1, Math.floor(ps.length / 2));
  const table = `<table class="bigstat"><tr>${ps.map((p, i) => `${i === mid ? '<th></th>' : ''}<th style="--pc:${p.color}">${hexHTML(p, 'mini')}<span>${p.nick}</span></th>`).join('')}${ps.length === 1 ? '<th></th>' : ''}</tr>
    ${rows.map(([label, get, f, best]) => {
      const vals = stats.map(get), valid = vals.filter(v => v > 0);
      const target = best === 'max' ? Math.max(...valid) : best === 'min' ? Math.min(...valid) : null;
      const uniq = valid.length > 1 && vals.filter(v => v === target).length === 1;
      const cells = vals.map((v, i) => `<td class="${uniq && v === target ? 'best' : ''}" style="--pc:${ps[i].color}"><span>${f(v, stats[i])}</span></td>`);
      cells.splice(mid, 0, `<td class="lbl">${label}</td>`);
      return `<tr>${cells.join('')}</tr>`;
    }).join('')}</table>`;

  const mp = match.players;
  const legsTable = `<table class="history"><tr><th>Leg</th><th>Anwurf</th><th>Gewinner</th><th>Darts</th><th>Checkout</th></tr>
    ${st.legs.map((l, i) => {
      if (l.winner === null) return `<tr><td>${i + 1}</td><td>${shortName(mp[l.starter])}</td><td colspan="3" class="muted">läuft …</td></tr>`;
      const w = l.winner, dn = l.visits.filter(v => v.p === w).reduce((a, v) => a + v.darts.length, 0);
      const co = l.visits[l.visits.length - 1];
      return `<tr style="--pc:${mp[w].color}"><td>${i + 1}</td><td>${shortName(mp[l.starter])}</td><td class="w">${mp[w].nick}</td><td>${dn}</td><td><b>${co.restBefore}</b> ${co.darts.map(d => d.label).join(' ')}</td></tr>`;
    }).join('')}</table>`;

  el.innerHTML = `<div class="pg">
    <header class="pg-head"><div><span class="pg-kicker">MATCH-STATS · ${dfmt(match.startedAt).toUpperCase()} · ${tfmt(match.startedAt)} UHR</span>
      <h2>${ps.map(p => `<span style="color:${p.color}">${p.nick}</span>`).join(' <em>VS</em> ')}</h2>
      <p class="pg-meta">${match.mode.start} · ${OUT_TXT[match.mode.out].toUpperCase()} · ${modeText(match.mode)} · <b>${status}</b></p></div>
      <div class="pg-tools">${avgSwitch()}<select id="match-pick" class="field">${all.map(m => `<option value="${m.id}" ${m.id === match.id ? 'selected' : ''}>${dfmt(m.startedAt)} ${tfmt(m.startedAt)} – ${m.players.map(p => shortName(p)).join(' vs ')}${m.abandoned ? ' (abgebr.)' : ''}</option>`).join('')}</select></div>
    </header>
    <div class="grid2">
      <div class="card mod mod-cut-l"><h3><span class="lbl">STATISTIK WIE IM TV</span></h3>${table}</div>
      <div class="col">
        <div class="card mod"><h3><span class="lbl">AVERAGE-VERLAUF</span><span class="hint">laufender 3-Dart Ø je Aufnahme</span></h3><div class="chart" id="c-run"></div></div>
        <div class="card mod mod-cut-r"><h3><span class="lbl">PUNKTE JE AUFNAHME</span></h3><div class="chart" id="c-visits"></div></div>
      </div>
    </div>
    <div class="grid2">
      <div class="card mod mod-cut-l"><h3><span class="lbl">SCORING-VERTEILUNG</span><span class="hint">Anzahl Aufnahmen je Punktebereich</span></h3><div class="chart" id="c-dist"></div></div>
      <div class="card mod mod-cut-r"><h3><span class="lbl">LEGS</span></h3>${legsTable}</div>
    </div>
    <div class="card mod mod-cut-l"><h3><span class="lbl">SPIELBOGEN</span><span class="hint">jede Aufnahme mit Pfeilen, Punkten und Rest</span></h3>
      <div class="sheets">${st.legs.map((l, i) => {
        const w = l.winner;
        return `<div class="sheet-leg"><h4>LEG ${i + 1}<span>ANWURF ${shortName(match.players[l.starter])}${w !== null ? ` · GEWINNER <b style="color:${match.players[w].color}">${shortName(match.players[w])}</b>` : ' · LÄUFT'}</span></h4>${sheetHTML(match, st, i, ord)}</div>`;
      }).join('')}</div>
    </div>
  </div>`;
  $('match-pick').onchange = e => { S.statsMatchId = e.target.value; renderStats(getMatches().find(m => m.id === e.target.value)); };
  const series = get => ps.map((p, i) => ({ name: p.nick, short: shortName(p), color: p.color, values: get(stats[i]) }));
  lineChart($('c-run'), { series: series(s => s.runAvg), xLabels: null });
  lineChart($('c-visits'), { series: series(s => s.scores), yFmt: v => String(Math.round(v)), yMax: 180 });
  barChart($('c-dist'), { categories: DIST_LABELS, series: series(s => s.dist) });
}

// =====================================================================
// DASHBOARD
// =====================================================================

// Ring-Anzeige (0..1)
export function ring(frac, color, value, label) {
  const r = 40, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  return `<div class="ring" style="--rc:${color}"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="${r}"/>
    <circle class="val" cx="50" cy="50" r="${r}" stroke="${color}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"/></svg>
    <div class="rv">${value}</div><small>${label}</small></div>`;
}

function profileCard(p, tot, per, wins, total) {
  const mine = per.filter(x => x.byId[p.id]);
  const last = mine.slice(-14).map(x => avg(x.byId[p.id]));
  const maxA = Math.max(60, ...last);
  const winPct = total ? wins / total : 0;
  const rank = avg(tot) >= 80 ? 'PRO TOUR' : avg(tot) >= 60 ? 'CHALLENGER' : avg(tot) >= 40 ? 'PUB LEGEND' : 'ROOKIE';
  return `<div class="card profile ${p.id === 'p2' ? 'side-r' : 'side-l'}" style="--pc:${p.color}">${brackets}
    ${hexHTML(p, 'prof')}
    <div class="prof-body">
      <div class="meta"><span class="rank">${rank}</span>${p.name.toUpperCase()} · ${mine.length} MATCHES</div>
      <div class="nick">${p.nick}</div>
      <div class="rings">
        ${ring(avg(tot) / 100, p.color, fmt1(avg(tot)), 'Ø GESAMT')}
        ${ring(coPct(tot) / 100, p.color, coPct(tot).toFixed(0) + '%', 'Checkout')}
        ${ring(winPct, p.color, Math.round(winPct * 100) + '%', 'Siegquote')}
        ${ring(Math.min(1, tot.c180 / 10), '#FFFFFF', tot.c180, '180er')}
      </div>
      ${last.length ? `<div class="form-trend"><small>FORM · Ø JE MATCH${mine.length > last.length ? ` · LETZTE ${last.length}` : ''}</small>
        <div class="spark" title="3-Dart-Average pro Match, links das älteste">${last.map(v => `<span><b>${fmt1(v)}</b><i style="height:calc(${((v / maxA) * 100).toFixed(1)} * 0.64 * var(--u))"></i></span>`).join('')}</div></div>` : ''}
    </div></div>`;
}

const ACT_SLOTS = [['< 16', 0, 16], ['16–18', 16, 18], ['18–20', 18, 20], ['20–22', 20, 22], ['22+', 22, 24]];
const ACT_DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const ACT_RAMP = ['#2B2347', '#43307A', '#6440B0', '#9B5DE5', '#C9A8F5'];
function activityGrid(per) {
  const cell = {};
  per.forEach(({ m, byId }) => {
    const d = new Date(m.startedAt), day = (d.getDay() + 6) % 7, h = d.getHours();
    const slot = ACT_SLOTS.findIndex(([, a, b]) => h >= a && h < b);
    const k = day + ':' + slot;
    const c = cell[k] || (cell[k] = { n: 0, pts: 0, darts: 0 });
    c.n++;
    Object.values(byId).forEach(s => { c.pts += s.points; c.darts += s.darts; });
  });
  const max = Math.max(1, ...Object.values(cell).map(c => c.n));
  let h = '<div class="act"><span></span>' + ACT_DAYS.map(d => `<span class="h">${d}</span>`).join('');
  ACT_SLOTS.forEach(([label], si) => {
    h += `<span class="r">${label}</span>`;
    for (let d = 0; d < 7; d++) {
      const c = cell[d + ':' + si];
      if (!c) { h += '<span class="c"></span>'; continue; }
      const col = ACT_RAMP[Math.min(4, Math.floor((c.n / max) * 4.99))];
      const a = c.darts ? (c.pts / c.darts) * 3 : 0;
      h += `<span class="c" data-n="${c.n}" style="background:${col}" title="${ACT_DAYS[d]} ${label} Uhr: ${c.n} Match${c.n > 1 ? 'es' : ''}, Ø ${a.toFixed(1)}"></span>`;
    }
  });
  return h + '</div><div class="act-legend">weniger ' + ACT_RAMP.map(c => `<i style="background:${c}"></i>`).join('') + ' mehr</div>';
}

let dashMetric = 'avg';
let heatDay = 'all'; // Heatmap: 'all' oder ein Spieltag 'JJJJ-MM-TT'
const dayKey = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayLabel = k => new Date(k + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
export function renderDash() {
  const el = $('view-dash');
  const matches = getMatches().filter(m => m.winner && !m.abandoned).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const p1 = profile('p1'), p2 = profile('p2');
  const duo = [p1, p2];
  if (!matches.length) {
    el.innerHTML = `<div class="pg"><header class="pg-head"><div><span class="pg-kicker">DASHBOARD</span><h2>NOCH KEINE MATCHES</h2></div></header>
      <div class="card mod chart-empty">Spielt ein Match zu Ende oder erzeugt im Setup Demo-Matches, um das Dashboard auszuprobieren.</div></div>`;
    return;
  }
  // Pro Match & Spieler rechnen
  const per = matches.map(m => {
    const st = replay(m);
    const byId = {};
    m.players.forEach((p, i) => { byId[p.id] = playerStats(st, i); });
    return { m, st, byId };
  });
  const tot = {}; // All-Time je Spieler
  duo.forEach(p => { tot[p.id] = emptyStats(); });
  per.forEach(({ st, m }) => m.players.forEach((p, i) => { if (tot[p.id]) playerStats(st, i, tot[p.id]); }));
  const h2h = per.filter(x => x.byId.p1 && x.byId.p2);
  const AN = Object.fromEntries(duo.map(p => [p.id, analyse(matches, p.id)]));
  const wins = { p1: h2h.filter(x => x.m.winner === 'p1').length, p2: h2h.filter(x => x.m.winner === 'p2').length };
  const allWins = id => per.filter(x => x.m.winner === id).length;
  const days = [...new Set(per.map(x => dayKey(x.m.startedAt)))].sort().reverse();
  if (!days.includes(heatDay)) heatDay = 'all';
  const dayN = k => per.filter(x => dayKey(x.m.startedAt) === k).length;

  const kpi = (label, a, b, fmt = v => v, higherBetter = true, sub = '') => {
    const lead = a === b ? -1 : (a > b) === higherBetter ? 0 : 1;
    return `<div class="card kpi"><small>${label}</small><div class="vs2">
      <span class="num ${lead === 0 ? 'lead' : ''}" style="--pc:${p1.color}">${fmt(a)}</span><em>:</em>
      <span class="num ${lead === 1 ? 'lead' : ''}" style="--pc:${p2.color}">${fmt(b)}</span></div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`;
  };
  const M = tot.p1, C = tot.p2;
  const form = id => h2h.slice(-10).map(x => {
    const w = x.m.winner === id;
    return `<span class="${w ? 'w' : ''}" title="${dfmt(x.m.startedAt)}: ${w ? 'Sieg' : 'Niederlage'}">${w ? 'S' : 'N'}</span>`;
  }).join('');

  el.innerHTML = `<div class="pg dash">
    <header class="pg-head"><div><span class="pg-kicker">ALL-TIME HEAD-TO-HEAD</span>
      <h2><span style="color:${p1.color}">${p1.nick}</span> <em>VS</em> <span style="color:${p2.color}">${p2.nick}</span></h2>
      <p class="pg-meta">${matches.length} MATCHES · ${h2h.length} DIREKTE DUELLE${matches.some(m => m.demo) ? ' · <b class="demo">ENTHÄLT DEMO-DATEN</b> <button class="btn mini" id="del-demo">DEMO-DATEN LÖSCHEN</button>' : ''}</p></div>
      <div class="pg-tools col">${avgSwitch()}
        <div class="formbox"><small>FORM · LETZTE 10 DUELLE</small>
          <div class="form" style="--pc:${p1.color}"><b>${shortName(p1)}</b>${form('p1')}</div>
          <div class="form" style="--pc:${p2.color}"><b>${shortName(p2)}</b>${form('p2')}</div></div></div>
    </header>
    <div class="profiles">${profileCard(p1, M, per, allWins('p1'), per.filter(x => x.byId.p1).length)}${profileCard(p2, C, per, allWins('p2'), per.filter(x => x.byId.p2).length)}</div>
    <div class="kpis">
      ${kpi('Siege (Duelle)', wins.p1, wins.p2, v => v, true, `alle Matches ${allWins('p1')} : ${allWins('p2')}`)}
      ${kpi('Legs gewonnen', M.legsWon, C.legsWon)}
      ${kpi('3-Dart Ø gesamt · alle Matches', avg(M), avg(C), fmt1)}
      ${kpi('Checkout-Quote', coPct(M), coPct(C), v => v.toFixed(0) + '%')}
      ${kpi('180er', M.c180, C.c180)}
      ${kpi('Höchstes Finish', M.highCo, C.highCo, v => v || '–')}
    </div>
    <div class="grid2">
      <div class="card mod mod-cut-l"><h3><span class="lbl">VERLAUF PRO MATCH</span><span class="seg hseg" id="metric">${[['avg', '3-Dart Ø'], ['f9', 'First 9'], ['co', 'Checkout %'], ['hi', 'Höchste Aufn.']].map(([k, l]) => `<button data-k="${k}" class="${dashMetric === k ? 'on' : ''}">${l}</button>`).join('')}</span></h3><div class="chart" id="d-trend"></div></div>
      <div class="card mod mod-cut-r"><h3><span class="lbl">RIVALITÄTS-KURVE</span><span class="hint">Siege kumuliert</span></h3><div class="chart" id="d-rival"></div></div>
    </div>
    <div class="grid3">
      <div class="card mod mod-cut-l"><h3><span class="lbl">SCORING-VERTEILUNG</span><span class="hint">Wie viel Prozent der Aufnahmen landen in welchem Punktebereich?</span></h3><div class="chart" id="d-dist"></div></div>
      <div class="card mod"><h3><span class="lbl">LIEBLINGS-FINISH</span><span class="hint">Feld des letzten Pfeils beim Checkout</span></h3><div class="dbl2">
        <div style="--pc:${p1.color}"><h4>${p1.nick}</h4><div id="d-dbl-m"></div></div>
        <div style="--pc:${p2.color}"><h4>${p2.nick}</h4><div id="d-dbl-c"></div></div></div></div>
      <div class="card mod mod-cut-r"><h3><span class="lbl">TON-STATISTIK</span><span class="hint">Anzahl Aufnahmen, alle Matches</span></h3><div class="chart" id="d-tons"></div></div>
    </div>
    <div class="grid2 wide-l">
      <div class="card mod mod-cut-l"><h3><span class="lbl">WO LANDEN DIE PFEILE?</span>
        <select id="heat-day" class="field heat-day" title="Heatmap für alle Matches oder einen bestimmten Spieltag">
          <option value="all">GESAMT · alle ${matches.length} Matches</option>
          ${days.map(k => `<option value="${k}" ${k === heatDay ? 'selected' : ''}>${dayLabel(k)} · ${dayN(k)} ${dayN(k) === 1 ? 'Match' : 'Matches'}</option>`).join('')}
        </select></h3><div class="boards2">
        <div style="--pc:${p1.color}"><h4>${p1.nick}</h4><div class="boardbox" id="d-heat-m"></div></div>
        <div style="--pc:${p2.color}"><h4>${p2.nick}</h4><div class="boardbox" id="d-heat-c"></div></div></div></div>
      <div class="card mod mod-cut-r"><h3><span class="lbl">WANN WIRD GESPIELT?</span><span class="hint">Wochentag × Uhrzeit</span></h3>${activityGrid(per)}</div>
    </div>
    <div class="card mod mod-cut-l"><h3><span class="lbl">WURF-ANALYSE</span><span class="hint">alle Pfeile und Aufnahmen aus allen Matches</span></h3>
      <div class="an-duo">${duo.map(p => analysisHTML(p, AN[p.id], 'd-an-' + p.id)).join('')}</div></div>
    <div class="card mod mod-cut-r"><h3><span class="lbl">SPIEL-HISTORIE</span><span class="hint">Klick auf eine Zeile = Match-Stats</span></h3>
      <table class="history"><tr><th>Datum</th><th>Zeit</th><th>Modus</th><th>Spieler</th><th>Ergebnis</th><th>Ø je Spieler</th><th>High CO</th><th>180er</th><th>Sieger</th><th></th></tr>
      ${per.slice().reverse().map(({ m, st, byId }) => `<tr data-id="${m.id}">
        <td>${dfmt(m.startedAt)}</td><td>${tfmt(m.startedAt)}</td><td>${m.mode.start} · ${OUT_TXT[m.mode.out]} · ${modeShort(m.mode)}</td>
        <td>${m.players.map(p => `<span style="color:${p.color}">${shortName(p)}</span>`).join(' · ')}</td>
        <td class="w">${st.legsWon.join(' : ')}</td>
        <td>${m.players.map(p => `<span style="color:${p.color}">${fmt1(avg(byId[p.id]))}</span>`).join(' · ')}</td>
        <td>${Math.max(...m.players.map(p => byId[p.id].highCo)) || '–'}</td>
        <td>${m.players.reduce((a, p) => a + byId[p.id].c180, 0)}</td>
        <td class="w" style="color:${profile(m.winner).color || '#fff'}">${(m.players.find(p => p.id === m.winner) || {}).nick || ''}</td>
        <td><button class="icon-btn" data-del="${m.id}" title="Match löschen">${I.trash}</button></td></tr>`).join('')}
      </table></div>
  </div>`;

  // Trend-Chart
  const metricGet = { avg: s => avg(s), f9: s => f9(s), co: s => coPct(s), hi: s => s.highScore }[dashMetric];
  const rel = per.filter(x => x.byId.p1 || x.byId.p2);
  const labels = rel.map(x => dfmt(x.m.startedAt).slice(4) + ' ' + tfmt(x.m.startedAt));
  lineChart($('d-trend'), {
    xLabels: labels, yFmt: dashMetric === 'co' ? v => v.toFixed(0) + '%' : dashMetric === 'hi' ? v => String(Math.round(v)) : v => v.toFixed(1),
    series: duo.map(p => ({ name: p.nick, short: p.nick.split(' ').pop(), color: p.color, values: rel.map(x => (x.byId[p.id] ? metricGet(x.byId[p.id]) : null)) })),
  });
  el.querySelector('#metric').onclick = e => { if (e.target.dataset.k) { dashMetric = e.target.dataset.k; renderDash(); } };
  // Rivalität
  let a = 0, b = 0;
  lineChart($('d-rival'), {
    xLabels: h2h.map(x => dfmt(x.m.startedAt).slice(4)), yFmt: v => String(Math.round(v)),
    series: [
      { name: p1.nick, short: shortName(p1).toUpperCase(), color: p1.color, values: h2h.map(x => (a += x.m.winner === 'p1' ? 1 : 0)) },
      { name: p2.nick, short: shortName(p2).toUpperCase(), color: p2.color, values: h2h.map(x => (b += x.m.winner === 'p2' ? 1 : 0)) },
    ],
  });
  const pct = s => s.dist.map(v => (s.visits ? (v / s.visits) * 100 : 0));
  barChart($('d-dist'), { categories: DIST_LABELS, yFmt: v => v.toFixed(0) + '%', series: duo.map(p => ({ name: p.nick, color: p.color, values: pct(tot[p.id]) })) });
  barChart($('d-tons'), { categories: ['100–139', '140–179', '180', 'Finish 100+'], series: duo.map(p => ({ name: p.nick, color: p.color, values: [tot[p.id].c100, tot[p.id].c140, tot[p.id].c180, per.reduce((acc, x) => acc + (x.byId[p.id] && x.byId[p.id].highCo >= 100 ? 1 : 0), 0)] })) });
  const dbl = s => Object.entries(s.finishDoubles).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([label, value]) => ({ label, value }));
  hbarChart($('d-dbl-m'), { rows: dbl(M), color: p1.color });
  hbarChart($('d-dbl-c'), { rows: dbl(C), color: p2.color });
  // Heatmap: gesamt oder nur ein Spieltag
  const drawHeat = () => {
    const acc = Object.fromEntries(duo.map(p => [p.id, emptyStats()]));
    per.filter(x => heatDay === 'all' || dayKey(x.m.startedAt) === heatDay)
      .forEach(({ st, m }) => m.players.forEach((p, i) => { if (acc[p.id]) playerStats(st, i, acc[p.id]); }));
    renderBoard($('d-heat-m'), { counts: acc.p1.segHits, color: p1.color });
    renderBoard($('d-heat-c'), { counts: acc.p2.segHits, color: p2.color });
  };
  drawHeat();
  $('heat-day').onchange = e => { heatDay = e.target.value; drawHeat(); };
  duo.forEach(p => analysisCharts(p, AN[p.id], 'd-an-' + p.id));

  el.querySelector('.history').onclick = async e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      if (await ask({ kicker: 'LÖSCHEN', title: 'MATCH LÖSCHEN?', text: 'Das Match wird endgültig aus der Historie und der Statistik entfernt. Das lässt sich nicht rückgängig machen.', ok: 'LÖSCHEN', danger: true })) { deleteMatch(del.dataset.del); renderDash(); }
      return;
    }
    const tr = e.target.closest('tr[data-id]');
    if (tr) { S.statsMatchId = tr.dataset.id; show('stats'); }
  };
  const dd = $('del-demo');
  if (dd) dd.onclick = async () => { if (await ask({ kicker: 'LÖSCHEN', title: 'DEMO-MATCHES LÖSCHEN?', text: 'Alle Demo-Matches werden entfernt. Echte Matches bleiben.', ok: 'LÖSCHEN', danger: true })) { getMatches().filter(m => m.demo).forEach(m => deleteMatch(m.id)); renderDash(); } };
}

// =====================================================================
// DEMO-DATEN (simulierte Matches zum Ausprobieren)
// =====================================================================
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
function neighbor(n) { const i = ORDER.indexOf(n); return ORDER[(i + (Math.random() < 0.5 ? 1 : 19)) % 20]; }
function throwAt(label, skill) {
  const r = Math.random();
  if (label === 'DB' || label === 'SB') return r < skill * 0.25 ? 'DB' : r < skill * 0.7 ? 'SB' : 'S' + ORDER[Math.floor(Math.random() * 20)];
  const k = label[0], n = +label.slice(1);
  if (k === 'T') return r < skill * 0.38 ? label : r < 0.82 ? 'S' + n : r < 0.94 ? 'S' + neighbor(n) : 'T' + neighbor(n);
  if (k === 'D') return r < skill * 0.42 ? label : r < 0.75 ? 'S' + n : r < 0.88 ? 'MISS' : 'D' + neighbor(n);
  return r < 0.88 ? label : 'S' + neighbor(n);
}
function makeDemo() {
  const duo = [profile('p1'), profile('p2')];
  const base = Date.now() - 8 * 86400000;
  for (let k = 0; k < 8; k++) {
    const skills = [0.55 + Math.random() * 0.4, 0.55 + Math.random() * 0.4];
    const m = newMatch({ players: duo, start: 501, out: 'double', legsToWin: 3, starter: k % 2 });
    m.startedAt = new Date(base + k * 86400000 + 20 * 3600000).toISOString();
    m.demo = true; m.feed = [];
    let st = replay(m), guard = 0;
    while (!st.finished && guard++ < 2000) {
      if (st.awaiting) { m.events.push({ t: 'c' }); st = replay(m); continue; }
      const p = st.cur, rest = st.rests[p], left = 3 - (st.visit ? st.visit.darts.length : 0);
      const route = rest <= 170 ? checkoutRoutes(rest, left, 'double', 1)[0] : null;
      const aim = route ? route[0] : rest > 60 ? (Math.random() < 0.15 ? 'T19' : 'T20') : rest > 40 ? 'S' + Math.min(20, rest - 32) : 'D20';
      const d = makeDart(throwAt(aim, skills[p]), Math.random() < 0.5);
      m.events.push({ t: 'd', d });
      st = replay(m);
    }
    m.endedAt = new Date(Date.parse(m.startedAt) + 40 * 60000).toISOString();
    m.winner = m.players[st.winner].id;
    saveMatch(m);
  }
}
