// Live-Kommentar: Ein Moderator schreibt zu jeder Aufnahme einen Satz (oder zwei) – mit Kontext und Humor.
// Platzhalter: {n} Spieler, {s} Punkte, {r} Rest danach, {rb} Rest davor, {o} Gegner, {or} Rest Gegner,
//              {route} Checkout-Weg, {avg} 3-Dart-Average, {d} geworfene Pfeile, {co} Checkout, {leg} Leg-Nr.
import { visitComplete } from './game.js';
import { checkoutRoutes } from './checkout.js';
import { playerStats, avg } from './stats.js';

const T = {
  matchStart: [
    'Guten Abend und herzlich willkommen zur Darts Night! Heute: {players}. Die Getränke sind kalt, die Pfeile spitz – {n} hat den Anwurf.',
    'Meine Damen und Herren, die Bühne ist bereit! {players} – und {n} eröffnet. Ich hab Popcorn.',
    'Willkommen live aus dem Wohnzimmer! {players}. Es geht um alles. Also um Ehre. Und den Abwasch. {n} beginnt.',
    'Hallo und guten Abend! Live aus der Darts-Arena im Wohnzimmer: {players}. {n} darf zuerst ran.',
    'Die Lichter sind gedimmt, die Scheibe leuchtet. {players} – heute wird abgerechnet. {n} beginnt.',
    'Ein herzliches Willkommen an alle Zuschauer auf dem Sofa! {players}. {n} hat den Anwurf.',
    'Showtime! {players} betreten die Bühne. Die Wetten sind offen, {n} legt los.',
    'Es ist angerichtet: {players}. Für den Sieger gibt\'s Ruhm, für den Verlierer den Spüldienst. {n} beginnt.',
    'Zwei Legenden, eine Scheibe: {players}. {n} eröffnet.',
    'Achtung, es geht los! {players}. Ich hab extra meinen besten Kommentatoren-Pulli an. {n} wirft an.',
  ],
  legStart: [
    'Leg {leg}. Stand {score}. {n} hat den Anwurf – alles auf null, alles möglich.',
    'Auf geht\'s in Leg {leg}! {score} steht es, {n} beginnt.',
    'Leg {leg}, neue Chance. {n} wirft an, Stand {score}.',
    'Neues Leg, neues Glück. Leg {leg}, Stand {score} – {n} wirft an.',
    'Leg {leg} läuft! {n} beginnt, es steht {score}.',
    'Durchatmen, Pfeile sortieren: Leg {leg}. {score}. {n} am Oche.',
    'Weiter geht\'s mit Leg {leg}. Beim Stand von {score} hat {n} den Anwurf.',
    '{n} beginnt Leg {leg}. Stand {score}. Jetzt zählt\'s.',
    'Und wir sind zurück: Leg {leg}, {score}. {n} hat das Wort – beziehungsweise den Pfeil.',
    'Leg {leg}! {n} fängt an, es steht {score}. Wer jetzt patzt, läuft hinterher.',
  ],
  firstVisit: [
    '{n} steigt mit {s} ins Match ein. ',
    'Erste Aufnahme von {n}: {s}. ',
    '{n} wärmt sich auf – {s} zum Start. ',
    'Der erste Pfeilhagel von {n}: {s}. ',
    '{n} eröffnet das Konto mit {s}. ',
    'Startschuss für {n}: {s} Punkte. ',
    '{s} zum Auftakt für {n}. ',
    '{n} legt mit {s} vor. ',
  ],
  max: [
    'ONE HUNDRED AND EIGHTY! {n} lässt alle drei Pfeile im Triple 20 verschwinden. Ich muss mich kurz setzen.',
    'Maximum! {n} mit der 180! Die Nachbarn klopfen – vermutlich aus Respekt.',
    '180!!! {n} macht das, als wäre es das Einfachste der Welt. Ist es nicht. Fragt mich.',
    'Drei Pfeile, ein Loch. 180 für {n}. Das gibt\'s auch nicht in jeder Kneipe.',
    '180! Die Triple 20 ist jetzt offiziell überfüllt. Glückwunsch, {n}!',
    'MAXIMUM für {n}! Das gibt\'s nicht im Angebot, das muss man sich erarbeiten.',
    'Ich hab\'s gesehen, ihr habt\'s gesehen: 180 für {n}!',
    'Hundertachtzig! {n} schickt alle drei Pfeile ins selbe Hotelzimmer.',
    'Was für eine Aufnahme! {n} mit dem Maximum – Applaus vom Sofa!',
    '180, und {n} schaut, als wär nichts gewesen. Pokerface deluxe.',
  ],
  highTon: [
    '{s}! {n} lässt es krachen. Das war Weltklasse-Scoring.',
    'Bäm – {s} Punkte. {n} ist heute auf Betriebstemperatur.',
    '{s}! Da wackelt die Scheibe. {n} meint es ernst.',
    '{s} Punkte! {n} spielt gerade in einer anderen Liga.',
    'Fast das Maximum: {s} für {n}. Fast!',
    '{s}! {n} lässt den Taschenrechner glühen.',
    'Knapp an der 180 vorbei – {s} für {n}.',
    '{n} mit {s}. Das tut dem Gegner weh.',
    'Wow, {s}! {n} hat die Triple 20 heute im Abo.',
  ],
  ton40: [
    '{s} für {n}. Die Triple 20 hat heute Besuch bekommen.',
    'Ton-Forty! {n} mit {s}. So sieht Scoring aus.',
    '{s}! {n} drückt aufs Gas.',
    '{s} Punkte für {n}. Das ist Fernsehniveau.',
    'Starke {s} von {n}. Da schaut sogar die Scheibe beeindruckt.',
    '{n} legt {s} nach. Ordentlich Zug drauf.',
    'Ein dicker Brocken: {s} für {n}.',
    '{s}! {n} lässt den Rest schmelzen.',
  ],
  ton: [
    'Dreistellig! {s} für {n}. Respekt.',
    '{n} mit {s}. Das Ton-Konto ist eröffnet.',
    'Low Ton für {n}: {s}. Kann man mitnehmen.',
    '{s} – {n} rechnet jetzt in Hundertern.',
    'Ton! {s} für {n}. Das gibt Selbstvertrauen.',
    '{n} knackt die Hundert: {s}.',
    '{s} Punkte – {n} meldet sich mit Nachdruck.',
    'Hundert und ein bisschen: {s} für {n}.',
    'Da ist die nächste Ton: {s} von {n}.',
    '{n} mit {s}. So kann es weitergehen.',
  ],
  good: [
    '{s} für {n}. Grundsolide Arbeit.',
    '{n} mit {s}. Nicht spektakulär, aber das bringt einen nach Hause.',
    'Ordentliche {s} von {n}.',
    '{s}. {n} bleibt dran – Rest {r}.',
    '{s} für {n}. Solide wie ein Eichentisch.',
    '{n} wirft {s}. Kein Feuerwerk, aber gute Arbeit.',
    '{s} Punkte. {n} hält den Motor am Laufen.',
    '{n} mit {s} – Rest jetzt {r}.',
    'Gute {s} für {n}. Das bringt Rhythmus.',
    '{s} für {n}. Damit kann man leben.',
    '{n} sammelt {s} Punkte ein. Schritt für Schritt.',
    'Brauchbare {s} von {n}. Die Richtung stimmt.',
  ],
  meh: [
    '{s} für {n}. Da ist noch Luft nach oben. Viel Luft.',
    '{n} mit {s}. Ausbaufähig, würde der Trainer sagen.',
    'Nur {s} für {n}. Vielleicht war der Pfeil noch kalt.',
    '{s}. {n} wirft gerade eher Hausmannskost.',
    '{s} für {n}. Hat schon mal besser ausgesehen.',
    '{n} mit {s}. Die Pfeile wollen heute nicht ganz so wie {n}.',
    '{s} Punkte. Der Trainer würde jetzt die Stirn runzeln.',
    '{n} wirft {s}. Okay – aber nicht okay okay.',
    'Mittelmaß: {s} für {n}.',
    '{s} für {n}. Irgendwo zwischen „geht so“ und „naja“.',
    '{n} mit {s}. Da wäre mehr drin gewesen.',
    '{s}. {n} bleibt hinter den eigenen Möglichkeiten.',
  ],
  low: [
    'Gerade mal {s} Punkte. Kleinvieh macht auch Mist, {n}.',
    'Autsch. {s} für {n}. Die 20 war wohl im Urlaub.',
    '{n} mit {s}. Wir sprechen nicht drüber.',
    'Mickrige {s} Punkte. {n} testet offenbar, wie weit die Scheibe außen geht.',
    '{s} Punkte. {n} hat heute wohl die Brille vergessen.',
    'Nur {s}. Bei {n} klemmt gerade die Zielvorrichtung.',
    '{n} mit {s}. Wir tun einfach so, als wäre das Absicht gewesen.',
    '{s} für {n}. Das war eher eine Aufwärmübung.',
    'Oha, {s}. {n} sucht noch das richtige Feld.',
    '{n} wirft {s}. Kategorie: vergessen und weiter.',
    '{s} Punkte. {n} verteilt die Pfeile gerade sehr großzügig übers Board.',
    'Bescheidene {s} für {n}. Die nächste Aufnahme kann nur besser werden.',
  ],
  zero: [
    'No score! {n} trifft genau nichts. Die Scheibe hat nichts gemerkt.',
    'Null. Nada. Niente. {n} lässt die Aufnahme komplett verpuffen.',
    'Kein einziger Punkt für {n}. Statistisch wertvoll – für den Gegner.',
    '{n} mit null Punkten. Die Pfeile haben sich verlaufen.',
    'Keine Punkte für {n}. Die Scheibe zeigt sich unbeeindruckt.',
    'Zero! {n} hat der Wand eine neue Frisur verpasst.',
    'Null Punkte. Ein Fall für die Kuriositäten-Statistik, {n}.',
    '{n} geht leer aus. Passiert den Besten. Und {n}.',
  ],
  bust: [
    'BUST! {n} braucht {rb} und wirft {raw}. Mathe war wohl Kreide holen.',
    'Überworfen! Bei {rb} Rest zu gierig – {n} bleibt auf {rb} sitzen.',
    'Bust bei {n}. Die {rb} lacht hämisch. Zurück auf Los.',
    'Das war zu viel des Guten: Bust! {n} steht weiter auf {rb}.',
    'Bust! {n} wirft {raw} und hat sich verrechnet. {rb} bleiben stehen.',
    'Zu viel! {n} überwirft die {rb}. Nächster Versuch.',
    'Bust für {n}. Die {rb} bleibt hartnäckig.',
    'Oh nein, Bust! {n} hatte {rb} Rest und war zu ehrgeizig.',
    'Bust! Die {rb} wird erfolgreich verteidigt – gegen {n}.',
    'Kopfrechnen ist nicht jedermanns Sache: Bust bei {n}, es bleibt bei {rb}.',
  ],
  bnb: [
    'Bed & Breakfast! 20, 5, 1 – {n} bucht das Frühstückszimmer. 26 Punkte, Kaffee inklusive.',
    'Der Klassiker: 26! {n} serviert Bed & Breakfast.',
  ],
  snake: [
    'Snake Eyes! Dreimal die 1. {n} ist präzise – nur leider im falschen Feld.',
    'Dreimal die Eins. {n} ist wenigstens konsequent.',
  ],
  shanghai: [
    'SHANGHAI! Single, Double, Triple {num} – {n} spielt die ganze Speisekarte.',
    'Shanghai auf der {num}! {n} sammelt alle drei Ringe.',
  ],
  bed: [
    'Three in a Bed! Dreimal {lbl} – {n} kuschelt die Pfeile ins selbe Feld.',
    'Drei Pfeile, gleiches Feld: {lbl}. {n} mag es ordentlich.',
  ],
  checkout: [
    'GAME SHOT! {n} checkt {co} über {last} aus. Eiskalt.',
    'Und da ist das Doppel! {co} Checkout für {n}. Kein Zittern.',
    '{n} macht den Deckel drauf: {co} aus, {last} getroffen. Leg!',
    'Game shot! {n} checkt {co} aus – {last} sitzt.',
    'Leg für {n}! {co} Rest, {last} getroffen, Feierabend.',
    'Das Doppel sitzt: {n} holt sich das Leg mit {co}.',
    '{last}! {n} macht die {co} zu. Sauber.',
    'Ausgecheckt! {n} mit {co} über {last}.',
    'Zack, {last}! {n} holt das Leg mit {co} Rest.',
  ],
  highCheckout: [
    'HIGH FINISH! {co} ausgecheckt! {n} mit {raw} – das wird Wiederholungen im Fernsehen geben.',
    '{co}!!! {n} räumt das komplett ab. Ich habe Gänsehaut.',
    'Was für ein Finish! {co} für {n} mit {raw}.',
    '{co} ausgecheckt! {n} zeigt, wie man ein Leg beendet.',
    'Dreistelliges Finish! {n} räumt {co} ab. Standing Ovations!',
    'High Finish für {n}: {co}! Das kommt in die Highlight-Rolle.',
  ],
  bigFish: ['THE BIG FISH! 170! T20, T20, Bull – {n} holt den dicksten Fisch aus dem Teich!', '170 ausgecheckt! Der Big Fish für {n} – mehr geht nicht!'],
  bullFinish: ['Bullseye-Finish! {n} checkt {co} über das Bull. Show-Darts vom Feinsten.', 'Mitten ins Schwarze: {n} beendet {co} mit dem Bull!', 'Bull zum Leg! {n} checkt {co} mit Stil.'],
  madhouseFinish: [
    'Raus aus dem Mad House! {n} trifft die Double 1. Wer hätte das gedacht.',
    'Double 1 – Mad House verlassen! {n} atmet auf.',
    'D1 zum Leg – {n} hat sich aus dem Mad House befreit!',
  ],
  nine: ['NINE DARTER!!! Neun Pfeile, ein Leg. {n} schreibt Geschichte. Ich zittere.', 'Neun Darts. Ein Leg. {n} – das ist perfektes Darts!'],
  matchWin: [
    'Das ist das Match! {n} gewinnt {score}. Pokal, Ruhm und das Recht, die Fernbedienung zu halten.',
    'GAME SHOT AND THE MATCH! {n} siegt {score}. {o}, Kopf hoch – Revanche ist nur einen Klick entfernt.',
    'Aus, aus, das Match ist aus! {n} gewinnt {score}!',
    'Das Match ist entschieden: {n} gewinnt {score}! Großer Applaus!',
    'Sieg für {n} mit {score}! Das lässt {o} bestimmt nicht auf sich sitzen.',
    'Und der Sieger heißt {n}! {score} – was für ein Abend.',
    '{n} holt sich das Match {score}. Die Krone bleibt bis zur Revanche.',
  ],
  // Zusätze (zweiter Satz)
  inRange: [
    ' Jetzt {r} Rest – {route} wäre der Weg.',
    ' {r} bleiben. Das ist ein Finish: {route}.',
    ' Rest {r}. Da riecht es nach Checkout.',
    ' {r} Rest – mit {route} wär\'s vorbei.',
    ' Jetzt auf {r}. Der Weg: {route}.',
    ' {r} übrig. {route} – dann ist Schluss.',
    ' Rest {r}, Finish-Bereich erreicht: {route}.',
    ' {r} stehen noch. Der Plan: {route}.',
  ],
  oppPressure: [
    ' Und {o} steht schon auf {or} …',
    ' Aber Vorsicht, {o} lauert auf {or}.',
    ' {o} steht schon auf {or} – die Zeit wird knapp.',
    ' Achtung: {o} wartet mit {or} Rest.',
    ' {o} hat {or} übrig und schaut schon auf die Doppel.',
    ' Der Druck steigt: {o} auf {or}.',
  ],
  tonStreak: [' Dritte Ton-Aufnahme in Folge – {n} ist im Tunnel!', ' Schon wieder dreistellig. Läuft bei {n}!', ' Drei Tons in Folge – {n} ist heiß gelaufen!', ' Die Hunderter kommen bei {n} gerade am Fließband.', ' {n} sammelt Tons wie andere Leute Kronkorken.'],
  lowStreak: [' Drei schwache Aufnahmen am Stück. Jemand sollte Getränke nachschenken.', ' Das ist gerade keine Phase für Lobeshymnen.', ' Drei schwache Aufnahmen hintereinander – {n} braucht kurz eine Pause.', ' Bei {n} ist gerade der Wurm drin.', ' Kopf hoch, {n}. Die Triple 20 ist noch da, versprochen.', ' Die Formkurve von {n} zeigt gerade nach Süden.'],
  misses: [' {m}× daneben – die Wand hat jetzt Löcher.', ' Dazu {mtxt} ins Nirwana.', ' Dazu {m}× Miss.', ' Und {m}× ging\'s am Board vorbei.', ' Inklusive {m}× Fehlwurf.', ' Die Wand hat {m}× Besuch bekommen.'],
  avgNote: [' Match-Average jetzt {avg}.', ' Der Schnitt von {n} liegt bei {avg}.', ' {n} hält einen Average von {avg}.', ' Average-Check: {avg}.'],
  madhouseWarn: [' Rest 2 – willkommen im Mad House, Double 1!'],
};

