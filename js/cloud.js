// Optionaler Cloud-Sync über ein eigenes Firebase-Projekt.
// Ohne Einrichtung läuft alles lokal im Browser (localStorage). Mit Einrichtung: anonyme Anmeldung,
// alle Daten unter darts/<Raum>. Der Raum ist eine zufällige, lange Kennung; nur Geräte mit dem
// Verbindungscode (Firebase-Konfiguration + Raum) sehen dieselben Daten.
// localStorage bleibt der schnelle Zwischenspeicher – die App funktioniert auch offline weiter.
import { FIREBASE_CONFIG } from './firebase-config.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const K = 'dn_cloud_off', KC = 'dn_cloud_cfg';
const CODE_PREFIX = 'DNL1:';
const FIELDS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];

const newRoom = () => { const a = new Uint8Array(15); crypto.getRandomValues(a); return Array.from(a, b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); };
// Gespeicherte Verbindung: { config, room } oder null
export function cloudSetup() {
  try { const v = JSON.parse(localStorage.getItem(KC)); if (v && v.config && v.room) return v; } catch {}
  return null;
}
export const hasCloud = () => !!cloudSetup();
// Sync läuft, wenn eine Verbindung eingerichtet ist und sie nicht bewusst ausgeschaltet wurde
export const cloudEnabled = () => hasCloud() && localStorage.getItem(K) !== '1';

// Eingabe verstehen: Verbindungscode (DNL1:…), JSON oder der Code-Schnipsel aus der Firebase-Konsole
export function parseCloudInput(text) {
  const t = String(text || '').trim();
  if (t.startsWith(CODE_PREFIX)) {
    try {
      const v = JSON.parse(decodeURIComponent(escape(atob(t.slice(CODE_PREFIX.length).replace(/\s+/g, '')))));
      if (v.c && v.c.apiKey && v.c.projectId && v.r) return { config: v.c, room: v.r };
    } catch {}
    return null;
  }
  const config = {};
  for (const f of FIELDS) { const m = t.match(new RegExp('["\']?' + f + '["\']?\\s*:\\s*["\']([^"\']+)["\']')); if (m) config[f] = m[1]; }
  if (!config.apiKey || !config.projectId) return null;
  if (!config.authDomain) config.authDomain = config.projectId + '.firebaseapp.com';
  return { config, room: null };
}
// Einrichten: neue Konfiguration bekommt einen neuen Raum, ein Verbindungscode bringt seinen Raum mit
export function saveCloudSetup({ config, room }) {
  const v = { config, room: room || newRoom() };
  localStorage.setItem(KC, JSON.stringify(v));
  localStorage.removeItem(K);
  return v;
}
export function forgetCloudSetup() { disconnect(); localStorage.removeItem(KC); localStorage.removeItem(K); }
// Verbindungscode für weitere Geräte (Fernseher, Handy …)
export function connectionCode() {
  const v = cloudSetup(); if (!v) return '';
  return CODE_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify({ c: v.config, r: v.room }))));
}
// Fest eingetragene Konfiguration (firebase-config.js) als Vorschlag für den Einrichtungsdialog
export const presetConfig = () => FIREBASE_CONFIG;

let remote = null;
export const cloud = { status: 'aus', code: null };

// Spieler/Matches hochladen; Fehler nur melden, nie die App blockieren
export function pushPlayer(p) { remote && remote.setPlayer(p).catch(e => report(e)); }
export function pushMatch(m) { remote && remote.setMatch(m).catch(e => report(e)); }
export function dropMatch(id) { remote && remote.delMatch(id).catch(e => report(e)); }

let onStatus = () => {};
function report(e) {
  console.warn('Cloud', e);
  cloud.status = e && e.code === 'permission-denied' ? 'keine Berechtigung' : 'offline';
  onStatus(cloud);
}

