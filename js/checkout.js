// Checkout-Rechner: Out-Regeln und bevorzugte Wege zum Spielgewinn

const SEGS = [];
for (let n = 1; n <= 20; n++) SEGS.push({ l: 'S' + n, p: n, k: 'S', n }, { l: 'D' + n, p: 2 * n, k: 'D', n }, { l: 'T' + n, p: 3 * n, k: 'T', n });
SEGS.push({ l: 'SB', p: 25, k: 'B', n: 25 }, { l: 'DB', p: 50, k: 'D', n: 25 });

const DOUBLE_PREF = { D20: 0, D16: 0.4, D18: 0.8, D8: 1, D10: 1.1, D12: 1.3, D4: 1.8, D14: 1.8, D6: 2, D2: 2.2, DB: 2.5 };

export function isFinishDart(dart, out) {
  if (out === 'single') return true;
  if (out === 'master') return dart.mult >= 2;
  return dart.mult === 2; // DB zählt als Double
}

// Kann man von "rest" mit einem einzigen Pfeil auschecken? (= Checkout-Versuch)
export function canFinishOneDart(rest, out) {
  if (rest === 50) return true;
  if (rest >= 2 && rest <= 40 && rest % 2 === 0) return true;
  if (out === 'master') return rest >= 3 && rest <= 60 && rest % 3 === 0;
  if (out === 'single') return (rest >= 1 && rest <= 20) || rest === 25 || (rest <= 60 && rest % 3 === 0);
  return false;
}

export function isBust(newRest, dart, out) {
  if (newRest < 0) return true;
  if (out === 'single') return false;
  if (newRest === 1) return true;
  if (newRest === 0 && !isFinishDart(dart, out)) return true;
  return false;
}

function finals(out) {
  if (out === 'single') return SEGS;
  if (out === 'master') return SEGS.filter(s => s.k === 'D' || s.k === 'T');
  return SEGS.filter(s => s.k === 'D');
}
function finalCost(s) {
  if (s.k === 'D') return DOUBLE_PREF[s.l] ?? (s.n === 1 ? 4 : 2.6 + (s.n % 2 ? 0.6 : 0));
  if (s.k === 'T') return 3 + (20 - s.n) * 0.05;
  return s.k === 'B' ? 1.5 : 0.2;
}
function setupCost(s) {
  if (s.k === 'S') return 1 + (s.n < 10 ? 0.15 : 0);
  if (s.k === 'T') return s.n === 20 ? 2 : s.n === 19 ? 2.2 : s.n === 18 ? 2.5 : 2.7 + (20 - s.n) * 0.05;
  if (s.k === 'B') return 3.2;
  return s.l === 'DB' ? 4.5 : 5;
}

const cache = new Map();
// Bis zu "max" verschiedene Wege, sortiert nach Bequemlichkeit
export function checkoutRoutes(rest, dartsLeft, out, max = 3) {
  if (rest < 1 || rest > 180 || dartsLeft < 1) return [];
  const key = rest + '|' + dartsLeft + '|' + out + '|' + max;
  if (cache.has(key)) return cache.get(key);
  const F = finals(out), found = [];
  for (const f of F) if (f.p === rest) found.push({ r: [f.l], c: 10 + finalCost(f) });
  if (dartsLeft >= 2) for (const a of SEGS) for (const f of F) if (a.p + f.p === rest) found.push({ r: [a.l, f.l], c: 20 + setupCost(a) + finalCost(f) });
  if (dartsLeft >= 3) {
    for (let i = 0; i < SEGS.length; i++) for (let j = 0; j < SEGS.length; j++) {
      const a = SEGS[i], b = SEGS[j];
      if (a.p < b.p) continue; // höhere Zahl zuerst, keine Duplikate
      const need = rest - a.p - b.p;
      if (need < 1) continue;
      for (const f of F) if (f.p === need) found.push({ r: [a.l, b.l, f.l], c: 30 + setupCost(a) + setupCost(b) + finalCost(f) });
    }
  }
  found.sort((x, y) => x.c - y.c);
  const seen = new Set(), res = [];
  for (const x of found) {
    const k = x.r.join('-');
    if (seen.has(k)) continue;
    seen.add(k); res.push(x.r);
    if (res.length >= max) break;
  }
  cache.set(key, res);
  return res;
}
