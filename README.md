# ORA-App

Roadbooks für das Rallye-Instrument ORA am Handy eintragen, sichern und
weitergeben. Eine Web-App für Android und iPhone: einmal mit Internet
öffnen, auf den Home-Bildschirm legen, danach läuft sie ohne Netz. Kein
Konto, keine Cloud, die Roadbooks liegen nur auf dem Handy.

Im Browser eines Handys steht nur, wie man sie installiert. Bedienen lässt
sich dort allein die installierte App, am PC auch der Browser.

**<https://firstronny.github.io/ora-app/>**

Gesendet und geholt wird direkt über das WLAN von ORA, ohne Umweg über eine
Seite oder eine Datei (`REGELWERK.md` 7.7), ab Firmware V26.12.21; bestätigt wird am Gerät. Lässt ein
Handy das nicht zu, öffnet die App die Seite des Geräts, und der Rückweg läuft
über eine Datei.

## Aufbau

Kein Baukasten, kein Übersetzungsschritt: Was hier liegt, läuft so im Browser.

| Datei | Aufgabe |
|---|---|
| `REGELWERK.md` | Die Regeln. Die Firmware gibt vor, was die App höchstens darf. |
| `testfaelle.json` | Beispiele zu den Regeln mit erwartetem Ergebnis |
| `regeln.js` | Setzt das Regelwerk um. Nur hier wird gerechnet und geprüft. |
| `speicher.js` | Roadbooks im Speicher des Handys |
| `verbindung.js` | Redet mit ORA: Verbindung erkennen, holen, senden |
| `app.js`, `app.css`, `index.html` | Die Schirme |
| `sw.js`, `manifest.webmanifest`, `symbole/` | Betrieb ohne Internet und als App |
| `stand.py` | Trägt in `sw.js` ein, dass es eine neue Fassung gibt |
| `test/` | Prüft `regeln.js` gegen `testfaelle.json` |

## Ausprobieren und prüfen

```
python -m http.server 8137 --bind 127.0.0.1
```

Die App liegt dann auf `http://localhost:8137/`. Zwei Prüfungen, bei beiden
muss am Ende „0 Fehler“ stehen:

- `http://localhost:8137/test/` prüft die Regeln gegen `testfaelle.json`.
- `http://localhost:8137/test/bedienung.html` bedient die App selbst, tippt
  dazu 600-mal wahllos und vermisst jeden Schirm in sechs Größen, rund eine
  Minute. Läuft nur auf dem eigenen Rechner, denn es löscht alle Roadbooks
  dieser Adresse. `?nur=Senden` lässt nur einen Ablauf laufen, `?keim=7` gibt
  dem wahllosen Tippen eine andere Reihe.

## Nach jeder Änderung

1. Beide Prüfungen ansehen.
2. `python stand.py`. Ohne das behalten Handys die alte Fassung.
3. Nach dem Veröffentlichen holt sich ein Handy die neue Fassung beim
   nächsten Öffnen mit Internet und wechselt, sobald „Meine Roadbooks“ offen
   ist. Welche läuft, steht ganz unten in der Hilfe.
