// Spiel-Engine: Das Match ist ein Ereignis-Log (Pfeile + Change-Tasten).
// Der Spielstand wird immer komplett daraus neu berechnet – so ist Undo trivial und fehlerfrei.
import { makeDart } from './ble.js';
import { canFinishOneDart, isBust } from './checkout.js';

// Zwei Match-Formate:
//  first – First to N: wer zuerst N Legs gewinnt
//  best  – Best of N: N Legs angesetzt; wer die Mehrheit hat, gewinnt (Rest muss nicht gespielt werden),
//          bei Gleichstand N−1 : N−1 entscheidet das letzte Leg (Decider)
export const legsNeeded = (format, legs) => (format === 'best' ? Math.floor(legs / 2) + 1 : legs);
export const modeText = mode => (mode.format === 'best' ? `BEST OF ${mode.legs}` : `FIRST TO ${mode.legsToWin}`);
export const modeShort = mode => (mode.format === 'best' ? `BO${mode.legs}` : `FT${mode.legsToWin}`);
// Decider: alle (2) Spieler stehen bei einem Leg vor dem Sieg
export const isDecider = (match, st) => match.players.length === 2 && match.mode.legsToWin > 1 && !st.finished
  && st.legsWon.every(w => w === match.mode.legsToWin - 1);

export function newMatch({ players, start = 501, out = 'double', legsToWin = 3, format = 'first', legs = null, starter = 0 }) {
  const L = legs ?? legsToWin;
  return {
    id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), // Zufallsteil: mehrere Matches in derselben Millisekunde (Demo) bleiben getrennt
    startedAt: new Date().toISOString(),
    endedAt: null,
    mode: { start, out, format, legs: L, legsToWin: legsNeeded(format, L) },
    players: players.map(p => ({ id: p.id, name: p.name, nick: p.nick, color: p.color })),
    starter,
    events: [],
    winner: null,
  };
}

export function replay(match) {
  const n = match.players.length;
  const { start, out, legsToWin } = match.mode;
  const st = { legs: [], legsWon: Array(n).fill(0), rests: [], cur: 0, visit: null, awaiting: null, finished: false, winner: null };
  let leg;

  const newLeg = starter => {
    leg = { starter, visits: [], winner: null };
    st.legs.push(leg);
    st.rests = Array(n).fill(start);
    st.cur = starter; st.visit = null; st.awaiting = null;
  };
  const openVisit = ts => {
    const v = { p: st.cur, darts: [], score: 0, bust: false, checkout: false, attempts: 0, restBefore: st.rests[st.cur], restAfter: st.rests[st.cur], leg: st.legs.length - 1, ts };
    leg.visits.push(v); st.visit = v;
    return v;
  };
  const addDart = (v, d) => {
    const restNow = v.restBefore - v.score;
    if (canFinishOneDart(restNow, out)) v.attempts++;
    v.darts.push(d);
    const newRest = restNow - d.pts;
    if (isBust(newRest, d, out)) {
      v.bust = true; v.score = 0; v.restAfter = v.restBefore; st.rests[v.p] = v.restBefore;
      st.awaiting = 'change';
      return;
    }
    v.score += d.pts; v.restAfter = newRest; st.rests[v.p] = newRest;
    if (newRest === 0) {
      v.checkout = true; leg.winner = v.p; st.legsWon[v.p]++;
      if (st.legsWon[v.p] >= legsToWin) { st.finished = true; st.winner = v.p; st.awaiting = 'matchOver'; }
      else st.awaiting = 'legOver';
    } else if (v.darts.length === 3) st.awaiting = 'change';
  };

  newLeg(match.starter % n);
  for (const ev of match.events) {
    if (ev.t === 'd') {
      if (st.awaiting) continue;
      addDart(st.visit || openVisit(ev.ts), ev.d);
    } else if (ev.t === 'c') {
      if (st.finished) continue;
      if (st.awaiting === 'legOver') { newLeg((leg.starter + 1) % n); continue; }
      const v = st.visit || openVisit(ev.ts);
      // Change vor dem 3. Pfeil: fehlende Pfeile waren Fehlwürfe (Board verfehlt)
      while (!v.bust && v.darts.length < 3) addDart(v, makeDart('MISS'));
      if (st.awaiting === 'legOver') { newLeg((leg.starter + 1) % n); continue; }
      st.visit = null; st.awaiting = null;
      st.cur = (st.cur + 1) % n;
    }
  }
  return st;
}

// Wird der nächste Pfeil gerade angenommen?
export function acceptsDart(st) { return !st.awaiting; }

export function lastVisit(st) {
  const leg = st.legs[st.legs.length - 1];
  return leg.visits[leg.visits.length - 1] || null;
}

export function visitDarts(v) { return v.bust ? 3 : v.darts.length; }
export function visitComplete(v) { return v.bust || v.checkout || v.darts.length === 3; }
