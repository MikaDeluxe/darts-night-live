// Optional: eigenes Firebase-Projekt fest eintragen.
// Normalerweise bleibt das hier leer (null): Den Cloud-Sync richtet man in der App über den Knopf
// „CLOUD AUS“ oben ein, dort fügt man die Firebase-Konfiguration ein. Die Einstellung bleibt nur auf dem Gerät.
// Wer die App selbst hostet und den Wert hier einträgt, muss trotzdem auf jedem Gerät einmal den Verbindungscode einfügen,
// damit alle Geräte im selben Raum landen.
// Die Werte sind kein Geheimnis (sie stehen in jeder Firebase-Web-App), die Daten schützen die Firestore-Regeln.
export const FIREBASE_CONFIG = null;
// Beispiel:
// export const FIREBASE_CONFIG = {
//   apiKey: "…", authDomain: "dein-projekt.firebaseapp.com", projectId: "dein-projekt",
//   storageBucket: "dein-projekt.firebasestorage.app", messagingSenderId: "…", appId: "…"
// };
