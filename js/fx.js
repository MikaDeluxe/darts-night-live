// Effekte: Sound (Web Audio, komplett synthetisch), Caller-Stimme, Overlays, Konfetti, Shake

export const fxSettings = { sound: true, caller: true, voice: '' };

// ---------------- Sound ----------------
// Chrome spielt Ton erst nach einer Nutzer-Aktion (Klick/Taste). Würfe vom Board zählen nicht als Aktion –
// deshalb wird das Audio beim ersten Klick/Tastendruck auf der Seite freigeschaltet.
let ctx = null, master = null;
function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = 2.2;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlockAudio() {
  const a = ac();
  const b = a.createBuffer(1, 1, a.sampleRate), src = a.createBufferSource();
  src.buffer = b; src.connect(master); src.start();
  if ('speechSynthesis' in window && !unlockAudio.spoke) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); unlockAudio.spoke = true; }
  return a.state === 'running';
}
export const audioReady = () => !!(ctx && ctx.state === 'running');
function tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, slide = 0 } = {}) {
  const a = ac(), t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, { vol = 0.25, at = 0, freq = 1200, q = 0.6, attack = 0.3 } = {}) {
  const a = ac(), t = a.currentTime + at;
  const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

export const sfx = {
  hit(mult) {
    if (!fxSettings.sound) return;
    const base = mult === 3 ? 880 : mult === 2 ? 660 : 520;
    tone(base, 0.09, { type: 'triangle', vol: 0.18 });
    tone(base * 1.5, 0.07, { type: 'sine', vol: 0.08, at: 0.03 });
  },
  bull() { if (!fxSettings.sound) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.07, at: i * 0.06 })); },
  crowd(len = 2.5, vol = 0.3) { if (!fxSettings.sound) return; noise(len, { vol, freq: 900, q: 0.4, attack: 0.25 }); noise(len, { vol: vol * 0.6, freq: 2400, q: 0.8, attack: 0.4 }); },
  fanfare() {
    if (!fxSettings.sound) return;
    const seq = [523, 659, 784, 1047, 784, 1047, 1319];
    seq.forEach((f, i) => { tone(f, 0.22, { type: 'sawtooth', vol: 0.06, at: i * 0.11 }); tone(f / 2, 0.22, { type: 'square', vol: 0.04, at: i * 0.11 }); });
    tone(1568, 0.9, { type: 'sawtooth', vol: 0.07, at: seq.length * 0.11 });
  },
  buzzer() { if (!fxSettings.sound) return; tone(196, 0.35, { type: 'sawtooth', vol: 0.15 }); tone(147, 0.5, { type: 'sawtooth', vol: 0.15, at: 0.3 }); },
  crickets() {
    if (!fxSettings.sound) return;
    for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) tone(4200, 0.035, { vol: 0.05, at: k * 0.55 + i * 0.06 });
  },
  siren() { if (!fxSettings.sound) return; for (let i = 0; i < 3; i++) { tone(600, 0.35, { type: 'square', vol: 0.06, at: i * 0.7, slide: 500 }); tone(1100, 0.35, { type: 'square', vol: 0.06, at: i * 0.7 + 0.35, slide: -500 }); } },
  ding() { if (!fxSettings.sound) return; tone(1320, 0.4, { vol: 0.12 }); tone(1760, 0.5, { vol: 0.08, at: 0.08 }); },
  whoosh() { if (!fxSettings.sound) return; noise(0.35, { vol: 0.12, freq: 3000, q: 0.5, attack: 0.1 }); },
};

