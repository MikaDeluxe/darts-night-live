// Trainingsmodus: Around the Clock, Bob's 27, Checkout-Training, Scoring-Training
// Ein Training ist wie ein Match ereignisbasiert (Würfe + Change), damit Undo einfach funktioniert.
// Fertige Trainings landen mit kind: 'training' in der Match-Sammlung und damit auch in der Cloud.
import { S, show, hexHTML, toast, fmt1, profile, pillText, render } from './app.js';
import { checkoutRoutes, isBust } from './checkout.js';
import { sfx, overlay, confetti, announce, unlockAudio, ask } from './fx.js';
import { saveMatch, deleteMatch, getTrainings } from './store.js';

const $ = id => document.getElementById(id);
const MISS = { label: 'MISS', num: 0, mult: 0, pts: 0 };
const brackets = '<i class="br tl"></i><i class="br tr"></i><i class="br bl"></i><i class="br bri"></i>';
const tgtText = (n, pre = '') => (n === 25 ? 'BULL' : pre + n);

// ---------------------------------------------------------------------
// Spiele
// ---------------------------------------------------------------------
export const DRILLS = {
  atc: {
    name: 'AROUND THE CLOCK', tag: 'ATC',
    desc: '1 bis 20 und Bull der Reihe nach treffen. Gezählt wird, wie viele Darts du dafür brauchst.',
    opts: [['mode', 'Was zählt als Treffer?', [['single', 'Ganze Zahl'], ['double', 'Nur Doubles'], ['triple', 'Nur Triples']]]],
    def: { mode: 'single' },
  },
  bobs: {
    name: "BOB'S 27", tag: "BOB'S 27",
    desc: 'Doubles von D1 bis Bull, je 3 Darts. Start mit 27 Punkten: Treffer bringen den Doppelwert, ein Durchgang ohne Treffer kostet ihn. Bei 0 ist Schluss.',
    opts: [], def: {},
  },
  co: {
    name: 'CHECKOUT', tag: 'CHECKOUT',
    desc: '10 zufällige Finishes mit Double Out. Die App zeigt den Weg, gezählt wird die Checkout-Quote.',
    opts: [['range', 'Finish-Bereich', [['2-40', '2–40'], ['41-80', '41–80'], ['81-120', '81–120'], ['121-170', '121–170']]], ['darts', 'Darts pro Finish', [[3, '3 Darts'], [9, '9 Darts']]]],
    def: { range: '41-80', darts: 3 },
  },
  score: {
    name: 'SCORING', tag: 'SCORING',
    desc: 'Aufnahmen auf ein Ziel, alle Punkte zählen. Gezählt werden 3-Dart-Average und Trefferquote aufs Ziel.',
    opts: [['target', 'Ziel', [['T20', 'T20'], ['T19', 'T19'], ['BULL', 'Bull']]], ['visits', 'Aufnahmen', [[10, '10'], [20, '20']]]],
    def: { target: 'T20', visits: 10 },
  },
};
// Variante als Text (gleiche Variante = vergleichbare Bestwerte)
export function variantText(drill, o = {}) {
  if (drill === 'atc') return { single: 'GANZE ZAHL', double: 'DOUBLES', triple: 'TRIPLES' }[o.mode] || '';
  if (drill === 'co') return `${String(o.range).replace('-', '–')} · ${o.darts} DARTS`;
  if (drill === 'score') return `${o.target === 'BULL' ? 'BULL' : o.target} · ${o.visits} AUFN.`;
  return '';
}
export const variantKey = t => t.drill + '|' + variantText(t.drill, t.opts);

