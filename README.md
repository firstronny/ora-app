# ORA-App

Roadbooks für das Rallye-Instrument ORA am Handy eintragen, sichern und
weitergeben. Eine Web-App für Android und iPhone: einmal mit Internet
öffnen, auf den Home-Bildschirm legen, danach läuft sie ohne Netz. Kein
Konto, keine Cloud, die Roadbooks liegen nur auf dem Handy.

**<https://firstronny.github.io/ora-app/>**

Gesendet wird über das WLAN von ORA: Die App öffnet die Seite des Geräts und
gibt das Roadbook im Link mit, bestätigt wird am Gerät. Das kann ORA ab
Firmware V26.12.13.

## Aufbau

Kein Baukasten, kein Übersetzungsschritt: Was hier liegt, läuft so im Browser.

| Datei | Aufgabe |
|---|---|
| `REGELWERK.md` | Die Regeln. Die Firmware gibt vor, was die App höchstens darf. |
| `testfaelle.json` | Beispiele zu den Regeln mit erwartetem Ergebnis |
| `regeln.js` | Setzt das Regelwerk um. Nur hier wird gerechnet und geprüft. |
| `speicher.js` | Roadbooks im Speicher des Handys |
| `app.js`, `app.css`, `index.html` | Die Schirme |
| `sw.js`, `manifest.webmanifest`, `symbole/` | Betrieb ohne Internet und als App |
| `stand.py` | Trägt in `sw.js` ein, dass es eine neue Fassung gibt |
| `test/` | Prüft `regeln.js` gegen `testfaelle.json` |

## Ausprobieren und prüfen

```
python -m http.server 8137 --bind 127.0.0.1
```

Die App liegt dann auf `http://localhost:8137/`, die Prüfung der Regeln auf
`http://localhost:8137/test/`. Dort muss „0 Fehler“ stehen.

## Nach jeder Änderung

1. Prüfung der Regeln ansehen.
2. `python stand.py`. Ohne das behalten Handys die alte Fassung.
3. Nach dem Veröffentlichen holt sich ein Handy die neue Fassung beim
   nächsten Öffnen mit Internet und zeigt sie beim übernächsten.