// ---------------- Caller ----------------
// Jede Ansage besteht aus Teilen {k: Clip-Name, t: Text}. Liegt audio/<k>.mp3 vor, wird die Aufnahme
// abgespielt (z. B. mit ElevenLabs erzeugt), sonst spricht die beste installierte Systemstimme den Text.
// Liste aller Clip-Namen: audio/CLIPS.md
let voice = null;
export const voiceList = () => ('speechSynthesis' in window ? speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)) : []);
function voiceScore(v) {
  let s = 0;
  if (/premium/i.test(v.name)) s += 60;
  if (/enhanced|verbessert/i.test(v.name)) s += 45;
  if (/^Google UK English Male/i.test(v.name)) s += 40;
  if (/^Google UK English/i.test(v.name)) s += 30;
  if (/en-GB/i.test(v.lang)) s += 10;
  if (/Daniel|Arthur|Jamie|Oliver|Serena|Kate/i.test(v.name)) s += 5;
  if (/Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Zarvox|Trinoids|Whisper|Jester|Organ|Superstar|Ralph|Fred|Junior|Kathy|Grandpa|Grandma|Eddy|Flo|Reed|Rocko|Sandy|Shelley|Flüstern|Glocken|Orgel|Seifenblasen|Monster|Neuigkeiten/i.test(v.name)) s -= 100;
  return s;
}
function pickVoice() {
  const vs = voiceList(); if (!vs.length) return;
  const wanted = fxSettings.voice && vs.find(v => v.name === fxSettings.voice);
  voice = wanted || vs.slice().sort((a, b) => voiceScore(b) - voiceScore(a))[0];
}
export const currentVoice = () => voice?.name || '';
export function setVoice(name) { fxSettings.voice = name; pickVoice(); }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = () => { pickVoice(); document.dispatchEvent(new Event('dn-voices')); }; }

const clipCache = new Map(); // k -> AudioBuffer | null (nicht vorhanden)
async function loadClip(k) {
  if (!k) return null;
  if (clipCache.has(k)) return clipCache.get(k);
  let buf = null;
  try {
    const r = await fetch(`audio/${k}.mp3`);
    if (r.ok) buf = await ac().decodeAudioData(await r.arrayBuffer());
  } catch (e) { /* kein Clip */ }
  clipCache.set(k, buf);
  return buf;
}
export function preloadClips(keys) { keys.forEach(k => loadClip(k)); }

function playBuffer(buf, token) {
  return new Promise(res => {
    const a = ac(), src = a.createBufferSource(), g = a.createGain();
    g.gain.value = 0.55; // Master verstärkt ×2.2 – Sprache nicht übersteuern
    src.buffer = buf; src.connect(g).connect(master);
    src.onended = res; src.start();
    token.stop = () => { try { src.stop(); } catch (e) {} res(); };
  });
}
function speakText(text, opt, token) {
  return new Promise(res => {
    if (!('speechSynthesis' in window)) return res();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-GB';
    // Tonhöhe nicht verbiegen – das macht Systemstimmen erst richtig blechern
    u.rate = opt.rate ?? 1; u.pitch = 1; u.volume = 1;
    u.onend = u.onerror = res;
    speechSynthesis.speak(u);
    token.stop = () => { speechSynthesis.cancel(); res(); };
  });
}

let seq = 0, current = { stop() {} }, chain = Promise.resolve();
const norm = p => typeof p === 'string' ? { t: p } : Array.isArray(p) ? { t: p[0], ...(p[1] || {}) } : p;
// Ansage abspielen. interrupt=false hängt sie an die laufende an.
export function announce(parts, { interrupt = true } = {}) {
  if (!fxSettings.caller) return;
  const list = parts.map(norm);
  if (interrupt) { seq++; current.stop(); if ('speechSynthesis' in window) speechSynthesis.cancel(); chain = Promise.resolve(); }
  const my = seq;
  const bufs = list.map(p => loadClip(p.k)); // parallel vorladen
  chain = chain.then(async () => {
    for (let i = 0; i < list.length; i++) {
      if (my !== seq) return;
      const buf = await bufs[i];
      if (my !== seq) return;
      const token = {}; current = token;
      if (buf) await playBuffer(buf, token);
      else if (list[i].t) await speakText(list[i].t, list[i], token);
      if (list[i].pause) await new Promise(r => setTimeout(r, list[i].pause));
    }
  });
}
// Alte Schnittstellen
export function call(text, opts = {}) { announce([{ t: text, ...opts }], opts); }
export function callSeq(parts) { announce(parts); }