// Hauptwert je Spiel (für Bestwerte und Lobby)
export const MAIN = {
  atc: { label: 'DARTS', val: r => r.darts, fmt: r => r.darts, better: 'min' },
  bobs: { label: 'PUNKTE', val: r => r.score, fmt: r => r.score, better: 'max' },
  co: { label: 'CHECKOUT-QUOTE', val: r => r.pct, fmt: r => Math.round(r.pct) + '%', better: 'max' },
  score: { label: '3-DART Ø', val: r => r.avg, fmt: r => fmt1(r.avg), better: 'max' },
};
const pct = (a, b) => (b ? (a / b) * 100 : 0);
function secondary(drill, r) {
  if (drill === 'atc') return [['TREFFERQUOTE', Math.round(r.hitPct) + '%'], ['ZIELE', `${r.done}/${r.of}`]];
  if (drill === 'bobs') return [['RUNDEN', `${r.rounds}/21`], ['TREFFERQUOTE', Math.round(r.hitPct) + '%'], ['ERGEBNIS', r.survived ? 'DURCH' : 'RAUS']];
  if (drill === 'co') return [['CHECKOUTS', `${r.hits}/${r.of}`], ['Ø DARTS JE FINISH', r.hits ? r.avgDarts.toFixed(1) : '–']];
  return [['HÖCHSTE AUFN.', r.high], ['TREFFER AUFS ZIEL', Math.round(r.hitPct) + '%'], ['100+ · 140+ · 180', `${r.c100} · ${r.c140} · ${r.c180}`]];
}
export const secondaryOf = secondary;

// Spiellogik: init, dart (gibt "Treffer?" zurück), endVisit, result
const ENG = {
  atc: {
    init(T) { const t = Array.from({ length: 20 }, (_, i) => i + 1); if (T.opts.mode !== 'triple') t.push(25); return { targets: t, ti: 0, hits: 0 }; },
    dart(s, d, T) {
      const tg = s.targets[s.ti], m = T.opts.mode;
      const hit = d.num === tg && (m === 'single' ? d.mult >= 1 : d.mult === (m === 'double' ? 2 : 3));
      if (hit) { s.hits++; s.ti++; if (s.ti >= s.targets.length) s.finished = true; }
      return hit;
    },
    endVisit() {},
    result: s => ({ darts: s.darts, hitPct: pct(s.hits, s.darts), done: s.ti, of: s.targets.length }),
  },
  bobs: {
    init: () => ({ score: 27, round: 0, roundHits: 0, hits: 0, log: [] }),
    dart(s, d) {
      const tg = s.round < 20 ? s.round + 1 : 25;
      const hit = d.num === tg && d.mult === 2;
      if (hit) { s.score += tg * 2; s.roundHits++; s.hits++; }
      return hit;
    },
    endVisit(s) {
      const tg = s.round < 20 ? s.round + 1 : 25, v = tg * 2;
      if (!s.roundHits) s.score -= v;
      s.log.push({ tg, hits: s.roundHits, delta: s.roundHits ? s.roundHits * v : -v });
      s.roundHits = 0; s.round++;
      if (s.score <= 0 || s.round >= 21) s.finished = true;
    },
    result: s => ({ score: Math.max(0, s.score), rounds: s.round, survived: s.score > 0, hitPct: pct(s.hits, s.darts) }),
  },
  co: {
    init: T => ({ k: 0, rest: T.list[0], start: T.list[0], vstart: T.list[0], used: 0, hits: 0, hitDarts: 0, log: [], outcome: null }),
    dart(s, d, T) {
      s.used++;
      const nr = s.rest - d.pts;
      const next = ok => {
        s.log.push({ rest: s.start, ok, darts: s.used });
        s.outcome = ok ? 'hit' : s.outcome === 'bust' ? 'bust-next' : 'miss';
        s.k++; s.used = 0; s.visitDone = true;
        if (s.k >= T.list.length) s.finished = true;
        else s.rest = s.start = s.vstart = T.list[s.k];
      };
      if (isBust(nr, d, 'double')) { s.rest = s.vstart; s.used = Math.ceil(s.used / 3) * 3; s.visitDone = true; s.outcome = 'bust'; }
      else if (nr === 0) { s.hits++; s.hitDarts += s.used; next(true); return true; }
      else s.rest = nr;
      if (s.used >= T.opts.darts) next(false);
      return false;
    },
    endVisit(s) { s.vstart = s.rest; },
    result: s => ({ hits: s.hits, of: s.log.length, pct: pct(s.hits, s.log.length), avgDarts: s.hits ? s.hitDarts / s.hits : 0 }),
  },
  score: {
    init: () => ({ pts: 0, cur: 0, tHits: 0, scores: [] }),
    dart(s, d, T) {
      const tg = T.opts.target;
      const hit = tg === 'BULL' ? d.num === 25 : d.label === tg;
      const p = tg === 'BULL' ? (hit ? d.pts : 0) : d.pts;
      s.pts += p; s.cur += p; if (hit) s.tHits++;
      return hit;
    },
    endVisit(s, T) { s.scores.push(s.cur); s.cur = 0; if (s.scores.length >= T.opts.visits) s.finished = true; },
    result: s => ({ avg: s.darts ? (s.pts / s.darts) * 3 : 0, high: Math.max(0, ...s.scores), hitPct: pct(s.tHits, s.darts),
      c100: s.scores.filter(v => v >= 100 && v < 140).length, c140: s.scores.filter(v => v >= 140 && v < 180).length, c180: s.scores.filter(v => v >= 180).length }),
  },
};

