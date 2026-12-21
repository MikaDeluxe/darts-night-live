import { createBoard, makeDart } from './ble.js';
import { newMatch, replay, modeText, modeShort, isDecider } from './game.js';
import { checkoutRoutes } from './checkout.js';
import { playerStats, avg, f9, coPct, recentAvg, statsCfg, legAvg } from './stats.js';
import { detect } from './events.js';
import { commentMatchStart, commentLegStart, commentVisit } from './commentary.js';
import { fxSettings, sfx, call, callSeq, announce, setVoice, say, hype, unlockAudio, audioReady, overlay, flash, shake, wasted, police, confetti, fireworks, countTo, trophySVG, clearOverlays, ask } from './fx.js';
import { renderBoard, mergeCounts } from './board.js';
import { isFirstRun, getPlayers, savePlayers, getMatches, saveMatch, deleteMatch, readAll, getSettings, saveSettings, setPlayersLocal, setMatchesLocal, fixMatchColors } from './store.js';
import { cloud, connect as cloudConnect, disconnect as cloudDisconnect, cloudEnabled, hasCloud } from './cloud.js';
import { welcomeDialog, cloudDialog } from './dialogs.js';
import { renderSetup, renderStats, renderDash, sheetHTML } from './views.js';
import { renderLobby, LB } from './lobby.js';
import { renderTrain, trainActive, trainInput, trainUndo, trainBadge } from './training.js';

const $ = id => document.getElementById(id);
const OUT_TXT = { double: 'DOUBLE OUT', single: 'SINGLE OUT', master: 'MASTER OUT' };

export const S = {
  players: getPlayers(),
  settings: getSettings(),
  match: null,
  st: null,
  heatFilter: 'all',
  heatAuto: true, // Heatmap folgt automatisch dem Spieler am Wurf; bei Match-Ende beide
  view: 'live',
  statsMatchId: null,
  deckTab: getSettings().deckTab === 'visits' ? 'visits' : 'stats', // linkes Live-Feld: 'stats' = Vergleich, 'visits' = Spielbogen
};
fxSettings.sound = S.settings.sound;
fxSettings.caller = S.settings.caller;
if (S.settings.voice) setVoice(S.settings.voice);

// ---------------- Hilfen ----------------
export function profile(id) { return S.players.find(p => p.id === id) || {}; }
export function initials(p) {
  const w = (p.nick || p.name || '?').trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0].slice(0, 2)).toUpperCase();
}
// Optional fest eingebaute Portraits, z. B. { p1: 'assets/players/p1.webp' }; ein hochgeladenes Foto hat Vorrang
export const PORTRAITS = {};
export function portraitOf(p) { return profile(p.id).avatar || PORTRAITS[p.id] || null; }
export function avatarHTML(p, extra = '') {
  const prof = profile(p.id);
  const src = prof.avatar || PORTRAITS[p.id];
  const cls = !prof.avatar && PORTRAITS[p.id] ? ' portrait' : '';
  const img = src ? `background-image:url(${src});` : '';
  return `<div class="avatar${cls} ${extra}" style="--pc:${p.color};${img}">${src ? '' : initials(p)}</div>`;
}
// Optional Flight-Bilder für den Walk-on, z. B. { p1: 'assets/players/p1-flight.webp' }
export const FLIGHTS = {};
// Sechseck-Avatar (Design-System): Porträt im Hexagon, Gäste bekommen das Monogramm
export function hexHTML(p, cls = '') {
  const src = portraitOf(p);
  return `<div class="hex ${cls}" style="--pc:${p.color}"><i class="hex-ring"></i><i class="hex-slot${src ? '' : ' mono'}"${src ? ` style="background-image:url(${src})"` : ''}>${src ? '' : initials(p)}</i></div>`;
}
// Feste Seiten: Spieler 1 immer links, Spieler 2 immer rechts (nur bei zwei Spielern)
export function leftIndex(players) {
  if (players.length !== 2) return 0;
  return players[1].id === 'p1' || (players[0].id === 'p2' && players[1].id !== 'p2') ? 1 : 0;
}
export const shortName = p => { const w = (p.nick || p.name || '').trim().split(/\s+/); const l = w[w.length - 1] || ''; return /^\d+$/.test(l) ? w.join(' ') : l; };
// Großes Portrait (Walk-on, Sieger, Spielerkarte); ohne Foto fällt es auf den Kreis-Avatar zurück
export function photoHTML(p, cls = '') {
  const src = portraitOf(p);
  return src ? `<div class="photo ${cls}" style="--pc:${p.color}"><img src="${src}" alt=""></div>` : avatarHTML(p);
}
export function toast(msg, ms = 2200) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
export const fmt1 = v => (v ? v.toFixed(1) : '0.0');
function pillClass(d) { return d.label === 'MISS' ? 'MISS' : d.num === 25 ? 'B' : d.mult === 3 ? 'T' : d.mult === 2 ? 'D' : 'S'; }
function pillText(d) { return d.label === 'MISS' ? 'MISS' : d.label === 'SB' ? '25' : d.label === 'DB' ? 'BULL' : d.label; }
export { pillText };

// ---------------- Bluetooth ----------------
const board = createBoard({
  onEvent: ev => handleBoardEvent(ev),
  onStatus: (text, state) => { const b = $('ble'); b.className = 'ble ' + state; b.querySelector('span').textContent = text; syncBanners(); },
});
function handleBoardEvent(ev) {
  $('raw').textContent = ev.raw || '';
  if (ev.type === 'unknown') { console.log('Unbekanntes Board-Signal', ev.raw); toast('Unbekanntes Board-Signal: ' + ev.raw, 4000); return; }
  input(ev);
}

// ---------------- Match-Ablauf ----------------
export function startMatch(cfg) {
  if (S.match && !S.match.endedAt && S.match.events.length) {
    S.match.abandoned = true; S.match.endedAt = new Date().toISOString(); saveMatch(S.match);
  }
  S.match = newMatch(cfg);
  S.heatAuto = true;
  S.match.feed = [];
  S.match.feed.push({ ...commentMatchStart(S.match), ts: Date.now() });
  S.st = replay(S.match);
  saveMatch(S.match);
  S.settings = { ...S.settings, start: cfg.start, out: cfg.out, legsToWin: S.match.mode.legsToWin, format: S.match.mode.format, legs: S.match.mode.legs };
  saveSettings(S.settings);
  $('feed').innerHTML = '';
  buildStage();
  show('live');
  walkOn();
}