// Namen: Großbuchstaben würde die Stimme sonst buchstabieren ("M-A-D")
export const say = nick => nick.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
export const hype = nick => say(nick) + '!';

// ---------------- Visuelle Effekte ----------------
const layer = () => document.getElementById('fx-layer');

// Große Overlays laufen nacheinander über eine Warteschlange, kleine sofort
const queue = [];
let busy = false, gen = 0;
export function overlay(o) {
  if (o.level === 'small') { showOverlay(o); return; }
  queue.push(o);
  if (queue.length > 4) queue.splice(0, queue.length - 4); // nicht endlos nachlaufen
  if (!busy) nextOverlay();
}
function nextOverlay() {
  const o = queue.shift();
  if (!o) { busy = false; return; }
  busy = true;
  const life = showOverlay(o), g = gen;
  setTimeout(() => { if (g === gen) nextOverlay(); }, life - 250);
}
export function clearOverlays() { queue.length = 0; busy = false; gen++; layer().querySelectorAll('.fx-overlay').forEach(e => e.remove()); }

const TROPHY = `<svg class="trophy" viewBox="0 0 120 140" width="1em" height="1.17em"><defs><filter id="tg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <g fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" filter="url(#tg)">
  <path d="M30 12h60v30c0 22-13 38-30 38S30 64 30 42z"/><path d="M30 22H14c0 18 8 28 18 30M90 22h16c0 18-8 28-18 30"/>
  <path d="M60 80v18M42 98h36l4 14H38z"/><path d="M30 112h60v14H30z"/><path d="M60 28l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" stroke-width="3"/></g></svg>`;
export const trophySVG = TROPHY;

// Event-Overlay nach Design-System: Kicker (Rubik Mono One) · Titel (Zahl in Barlow Condensed, Wort in Chakra Petch) · Spruchband
function showOverlay({ title, sub = '', kicker = '', icon = '', level = 'big', color = '#FEE440', ms, style = '' }) {
  icon = icon === 'TROPHY' ? TROPHY : ''; // Emoji-Icons entfallen, nur der Pokal bleibt
  const el = document.createElement('div');
  const isNum = /^[0-9]+$/.test(title);
  el.className = 'fx-overlay fx-' + level + (title.length > 12 ? ' long' : '') + (style ? ' fx-' + style : '');
  el.style.setProperty('--fx', color);
  el.innerHTML = (icon ? `<div class="fx-icon">${icon}</div>` : '') + (kicker ? `<div class="fx-kicker">${kicker}</div>` : '')
    + `<div class="fx-title ${isNum ? 'num' : 'word'}">${title}</div>` + (sub ? `<div class="fx-sub">${sub}</div>` : '');
  layer().appendChild(el);
  const life = ms || (level === 'mega' ? 4200 : level === 'big' ? 2800 : 1700);
  setTimeout(() => el.classList.add('out'), life - 400);
  setTimeout(() => el.remove(), life);
  return life;
}