const recent = [];
function pick(list) {
  const fresh = list.filter(t => !recent.includes(t));
  const t = (fresh.length ? fresh : list)[Math.floor(Math.random() * (fresh.length || list.length))];
  recent.push(t); if (recent.length > 80) recent.shift();
  return t;
}
const fill = (tpl, ctx) => tpl.replace(/\{(\w+)\}/g, (_, k) => (ctx[k] ?? ''));
const title = t => t.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
// "THE FLYING DUTCHMAN" -> "Dutchman", "GAST 2" -> "Gast 2"
const short = p => { const w = p.nick.trim().split(/\s+/); return title(/^\d+$/.test(w[w.length - 1]) ? p.nick : w[w.length - 1]); };

export function commentMatchStart(match) {
  const names = match.players.map(short);
  const players = names.length === 2 ? `${names[0]} gegen ${names[1]}` : names.join(', ');
  return { p: match.starter, kind: 'mod', tag: 'GAME ON', text: fill(pick(T.matchStart), { players, n: names[match.starter % names.length] }) };
}

export function commentLegStart(st, match) {
  return { p: st.cur, kind: 'mod', tag: 'LEG ' + st.legs.length, text: fill(pick(T.legStart), { leg: st.legs.length, score: st.legsWon.join(':'), n: short(match.players[st.cur]) }) };
}

