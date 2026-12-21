// Dialoge mit Eingabefeldern: Willkommen (Profile anlegen), Profil bearbeiten, Cloud-Sync einrichten
import { S, updatePlayers, toast } from './app.js';
import { cloud, cloudSetup, hasCloud, parseCloudInput, saveCloudSetup, forgetCloudSetup, connectionCode, presetConfig } from './cloud.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const PLAYER_COLORS = ['#00F0E4', '#FF2E93', '#FEE440', '#9B5DE5', '#39FF88', '#FF8A00', '#3D8BFF', '#FFFFFF'];

// Grundgerüst: gibt beim Bestätigen das Dialog-Element zurück, beim Abbrechen null
function formDialog({ kicker, title, body, ok = 'SPEICHERN', cancel = 'ZURÜCK', escape = true, wide = false, onOpen, validate }) {
  return new Promise(resolve => {
    const el = document.createElement('div');
    el.className = 'modal ask form-dlg';
    el.innerHTML = `<form class="modal-box winner-box ask-box dlg-box ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" novalidate>
      <div class="ask-kicker">${kicker}</div><h2>${title}</h2><div class="dlg-body">${body}</div>
      <div class="btns">${cancel ? `<button type="button" class="btn" data-r="0">${cancel}</button>` : ''}<button type="submit" class="btn primary">${ok}</button></div></form>`;
    const done = r => { document.removeEventListener('keydown', keys, true); el.classList.add('out'); setTimeout(() => el.remove(), 180); resolve(r); };
    // Tasten nicht ans Spiel weiterreichen (Leertaste/Backspace steuern sonst das Match), Tippen bleibt möglich
    const keys = e => { e.stopPropagation(); if (e.key === 'Escape' && cancel && escape) { e.preventDefault(); done(null); } };
    el.querySelector('form').onsubmit = e => { e.preventDefault(); if (validate && !validate(el)) return; done(el); };
    el.onclick = e => { if (e.target.closest('[data-r="0"]')) done(null); };
    document.addEventListener('keydown', keys, true);
    document.body.appendChild(el);
    onOpen && onOpen(el, done);
    (el.querySelector('input, textarea') || el.querySelector('.btn.primary')).focus();
  });
}

// ---------------- Spielerprofile ----------------
const swatches = (name, cur) => `<div class="swatches">${PLAYER_COLORS.map(c =>
  `<label style="--sw:${c}"><input type="radio" name="${name}" value="${c}" ${c.toLowerCase() === String(cur).toLowerCase() ? 'checked' : ''}><i></i></label>`).join('')}</div>`;
const playerFields = (p, k) => `<fieldset class="pf-set" style="--pc:${p.color}">
    <legend>${k === 0 ? 'SPIELER 1 · LINKS' : k === 1 ? 'SPIELER 2 · RECHTS' : 'PROFIL'}</legend>
    <label>Vorname<input name="name${k}" value="${esc(p.name)}" maxlength="24" autocomplete="off" required></label>
    <label>Spitzname auf dem Bildschirm<input name="nick${k}" value="${esc(p.nick)}" maxlength="22" autocomplete="off" placeholder="z. B. THE ROCKET" required></label>
    <div class="lbl-sm">Farbe</div>${swatches('color' + k, p.color)}</fieldset>`;
const readPlayer = (el, k, p) => {
  const f = el.querySelector('form');
  const name = f['name' + k].value.trim(), nick = f['nick' + k].value.trim().toUpperCase();
  const color = (f.querySelector(`input[name="color${k}"]:checked`) || {}).value || p.color;
  return { ...p, name: name || p.name, nick: nick || name.toUpperCase() || p.nick, color };
};
const liveColor = el => el.querySelectorAll('.pf-set').forEach(fs => fs.addEventListener('change', e => {
  if (e.target.type === 'radio') fs.style.setProperty('--pc', e.target.value);
}));
const needNames = el => {
  const empty = [...el.querySelectorAll('input[required]')].find(i => !i.value.trim());
  if (empty) { empty.focus(); toast('Bitte Vorname und Spitzname ausfüllen'); return false; }
  return true;
};

// Erster Start: beide Stammspieler anlegen
export async function welcomeDialog() {
  const [a, b] = ['p1', 'p2'].map(id => S.players.find(p => p.id === id));
  const el = await formDialog({
    kicker: 'WILLKOMMEN BEI DARTS NIGHT LIVE', title: 'WER SPIELT?', ok: "LOS GEHT'S", cancel: hasCloud() ? null : 'SCHON EINGERICHTET? CODE EINGEBEN', escape: false, wide: true,
    body: `<p class="dlg-note">Legt eure beiden Profile an. Spieler 1 steht immer links, Spieler 2 rechts. Fotos ladet ihr später im Match-Setup hoch, Gäste kommen dort dazu.</p>
      <div class="pf-grid">${playerFields(a, 0)}${playerFields(b, 1)}</div>`,
    onOpen: liveColor, validate: needNames,
  });
  if (!el) return 'cloud'; // zweites Gerät: Verbindungscode statt neuer Profile
  const na = readPlayer(el, 0, a), nb = readPlayer(el, 1, b);
  updatePlayers(S.players.map(p => (p.id === 'p1' ? na : p.id === 'p2' ? nb : p)));
  return true;
}