// Zustand aus den Ereignissen berechnen
function compute(T) {
  const E = ENG[T.drill];
  const s = { ...E.init(T), darts: 0, visits: [], visit: [], awaiting: false, finished: false, visitDone: false };
  const close = () => {
    E.endVisit(s, T);
    s.visits.push(s.visit); s.visit = []; s.visitDone = false;
    s.awaiting = !s.finished;
  };
  const throwDart = d => {
    if (T.drill === 'co') s.outcome = null;
    const hit = ENG[T.drill].dart(s, d, T);
    s.visit.push({ d, hit }); s.darts++;
    if (s.finished || s.visitDone || s.visit.length === 3) close();
  };
  for (const e of T.events) {
    if (s.finished) break;
    if (e.t === 'd') { if (!s.awaiting) throwDart(e.d); continue; }
    if (s.awaiting) { s.awaiting = false; continue; }
    // Change mitten in der Aufnahme: fehlende Pfeile zählen als Fehlwürfe
    const n = s.visits.length;
    while (s.visits.length === n && !s.finished) throwDart(MISS);
    s.awaiting = false;
  }
  return s;
}

// ---------------------------------------------------------------------
// Ablauf
// ---------------------------------------------------------------------
let T = null;
export const trainActive = () => !!T;
export const trainBadge = () => (T ? `TRAINING · ${DRILLS[T.drill].tag}` : null);

function makeList(range) {
  const [lo, hi] = String(range).split('-').map(Number);
  const pool = [];
  for (let r = lo; r <= hi; r++) if (r >= 2 && checkoutRoutes(r, 3, 'double', 1).length) pool.push(r);
  const out = [];
  while (out.length < 10) {
    const r = pool[Math.floor(Math.random() * pool.length)];
    if (!out.includes(r) || out.length >= pool.length) out.push(r);
  }
  return out;
}

export function startTraining(pid, drill, opts) {
  const p = profile(pid);
  T = { id: 't' + Date.now().toString(36), drill, opts: { ...DRILLS[drill].def, ...opts }, player: { id: p.id, nick: p.nick, color: p.color },
    startedAt: new Date().toISOString(), events: [], saved: false };
  if (drill === 'co') T.list = makeList(T.opts.range);
  document.querySelectorAll('.train-modal').forEach(x => x.remove());
  unlockAudio();
  show('train');
  overlay({ kicker: 'TRAINING', title: DRILLS[drill].name, sub: p.nick, level: 'small', color: p.color });
}