function walkOn() {
  const ps = S.match.players;
  const m = document.createElement('div');
  m.className = 'modal intro';
  const two = ps.length === 2, L = leftIndex(ps);
  const order = two ? [ps[L], ps[1 - L]] : ps;
  const BADGE = {}; // optional: kurzer Zusatz unter dem Namen im Walk-on, z. B. { p1: 'D1 HOME' }
  const sideHTML = (p, k) => {
    const w = p.nick.trim().split(/\s+/), big = /^\d+$/.test(w[w.length - 1]) ? w.join(' ') : w.pop(), pre = /^\d+$/.test(big.split(' ').pop()) ? '' : w.join(' ');
    const src = portraitOf(p), fl = FLIGHTS[p.id];
    return `<div class="side ${k ? 'r' : 'l'}" style="--pc:${p.color}">
      ${src ? `<div class="pf" style="background-image:url(${src})"></div>` : hexHTML(p, 'big')}
      ${fl ? `<img class="flight" src="${fl}" alt="">` : ''}
      <div class="tag">${pre ? `<div class="pre">${pre}</div>` : ''}<div class="big">${big}</div>${BADGE[p.id] ? `<div class="badge">${BADGE[p.id]}</div>` : ''}</div></div>`;
  };
  m.style.cssText = `--pl:${order[0].color};--pr:${order[order.length - 1].color}`;
  m.innerHTML = `<div class="intro-stage ${two ? 'duo' : 'many'}">
    <img class="intro-logo" src="assets/logo-v2.webp" alt="Darts Night Live">
    ${two ? sideHTML(order[0], 0) + sideHTML(order[1], 1) + '<div class="vs">VS</div>' : `<div class="many-row">${order.map((p, k) => sideHTML(p, k % 2)).join('')}</div>`}
    <div class="plate">${S.match.mode.start} · ${OUT_TXT[S.match.mode.out]} · ${modeText(S.match.mode)}</div>
    <button class="go-cta">GAME ON</button></div>`;
  document.body.appendChild(m);
  sfx.crowd(3, 0.25); sfx.fanfare();
  const first = ps[S.match.starter];
  announce([
    { k: 'ladies-and-gentlemen', t: 'Ladies and gentlemen!' },
    ...ps.flatMap((p, i) => [{ k: i ? 'versus' : 'introducing', t: i ? 'versus' : 'Introducing' }, { k: 'name-' + p.id, t: hype(p.nick), rate: 0.85, pause: 250 }]),
    { k: 'call-' + first.id, t: say(first.nick) },
    { k: 'to-throw-first', t: "to throw first. Let's play darts!" },
  ]);
  const close = () => { m.remove(); syncBanners(); };
  m.querySelector(".go-cta").onclick = () => { unlockAudio(); if (!board.connected) board.connect(); close(); };
  setTimeout(() => m.isConnected && close(), 9000);
}

function input(ev) {
  if (S.view === 'train' && trainActive()) { trainInput(ev); return; }
  const m = S.match;
  if (!m) { toast('Erst ein Match starten – oben „Neues Match“'); return; }
  if (S.st.finished) { toast('Match ist vorbei – Revanche oder neues Match starten'); return; }
  const prev = S.st;
  let fx = null, legStart = false, turnChange = false;
  if (ev.type === 'dart') {
    if (prev.awaiting) { nudge(); return; } // z. B. beim Pfeile-Ziehen ausgelöste Segmente
    m.events.push({ t: 'd', d: ev.dart, ts: Date.now() });
    S.st = replay(m);
    fx = detect(prev, S.st, m, ev.dart);
  } else if (ev.type === 'change') {
    if (prev.finished) return;
    const wasLegOver = prev.awaiting === 'legOver';
    const incomplete = !prev.awaiting;
    m.events.push({ t: 'c', ts: Date.now() });
    S.st = replay(m);
    if (wasLegOver) legStart = true;
    else {
      turnChange = true;
      if (incomplete) fx = detect(prev, S.st, m, { label: 'CHANGE', mult: 0 });
      else sfx.whoosh();
    }
  }
  if (turnChange || legStart || S.st.finished) S.heatAuto = true; // manuelle Auswahl gilt nur bis zum nächsten Wechsel
  if (S.st.finished && !m.endedAt) {
    m.endedAt = new Date().toISOString();
    m.winner = m.players[S.st.winner].id;
    setTimeout(showMatchEnd, 5200);
  }
  if (fx) playFx(fx);
  // Moderator-Kommentar zur abgeschlossenen Aufnahme bzw. zum neuen Leg
  const visitDone = ev.type === 'dart' ? (S.st.awaiting && !prev.awaiting) : (ev.type === 'change' && !legStart && !prev.awaiting);
  const c = visitDone ? commentVisit(S.st, m) : legStart ? commentLegStart(S.st, m) : null;
  if (c) m.feed.push({ ...c, ts: Date.now() });
  saveMatch(m);
  render();
  if (legStart) announceLeg();
  if (turnChange) { if (!greet()) requireCall(); }
}

export function undo() {
  if (S.view === 'train' && trainActive()) { trainUndo(); return; }
  const m = S.match;
  if (!m || !m.events.length) return;
  clearOverlays();
  m.events.pop();
  if (m.endedAt && !m.abandoned) { m.endedAt = null; m.winner = null; document.querySelectorAll('.modal').forEach(x => x.remove()); }
  S.st = replay(m);
  m.feed.push({ p: S.st.cur, kind: 'mod', tag: 'KORREKTUR', text: 'Moment, Korrektur vom Schreibtisch: Die letzte Eingabe wird zurückgenommen.', ts: Date.now() });
  saveMatch(m);
  render();
  toast('↶ Rückgängig');
}

function nudge() {
  for (const c of [$('change-banner'), $('change-call')]) if (c) { c.classList.remove('nudge'); void c.offsetWidth; c.classList.add('nudge'); }
}

