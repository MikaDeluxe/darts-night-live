// Event-Engine: erkennt Highlights in Pfeilen und Aufnahmen und liefert Overlay, Sound, Caller und Feed-Text
import { visitComplete } from './game.js';
import { say } from './fx.js';

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export const LINES = {
  miss: ['War das noch auf der Scheibe?', 'Die Wand hat jetzt auch ein Loch.', 'Grillen zirpen …', 'Der Pfeil wollte einfach frei sein.'],
  noScore: ['Null. Nada. Niente.', 'Die Scheibe hat nichts gemerkt.', 'Statistisch wertvoll – für den Gegner.'],
  low: ['Solide … für einen Montag.', 'Ausbaufähig.', 'Da ist noch Luft nach oben. Viel Luft.', 'Aufwärmphase, oder?', 'Kleinvieh macht auch Mist.'],
  mid: ['Ordentlich.', 'Das kann man so werfen.', 'Grundsolide Arbeit.', 'Nicht schlecht, Herr Specht.'],
  ton: ['TON! Jetzt wird\'s ernst.', 'Dreistellig – Respekt.', 'Da ist das Selbstvertrauen.', 'Das hat gesessen.'],
  highTon: ['Tribüne steht!', 'Das war Weltklasse-Scoring.', 'Mit Ansage!'],
  bust: ['Mathe war wohl Kreide holen.', 'Zu gierig!', 'Überworfen – das Rechnen übernimmt ab jetzt die App.', 'Bust! Die Restzahl lacht dich aus.'],
  bnb: ['Der Klassiker. Frühstück ist serviert.', 'Bed & Breakfast – Zimmer mit Aussicht auf die 1 und die 5.'],
  snake: ['Präzision ist da – nur leider im falschen Feld.', 'Dreimal die 1. Konsequent ist das.'],
  checkout: ['Eiskalt ausgecheckt.', 'Game Shot! Kein Zittern.', 'Das Doppel war nie in Gefahr.'],
};

// Event-Farben aus dem Design-System (gehören keinem Spieler): Gold für 180/High Scores, Amber für Fehler, Violett für Spaß-Events
const GOLD = '#FEE440', AMBER = '#FF9F1C', VIOLET = '#9B5DE5', GRAY = '#8A93A6', WHITE = '#FFFFFF';
const DARK_GOLD = GOLD, MAG = GOLD, RED = AMBER;
const up = t => String(t).toUpperCase();