// handlers: { onPlayers(list), onMatches(list), onStatus(cloud), localPlayers(), localMatches() }
export async function connect(handlers) {
  onStatus = handlers.onStatus || onStatus;
  const setup = cloudSetup();
  if (!setup) { cloud.status = 'aus'; onStatus(cloud); return false; }
  const code = setup.room;
  cloud.status = 'verbinde'; cloud.code = code; onStatus(cloud);
  try {
    const [A, F, AU] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-firestore.js'), import(FB + 'firebase-auth.js')]);
    const app = A.getApps().length ? A.getApp() : A.initializeApp(setup.config);
    let db; try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() }); } catch (e) { db = F.getFirestore(app); }
    await AU.signInAnonymously(AU.getAuth(app));
    const room = F.doc(db, 'darts', code);
    const pc = F.collection(room, 'players'), mc = F.collection(room, 'matches');
    const snap = await F.getDoc(room);
    if (!snap.exists()) await F.setDoc(room, { created: Date.now(), app: 'darts-night-live' });
    if (remote) remote.stop();
    // Was lokal schon da ist, kommt mit in den Raum (gleiche IDs werden zusammengeführt)
    const cleanMatch = m => JSON.parse(JSON.stringify(m));
    // Spieler: der neuere Stand gewinnt (updatedAt). Ein frisch verbundenes Gerät mit Standardprofilen
    // überschreibt so nie die Namen, die auf dem ersten Gerät schon angelegt wurden.
    let remotePs = new Map();
    try { const qs = await (F.getDocsFromServer || F.getDocs)(pc); qs.forEach(d => remotePs.set(d.id, d.data())); }
    catch (e) { remotePs = null; } // Server nicht erreichbar: nichts hochladen, was dort Neueres überschreiben könnte
    if (remotePs) for (const p of handlers.localPlayers()) {
      const r = remotePs.get(p.id);
      if (!r || (p.updatedAt || 0) > (r.updatedAt || 0)) await F.setDoc(F.doc(pc, p.id), p);
    }
    if (remotePs && remotePs.size) handlers.onPlayers([...remotePs.values()].filter(r => {
      const l = handlers.localPlayers().find(p => p.id === r.id);
      return !l || (r.updatedAt || 0) >= (l.updatedAt || 0);
    }));
    // Nur hochladen, was in der Cloud fehlt oder lokal wirklich weiter ist – nie einen neueren Cloud-Stand überschreiben
    let remoteMs = new Map();
    try { const qs = await (F.getDocsFromServer || F.getDocs)(mc); qs.forEach(d => remoteMs.set(d.id, d.data())); }
    catch (e) { remoteMs = null; } // Server nicht erreichbar: lieber nichts hochladen als Stände zu überschreiben
    const size = m => (m.events || []).length + (m.throws || []).length;
    if (remoteMs) for (const m of handlers.localMatches()) {
      const r = remoteMs.get(m.id);
      if (!r || size(m) > size(r)) await F.setDoc(F.doc(mc, m.id), cleanMatch(m));
    }
    const u1 = F.onSnapshot(pc, qs => {
      const list = []; qs.forEach(d => list.push(d.data()));
      handlers.onPlayers(list);
    }, report);
    const u2 = F.onSnapshot(mc, { includeMetadataChanges: true }, qs => {
      const list = []; qs.forEach(d => list.push(d.data()));
      handlers.onMatches(list, qs.metadata.hasPendingWrites);
      cloud.status = qs.metadata.fromCache ? 'offline' : 'live'; onStatus(cloud);
    }, report);
    remote = {
      setPlayer: p => F.setDoc(F.doc(pc, p.id), p),
      setMatch: m => F.setDoc(F.doc(mc, m.id), cleanMatch(m)),
      delMatch: id => F.deleteDoc(F.doc(mc, id)),
      stop: () => { u1(); u2(); },
    };
    localStorage.removeItem(K);
    cloud.status = 'live'; onStatus(cloud);
    return true;
  } catch (e) {
    report(e);
    return false;
  }
}

export function disconnect() {
  if (remote) remote.stop();
  remote = null;
  localStorage.setItem(K, '1');
  cloud.status = 'aus'; cloud.code = null; onStatus(cloud);
}