// Kommentar zur gerade abgeschlossenen Aufnahme (oder null)
export function commentVisit(next, match) {
  const leg = next.legs[next.legs.length - 1];
  const v = leg.visits[leg.visits.length - 1];
  if (!v || !visitComplete(v)) return null;
  const pl = match.players[v.p], n = short(pl);
  const oi = match.players.length === 2 ? 1 - v.p : null;
  const labels = v.darts.map(d => d.label), raw = labels.join(' · ');
  const s = playerStats(next, v.p);
  const ctx = {
    n, s: v.score, r: v.restAfter, rb: v.restBefore, raw, d: v.darts.length, co: v.restBefore,
    last: labels[labels.length - 1], leg: next.legs.length, score: next.legsWon.join(':'), avg: avg(s).toFixed(1),
    o: oi !== null ? short(match.players[oi]) : '', or: oi !== null ? next.rests[oi] : '',
  };
  const out = { p: v.p, text: '', tag: v.bust ? 'BUST' : '', kind: '', darts: labels, score: v.bust ? 'BUST' : v.score };

  if (v.bust) { out.kind = 'bust'; out.text = fill(pick(T.bust), ctx); return out; }

  if (v.checkout) {
    const legDarts = leg.visits.filter(x => x.p === v.p).reduce((a, x) => a + x.darts.length, 0);
    let list = T.checkout;
    if (ctx.co === 170) list = T.bigFish;
    else if (ctx.co >= 100) list = T.highCheckout;
    else if (ctx.last === 'DB') list = T.bullFinish;
    else if (ctx.last === 'D1') list = T.madhouseFinish;
    if (legDarts === 9 && match.mode.start === 501) list = T.nine;
    out.kind = 'checkout'; out.tag = 'CHECKOUT';
    out.text = fill(pick(list), ctx) + (next.finished ? ' ' + fill(pick(T.matchWin), ctx) : ` ${legDarts} Darts für das Leg. Stand ${ctx.score}.`);
    if (next.finished) { out.kind = 'win'; out.tag = 'GAME SHOT'; }
    return out;
  }

  // Muster
  const nums = v.darts.map(d => d.num);
  const same = labels.length === 3 && labels.every(l => l === labels[0]) && labels[0] !== 'MISS';
  const bnb = [...labels].sort().join() === ['S1', 'S20', 'S5'].sort().join();
  const snake = labels.length === 3 && labels.every(l => l === 'S1');
  const shanghai = [...new Set(nums)].find(x => x > 0 && x <= 20 && ['S', 'D', 'T'].every(k => labels.includes(k + x)));
  const misses = labels.filter(l => l === 'MISS').length;
  const myVisits = leg.visits.filter(x => x.p === v.p);
  const first = next.legs.length === 1 && myVisits.length === 1;

  let text;
  if (v.score === 180) { text = pick(T.max); out.kind = 'max'; out.tag = 'MAXIMUM'; }
  else if (shanghai) { text = pick(T.shanghai); ctx.num = shanghai; out.kind = 'special'; out.tag = 'SHANGHAI'; }
  else if (bnb) { text = pick(T.bnb); out.kind = 'fun'; out.tag = 'BED & BREAKFAST'; }
  else if (snake) { text = pick(T.snake); out.kind = 'fun'; out.tag = 'SNAKE EYES'; }
  else if (same) { text = pick(T.bed); ctx.lbl = labels[0]; out.kind = 'special'; out.tag = 'THREE IN A BED'; }
  else if (v.score === 0) { text = pick(T.zero); out.kind = 'zero'; out.tag = 'NO SCORE'; }
  else if (v.score >= 151) { text = pick(T.highTon); out.kind = 'ton'; out.tag = 'HIGH TON'; }
  else if (v.score >= 140) { text = pick(T.ton40); out.kind = 'ton'; out.tag = 'TON 40'; }
  else if (v.score >= 100) { text = pick(T.ton); out.kind = 'ton'; out.tag = 'TON'; }
  else if (first) text = pick(T.firstVisit) + (v.score >= 60 ? 'Guter Start.' : 'Da geht noch was.');
  else if (v.score >= 60) text = pick(T.good);
  else if (v.score >= 30) text = pick(T.meh);
  else text = pick(T.low);

  // Zweiter Satz: der interessanteste Kontext
  const last3 = s.scores.slice(-3);
  let extra = '';
  if (v.restAfter === 2 && match.mode.out !== 'single') extra = pick(T.madhouseWarn);
  else if (last3.length === 3 && last3.every(x => x >= 100)) extra = pick(T.tonStreak);
  else if (last3.length === 3 && last3.every(x => x < 40)) extra = pick(T.lowStreak);
  else if (v.restAfter <= 170) {
    const r = checkoutRoutes(v.restAfter, 3, match.mode.out, 1)[0];
    if (r) { ctx.route = r.join(' › '); extra = pick(T.inRange); }
  }
  if (!extra && oi !== null && next.rests[oi] <= 100 && v.restAfter > next.rests[oi]) extra = pick(T.oppPressure);
  if (!extra && misses && v.score > 0) { ctx.m = misses; ctx.mtxt = misses === 1 ? 'ein Pfeil' : misses + ' Pfeile'; extra = pick(T.misses); }
  if (!extra && s.visits >= 4 && Math.random() < 0.35) extra = pick(T.avgNote);

  out.text = fill(text, ctx) + fill(extra, ctx);
  return out;
}