// GTA-Momente: Bildschirm wird grau (Wasted) oder Polizeilicht blinkt (Busted)
export function wasted(ms = 2600) {
  const app = document.getElementById('app');
  app.classList.add('wasted');
  setTimeout(() => app.classList.remove('wasted'), ms);
}
export function police(ms = 2400) {
  const el = document.createElement('div');
  el.className = 'fx-police';
  layer().appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export function flash(color = '#EF4444') {
  const el = document.createElement('div');
  el.className = 'fx-flash';
  el.style.background = color;
  layer().appendChild(el);
  setTimeout(() => el.remove(), 700);
}

export function shake(strength = 1) {
  const app = document.getElementById('app');
  app.style.setProperty('--shake', strength);
  app.classList.remove('shake'); void app.offsetWidth; app.classList.add('shake');
  setTimeout(() => app.classList.remove('shake'), 700);
}

// Konfetti auf Canvas
let confettiParts = [], confettiRunning = false;
export function confetti({ count = 220, colors = ['#22E5FF', '#FF2BD6', '#8B5CF6', '#F8FAFC', '#FFC83D'], spread = 1 } = {}) {
  const c = document.getElementById('confetti');
  const w = c.width = innerWidth, h = c.height = innerHeight;
  for (let i = 0; i < count; i++) {
    confettiParts.push({
      x: w / 2 + (Math.random() - 0.5) * w * 0.6 * spread, y: h * 0.35 + (Math.random() - 0.5) * 80,
      vx: (Math.random() - 0.5) * 18 * spread, vy: -Math.random() * 20 - 6,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
      s: 6 + Math.random() * 8, c: colors[i % colors.length], life: 0,
    });
  }
  if (!confettiRunning) { confettiRunning = true; requestAnimationFrame(step); }
  function step() {
    const g = c.getContext('2d');
    g.clearRect(0, 0, w, h);
    confettiParts = confettiParts.filter(p => p.y < h + 40 && p.life < 400);
    for (const p of confettiParts) {
      p.vy += 0.45; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life++;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r);
      g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      g.restore();
    }
    if (confettiParts.length) requestAnimationFrame(step); else { confettiRunning = false; g.clearRect(0, 0, w, h); }
  }
}

// Feuerwerk (für Shanghai & Match-Gewinn)
export function fireworks(colors) {
  for (let k = 0; k < 5; k++) setTimeout(() => {
    const c = document.getElementById('confetti');
    const cx = innerWidth * (0.2 + Math.random() * 0.6), cy = innerHeight * (0.2 + Math.random() * 0.3);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, sp = 6 + Math.random() * 5;
      confettiParts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3, r: 0, vr: 0.2, s: 5, c: colors[(i + k) % colors.length], life: 0 });
    }
    if (!confettiRunning) confetti({ count: 0 });
    c.width = innerWidth; c.height = innerHeight;
    sfx.whoosh();
  }, k * 380);
}

// Zahl animiert herunterzählen (tabular-nums verhindert Springen)
export function countTo(el, to, ms = 600) {
  const from = +el.dataset.val || +el.textContent || 0;
  el.dataset.val = to;
  if (from === to) { el.textContent = to; return; }
  const t0 = performance.now();
  const tick = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------------- Nachfrage im App-Design (statt der System-Box von confirm) ----------------
// ask({ kicker, title, text, ok, cancel, danger }) → Promise<boolean>. Esc = Abbrechen, Enter = gewählter Knopf
export function ask({ kicker = 'BITTE BESTÄTIGEN', title, text = '', ok = 'JA', cancel = 'ZURÜCK', danger = false } = {}) {
  return new Promise(resolve => {
    document.querySelectorAll('.modal.ask').forEach(x => x.remove());
    const el = document.createElement('div');
    el.className = 'modal ask';
    el.innerHTML = `<div class="modal-box winner-box ask-box ${danger ? 'danger' : ''}" role="alertdialog" aria-modal="true">
      <div class="ask-kicker">${kicker}</div><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}
      <div class="btns"><button class="btn" data-r="0">${cancel}</button><button class="btn primary" data-r="1">${ok}</button></div></div>`;
    const done = r => { document.removeEventListener('keydown', keys, true); el.classList.add('out'); setTimeout(() => el.remove(), 180); resolve(r); };
    // Tastatur abfangen, damit Leertaste/Backspace/Esc nicht nebenbei das Spiel steuern
    const keys = e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done((document.activeElement?.dataset?.r ?? '0') === '1'); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Tab') { e.preventDefault(); const b = el.querySelectorAll('button'); (document.activeElement === b[0] ? b[1] : b[0]).focus(); }
      else e.preventDefault();
    };
    el.onclick = e => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); else if (e.target === el) done(false); };
    document.addEventListener('keydown', keys, true);
    document.body.appendChild(el);
    el.querySelector(danger ? '[data-r="0"]' : '[data-r="1"]').focus(); // bei riskanten Aktionen steht der Fokus auf „Zurück“
  });
}
