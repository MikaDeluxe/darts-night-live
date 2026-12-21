// Karella CB-Smart (SDB-BT) – Bluetooth-Anbindung
// Characteristic 0xFFF1 sendet pro Ereignis 10 Bytes:
//   [0..3] Zähler (uint32 LE)   [4] 0x05   [5] 0x00
//   [6] Ring:  0x0A Single innen, 0x0B Triple, 0x0C Single außen, 0x0D Double
//   [7] Einerstelle   [8] Zehnerstelle   (Bull: [8]=0x0E Single Bull, 0x0F Bullseye)
//   [9] Prüfsumme = ([6]+[7]+[8]) & 0xFF
//   Change-Taste: [6..9] = 00 00 FF FF
//   Fehlwurf (Scheibe erkennt Miss, auch neben dem Board): [6..9] = 00 00 EE EE -> zählt als Pfeil MISS
//   Achtung: Nach manchen Treffern schickt die Scheibe ~0,3 s später zusätzlich ein Miss-Signal
//   (Erschütterung beim Einschlag). Ein Miss so kurz nach einem Treffer wird deshalb verworfen.

export const CHAR_UUID = '0000fff1-0000-1000-8000-00805f9b34fb';
const RING = { 0x0A: 'S', 0x0B: 'T', 0x0C: 'S', 0x0D: 'D' };
// Gemessen: Phantom-Miss 315–359 ms nach dem Treffer, echte Würfe nie schneller als ~1,9 s hintereinander
export const GHOST_MISS_MS = 1000;

export function makeDart(label, inner = false) {
  if (label === 'MISS') return { label: 'MISS', num: 0, mult: 0, pts: 0 };
  if (label === 'SB') return { label: 'SB', num: 25, mult: 1, pts: 25 };
  if (label === 'DB') return { label: 'DB', num: 25, mult: 2, pts: 50 };
  const kind = label[0], num = +label.slice(1);
  const mult = kind === 'T' ? 3 : kind === 'D' ? 2 : 1;
  const d = { label, num, mult, pts: num * mult };
  if (kind === 'S') d.inner = !!inner;
  return d;
}

export function decode(bytes) {
  if (bytes.length < 10) return { type: 'unknown' };
  const ring = bytes[6], lo = bytes[7], hi = bytes[8], sum = bytes[9];
  if (ring === 0 && lo === 0 && hi === 0xFF && sum === 0xFF) return { type: 'change' };
  if (ring === 0 && lo === 0 && hi === 0xEE && sum === 0xEE) return { type: 'dart', dart: makeDart('MISS') };
  if (((ring + lo + hi) & 0xFF) !== sum) return { type: 'unknown' };
  if (hi === 0x0E) return { type: 'dart', dart: makeDart('SB') };
  if (hi === 0x0F) return { type: 'dart', dart: makeDart('DB') };
  const num = hi * 10 + lo, kind = RING[ring];
  if (!kind || num < 1 || num > 20) return { type: 'unknown' };
  return { type: 'dart', dart: makeDart(kind + num, ring === 0x0A) };
}

const SERVICES = [];
for (let n = 0xfe00; n <= 0xffff; n++) SERVICES.push('0000' + n.toString(16) + '-0000-1000-8000-00805f9b34fb');

// onEvent({type:'dart'|'change'|'unknown', dart?, raw}) ; onStatus(text, state)
export function createBoard({ onEvent, onStatus }) {
  let device = null, lastKey = '', lastTime = 0, lastHit = -1e9;

  function handle(bytes) {
    const ev = decode(bytes);
    ev.raw = [...bytes].map(b => b.toString(16).padStart(2, '0')).join(' ');
    // Prellschutz: Die Scheibe meldet zitternde Pfeile manchmal doppelt (~25 ms Abstand)
    const key = ev.type === 'dart' ? ev.dart.label : ev.type;
    const now = performance.now();
    if (ev.type === 'dart') {
      if (ev.dart.label === 'MISS' && now - lastHit < GHOST_MISS_MS) {
        console.log('Phantom-Miss verworfen', ev.raw, Math.round(now - lastHit) + ' ms nach Treffer');
        return;
      }
      if (ev.dart.label !== 'MISS') lastHit = now;
    }
    if (key === lastKey && now - lastTime < 250) return;
    lastKey = key; lastTime = now;
    onEvent(ev);
  }

  async function connect() {
    if (!navigator.bluetooth) { onStatus('Web Bluetooth nicht verfügbar – bitte Chrome nutzen', 'error'); return; }
    try {
      onStatus('Board auswählen …', 'pending');
      device = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'SDB' }], optionalServices: SERVICES });
      device.addEventListener('gattserverdisconnected', () => { onStatus('Board getrennt', 'error'); retry(); });
      await attach();
    } catch (e) { onStatus(e.name === 'NotFoundError' ? 'Kein Board gewählt' : e.name === 'SecurityError' ? 'Board verbinden' : 'Board-Fehler', 'error'); console.warn('Bluetooth', e); }
  }

  async function attach() {
    onStatus('Verbinde …', 'pending');
    const server = await device.gatt.connect();
    let chr = null;
    for (const s of await server.getPrimaryServices()) {
      try { chr = await s.getCharacteristic(CHAR_UUID); break; } catch (e) { /* nächster Service */ }
    }
    if (!chr) throw new Error('Characteristic FFF1 nicht gefunden');
    chr.addEventListener('characteristicvaluechanged', e => {
      const dv = e.target.value;
      handle(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
    });
    await chr.startNotifications();
    onStatus('Karella CB-Smart verbunden', 'ok');
  }

  // Beim Start: Board, das Chrome schon einmal erlaubt wurde, automatisch verbinden (ohne Auswahlfenster)
  async function autoConnect() {
    if (!navigator.bluetooth || !navigator.bluetooth.getDevices) return false;
    try {
      const list = await navigator.bluetooth.getDevices();
      const d = list.find(x => (x.name || '').startsWith('SDB'));
      if (!d) return false;
      device = d;
      if (!device._dnListen) { device.addEventListener('gattserverdisconnected', () => { onStatus('Board getrennt', 'error'); retry(); }); device._dnListen = true; }
      onStatus('Suche Board …', 'pending');
      try { await attach(); return true; } catch (e) { /* noch nicht in Reichweite */ }
      if (device.watchAdvertisements) {
        const ac = new AbortController();
        device.addEventListener('advertisementreceived', async () => {
          ac.abort();
          try { await attach(); } catch (e) { onStatus('Board verbinden', 'error'); }
        }, { once: true });
        await device.watchAdvertisements({ signal: ac.signal });
        onStatus('Warte auf Board – einschalten!', 'pending');
      } else onStatus('Board verbinden', 'error');
    } catch (e) { onStatus('Board verbinden', 'error'); }
    return false;
  }

  let retrying = false;
  async function retry() {
    if (retrying || !device) return;
    retrying = true;
    for (let i = 0; i < 5; i++) {
      await new Promise(r => setTimeout(r, 1500));
      try { await attach(); retrying = false; return; } catch (e) { onStatus('Reconnect … (' + (i + 1) + '/5)', 'pending'); }
    }
    retrying = false;
    onStatus('Board getrennt – neu verbinden', 'error');
  }

  return { connect, autoConnect, handle, get connected() { return !!(device && device.gatt.connected); } };
}