export function trainInput(ev) {
  const prev = compute(T);
  if (prev.finished) return;
  if (ev.type === 'dart') {
    if (prev.awaiting) { nudge(); return; } // Signale beim Pfeile-Ziehen
    T.events.push({ t: 'd', d: ev.dart });
  } else if (ev.type === 'change') {
    if (!prev.awaiting && !prev.visit.length) return;
    T.events.push({ t: 'c' });
  } else return;
  const st = compute(T);
  feedback(prev, st, ev);
  if (st.finished) finish(st);
  renderTrain();
}

export function trainUndo() {
  if (!T || !T.events.length) return;
  T.events.pop();
  if (T.saved) { deleteMatch(T.id); T.saved = false; document.querySelectorAll('.train-modal').forEach(x => x.remove()); }
  renderTrain();
  toast('↶ Rückgängig');
}

function nudge() {
  const a = document.querySelector('.tl-await');
  if (a) { a.classList.remove('nudge'); void a.offsetWidth; a.classList.add('nudge'); }
}

function feedback(prev, st, ev) {
  const c = T.player.color;
  if (ev.type === 'dart') {
    const last = st.visits.length > prev.visits.length ? st.visits[st.visits.length - 1] : st.visit;
    const hit = last && last.length && last[last.length - 1].hit;
    if (hit) sfx.ding(); else sfx.hit(ev.dart.mult);
  } else sfx.whoosh();
  if (st.finished) return;
  const closed = st.visits.length > prev.visits.length;
  if (!closed) return;
  const v = st.visits[st.visits.length - 1];
  if (T.drill === 'score') {
    const sc = v.reduce((a, x) => a + (T.opts.target === 'BULL' ? (x.hit ? x.d.pts : 0) : x.d.pts), 0);
    announce([{ k: 'n-' + sc, t: sc ? String(sc) : 'No score' }]);
    if (sc >= 100) overlay({ title: String(sc), sub: sc === 180 ? 'ONE HUNDRED AND EIGHTY' : 'TON+', level: sc === 180 ? 'big' : 'small', color: c });
  } else if (T.drill === 'bobs') {
    const l = st.log[st.log.length - 1];
    if (l.hits) overlay({ title: '+' + l.delta, sub: tgtText(l.tg, 'D') + ' · ' + l.hits + '× GETROFFEN', level: 'small', color: c });
    else { sfx.buzzer(); overlay({ title: String(l.delta), sub: tgtText(l.tg, 'D') + ' VERFEHLT', level: 'small', color: '#FF9F1C' }); }
  } else if (T.drill === 'co') {
    if (st.outcome === 'hit') { sfx.fanfare(); overlay({ kicker: 'CHECKOUT', title: String(st.log[st.log.length - 1].rest), sub: 'GAME SHOT', level: 'big', color: c }); }
    else if (st.outcome === 'bust' || st.outcome === 'bust-next') { sfx.buzzer(); overlay({ title: 'BUST', level: 'small', color: '#FF9F1C' }); }
    else if (st.outcome === 'miss') overlay({ title: 'VERPASST', sub: 'NÄCHSTES FINISH', level: 'small', color: '#AEB6C7' });
  }
}

function finish(st) {
  const res = ENG[T.drill].result(st);
  const prev = bestRecord(T.player.id, variantKey(T));
  const p = T.player;
  const rec = { id: T.id, kind: 'training', drill: T.drill, opts: T.opts, list: T.list || null, player: p, players: [p],
    startedAt: T.startedAt, endedAt: new Date().toISOString(), events: [], throws: T.events, result: res };
  saveMatch(rec); T.saved = true;
  sfx.fanfare(); confetti({ colors: [p.color, '#FFFFFF'] });
  setTimeout(() => showResult(res, prev), 1400);
}

