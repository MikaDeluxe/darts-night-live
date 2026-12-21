# DARTS NIGHT LIVE

**Darts-Abende wie im Fernsehen, mit der Karella CB-Smart.** Die Scheibe meldet jeden Wurf per Bluetooth, und DARTS NIGHT LIVE macht daraus eine TV-Übertragung auf dem großen Bildschirm: Live-Score, Caller-Stimme, Einblendungen, Kommentar und Statistiken.

![Live-Ansicht mit 180-Einblendung](docs/screenshots/live180.jpg)

**Direkt im Browser starten:** <https://mikadeluxe.github.io/darts-night-live/>

*English summary below.*

## Worum es geht

Die Karella CB-Smart ist eine gute elektronische Dartscheibe mit Bluetooth. Gespielt wird mit ihr normalerweise über die Hersteller-App SDBplay 2 auf dem Handy. Wir wollten mehr: das Match groß auf dem Fernseher, einen Caller wie bei der WM, Sprüche nach jeder Aufnahme und am Ende Statistiken, die wirklich etwas erzählen. Daraus ist DARTS NIGHT LIVE entstanden, als **Alternative zur Hersteller-App**.

- **Für den Fernseher gebaut:** volles Bild in 1920×1080, gut lesbar vom Sofa und von der Oche.
- **Ohne Konto, ohne Werbung, ohne Abo:** Die App läuft im Browser, die Daten bleiben bei euch.
- **Offen:** Der Code ist frei (MIT-Lizenz), jeder kann mitbauen.

DARTS NIGHT LIVE ist ein privates Hobbyprojekt und nicht von Karella oder vom Hersteller der SDBplay-App (mehr dazu unten).

## So sieht es aus

| Live-Match | Dashboard |
|---|---|
| ![Live-Match mit Score, Checkout-Weg, Heatmap und Kommentar-Feed](docs/screenshots/live.jpg) | ![Dashboard mit Head-to-Head, Profilen, Formkurve und Verlauf](docs/screenshots/dash.jpg) |
| **Match-Stats** | **Lobby** |
| ![Match-Statistik mit Average-Verlauf und Punkten je Aufnahme](docs/screenshots/stats.jpg) | ![Lobby mit beiden Spielerprofilen](docs/screenshots/lobby.jpg) |
| **Match-Setup** | |
| ![Match-Setup mit Spielern, Modus und Sprecherstimme](docs/screenshots/setup.jpg) | |

*Alle Bilder zeigen erfundene Beispielspieler und Demo-Matches.*

## Funktionen

- **Live-Scoring über Bluetooth:** Die Würfe kommen direkt von der Karella CB-Smart. Ohne Scheibe gibt es einen Simulator und manuelle Eingabe.
- **TV-Grafik:** Spieler 1 links, Spieler 2 rechts, Checkout-Wege, Einblendungen bei 180, High Finish, Shanghai und Bust, Walk-on und Siegerehrung.
- **Caller und Kommentar:** Ansagen über die Systemstimme, auf Wunsch mit eigenen MP3s (siehe [`audio/CLIPS.md`](audio/CLIPS.md)), dazu ein laufender Kommentar-Feed mit Sprüchen.
- **Spielmodi:** 301, 501 und 701, Double-, Single- oder Master-Out, First to oder Best of.
- **Statistiken:**
  - Average pro Leg, Match und gesamt
  - First 9, Checkout-Quote, Scoring-Verteilung
  - Heatmap pro Spieltag, Wurfanalyse, Formverlauf
- **Training:** Around the Clock, Checkout- und Scoring-Übungen, mit Bestwerten pro Spieler.
- **Installierbar und offline nutzbar:** Die Daten liegen lokal im Browser.
- **Cloud-Sync (optional):** Mit einem eigenen Firebase-Projekt seht ihr dieselben Daten auf mehreren Geräten, zum Beispiel Laptop an der Scheibe und Fernseher als Zuschauer.

## Was du brauchst