// prev/next: Spielstände vor und nach dem Pfeil; match; dart
// Gibt { overlays:[], feed:[], sounds:[], call:string|null, confetti, shake, flash, fireworks }
export function detect(prev, next, match, dart) {
  const out = { overlays: [], feed: [], sounds: [], call: null, confetti: null, shake: 0, flash: null, fireworks: false };
  const leg = next.legs[next.legs.length - 1];
  const v = leg.visits[leg.visits.length - 1];
  if (!v) return out;
  const pl = match.players[v.p];
  const restNow = v.restAfter;

  // ---- Pfeil-Ebene ----
  if (dart.label === 'CHANGE') {
    // Change vor dem 3. Pfeil (z. B. ein Fehlwurf, den die Scheibe nicht erkannt hat): fehlende Pfeile zählen als MISS
    const n = v.darts.filter(d => d.label === 'MISS').length;
    if (n) {
      out.sounds.push('crickets');
      out.overlays.push({ title: n + '× MISS', sub: pick(LINES.miss), level: 'small', color: GRAY });
    }
  }
  else if (dart.label === 'MISS') { out.sounds.push('crickets'); out.overlays.push({ title: 'MISS', sub: pick(LINES.miss), level: 'small', color: GRAY }); }
  else if (dart.label === 'DB' && !v.checkout) { out.sounds.push('bull'); out.overlays.push({ kicker: 'BULLSEYE', title: 'BULL', sub: '50 PUNKTE MITTEN INS SCHWARZE', level: 'big', color: WHITE }); out.call = [{ k: 'bullseye', t: 'Bullseye!' }]; }
  else if (dart.label === 'SB' && !v.checkout) { out.sounds.push('bull'); out.overlays.push({ kicker: 'SINGLE BULL', title: '25', sub: 'KNAPP AM BULLSEYE VORBEI', level: 'big', color: WHITE }); }
  else out.sounds.push('hit:' + dart.mult);

  if (!v.bust && !v.checkout && restNow === 2 && match.mode.out !== 'single') {
    out.sounds.push('siren');
    out.overlays.push({ kicker: 'REST 2 · D1', title: 'MAD HOUSE', sub: up(pl.nick) + ' MUSS INS IRRENHAUS', level: 'big', color: AMBER, style: 'madhouse' });
    out.feed.push({ p: v.p, text: '🏚️ Mad House! Rest 2.' });
  }

  if (!visitComplete(v)) return out;

  // ---- Aufnahme-Ebene ----
  const labels = v.darts.map(d => d.label);
  const score = v.score;
  const visitTxt = labels.join(' · ');

  if (v.bust) {
    out.sounds = ['buzzer']; out.flash = RED; out.shake = 0.6;
    out.overlays = [{ kicker: 'ÜBERWORFEN', title: 'BUST', sub: up(pick(LINES.bust)), level: 'big', color: AMBER, style: 'busted' }];
    out.police = true;
    out.call = [{ k: 'no-score', t: 'No score.' }];
    out.feed.push({ p: v.p, text: `💥 BUST (${visitTxt}) – ${pick(LINES.bust)}`, kind: 'bust' });
    return out;
  }

  if (v.checkout) {
    const co = v.restBefore;
    const matchOver = next.finished;
    const legNo = next.legs.length;
    let title = 'GAME SHOT', sub = `CHECKOUT ${co} · ${labels.join(' ')}`, level = 'big', icon = '';
    let kicker = `GAME SHOT · LEG ${legNo}`;
    if (co === 170) { title = 'BIG FISH'; sub = '170 · DAS HÖCHSTE FINISH DER WELT'; level = 'mega'; }
    else if (co >= 100) { title = String(co); kicker = 'HIGH FINISH · LEG ' + legNo; sub = `CHECKOUT ${co} · ${labels.join(' ')}`; level = 'mega'; }
    else if (labels[labels.length - 1] === 'DB') { title = 'BULL FINISH'; sub = `CHECKOUT ${co} ÜBER DAS BULL`; level = 'mega'; }
    else if (labels[labels.length - 1] === 'D1') { title = 'RAUS AUS DEM MAD HOUSE'; sub = 'DOUBLE 1 · AUSGECHECKT'; }
    const legDarts = leg.visits.filter(x => x.p === v.p).reduce((a, x) => a + x.darts.length, 0);
    if (legDarts === 9 && match.mode.start === 501) { title = 'NINE DARTER'; sub = 'DAS PERFEKTE LEG'; level = 'mega'; }
    if (matchOver) { kicker = 'GAME SHOT AND THE MATCH'; title = up(pl.nick); sub = 'GEWINNT ' + [next.legsWon[v.p], ...next.legsWon.filter((_, k) => k !== v.p)].join(' : '); level = 'mega'; icon = 'TROPHY'; }
    out.overlays = [{ kicker, title, sub, icon, level, color: pl.color, ms: matchOver ? 5000 : undefined }];
    out.sounds = level === 'mega' ? ['fanfare', 'crowd'] : ['ding', 'crowd'];
    out.confetti = { colors: [pl.color, GOLD, '#F8FAFC'], count: level === 'mega' ? 320 : 140 };
    if (matchOver) out.fireworks = true;
    out.shake = level === 'mega' ? 1 : 0;
    const ord = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh'][legNo - 1] || '';
    out.call = matchOver ? null : [{ k: 'game-shot-leg-' + legNo, t: `Game shot, and the ${ord} leg!` }, { k: 'call-' + pl.id, t: say(pl.nick) + '!' }];
    out.winner = matchOver ? pl.nick : null;
    out.winnerId = matchOver ? pl.id : null;
    out.feed.push({ p: v.p, text: `${icon} ${title} ${co} (${visitTxt}) – ${pick(LINES.checkout)}`, kind: 'checkout' });
    return out;
  }

  // Muster in der Aufnahme
  const nums = v.darts.map(d => d.num);
  const sameLabel = labels.every(l => l === labels[0]) && labels[0] !== 'MISS';
  const isBnB = [...labels].sort().join() === ['S1', 'S20', 'S5'].sort().join();
  const isSnake = labels.every(l => l === 'S1');
  const shanghaiNum = [...new Set(nums)].find(n => n > 0 && n <= 20 && ['S', 'D', 'T'].every(k => labels.includes(k + n)));

  out.call = [score === 180 ? { k: 'n-180', t: 'One hundred and eighty!' } : score === 0 ? { k: 'no-score', t: 'No score.' } : { k: 'n-' + score, t: String(score) }];

  if (score === 180) {
    out.overlays = [{ kicker: 'MAXIMUM', title: '180', sub: 'ONE HUNDRED AND EIGHTY', level: 'mega', color: GOLD, style: 's180' }];
    out.sounds = ['fanfare', 'crowd'];
    out.confetti = { count: 380 }; out.shake = 1.2;
    out.feed.push({ p: v.p, text: '🔥🔥🔥 MAXIMUM! 180!', kind: 'max' });
    return out;
  }
  if (shanghaiNum) {
    out.overlays.push({ kicker: 'SINGLE · DOUBLE · TRIPLE', title: 'SHANGHAI', sub: `S · D · T AUF DER ${shanghaiNum}`, level: 'mega', color: pl.color });
    out.sounds.push('fanfare'); out.fireworks = true;
    out.feed.push({ p: v.p, text: `🏮 SHANGHAI auf der ${shanghaiNum}! (${visitTxt})`, kind: 'special' });
  } else if (sameLabel && v.darts.length === 3) {
    out.overlays.push({ kicker: 'THREE IN A BED', title: '3× ' + labels[0], sub: 'DREI PFEILE, EIN BETT', level: 'big', color: VIOLET });
    out.sounds.push('ding');
    out.feed.push({ p: v.p, text: `🛏️ Three in a Bed: 3× ${labels[0]}`, kind: 'special' });
  }
  if (isBnB) {
    out.overlays.push({ kicker: 'BED & BREAKFAST', title: '26', sub: up(pl.nick.split(' ').pop()) + ' HAT HUNGER', level: 'big', color: VIOLET });
    out.feed.push({ p: v.p, text: '🍳 26 – ' + pick(LINES.bnb), kind: 'fun' });
  } else if (isSnake) {
    out.overlays.push({ kicker: 'SNAKE EYES', title: '3', sub: up(pick(LINES.snake)), level: 'big', color: VIOLET });
    out.feed.push({ p: v.p, text: '🐍 3× die 1 – ' + pick(LINES.snake), kind: 'fun' });
  }

  if (score >= 151) {
    out.overlays.push({ kicker: 'HIGH TON', title: String(score), sub: up(pick(LINES.highTon)), level: 'big', color: GOLD });
    out.sounds.push('crowd'); out.confetti = { count: 120 };
    out.feed.push({ p: v.p, text: `🔥 ${score} (${visitTxt}) – ${pick(LINES.highTon)}`, kind: 'ton' });
  } else if (score >= 100) {
    out.overlays.push({ kicker: score >= 140 ? 'TON FORTY' : 'TON', title: String(score), sub: up(pick(LINES.ton)), level: 'big', color: GOLD });
    out.sounds.push('crowd');
    out.feed.push({ p: v.p, text: `💯 ${score} (${visitTxt}) – ${pick(LINES.ton)}`, kind: 'ton' });
  } else if (score === 0) {
    if (!out.sounds.includes('crickets')) out.sounds.push('crickets');
    out.overlays.push({ kicker: 'NO SCORE', title: 'WASTED', sub: up(pick(LINES.noScore)), level: 'big', color: GRAY, style: 'wasted' });
    out.wasted = true;
    out.feed.push({ p: v.p, text: `🦗 0 (${visitTxt}) – ${pick(LINES.noScore)}`, kind: 'zero' });
  } else if (!isBnB && !isSnake && !shanghaiNum && !(sameLabel && v.darts.length === 3)) {
    out.feed.push({ p: v.p, text: `${score} (${visitTxt}) – ${pick(score >= 60 ? LINES.mid : LINES.low)}` });
  }
  // Summe der Aufnahme groß einblenden, außer eine andere Einblendung zeigt die Zahl schon (TON, 26, 3, WASTED)
  if (score > 0 && !out.overlays.some(o => o.title === String(score))) {
    const lab = d => (d.label === 'SB' ? '25' : d.label === 'DB' ? 'BULL' : d.label);
    const who = up(pl.nick.trim().split(/\s+/).pop());
    out.overlays.push({ kicker: 'AUFNAHME · ' + who, title: String(score), sub: v.darts.map(lab).join(' · ') + '  ·  REST ' + restNow, level: 'big', color: pl.color, ms: 2200 });
  }
  return out;
}