// Bestwert einer Variante (vor dem Speichern des neuen Ergebnisses abfragen)
export function bestRecord(pid, key, list = getTrainings()) {
  const mine = list.filter(t => t.player && t.player.id === pid && t.result && variantKey(t) === key);
  if (!mine.length) return null;
  const M = MAIN[mine[0].drill];
  return mine.reduce((b, t) => ((M.better === 'min' ? M.val(t.result) < M.val(b.result) : M.val(t.result) > M.val(b.result)) ? t : b));
}

function showResult(res, prev) {
  if (!T || !T.saved) return;
  document.querySelectorAll('.train-modal').forEach(x => x.remove());
  const M = MAIN[T.drill], p = T.player, vt = variantText(T.drill, T.opts);
  const better = prev && (M.better === 'min' ? M.val(res) < M.val(prev.result) : M.val(res) > M.val(prev.result));
  const badge = !prev ? '<span class="pb">ERSTER EINTRAG</span>' : better ? '<span class="pb">NEUER BESTWERT</span>' : `<span class="prev">BESTWERT ${M.fmt(prev.result)}</span>`;
  const mo = document.createElement('div');
  mo.className = 'modal train-modal';
  mo.innerHTML = `<div class="modal-box winner-box train-res" style="--pc:${p.color}">
    <div class="win-kicker">TRAINING BEENDET · ${DRILLS[T.drill].name}${vt ? ' · ' + vt : ''}</div>
    <div class="tr-hero">${hexHTML(p, 'trh')}<h2 style="color:${p.color}">${p.nick}</h2></div>
    <div class="tr-main"><small>${M.label}</small><b class="num">${M.fmt(res)}</b>${badge}</div>
    <div class="tr-sec">${secondary(T.drill, res).map(([k, v]) => `<div><small>${k}</small><b class="num">${v}</b></div>`).join('')}</div>
    <div class="btns"><button class="btn primary" data-a="again">NOCHMAL</button><button class="btn" data-a="setup">ANDERES TRAINING</button><button class="btn" data-a="lobby">ZUR LOBBY</button></div>
  </div>`;
  document.body.appendChild(mo);
  if (better) announce([{ k: 'new-personal-best', t: 'New personal best!' }]);
  mo.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    mo.remove();
    if (a === 'again') { const { player, drill, opts } = T; startTraining(player.id, drill, opts); return; }
    T = null;
    if (a === 'lobby') show('lobby'); else renderTrain();
  };
}

// ---------------------------------------------------------------------
// Ansicht
// ---------------------------------------------------------------------
const sel = { pid: 'p1', drill: 'atc', opts: Object.fromEntries(Object.entries(DRILLS).map(([k, d]) => [k, { ...d.def }])) };
export function preselectTraining(pid) { sel.pid = pid; }

export function renderTrain() {
  if (T) renderLive(); else renderSetup();
}

