// Lokale Speicherung (localStorage): Spieler, Avatare, Match-Historie, Einstellungen
import { pushPlayer, pushMatch, dropMatch } from './cloud.js';

const K = { players: 'dn_players', matches: 'dn_matches', settings: 'dn_settings' };

// Zwei Stammspieler: Spieler 1 spielt immer links (Cyan), Spieler 2 immer rechts (Pink).
// Name, Spitzname, Farbe und Foto legt man beim ersten Start fest und kann sie im Match-Setup ändern.
export const DEFAULT_PLAYERS = [
  { id: 'p1', name: 'Spieler 1', nick: 'PLAYER ONE', color: '#00F0E4', avatar: null, regular: true },
  { id: 'p2', name: 'Spieler 2', nick: 'PLAYER TWO', color: '#FF2E93', avatar: null, regular: true },
];
export const GUEST_COLORS = ['#FEE440', '#9B5DE5']; // Design-System: guest-gold, guest-violet

// Namen, Farben und Fotos landen direkt im HTML der App. Darum nur unbedenkliche Werte durchlassen,
// auch aus importierten Backups und aus dem Cloud-Sync.
const cleanText = (v, max) => String(v ?? '').replace(/[<>"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanColor = (c, fallback) => (/^#[0-9a-f]{3,8}$/i.test(String(c)) ? c : fallback);
const cleanAvatar = a => (typeof a === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(a) ? a : null);
export function cleanPlayer(p) {
  if (!p || typeof p !== 'object' || !/^[\w-]{1,40}$/.test(String(p.id))) return null;
  const d = DEFAULT_PLAYERS.find(x => x.id === p.id);
  return { ...p, name: cleanText(p.name, 24) || (d ? d.name : 'Gast'), nick: cleanText(p.nick, 22).toUpperCase() || (d ? d.nick : 'GAST'),
    color: cleanColor(p.color, d ? d.color : GUEST_COLORS[0]), avatar: cleanAvatar(p.avatar) };
}

const read = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } };
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); }
  catch (e) { console.warn('Speichern fehlgeschlagen', e); alert('Speicher voll – evtl. Avatarbilder verkleinern.'); }
};

// Noch keine Profile angelegt? Dann zeigt die App beim Start den Willkommens-Dialog.
export const isFirstRun = () => localStorage.getItem(K.players) === null;

export function getPlayers() {
  const raw = read(K.players, null);
  if (!Array.isArray(raw)) return DEFAULT_PLAYERS.map(p => ({ ...p }));
  const saved = raw.map(cleanPlayer).filter(Boolean);
  // Stammspieler immer vorhanden
  for (const d of [...DEFAULT_PLAYERS].reverse()) if (!saved.find(p => p.id === d.id)) saved.unshift({ ...d });
  return saved;
}
export function savePlayers(list) {
  // updatedAt zeigt beim Cloud-Abgleich, welcher Stand neuer ist (Standardprofile haben keinen)
  const same = p => JSON.stringify({ ...p, updatedAt: 0 });
  const before = Object.fromEntries((read(K.players, []) || []).map(p => [p.id, p]));
  const changed = [];
  list = list.map(cleanPlayer).filter(Boolean).map(p => {
    const b = before[p.id];
    if (b && same(b) === same(p)) return { ...p, updatedAt: b.updatedAt };
    const d = DEFAULT_PLAYERS.find(x => x.id === p.id);
    const isDefault = d && ['name', 'nick', 'color', 'avatar'].every(k => (p[k] ?? null) === (d[k] ?? null));
    const np = { ...p, updatedAt: isDefault ? undefined : Date.now() }; if (isDefault) delete np.updatedAt;
    changed.push(np); return np;
  });
  write(K.players, list);
  changed.forEach(pushPlayer); // nur geänderte Spieler hochladen (Avatare sind groß)
  return list;
}
// Vom Cloud-Abgleich: nur lokal schreiben, nicht wieder hochladen
export function setPlayersLocal(list) { write(K.players, list); }
export function setMatchesLocal(list) { write(K.matches, list); }

// Gespeicherte Matches bereinigen (ändert das Objekt direkt, weil der Cloud-Abgleich es mit forEach aufruft)
export const fixMatchColors = m => {
  if (!m || typeof m !== 'object') return m;
  if (typeof m.id === 'string') m.id = m.id.replace(/[^\w-]/g, '');
  if (Array.isArray(m.players)) m.players = m.players.map(p => cleanPlayer(p) || { id: 'x', name: '?', nick: '?', color: '#AEB6C7' });
  if (Array.isArray(m.feed)) m.feed.forEach(f => { if (f && typeof f.text === 'string') f.text = f.text.replace(/[<>]/g, ''); if (f && typeof f.tag === 'string') f.tag = f.tag.replace(/[<>"]/g, ''); });
  return m;
};
// Trainings liegen in derselben Sammlung wie Matches (kind: 'training'), damit der Cloud-Sync ohne Änderung mitläuft
export const readAll = () => read(K.matches, []).map(fixMatchColors);
export function getMatches() { return readAll().filter(m => m.kind !== 'training'); }
export function getTrainings() { return readAll().filter(m => m.kind === 'training'); }
export function saveMatch(m) {
  const all = readAll();
  const i = all.findIndex(x => x.id === m.id);
  if (i >= 0) all[i] = m; else all.push(m);
  write(K.matches, all);
  pushMatch(m);
}
export function deleteMatch(id) { write(K.matches, readAll().filter(m => m.id !== id)); dropMatch(id); }

export function getSettings() {
  return { sound: true, caller: true, start: 501, out: 'double', legsToWin: 3, ...read(K.settings, {}) };
}
export function saveSettings(s) { write(K.settings, s); }

// Avatar auf 256 px verkleinern, damit localStorage nicht überläuft
export function fileToAvatar(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), S = 256;
      c.width = c.height = S;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, S, S);
      resolve(c.toDataURL('image/jpeg', 0.82));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export function exportAll() {
  return JSON.stringify({ players: getPlayers(), matches: readAll(), settings: getSettings() }, null, 1);
}
export function importAll(json) {
  const d = JSON.parse(json);
  if (d.players) write(K.players, d.players);
  if (d.matches) write(K.matches, d.matches);
  if (d.settings) write(K.settings, d.settings);
}