- Eine **Karella CB-Smart** mit Bluetooth. Ohne Scheibe kannst du alles im Simulator ausprobieren.
- Einen Browser mit **Web Bluetooth**: **Chrome** oder **Edge** auf Windows, macOS, Linux, Android oder ChromeOS.
  - **iPhone und iPad funktionieren nicht**, Firefox auch nicht. Dort fehlt Web Bluetooth.
- Am besten einen Laptop an der Scheibe und den Fernseher per HDMI.

## Loslegen

1. Öffne die App in Chrome oder Edge: **<https://mikadeluxe.github.io/darts-night-live/>**. Du kannst sie auch selbst hosten, siehe unten.
2. Beim ersten Start legt ihr eure beiden Profile an: Vorname, Spitzname und Farbe. Fotos ladet ihr später im Match-Setup hoch.
3. Schalte die Scheibe ein und klicke oben auf **Board verbinden**.
4. **Neues Match**, Modus wählen, **Game on**.

Einen Gast könnt ihr jederzeit im Match-Setup dazunehmen. Mit **Demo-Matches** im Setup seht ihr das Dashboard mit Beispieldaten und könnt sie danach wieder löschen.

## Geplant

1. **Englische Oberfläche:** die App auf Englisch, Sprache umschaltbar.
2. **Fernduelle und Fernturniere:** gegen Freunde an ihrer eigenen Scheibe spielen, live über das Internet, auch als kleines Turnier.
3. **Mehr als 2 Spieler:** Matches mit 3 oder 4 Spielern im TV-Layout.

Ideen und Fehler gern als [Issue](../../issues) melden.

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
7. **Weitere Geräte:** Auf dem ersten Gerät noch einmal auf den Cloud-Knopf klicken und den **Verbindungscode** (`DNL1:…`) kopieren. Auf dem neuen Gerät beim ersten Start **Schon eingerichtet? Code eingeben** wählen (oder später auf **Cloud aus** klicken) und den Code einfügen. Namen, Fotos und alle Matches kommen dann vom ersten Gerät.

So sind die Daten geschützt: Alles liegt unter `darts/<Raum>`. Der Raum ist eine lange Zufallskennung aus dem Verbindungscode, und wer ihn nicht kennt, findet nichts. Gebt den Verbindungscode deshalb nur an Geräte weiter, die mitspielen oder zuschauen sollen.

## Datenschutz

- Ohne Cloud verlassen eure Daten den Browser nicht.
- Mit Cloud liegen sie in **eurem eigenen** Firebase-Projekt. Die App hat keinen eigenen Server, und der Entwickler sieht nichts.
- Die App lädt nichts von fremden Servern: Schriften und Bilder liegen mit im Projekt ([Schriftlizenzen](assets/fonts/OFL.md)). Nur wenn ihr Cloud-Sync einschaltet, kommt die Firebase-Bibliothek von Google (`gstatic.com`).
- Kein Tracking, keine Analyse, keine Cookies.

## Hinweis zu Scheibe und Marken

DARTS NIGHT LIVE ist ein privates Hobbyprojekt. Es steht in keiner Verbindung zu Karella oder zum Anbieter der App SDBplay 2 und wird von beiden weder unterstützt noch geprüft. Die Bluetooth-Anbindung beruht auf eigenen Beobachtungen der Signale der Scheibe. „Karella“, „CB-Smart“ und „SDBplay“ sind Marken ihrer jeweiligen Inhaber.

## Lizenz

[MIT](LICENSE). Du darfst die App frei nutzen, ändern und weitergeben.

---

## English summary

DARTS NIGHT LIVE turns darts night into a TV broadcast. It is a free, open-source alternative to the SDBplay 2 companion app for the **Karella CB-Smart** Bluetooth dartboard. It offers:

- full-screen 1920×1080 scoring with a caller, overlays and live commentary
- match stats, a dashboard and training drills

Try it at <https://mikadeluxe.github.io/darts-night-live/>. It runs in Chrome or Edge using Web Bluetooth (not on iOS), works offline, and stores data locally without an account. Optional multi-device sync uses your own free Firebase project (see the steps above and [`firestore.rules`](firestore.rules)). The UI is currently German.

Next up: an English UI, remote duels and tournaments, and 3–4 player matches. Not affiliated with Karella or the makers of SDBplay. MIT licensed.