// Profil eines Stammspielers ändern (Match-Setup)
export async function editPlayerDialog(id) {
  const p = S.players.find(x => x.id === id); if (!p) return false;
  const el = await formDialog({ kicker: 'PROFIL', title: esc(p.nick), body: playerFields(p, 9), onOpen: liveColor, validate: needNames });
  if (!el) return false;
  const np = readPlayer(el, 9, p);
  updatePlayers(S.players.map(x => (x.id === id ? np : x)));
  return true;
}

// ---------------- Cloud-Sync ----------------
// Gibt 'connect' | 'off' | 'forget' | null zurück
export async function cloudDialog() {
  const setup = cloudSetup();
  if (!setup) {
    const preset = presetConfig();
    const el = await formDialog({
      kicker: 'CLOUD-SYNC · OPTIONAL', title: 'GERÄTE VERBINDEN', ok: 'VERBINDEN', wide: true,
      body: `<p class="dlg-note">Ohne Cloud bleiben alle Daten in diesem Browser. Mit Cloud seht ihr Matches und Statistiken auf allen Geräten, zum Beispiel Laptop am Board und Fernseher als Zuschauer. Dafür braucht ihr ein eigenes, kostenloses Firebase-Projekt (Anleitung in der README auf GitHub).</p>
        <label class="dlg-wide"><span>Firebase-Konfiguration aus der Firebase-Konsole oder Verbindungscode von einem anderen Gerät</span>
          <textarea name="cfg" rows="7" spellcheck="false" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;…&quot;,&#10;  authDomain: &quot;…&quot;,&#10;  projectId: &quot;…&quot;,&#10;  …&#10;};&#10;&#10;oder DNL1:…">${preset ? esc(JSON.stringify(preset, null, 2)) : ''}</textarea></label>`,
      validate: el => { if (parseCloudInput(el.querySelector('textarea').value)) return true; toast('Das sieht weder nach Firebase-Konfiguration noch nach Verbindungscode aus', 3500); return false; },
    });
    if (!el) return null;
    saveCloudSetup(parseCloudInput(el.querySelector('textarea').value));
    return 'connect';
  }
  const on = cloud.status !== 'aus';
  let choice = null;
  const el = await formDialog({
    kicker: 'CLOUD-SYNC', title: on ? 'CLOUD IST AN' : 'CLOUD IST AUS', ok: on ? 'FERTIG' : 'WIEDER EINSCHALTEN', cancel: 'ZURÜCK', wide: true,
    body: `<p class="dlg-note">Projekt <b>${esc(setup.config.projectId)}</b> · Status: <b>${esc(String(cloud.status).toUpperCase())}</b></p>
      <label class="dlg-wide"><span>Verbindungscode für weitere Geräte (Fernseher, Handy, zweiter Laptop): dort auf „CLOUD AUS“ tippen und den Code einfügen.</span>
        <textarea readonly rows="4" spellcheck="false" class="code">${esc(connectionCode())}</textarea></label>
      <p class="dlg-note small">Der Code öffnet eure Daten. Gebt ihn nur an Geräte, die mitspielen oder zuschauen sollen.</p>
      <div class="dlg-actions"><button type="button" class="btn" data-copy>CODE KOPIEREN</button>
        ${on ? '<button type="button" class="btn" data-off>SYNC AUSSCHALTEN</button>' : ''}
        <button type="button" class="btn danger" data-forget>VERBINDUNG ENTFERNEN</button></div>`,
    onOpen: (el, done) => {
      el.querySelector('[data-copy]').onclick = async () => {
        const ta = el.querySelector('textarea.code');
        try { await navigator.clipboard.writeText(ta.value); toast('Code kopiert'); } catch { ta.select(); toast('Code markiert – mit Strg/Cmd+C kopieren'); }
      };
      const off = el.querySelector('[data-off]'); if (off) off.onclick = () => { choice = 'off'; done(el); };
      el.querySelector('[data-forget]').onclick = () => { choice = 'forget'; done(el); };
    },
  });
  if (!el) return null;
  if (choice === 'forget') { forgetCloudSetup(); return 'forget'; }
  if (choice === 'off') return 'off';
  return on ? null : 'connect';
}
