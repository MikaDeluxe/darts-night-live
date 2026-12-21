// Statistiken wie bei PDC-Übertragungen
import { visitDarts, visitComplete } from './game.js';

export function emptyStats() {
  return {
    darts: 0, points: 0, visits: 0,
    f9Darts: 0, f9Points: 0,
    coAtt: 0, coHit: 0, highCo: 0, highScore: 0,
    c180: 0, c140: 0, c100: 0, c60: 0, busts: 0, misses: 0,
    legsWon: 0, legsPlayed: 0, bestLeg: null, wonLegDarts: 0,
    scores: [],          // Punkte je Aufnahme, in Reihenfolge
    runAvg: [],          // laufender 3-Dart-Average je Aufnahme
    dist: [0, 0, 0, 0, 0, 0, 0], // siehe DIST_LABELS
    finishDoubles: {},   // Doppel, mit denen ausgecheckt wurde
    segHits: {},         // "T20", "S20i" (Single innen), "SB", …
    coSegs: {},          // Pfeile, die auf ein Finish geworfen wurden
  };
}

// Bust-Wertung: 'karella' = Bust-Aufnahmen zählen nicht im Average (wie die Karella-Scheibe)
//               'pdc'     = Bust zählt als volle Aufnahme: 3 Pfeile, 0 Punkte
export const statsCfg = { bust: 'karella' };

export const avg = s => (s.darts ? (s.points / s.darts) * 3 : 0);
export const f9 = s => (s.f9Darts ? (s.f9Points / s.f9Darts) * 3 : 0);
export const coPct = s => (s.coAtt ? (s.coHit / s.coAtt) * 100 : 0);

// Leg-Average je Spieler (Karella: Busts zählen nicht; PDC: Bust = 3 Darts, 0 Punkte)
export function legAvg(leg, p) {
  let pts = 0, darts = 0;
  leg.visits.filter(v => v.p === p && (v.bust || v.checkout || v.darts.length === 3)).forEach(v => {
    if (v.bust && statsCfg.bust === 'karella') return;
    pts += v.score; darts += v.bust ? 3 : v.darts.length;
  });
  return { avg: darts ? (pts / darts) * 3 : 0, darts: leg.visits.filter(v => v.p === p).reduce((a, v) => a + v.darts.length, 0) };
}

// Scoring-Verteilung: PDC-Stufen (60+, 100+, 140+, 180) – jeweils bis zur nächsten Stufe –, darunter feiner in 20er-Schritten
export const DIST_LABELS = ['0–19', '20–39', '40–59', '60–99', '100–139', '140–179', '180'];
function bucket(score) { return score >= 180 ? 6 : score >= 140 ? 5 : score >= 100 ? 4 : score >= 60 ? 3 : score >= 40 ? 2 : score >= 20 ? 1 : 0; }

// Statistik eines Spielers in einem (ggf. laufenden) Match; acc = vorhandene Werte zum Aufaddieren
export function playerStats(st, p, acc = emptyStats()) {
  const s = acc;
  st.legs.forEach(leg => {
    const mine = leg.visits.filter(v => v.p === p);
    if (leg.winner !== null) s.legsPlayed++;
    let legDarts = 0;
    mine.forEach((v, i) => {
      // nur abgeschlossene Aufnahmen zählen für Averages
      const complete = visitComplete(v);
      for (const d of v.darts) {
        if (d.label === 'MISS') { s.misses++; continue; }
        const key = d.label + (d.inner ? 'i' : '');
        s.segHits[key] = (s.segHits[key] || 0) + 1;
      }
      if (!complete) return;
      legDarts += v.darts.length;
      if (v.bust && statsCfg.bust === 'karella') { s.busts++; s.coAtt += v.attempts; return; }
      const dn = visitDarts(v);
      s.darts += dn; s.points += v.score; s.visits++;
      if (i < 3) { s.f9Darts += dn; s.f9Points += v.score; }
      s.coAtt += v.attempts;
      if (v.bust) s.busts++;
      if (v.checkout) {
        s.coHit++;
        s.highCo = Math.max(s.highCo, v.restBefore);
        const last = v.darts[v.darts.length - 1].label;
        s.finishDoubles[last] = (s.finishDoubles[last] || 0) + 1;
      }
      // Pfeile auf ein Finish (für die Heatmap "Checkout-Darts")
      let r = v.restBefore;
      for (const d of v.darts) {
        if (v.attempts && r <= 50 && d.label !== 'MISS') s.coSegs[d.label] = (s.coSegs[d.label] || 0) + 1;
        r -= d.pts;
      }
      s.highScore = Math.max(s.highScore, v.score);
      if (v.score === 180) s.c180++; else if (v.score >= 140) s.c140++; else if (v.score >= 100) s.c100++; else if (v.score >= 60) s.c60++;
      s.dist[bucket(v.score)]++;
      s.scores.push(v.score);
      s.runAvg.push(avg(s));
    });
    if (leg.winner === p) {
      s.legsWon++; s.wonLegDarts += legDarts;
      s.bestLeg = s.bestLeg === null ? legDarts : Math.min(s.bestLeg, legDarts);
    }
  });
  return s;
}

export function matchStats(st, match) {
  return match.players.map((_, i) => playerStats(st, i));
}

// Letzte n Aufnahmen-Average
export function recentAvg(s, n = 3) {
  const last = s.scores.slice(-n);
  return last.length ? last.reduce((a, b) => a + b, 0) / last.length : 0;
}