function announceLeg() {
  const p = S.match.players[S.st.cur];
  if (isDecider(S.match, S.st)) {
    overlay({ kicker: 'LEG ' + S.st.legs.length + ' · ' + S.st.legsWon.join(' : '), title: 'DECIDER', sub: 'ALLES ODER NICHTS · ' + p.nick + ' WIRFT AN', level: 'mega', color: '#FFFFFF', ms: 4200 });
    announce([{ k: 'deciding-leg', t: 'Ladies and gentlemen, this is the deciding leg!' }, { k: 'call-' + p.id, t: say(p.nick) }, { k: 'to-throw-first-game-on', t: 'to throw first. Game on!' }]);
    sfx.fanfare();
    return;
  }
  overlay({ title: 'LEG ' + S.st.legs.length, sub: p.nick + ' wirft an', level: 'small', color: p.color });
  announce([{ k: 'leg-' + S.st.legs.length, t: 'Leg ' + S.st.legs.length + '.' }, { k: 'call-' + p.id, t: say(p.nick) }, { k: 'to-throw-first-game-on', t: 'to throw first. Game on!' }]);
  sfx.whoosh();
}

// Erster Auftritt eines Spielers im Match: Begrüßung
function greet() {
  const st = S.st, i = st.cur, p = S.match.players[i];
  const thrown = st.legs.some(l => l.visits.some(v => v.p === i));
  if (thrown || i === S.match.starter) return false;
  overlay({ title: 'GAME ON', sub: p.nick + ' betritt die Bühne', level: 'small', color: p.color });
  announce([{ k: 'game-on', t: 'Game on,' }, { k: 'name-' + p.id, t: hype(p.nick), rate: 0.85 }]);
  return true;
}

function requireCall() {
  const st = S.st, p = S.match.players[st.cur], rest = st.rests[st.cur];
  if (rest <= 170 && checkoutRoutes(rest, 3, S.match.mode.out, 1).length) {
    setTimeout(() => announce([{ k: 'call-' + p.id, t: say(p.nick) + ',' }, { k: 'you-require', t: 'you require' }, { k: 'n-' + rest, t: String(rest) }], { interrupt: false }), 300);
  }
}

function playFx(fx) {
  fx.sounds.forEach(s => {
    if (s.startsWith('hit:')) sfx.hit(+s.slice(4));
    else if (s === 'crowd') sfx.crowd();
    else sfx[s] && sfx[s]();
  });
  fx.overlays.forEach(o => overlay(o));
  if (fx.police) { police(); wasted(1800); }
  else if (fx.flash) flash(fx.flash);
  if (fx.wasted) wasted();
  if (fx.shake) shake(fx.shake);
  if (fx.confetti) confetti(fx.confetti);
  if (fx.fireworks) fireworks(S.match.players.map(p => p.color).concat('#22E5FF', '#FF2BD6'));
  if (fx.call) announce(fx.call);
  if (fx.winner) announce([{ k: 'game-shot-match', t: 'Game shot, and the match!', pause: 300 }, { k: 'winner-is', t: 'And the winner is...', rate: 0.9, pause: 400 }, { k: 'winner-' + fx.winnerId, t: hype(fx.winner), rate: 0.85 }]);
}