function renderSetup() {
  const el = $('view-train');
  if (!S.players.find(p => p.id === sel.pid)) sel.pid = S.players[0]?.id;
  const players = [...S.players].sort((x, y) => (x.regular === y.regular ? (x.id === 'p1' ? -1 : y.id === 'p1' ? 1 : 0) : x.regular ? -1 : 1));
  const D = DRILLS[sel.drill], o = sel.opts[sel.drill];
  const me = profile(sel.pid);
  const all = getTrainings();
  const keys = [...new Set(all.filter(t => t.player?.id === sel.pid && t.result).map(variantKey))];
  const rows = Object.keys(DRILLS).flatMap(dk => keys.filter(k => k.startsWith(dk + '|')).map(k => {
    const list = all.filter(t => t.player?.id === sel.pid && t.result && variantKey(t) === k).sort((a, b) => a.endedAt.localeCompare(b.endedAt));
    const best = bestRecord(sel.pid, k, all), last = list[list.length - 1], M = MAIN[dk];
    return `<tr><td class="w">${DRILLS[dk].name}</td><td>${variantText(dk, last.opts) || '–'}</td><td>${list.length}</td><td><b>${M.fmt(best.result)}</b></td><td>${M.fmt(last.result)}</td></tr>`;
  }));
  el.innerHTML = `<div class="pg setup train-setup">
    <header class="pg-head"><div><span class="pg-kicker">TRAININGSMODUS</span><h2>TRAINING</h2></div></header>
    <section class="card mod"><h3><span class="lbl">WER TRAINIERT?</span></h3>
      <div class="roster">${players.map(p => `<div class="pick ${p.id === sel.pid ? 'on' : ''}" data-pid="${p.id}" style="--pc:${p.color}">${brackets}
        <div class="pick-av">${hexHTML(p)}</div><div class="nick">${p.nick}</div><div class="pname">${p.regular ? p.name : 'GAST'}</div></div>`).join('')}</div>
    </section>
    <section class="card mod"><h3><span class="lbl">SPIEL</span></h3>
      <div class="drills">${Object.entries(DRILLS).map(([k, d]) => `<button class="drill ${k === sel.drill ? 'on' : ''}" data-drill="${k}"><b>${d.name}</b><span>${d.desc}</span></button>`).join('')}</div>
      ${D.opts.length ? `<div class="opts-row">${D.opts.map(([key, label, choices]) => `<div class="opt"><label>${label}</label><div class="chips">${choices.map(([v, l]) => `<button data-o="${key}" data-v="${v}" class="${String(o[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}</div>` : ''}
    </section>
    <section class="card mod mod-cut-r"><h3><span class="lbl">BESTWERTE</span><span class="hint" style="color:${me.color}">${me.nick || ''}</span></h3>
      ${rows.length ? `<table class="history"><tr><th>Spiel</th><th>Variante</th><th>Anzahl</th><th>Bestwert</th><th>Zuletzt</th></tr>${rows.join('')}</table>` : '<div class="chart-empty">Noch keine Trainings. Das erste Ergebnis erscheint hier.</div>'}
    </section>
    <footer class="go"><div class="tools"></div><button class="go-cta" data-a="start">TRAINING STARTEN</button></footer>
  </div>`;
  el.onclick = e => {
    const t = e.target;
    const pick = t.closest('[data-pid]');
    if (pick) { sel.pid = pick.dataset.pid; renderSetup(); return; }
    const dr = t.closest('[data-drill]');
    if (dr) { sel.drill = dr.dataset.drill; renderSetup(); return; }
    const ob = t.closest('[data-o]');
    if (ob) { const v = ob.dataset.v; sel.opts[sel.drill][ob.dataset.o] = /^\d+$/.test(v) ? +v : v; renderSetup(); return; }
    if (t.closest('[data-a="start"]')) startTraining(sel.pid, sel.drill, sel.opts[sel.drill]);
  };
}

function pillHTML(x, isNew) {
  const d = x.d, k = d.label === 'MISS' ? 'MISS' : d.num === 25 ? 'B' : d.mult === 3 ? 'T' : d.mult === 2 ? 'D' : 'S';
  return `<div class="tpill ${k} ${x.hit ? 'hit' : ''} ${isNew ? 'new' : ''}">${pillText(d)}</div>`;
}

function renderLive() {
  const el = $('view-train');
  const st = compute(T), p = T.player, D = DRILLS[T.drill], vt = variantText(T.drill, T.opts);
  document.body.style.setProperty('--active', p.color);
  document.body.dataset.act = 'center';
  const shown = st.awaiting || st.finished ? st.visits[st.visits.length - 1] || [] : st.visit;
  let kicker = '', big = '', sub = '', stats = [], track = '', trackLbl = '';
  if (T.drill === 'atc') {
    const pre = T.opts.mode === 'double' ? 'D' : T.opts.mode === 'triple' ? 'T' : '';
    const tg = st.targets[Math.min(st.ti, st.targets.length - 1)];
    kicker = st.finished ? 'GESCHAFFT' : `ZIEL ${st.ti + 1} VON ${st.targets.length}`;
    big = st.finished ? st.darts : tgtText(tg, pre);
    sub = st.finished ? 'DARTS FÜR DIE RUNDE' : st.ti + 1 < st.targets.length ? `DANACH ${tgtText(st.targets[st.ti + 1], pre)}` : 'LETZTES ZIEL';
    stats = [['DARTS', st.darts], ['TREFFER', st.hits], ['QUOTE', Math.round(pct(st.hits, st.darts)) + '%'], ['NOCH OFFEN', st.targets.length - st.ti]];
    trackLbl = 'FORTSCHRITT';
    track = st.targets.map((n, i) => `<i class="${i < st.ti ? 'done' : i === st.ti && !st.finished ? 'cur' : ''}">${n === 25 ? 'B' : n}</i>`).join('');
  } else if (T.drill === 'bobs') {
    const tg = st.round < 20 ? st.round + 1 : 25;
    kicker = st.finished ? (st.score > 0 ? 'ALLE 21 RUNDEN GESCHAFFT' : 'RAUS IN RUNDE ' + st.round) : `RUNDE ${st.round + 1} VON 21`;
    big = st.finished ? Math.max(0, st.score) : tgtText(tg, 'D');
    sub = st.finished ? 'PUNKTE' : `TREFFER +${tg * 2} · KEIN TREFFER −${tg * 2}`;
    stats = [['PUNKTE', Math.max(0, st.score)], ['TREFFER RUNDE', st.finished ? '–' : st.roundHits], ['QUOTE', Math.round(pct(st.hits, st.darts)) + '%'], ['DARTS', st.darts]];
    trackLbl = 'DOUBLES';
    track = Array.from({ length: 21 }, (_, i) => {
      const l = st.log[i], n = i < 20 ? i + 1 : 'B';
      return `<i class="${l ? (l.hits ? 'done' : 'fail') : i === st.round && !st.finished ? 'cur' : ''}">${n}${l ? `<small>${l.delta > 0 ? '+' : ''}${l.delta}</small>` : ''}</i>`;
    }).join('');
  } else if (T.drill === 'co') {
    const left = T.opts.darts - st.used;
    kicker = st.finished ? 'FERTIG' : `FINISH ${st.k + 1} VON ${T.list.length}`;
    big = st.finished ? Math.round(pct(st.hits, st.log.length)) + '%' : st.rest;
    const route = !st.finished && !st.awaiting ? checkoutRoutes(st.rest, Math.min(3 - st.visit.length, left), 'double', 1)[0] : null;
    sub = st.finished ? 'CHECKOUT-QUOTE' : st.awaiting ? (st.outcome === 'hit' ? 'GAME SHOT · NÄCHSTES FINISH ' + st.rest : st.outcome === 'bust' ? 'BUST · ZURÜCK AUF ' + st.rest : st.outcome === 'bust-next' ? 'BUST · NÄCHSTES FINISH ' + st.rest : st.outcome === 'miss' ? 'VERPASST · NÄCHSTES FINISH ' + st.rest : 'WEITER MIT ' + st.rest)
      : route ? route.map((t, k) => `<span class="co-t ${k === route.length - 1 ? 'fin' : 'set'}">${t === 'DB' ? 'BULL' : t === 'SB' ? '25' : t}</span>`).join('<em>›</em>')
      : 'STELLEN';
    stats = [['CHECKOUTS', `${st.hits}/${st.log.length}`], ['QUOTE', Math.round(pct(st.hits, st.log.length)) + '%'], ['DARTS ÜBRIG', st.finished ? '–' : left], ['Ø DARTS JE FINISH', st.hits ? (st.hitDarts / st.hits).toFixed(1) : '–']];
    trackLbl = 'FINISHES';
    track = T.list.map((r, i) => { const l = st.log[i]; return `<i class="${l ? (l.ok ? 'done' : 'fail') : i === st.k && !st.finished ? 'cur' : ''}">${r}</i>`; }).join('');
  } else {
    const N = T.opts.visits, last = st.scores[st.scores.length - 1];
    kicker = st.finished ? 'FERTIG' : `AUFNAHME ${Math.min(N, st.scores.length + 1)} VON ${N} · ZIEL ${T.opts.target === 'BULL' ? 'BULL' : T.opts.target}`;
    big = st.finished ? fmt1((st.pts / Math.max(1, st.darts)) * 3) : st.awaiting ? last : st.cur;
    sub = st.finished ? '3-DART AVERAGE' : st.awaiting ? 'PUNKTE DIESER AUFNAHME' : 'LÄUFT';
    stats = [['3-DART Ø', fmt1(st.darts ? (st.pts / st.darts) * 3 : 0)], ['HÖCHSTE', st.scores.length ? Math.max(...st.scores) : '–'], ['TREFFER ZIEL', Math.round(pct(st.tHits, st.darts)) + '%'], ['PUNKTE', st.pts]];
    trackLbl = 'AUFNAHMEN';
    track = Array.from({ length: N }, (_, i) => { const v = st.scores[i]; return `<i class="${v != null ? (v >= 100 ? 'done' : 'past') : i === st.scores.length && !st.finished ? 'cur' : ''}">${v ?? ''}</i>`; }).join('');
  }
  const pills = [0, 1, 2].map(k => (shown[k] ? pillHTML(shown[k], k === shown.length - 1 && !st.awaiting && !st.finished) : '<div class="tpill empty">–</div>')).join('');
  const prev = bestRecord(p.id, variantKey(T));
  el.innerHTML = `<div class="pg train-live" style="--pc:${p.color}">
    <header class="pg-head"><div class="tl-who">${hexHTML(p, 'mini')}<div><span class="pg-kicker">TRAINING · ${D.name}${vt ? ' · ' + vt : ''}</span><h2 style="color:${p.color}">${p.nick}</h2></div></div>
      <div class="pg-tools">${prev ? `<span class="tl-best">BESTWERT <b>${MAIN[T.drill].fmt(prev.result)}</b></span>` : ''}<button class="btn" data-a="restart">NEU STARTEN</button><button class="btn ghost" data-a="quit">BEENDEN</button></div></header>
    <div class="tl-grid">
      <section class="card mod tl-main">
        <div class="tl-kicker">${kicker}</div>
        <div class="tl-big num">${big}</div>
        <div class="tl-sub">${sub}</div>
        <div class="tl-pills">${pills}</div>
        <div class="tl-await ${st.awaiting ? 'show' : ''} ${st.finished ? 'show done' : ''}">${st.finished ? 'ERGEBNIS GESPEICHERT' : 'PFEILE ZIEHEN · CHANGE DRÜCKEN'}</div>
      </section>
      <section class="tl-side">${stats.map(([k, v]) => `<div class="card tl-kv"><small>${k}</small><b class="num">${v}</b></div>`).join('')}</section>
    </div>
    <section class="card mod tl-track"><h3><span class="lbl">${trackLbl}</span></h3><div class="track ${T.drill}">${track}</div></section>
  </div>`;
  el.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'restart') {
      if (T.events.length && !T.saved && !(await ask({ kicker: 'TRAINING', title: 'TRAINING NEU STARTEN?', text: 'Die bisherigen Würfe dieses Trainings werden verworfen.', ok: 'NEU STARTEN', danger: true }))) return;
      startTraining(T.player.id, T.drill, T.opts);
    } else if (a === 'quit') {
      if (T.events.length && !T.saved && !(await ask({ kicker: 'TRAINING', title: 'TRAINING BEENDEN?', text: 'Ein nicht fertiges Training wird nicht gespeichert.', ok: 'BEENDEN', cancel: 'WEITER TRAINIEREN', danger: true }))) return;
      T = null; document.querySelectorAll('.train-modal').forEach(x => x.remove()); render();
    }
  };
}
