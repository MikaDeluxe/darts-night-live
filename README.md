# DARTS NIGHT LIVE

Darts-Abende wie im Fernsehen: Diese Web-App zählt Würfe von einer elektronischen Dartscheibe **Karella CB-Smart** per Bluetooth mit und zeigt sie als TV-Grafik. Dazu gibt es einen Caller, einen Kommentar-Feed und Statistiken für jedes Match.

*English summary below.*

## Funktionen

- **Live-Scoring über Bluetooth:** Die Würfe kommen direkt von der Karella CB-Smart. Ohne Scheibe gibt es einen Simulator und manuelle Eingabe.
- **TV-Ansicht in 1920×1080:** Spieler 1 steht links, Spieler 2 rechts. Es gibt Checkout-Wege, Einblendungen bei 180, High Finish, Shanghai und Bust, außerdem Walk-on und Siegerehrung.
- **Caller und Kommentar:** Ansagen über die Systemstimme, auf Wunsch mit eigenen MP3s (siehe [`audio/CLIPS.md`](audio/CLIPS.md)), dazu ein laufender Kommentar-Feed.
- **Spielmodi:** 301, 501 und 701, Double-, Single- oder Master-Out, First to oder Best of.
- **Statistiken:**
  - Average pro Leg, Match und gesamt
  - First 9, Checkout-Quote, Scoring-Verteilung
  - Heatmap pro Spieltag, Wurfanalyse, Formverlauf
- **Training:** Übungen wie Around the Clock, mit Bestwerten pro Spieler.
- **Läuft im Browser:** Installierbar als App und offline nutzbar. Die Daten liegen lokal im Browser.
- **Cloud-Sync (optional):** Mit einem eigenen Firebase-Projekt seht ihr dieselben Daten auf mehreren Geräten, zum Beispiel Laptop an der Scheibe und Fernseher als Zuschauer.

## Was du brauchst

- Eine **Karella CB-Smart** mit Bluetooth. Ohne Scheibe kannst du alles im Simulator ausprobieren.
- Einen Browser mit **Web Bluetooth**: **Chrome** oder **Edge** auf Windows, macOS, Linux, Android oder ChromeOS.
  - **iPhone und iPad funktionieren nicht**, Firefox auch nicht. Dort fehlt Web Bluetooth.
- Am besten einen Laptop an der Scheibe und den Fernseher per HDMI.

## Loslegen

1. Öffne die App im Browser (Link folgt) oder hoste sie selbst, siehe unten.
2. Beim ersten Start legt ihr eure beiden Profile an: Vorname, Spitzname und Farbe. Fotos ladet ihr später im Match-Setup hoch.
3. Schalte die Scheibe ein und klicke oben auf **Board verbinden**.
4. **Neues Match**, Modus wählen, **Game on**.

Einen Gast könnt ihr jederzeit im Match-Setup dazunehmen. Mit **Demo-Matches** im Setup könnt ihr das Dashboard mit Beispieldaten ansehen und die Daten danach wieder löschen.

## Selbst hosten

Die App besteht nur aus statischen Dateien, sie braucht keinen Build-Schritt und keinen Server-Code. Bluetooth im Browser verlangt HTTPS oder `localhost`.

**Lokal ausprobieren:**

```bash
python3 -m http.server 8000
```

Dann <http://localhost:8000> in Chrome öffnen.

**Online:** GitHub Pages, Firebase Hosting, Netlify oder jeder andere Webspace mit HTTPS. Den Ordner so hochladen, wie er ist.

## Cloud-Sync einrichten (optional)

Ohne Cloud bleiben alle Daten im Browser des Geräts. Wer mehrere Geräte nutzen will, braucht ein eigenes, kostenloses Firebase-Projekt. Der kostenlose Spark-Tarif reicht dafür aus.

1. Unter <https://console.firebase.google.com> ein neues Projekt anlegen. Google Analytics wird nicht gebraucht.
2. **Authentication** öffnen, dann **Anmeldemethode** und **Anonym** aktivieren.
3. **Firestore Database** anlegen, Standort in der EU wählen, zum Beispiel `europe-west3`.
4. Unter **Firestore → Regeln** den Inhalt von [`firestore.rules`](firestore.rules) einfügen und veröffentlichen.
5. In den **Projekteinstellungen** eine **Web-App** hinzufügen und den Block `const firebaseConfig = { … }` kopieren.
6. In DARTS NIGHT LIVE oben auf **Cloud aus** klicken, den Block einfügen und **Verbinden** klicken.
7. **Weitere Geräte:** Auf dem ersten Gerät noch einmal auf den Cloud-Knopf klicken und den **Verbindungscode** (`DNL1:…`) kopieren. Auf dem neuen Gerät auf **Cloud aus** klicken und den Code einfügen.

So sind die Daten geschützt: Alles liegt unter `darts/<Raum>`. Der Raum ist eine lange Zufallskennung aus dem Verbindungscode, und wer ihn nicht kennt, findet nichts. Gebt den Verbindungscode deshalb nur an Geräte weiter, die mitspielen oder zuschauen sollen.

## Datenschutz

- Ohne Cloud verlassen eure Daten den Browser nicht.
- Mit Cloud liegen sie in **eurem eigenen** Firebase-Projekt. Die App hat keinen eigenen Server, und der Entwickler sieht nichts.
- Schriften lädt die App von Google Fonts. Die Firebase-Bibliothek kommt von `gstatic.com`, aber nur, wenn ihr Cloud-Sync nutzt.

## Geplant

- **Fernduelle:** gegen jemanden an einer anderen Scheibe spielen, live über die Cloud.
- **Mehr Spieler:** Matches mit 3 oder 4 Spielern im TV-Layout, Solo-Training im großen Bild.

Ideen und Fehler gern als [Issue](../../issues) melden.

## Hinweis zur Scheibe

DARTS NIGHT LIVE ist ein privates Hobbyprojekt. Es ist **nicht** von Karella und steht in keiner Verbindung zu Karella. Die Bluetooth-Anbindung beruht auf eigenen Beobachtungen der Signale der Scheibe. „Karella“ ist eine Marke ihres Inhabers.

## Lizenz

[MIT](LICENSE). Du darfst die App frei nutzen, ändern und weitergeben.

---

## English summary

DARTS NIGHT LIVE is a TV-style darts scoring web app for the **Karella CB-Smart** Bluetooth dartboard. It offers live scoring, a caller, overlays, commentary, stats, a dashboard and training drills. It runs in Chrome or Edge (Web Bluetooth; not on iOS), works offline and stores data locally. Optional multi-device sync uses your own free Firebase project (see the steps above and [`firestore.rules`](firestore.rules)). Planned: remote duels and 3–4 player layouts. The UI is in German. Not affiliated with Karella. MIT licensed.
