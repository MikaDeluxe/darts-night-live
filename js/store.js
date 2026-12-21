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

const read = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } };
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); }
  catch (e) { console.warn('Speichern fehlgeschlagen', e); alert('Speicher voll – evtl. Avatarbilder verkleinern.'); }
};

// Noch keine Profile angelegt? Dann zeigt die App beim Start den Willkommens-Dialog.
export const isFirstRun = () => localStorage.getItem(K.players) === null;

export function getPlayers() {
  const saved = read(K.players, null);
  if (!saved) return DEFAULT_PLAYERS.map(p => ({ ...p }));
  // Stammspieler immer vorhanden
  for (const d of [...DEFAULT_PLAYERS].reverse()) if (!saved.find(p => p.id === d.id)) saved.unshift({ ...d });
  return saved;
}
export function savePlayers(list) {
  const old = JSON.stringify(read(K.players, []));
  write(K.players, list);
  // nur geänderte Spieler hochladen (Avatare sind groß)
  const before = Object.fromEntries(JSON.parse(old).map(p => [p.id, JSON.stringify(p)]));
  list.forEach(p => { if (before[p.id] !== JSON.stringify(p)) pushPlayer(p); });
}
// Vom Cloud-Abgleich: nur lokal schreiben, nicht wieder hochladen
export function setPlayersLocal(list) { write(K.players, list); }
export function setMatchesLocal(list) { write(K.matches, list); }

// Platz für spätere Datenkorrekturen an gespeicherten Matches
export const fixMatchColors = m => m;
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