function showMatchEnd() {
  const m = S.match, st = S.st;
  if (!st.finished || document.querySelector('.modal')) return;
  clearOverlays();
  const w = m.players[st.winner];
  const order = [st.winner, ...m.players.map((_, i) => i).filter(i => i !== st.winner)];
  const rows = order.map(i => {
    const p = m.players[i], s = playerStats(st, i);
    return `<tr class="${i === st.winner ? 'win' : ''}" style="--pc:${p.color}"><td class="who">${p.nick}</td><td>${st.legsWon[i]}</td><td>${fmt1(avg(s))}</td><td>${s.highCo || '–'}</td><td>${s.c180}</td></tr>`;
  }).join('');
  const mo = document.createElement('div');
  mo.className = 'modal winner-modal';
  mo.innerHTML = `<div class="modal-box winner-box" style="--pc:${w.color}">
    <img class="win-logo" src="assets/logo-v2.webp" alt="">
    <div class="win-kicker">GAME SHOT AND THE MATCH</div>
    <div class="win-hero">${hexHTML(w, 'win')}${FLIGHTS[w.id] ? `<img class="win-flight" src="${FLIGHTS[w.id]}" alt="">` : ''}</div>
    <h2 style="color:${w.color}">${w.nick}</h2>
    <div class="win-sub">GEWINNT ${[st.legsWon[st.winner], ...st.legsWon.filter((_, k) => k !== st.winner)].join(' : ')}</div>
    <table class="win-table"><tr><th class="who">Spieler</th><th>Legs</th><th>3-Dart Ø</th><th>High CO</th><th>180</th></tr>${rows}</table>
    <div class="btns"><button class="btn primary" data-a="rematch">REVANCHE</button><button class="btn" data-a="stats">MATCH-STATS</button><button class="btn" data-a="dash">DASHBOARD</button><button class="btn" data-a="close">SCHLIESSEN</button></div>
  </div>`;
  document.body.appendChild(mo);
  // Siegerbild bleibt, bis es mit SCHLIESSEN oder REVANCHE beendet wird.
  // MATCH-STATS / DASHBOARD blenden es nur aus; ein Knopf (und der LIVE-Tab) holt es zurück.
  const back = document.createElement('button');
  back.className = 'back-winner'; back.hidden = true;
  back.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>ZURÜCK ZUM SIEGERBILD`;
  back.onclick = () => showWinner();
  document.body.appendChild(back);
  mo.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'stats' || a === 'dash') {
      mo.classList.add('away'); back.hidden = false;
      if (a === 'stats') S.statsMatchId = m.id;
      show(a);
      return;
    }
    mo.remove(); back.remove();
    if (a === 'rematch') rematch();
  };
}
function showWinner() {
  const mo = document.querySelector('.winner-modal.away');
  if (!mo) return false;
  mo.classList.remove('away');
  document.querySelector('.back-winner').hidden = true;
  if (S.view !== 'live') show('live');
  return true;
}

// RESTART: laufendes Match mit denselben Einstellungen von vorn; das angefangene Match wird verworfen
export async function restartMatch() {
  const m = S.match;
  if (!m || m.endedAt) { show('setup'); return; }
  if (m.events.length && !(await ask({ kicker: 'RESTART', title: 'MATCH NEU STARTEN?', text: 'Alle Würfe dieses Matches werden gelöscht. Spieler, Modus und Anwurf bleiben gleich.', ok: 'NEU STARTEN', danger: true }))) return;
  if (S.match !== m) return;
  const cfg = { players: m.players.map(p => profile(p.id).id ? profile(p.id) : p), start: m.mode.start, out: m.mode.out, legsToWin: m.mode.legsToWin, format: m.mode.format || 'first', legs: m.mode.legs ?? m.mode.legsToWin, starter: m.starter };
  clearOverlays();
  document.querySelectorAll('.modal, .back-winner').forEach(x => x.remove());
  deleteMatch(m.id);
  S.match = null;
  startMatch(cfg);
}

// Match abbrechen: fragt nach, speichert es als ABGEBROCHEN (zählt nicht in die Statistik) und geht in die Lobby
export async function abortMatch() {
  const m = S.match;
  if (!m || m.endedAt) { show('lobby'); return; }
  const text = m.events.length
    ? 'Das Match wird als „abgebrochen“ gespeichert und zählt nicht in die Statistik. Es kann nicht fortgesetzt werden.'
    : 'Es wurde noch kein Pfeil geworfen – das Match wird verworfen.';
  if (!(await ask({ kicker: 'ABBRECHEN', title: 'MATCH WIRKLICH ABBRECHEN?', text, ok: 'ABBRECHEN', cancel: 'WEITERSPIELEN', danger: true }))) return;
  if (S.match !== m || m.endedAt) return; // inzwischen beendet oder gewechselt
  clearOverlays();
  document.querySelectorAll('.modal, .back-winner').forEach(x => x.remove());
  if (m.events.length) { m.abandoned = true; m.endedAt = new Date().toISOString(); saveMatch(m); }
  else deleteMatch(m.id);
  S.match = null; S.st = null;
  LB.pid = null;
  show('lobby');
  toast('Match abgebrochen');
}

export function rematch() {
  const m = S.match;
  startMatch({ players: m.players.map(p => profile(p.id).id ? profile(p.id) : p), start: m.mode.start, out: m.mode.out, legsToWin: m.mode.legsToWin, format: m.mode.format || 'first', legs: m.mode.legs ?? m.mode.legsToWin, starter: (m.starter + 1) % m.players.length });
}

// ---------------- Rendering: Stage ----------------
function buildStage() {
  const m = S.match, stage = $('stage');
  const two = m.players.length === 2, L = leftIndex(m.players);
  stage.className = 'stage' + (two ? ' duo' : ' many');
  stage.innerHTML = (two ? '<div class="vsbox" id="vsbox" style="order:1"></div>' : '') + m.players.map((p, i) => {
    const side = two ? (i === L ? 'side-l' : 'side-r') : (i % 2 ? 'side-r' : 'side-l');
    const order = two ? (i === L ? 0 : 2) : i;
    return `<div class="pcard ${side}" id="pc${i}" style="--pc:${p.color};order:${order}">
    <div class="pc-frame"><div class="pc-inner"><i class="br tl"></i><i class="br tr"></i><i class="br bl"></i><i class="br bri"></i>
      <div class="pc-head">${hexHTML(p)}
        <div class="pc-names"><div class="pc-status"><i class="dia"></i><span></span></div><div class="nick">${p.nick}</div><div class="legs"></div></div>
      </div>
      <div class="rest-wrap"><div class="rest num" data-val="${m.mode.start}">${m.mode.start}</div></div>
      <div class="darts-row"><div class="pills"></div><div class="vsum"></div></div>
      <div class="checkout"></div>
      <div class="pc-foot"></div>
      <div class="cta"></div>
    </div></div></div>`;
  }).join('');
  stage.querySelectorAll('.pcard').forEach(c => c.dataset.pills = '');
  stage.dataset.mid = m.id;
}

// Hinweise über der Bühne: Board fehlt / Sound gesperrt
function syncBanners() {
  const live = (S.view === 'live' && S.match) || (S.view === 'train' && trainActive());
  $('board-warn').classList.toggle('show', !!live && !board.connected);
  document.body.classList.toggle('warn-board', !!live && !board.connected);
  $('sound-warn').classList.toggle('show', !!live && board.connected && (fxSettings.sound || fxSettings.caller) && !audioReady());
}

// Knopf rechts in der Navigation: ohne laufendes Match NEUES MATCH, sonst RESTART
const RESTART_SVG = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
function syncNav() {
  const b = $('tab-new'), running = !!(S.match && !S.match.endedAt);
  b.dataset.view = running ? 'restart' : 'setup';
  b.innerHTML = running ? RESTART_SVG + 'RESTART' : 'NEUES MATCH';
  b.title = running ? 'Laufendes Match mit denselben Einstellungen neu starten' : 'Neues Match einrichten';
  b.classList.toggle('restart', running);
  b.classList.toggle('active', !running && S.view === 'setup');
  $('tab-abort').hidden = !running;
  // LIVE nur anklickbar, wenn es ein Match gibt (läuft oder gerade beendet)
  const lv = document.querySelector('.tab[data-view="live"]');
  lv.disabled = !S.match;
  lv.title = S.match ? 'Live-Ansicht des Matches' : 'Kein Match aktiv – erst ein neues Match starten';
}

export function render() {
  const m = S.match;
  syncNav();
  $('mode-badge').textContent = S.view === 'train' && trainActive() ? trainBadge() : m ? `${m.mode.start} · ${OUT_TXT[m.mode.out]} · ${modeShort(m.mode)}` : 'KEIN MATCH';
  if (S.view === 'lobby') renderLobby();
  if (S.view === 'train') renderTrain();
  if (S.view === 'live' && m) renderLive();
  if (S.view === 'stats') {
    const all = getMatches().filter(x => x.events.length);
    renderStats((S.statsMatchId && all.find(x => x.id === S.statsMatchId)) || m || all[all.length - 1]);
  }
  if (S.view === 'dash') renderDash();
  if (S.view === 'setup') renderSetup();
}

function renderLive() {
  const m = S.match, st = S.st;
  if (!$('pc0') || $('stage').dataset.mid !== m.id) buildStage();
  const stats = m.players.map((_, i) => playerStats(st, i));
  const leg = st.legs[st.legs.length - 1];

  const two = m.players.length === 2, L = leftIndex(m.players);
  m.players.forEach((p, i) => {
    const card = $('pc' + i);
    const active = st.finished ? i === st.winner : i === st.cur;
    const atOche = active && !st.finished;
    card.classList.toggle('active', active);
    card.classList.toggle('awaiting', atOche && !!st.awaiting);
    // Status über dem Namen
    const own = st.visit && st.visit.p === i ? st.visit : null;
    const stTxt = st.finished ? (i === st.winner ? 'SIEGER' : 'MATCH VORBEI')
      : !atOche ? 'WARTET'
      : st.awaiting === 'legOver' ? 'LEG GEWONNEN'
      : st.awaiting ? 'PFEILE ZIEHEN'
      : 'AM OCHE · DART ' + Math.min(3, (own ? own.darts.length : 0) + 1) + '/3';
    card.querySelector('.pc-status span').textContent = stTxt;
    // Leg-Pips
    const L2W = m.mode.legsToWin;
    card.querySelector('.legs').innerHTML = L2W > 9 ? `<b class="num">${st.legsWon[i]}</b><small>/ ${L2W}</small>`
      : Array.from({ length: L2W }, (_, k) => `<i class="pip ${k < st.legsWon[i] ? 'on' : ''}"></i>`).join('');
    // Rest
    const restEl = card.querySelector('.rest');
    const rest = st.rests[i];
    if (+restEl.dataset.val !== rest) { countTo(restEl, rest); restEl.classList.remove('bump'); void restEl.offsetWidth; restEl.classList.add('bump'); }
    // Aufnahme: am Oche das Dart-Rack (startet leer), wartend die letzte Aufnahme als Zeile
    const v = own || (atOche ? null : [...leg.visits].reverse().find(x => x.p === i) || null);
    const darts = v ? v.darts : [];
    const row = card.querySelector('.darts-row');
    row.classList.toggle('line', !atOche);
    const pillsEl = card.querySelector('.pills'), vs = card.querySelector('.vsum');
    if (atOche) {
      const key = v ? v.leg + ':' + leg.visits.indexOf(v) : '';
      const prevKey = card.dataset.vkey, prevCount = +card.dataset.pills || 0;
      pillsEl.innerHTML = [0, 1, 2].map(k => {
        const d = darts[k];
        if (!d) return `<div class="pill empty">–</div>`;
        const isNew = key !== prevKey || k >= prevCount;
        return `<div class="pill ${pillClass(d)} ${isNew ? 'new' : ''}">${pillText(d)}</div>`;
      }).join('');
      card.dataset.vkey = key; card.dataset.pills = darts.length;
      vs.className = 'vsum num' + (v && v.bust ? ' bust' : '');
      vs.textContent = v ? (v.bust ? 'BUST' : v.score) : '';
    } else {
      card.dataset.vkey = ''; card.dataset.pills = 0;
      pillsEl.innerHTML = v ? `<span class="last">${darts.map(pillText).join(' · ')}</span>` : '';
      vs.className = 'vsum' + (v && v.bust ? ' bust' : '');
      vs.innerHTML = v ? (v.bust ? '= BUST' : `= <b>${v.score}</b>`) : '';
    }
    // Checkout-Weg (nur am Oche)
    const co = card.querySelector('.checkout');
    const dartsLeft = own && !st.awaiting ? 3 - own.darts.length : 3;
    const bustNote = atOche && own && own.bust;
    const showCo = atOche && !st.awaiting && rest <= 170;
    const routes = showCo ? checkoutRoutes(rest, dartsLeft, m.mode.out, 3) : [];
    const coKey = [showCo, rest, dartsLeft, bustNote].join('|');
    if (co.dataset.k !== coKey) {
      co.dataset.k = coKey;
      if (bustNote) co.innerHTML = `<div class="co-note bust">BUST · SCORE BLEIBT BEI ${rest}</div>`;
      else if (routes.length) {
        const r = routes[0];
        co.innerHTML = `<div class="co-path"><span class="lbl">CHECKOUT</span>${r.map((t, k) => (k ? '<svg class="co-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>' : '') + `<span class="co-t ${k === r.length - 1 ? 'fin' : 'set'}">${t === 'DB' ? 'BULL' : t === 'SB' ? '25' : t}</span>`).join('')}</div>`
          + (routes.length > 1 ? `<div class="co-alt">ODER ${routes.slice(1).map(x => x.map(t => t === 'DB' ? 'BULL' : t === 'SB' ? '25' : t).join(' › ')).join(' · ')}</div>` : '');
      } else if (showCo && rest > 1) {
        const bogey = !checkoutRoutes(rest, 3, m.mode.out, 1).length;
        co.innerHTML = `<div class="co-note">${bogey ? 'BOGEY NUMBER · KEIN CHECKOUT MÖGLICH' : `KEIN CHECKOUT MIT ${dartsLeft} ${dartsLeft === 1 ? 'PFEIL' : 'PFEILEN'} · STELLEN`}</div>`;
      } else co.innerHTML = '';
    }
    // Kennzahlen: am Oche vier, wartend zwei
    const s = stats[i];
    const legDarts = leg.visits.filter(x => x.p === i).reduce((a, x) => a + x.darts.length, 0);
    const la = legAvg(leg, i).avg;
    const kv = atOche || (st.finished && active)
      ? [['Ø LEG', la ? fmt1(la) : '–'], ['Ø MATCH', fmt1(avg(s))], ['DARTS LEG', legDarts], ['LETZTE', s.scores.length ? s.scores[s.scores.length - 1] : '–']]
      : [['Ø LEG', la ? fmt1(la) : '–'], ['Ø MATCH', fmt1(avg(s))]];
    card.querySelector('.pc-foot').innerHTML = kv.map(([k, val]) => `<div class="kv"><small>${k}</small><b>${val}</b></div>`).join('');
  });

  // Mittelspalte: Leg-Scoreboard
  const vb = $('vsbox');
  if (vb) {
    const a = m.players[L], b = m.players[1 - L], wa = st.legsWon[L], wb = st.legsWon[1 - L], N = m.mode.legsToWin;
    const segs = (won, c) => `<div class="seg-row">${Array.from({ length: Math.min(N, 9) }, (_, k) => `<i style="${k < won ? 'background:' + c : ''}"></i>`).join('')}</div>`;
    const nd = p => leg.visits.filter(v => v.p === p).reduce((x, v) => x + v.darts.length, 0); // Pfeile je Spieler in diesem Leg
    const dec = isDecider(m, st);
    vb.classList.toggle('decider', dec);
    vb.innerHTML = `<div class="vs-top"><span class="dot"></span>${dec ? 'DECIDER · LEG ' + st.legs.length : 'LIVE · LEG ' + st.legs.length}</div>
      <div class="vs-score"><span class="num" style="--c:${a.color}">${wa}</span><em>:</em><span class="num" style="--c:${b.color}">${wb}</span></div>
      <div class="plate">${modeText(m.mode)}</div>
      <div class="vs-segs">${segs(wa, a.color)}<b></b>${segs(wb, b.color)}</div>
      <div class="vs-darts"><small>DARTS IM LEG</small><div class="vd-row"><b class="num" style="--c:${a.color}">${nd(L)}</b><i></i><b class="num" style="--c:${b.color}">${nd(1 - L)}</b></div></div>`;
  }
  // Reaktives Licht im Hintergrund: Seite des Spielers am Oche hell, die andere dunkler
  const ap = m.players[st.finished ? st.winner : st.cur];
  document.body.style.setProperty('--active', ap.color);
  document.body.dataset.act = two ? (((st.finished ? st.winner : st.cur) === L) ? 'left' : 'right') : 'center';
  const cb = $('change-banner');
  const activeP = m.players[st.cur];
  const lastV = leg.visits[leg.visits.length - 1];
  const cbText = st.awaiting === 'legOver' ? 'LEG GEWONNEN · CHANGE FÜR NÄCHSTES LEG'
    : st.awaiting === 'change' ? (lastV && lastV.bust ? 'BUST! PFEILE ZIEHEN · CHANGE DRÜCKEN' : 'PFEILE ZIEHEN · CHANGE DRÜCKEN') : '';
  // Großer Hinweis unten: nach jeder Aufnahme CHANGE am Board drücken (ersetzt das schmale Band oben)
  const cc = $('change-call'), nextP = m.players[(st.cur + 1) % m.players.length];
  cc.classList.toggle('show', !!cbText);
  if (cbText) {
    const legOver = st.awaiting === 'legOver';
    cc.style.setProperty('--pc', activeP.color);
    cc.classList.toggle('bust', !!(lastV && lastV.bust && !legOver));
    cc.querySelector('.cc-kick').textContent = legOver ? 'LEG GEWONNEN' : lastV && lastV.bust ? 'BUST · AUFNAHME ZÄHLT NICHT' : 'AUFNAHME FERTIG · ' + (lastV ? lastV.score + ' PUNKTE' : '');
    cc.querySelector('.cc-title b').textContent = legOver ? 'CHANGE · NÄCHSTES LEG' : 'CHANGE PLAYER';
    cc.querySelector('.cc-sub').innerHTML = legOver ? 'PFEILE ZIEHEN · <em>CHANGE</em> AM BOARD DRÜCKEN'
      : `PFEILE ZIEHEN · <em>CHANGE</em> AM BOARD DRÜCKEN · ALS NÄCHSTES <span style="color:${nextP.color}">${nextP.nick}</span>`;
  }
  cb.classList.toggle('show', false);
  cb.style.setProperty('--pc', activeP.color);
  if (cbText) cb.querySelector('.cb-text').textContent = cbText;
  syncBanners();
  $('leg-info').textContent = 'LEG ' + st.legs.length;
  renderCompare(stats);
  renderHeat(stats);
  renderFeed();
}

function renderCompare(stats) {
  const m = S.match;
  document.querySelectorAll('#deck-tabs button').forEach(b => b.classList.toggle('on', b.dataset.k === S.deckTab));
  const sc = $('cmp').closest('.deck-scroll');
  sc.classList.toggle('scroll', S.deckTab === 'visits');
  if (S.deckTab === 'visits') {
    // Spielbogen von oben nach unten; folgt automatisch dem neuesten Wurf, außer man hat nach oben gescrollt
    const ord = m.players.length === 2 ? [leftIndex(m.players), 1 - leftIndex(m.players)] : m.players.map((_, i) => i);
    const key = m.id + ':' + S.st.legs.length;
    const follow = sc.dataset.k !== key || sc.scrollHeight - sc.scrollTop - sc.clientHeight < 40;
    $('cmp').innerHTML = sheetHTML(m, S.st, S.st.legs.length - 1, ord, { foot: false, rest: false });
    sc.dataset.k = key;
    if (follow) sc.scrollTop = sc.scrollHeight;
    return;
  }
  sc.scrollTop = 0;
  const curLeg = S.st.legs[S.st.legs.length - 1];
  stats.forEach((s, i) => { s.legAvg = legAvg(curLeg, i).avg; });
  const rows = [
    ['Ø LEG', s => s.legAvg, fmt1, 'max'],
    ['Ø MATCH', s => avg(s), fmt1, 'max'],
    ['FIRST 9 Ø', s => f9(s), fmt1, 'max'],
    ['CHECKOUT %', s => coPct(s), (v, s) => s.coAtt ? `${v.toFixed(0)}%` : '–', 'max'],
    ['HÖCHSTE AUFN.', s => s.highScore, v => v || '–', 'max'],
    ['HÖCHSTES FINISH', s => s.highCo, v => v || '–', 'max'],
    ['180s', s => s.c180, v => v, 'max'],
  ];
  if (m.players.length === 2) {
    // Spiegelbalken: links der Spieler der linken Bühnenseite
    const L = leftIndex(m.players), R = 1 - L, pl = m.players[L], pr = m.players[R];
    let h = `<div class="t-head"><span style="color:${pl.color}">${shortName(pl)}</span><span style="color:${pr.color}">${shortName(pr)}</span></div>`;
    for (const [label, get, f] of rows) {
      const a = get(stats[L]) || 0, b = get(stats[R]) || 0, mx = Math.max(a, b);
      const wa = mx ? a / mx * 100 : 0, wb = mx ? b / mx * 100 : 0;
      h += `<div class="t-row" style="--l:${pl.color};--r:${pr.color}"><div class="v ${a > b ? 'lead' : ''}">${f(a, stats[L])}</div><div class="tr l"><i style="width:${wa}%"></i></div><div class="k">${label}</div><div class="tr"><i style="width:${wb}%"></i></div><div class="v r ${b > a ? 'lead' : ''}">${f(b, stats[R])}</div></div>`;
    }
    $('cmp').innerHTML = h;
    return;
  }
  // Drei oder vier Spieler: Tabelle
  let h = `<table class="cmp"><tr><th></th>${m.players.map(p => `<th style="color:${p.color}">${shortName(p)}</th>`).join('')}</tr>`;
  for (const [label, get, f] of rows) {
    const vals = stats.map(get), valid = vals.filter(v => v > 0), top = Math.max(...valid);
    const uniq = valid.length > 1 && vals.filter(v => v === top).length === 1;
    h += `<tr><td>${label}</td>${vals.map((v, i) => `<td class="${uniq && v === top ? 'best' : ''}">${f(v, stats[i])}</td>`).join('')}</tr>`;
  }
  $('cmp').innerHTML = h + '</table>';
}

function renderHeat(stats) {
  const m = S.match;
  const opts = [['all', 'ALLE', '#FFFFFF']].concat(m.players.map((p, i) => ['p' + i, shortName(p), p.color])).concat([['co', 'CHECKOUT-DARTS', '#9B5DE5']]);
  if (S.heatAuto) S.heatFilter = S.st.finished ? 'all' : 'p' + S.st.cur;
  if (!opts.find(o => o[0] === S.heatFilter)) S.heatFilter = 'all';
  const f = $('heat-filter');
  const fk = opts.map(o => o[0]).join() + S.heatFilter;
  if (f.dataset.k !== fk) {
    f.dataset.k = fk;
    f.innerHTML = opts.map(([k, l, c]) => `<button data-k="${k}" style="--c:${c}" class="${S.heatFilter === k ? 'on' : ''}">${l}</button>`).join('');
    f.onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) { S.heatFilter = k; S.heatAuto = false; render(); } };
  }
  const color = opts.find(o => o[0] === S.heatFilter)[2];
  const all = mergeCounts(...stats.map(s => s.segHits));
  let counts;
  if (S.heatFilter === 'all') counts = all;
  else if (S.heatFilter === 'co') counts = mergeCounts(...stats.map(s => s.coSegs));
  else counts = stats[+S.heatFilter.slice(1)].segHits;
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  $('heat-count').innerHTML = `<b>${sum(counts)}</b> TREFFER IM FILTER · ${sum(all)} GESAMT`;
  const hb = $('heat-board');
  hb.closest('.heat-wrap').style.setProperty('--hc', color);
  const k = JSON.stringify(counts) + color;
  if (hb.dataset.k !== k) { hb.dataset.k = k; renderBoard(hb, { counts, color }); }
}

function renderFeed() {
  const m = S.match, ul = $('feed');
  const items = m.feed.slice(-30).reverse();
  const k = m.feed.length + ':' + m.id;
  if (ul.dataset.k === k) return;
  const isNew = ul.dataset.k && ul.dataset.k.split(':')[1] === m.id && +ul.dataset.k.split(':')[0] < m.feed.length;
  ul.dataset.k = k;
  const time = ts => ts ? new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  const clean = t => String(t || '').replace(/[<>]/g, '').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/\s{2,}/g, ' ').trim(); // keine Emoji im HUD
  const dl = d => d === 'SB' ? '25' : d === 'DB' ? 'BULL' : d;
  ul.innerHTML = items.map((f, i) => {
    const mod = f.kind === 'mod' || f.p == null || !m.players[f.p];
    const p = mod ? null : m.players[f.p];
    const tag = f.tag && !/^\d+$/.test(f.tag) ? clean(f.tag) : '';
    const darts = f.darts ? f.darts.map(dl).join(' ') : '';
    const score = f.score ?? '';
    return `<li class="e k-${f.kind || 'plain'} ${i === 0 ? 'latest' : ''}" style="--pc:${mod ? '#AEB6C7' : p.color}">
      <div class="top"><span class="who">${mod ? 'MODERATION' : shortName(p)}</span>${tag ? `<span class="tag">${tag}</span>` : ''}<span class="dl">${darts}</span><span class="sc">${score}</span><span class="ftime">${time(f.ts)}</span></div>
      <div class="line">${clean(f.text)}</div></li>`;
  }).join('');
  // Neuester Kommentar wird "live getippt"
  const t = ul.querySelector('li.latest .line');
  if (isNew && t) {
    const full = t.textContent; t.textContent = ''; t.classList.add('typing');
    let n = 0; clearInterval(renderFeed.timer);
    renderFeed.timer = setInterval(() => { n += 2; t.textContent = full.slice(0, n); if (n >= full.length) { clearInterval(renderFeed.timer); t.classList.remove('typing'); } }, 22);
  }
}

// ---------------- Navigation & Steuerung ----------------
export function show(view) {
  if (view === 'live' && document.querySelector('.winner-modal.away')) { showWinner(); }
  if (view === 'live' && !S.match) view = 'lobby';
  S.view = view;
  if (view !== 'live') { document.body.dataset.act = 'center'; document.body.style.removeProperty('--active'); }
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  if (view === 'setup') renderSetup();
  render();
  syncBanners();
}

document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  const v = t.dataset.view;
  if (v === 'restart') { restartMatch(); return; }
  if (v === 'abort') { abortMatch(); return; }
  if (v === 'stats') S.statsMatchId = null;
  if (v === 'lobby') LB.pid = null;
  show(v);
});
$('ble').onclick = () => board.connect();
$('btn-undo').onclick = undo;
$('btn-next').onclick = () => input({ type: 'change' });
const syncToggles = () => {
  $('btn-sound').classList.toggle('off', !fxSettings.sound);
  $('btn-caller').classList.toggle('off', !fxSettings.caller);
};
$('btn-sound').onclick = () => { fxSettings.sound = S.settings.sound = !fxSettings.sound; saveSettings(S.settings); syncToggles(); };
$('btn-caller').onclick = () => { fxSettings.caller = S.settings.caller = !fxSettings.caller; saveSettings(S.settings); syncToggles(); if (!fxSettings.caller) speechSynthesis.cancel(); };
$('btn-sim').onclick = () => $('sim').classList.toggle('open');
$('deck-tabs').onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) { S.deckTab = S.settings.deckTab = k; saveSettings(S.settings); if (S.match) renderCompare(S.match.players.map((_, i) => playerStats(S.st, i))); } };
syncToggles();

renderBoard($('sim-board'), { onHit: (label, inner) => handleBoardEvent({ type: 'dart', dart: makeDart(label, inner), raw: 'Simulator: ' + label + (inner ? ' (innen)' : '') }) });
$('sim-miss').onclick = () => handleBoardEvent({ type: 'dart', dart: makeDart('MISS'), raw: 'Simulator: MISS' });
$('sim-change').onclick = () => handleBoardEvent({ type: 'change', raw: 'Simulator: CHANGE' });
$('sim-undo').onclick = undo;

document.addEventListener('dn-voices', () => { if (S.view === 'setup' && !document.activeElement?.closest('input, select')) renderSetup(); });
statsCfg.bust = S.settings.bust === 'pdc' ? 'pdc' : 'karella';
document.addEventListener('click', e => {
  if (!e.target.closest('[data-avgmode]')) return;
  e.stopPropagation();
  statsCfg.bust = S.settings.bust = statsCfg.bust === 'karella' ? 'pdc' : 'karella';
  saveSettings(S.settings);
  toast(statsCfg.bust === 'karella' ? 'Ø-Wertung: Karella – Busts zählen nicht' : 'Ø-Wertung: PDC – Bust = 3 Pfeile, 0 Punkte');
  render();
}, true);
document.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select')) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!document.querySelector('.modal')) input({ type: 'change' }); }
  else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
  else if (e.key === 'm' || e.key === 'M') input({ type: 'dart', dart: makeDart('MISS') });
  else if (e.key === 's' || e.key === 'S') $('sim').classList.toggle('open');
  else if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  else if (e.key === 'Escape') document.querySelectorAll('.modal').forEach(x => x.remove());
});
window.addEventListener('resize', () => { if (S.view !== 'live') render(); });

export function updatePlayers(list) { S.players = savePlayers(list); }

// ---------------- Cloud-Sync (Firebase) ----------------
function cloudStatus(c) {
  const b = $('cloud');
  const st = c.status === 'live' ? 'ok' : c.status === 'verbinde' ? 'pending' : c.status === 'aus' ? '' : 'error';
  b.className = 'ble ' + st;
  b.querySelector('span').textContent = c.status === 'aus' ? 'CLOUD AUS' : c.status === 'live' ? 'CLOUD LIVE' : 'CLOUD: ' + String(c.status).toUpperCase();
}
const cloudHandlers = {
  onStatus: cloudStatus,
  localPlayers: () => S.players,
  localMatches: () => readAll(),
  onPlayers(list) {
    const ids = new Set(list.map(p => p.id));
    const merged = [...list, ...S.players.filter(p => !ids.has(p.id))];
    setPlayersLocal(merged);
    S.players = getPlayers();
    if (S.view === 'setup' && !document.activeElement?.closest('input')) renderSetup();
    else if (S.match && S.view === 'live') { $('stage').dataset.mid = ''; render(); }
  },
  onMatches(list, pending) {
    list.forEach(fixMatchColors);
    setMatchesLocal(list.sort((a, b) => a.startedAt.localeCompare(b.startedAt)));
    if (pending) return;
    const mine = S.match && list.find(m => m.id === S.match.id);
    if (mine && JSON.stringify(mine.events) !== JSON.stringify(S.match.events)) {
      // anderes Gerät hat geworfen/gezählt → übernehmen (z. B. Zweitbildschirm als Zuschauer)
      S.match = mine; S.match.feed = S.match.feed || []; S.st = replay(mine); render();
    } else if (!S.match) {
      const running = list.filter(m => m.kind !== 'training' && !m.endedAt && m.events.length).pop();
      if (running) { S.match = running; S.match.feed = running.feed || []; S.st = replay(running); buildStage(); show('live'); toast('Laufendes Match aus der Cloud übernommen'); }
    }
    if (S.view === 'dash' || S.view === 'stats' || S.view === 'lobby' || (S.view === 'train' && !trainActive())) render();
  },
};

// Klick auf den Cloud-Chip: einrichten, Verbindungscode zeigen, aus- oder wieder einschalten
async function toggleCloud() {
  const r = await cloudDialog();
  if (r === 'off') { cloudDisconnect(); toast('☁️ Cloud-Sync aus'); return; }
  if (r === 'forget') { toast('☁️ Verbindung entfernt – Daten bleiben auf diesem Gerät'); setTimeout(() => location.reload(), 900); return; }
  if (r !== 'connect') return;
  const ok = await cloudConnect(cloudHandlers);
  toast(ok ? '☁️ Cloud-Sync an' : cloud.status === 'keine Berechtigung' ? 'Firebase lehnt ab – Firestore-Regeln und anonyme Anmeldung prüfen (siehe README)' : 'Cloud nicht erreichbar – Konfiguration prüfen', 5000);
}
$('cloud').onclick = toggleCloud;
$('board-warn').onclick = () => { unlockAudio(); board.connect(); };
$('sound-warn').onclick = () => { unlockAudio(); setTimeout(syncBanners, 100); sfx.ding(); };
$('btn-miss').onclick = () => input({ type: 'dart', dart: makeDart('MISS') });
const firstTouch = () => { unlockAudio(); setTimeout(syncBanners, 100); };
document.addEventListener('pointerdown', firstTouch, { capture: true });
document.addEventListener('keydown', firstTouch, { capture: true });
board.autoConnect();

// ---------------- Start ----------------
const running = getMatches().filter(m => !m.endedAt && m.events.length).pop();
if (running) {
  S.match = running; S.match.feed = S.match.feed || [];
  S.st = replay(running);
  buildStage();
  show('live');
  toast('Laufendes Match fortgesetzt');
} else show('lobby');
if (cloudEnabled()) cloudConnect(cloudHandlers);
if (isFirstRun()) firstRun();

// Erster Start: Profile anlegen oder mit einem schon eingerichteten Gerät verbinden
async function firstRun() {
  while (true) {
    const r = await welcomeDialog();
    if (r !== 'cloud') break;
    await toggleCloud();
    if (cloud.status === 'aus' || !hasCloud()) continue; // abgebrochen oder Verbindung entfernt: zurück zum Willkommen
    if (S.players.some(p => p.regular && p.updatedAt)) break; // Profile kamen aus der Cloud
    // Neuer, leerer Raum: jetzt die Namen festlegen (werden gleich mit hochgeladen)
  }
  render();
}

// für Tests in der Konsole
window.DN = { S, input, undo, startMatch, replay, show };
