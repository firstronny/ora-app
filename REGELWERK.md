# ORA-Regelwerk

Die Regeln, nach denen App und Firmware Prüfungen und Wegpunkte annehmen,
bearbeiten und prüfen. Dies ist die einzige Fassung, das ORA-Repo verweist
hierher. `ABGLEICH.md` und `APP_KONZEPT.md` liegen dort und sind nicht
öffentlich.

## 0. Die Grundregel

**Die Firmware gibt vor, was die App höchstens darf.** (2026-12-22)

- Die App bietet nichts an, was ORA nicht speichern und fahren kann: keinen
  Wert, kein Feld, keine Funktion.
- **Strenger** als die Firmware darf die App sein, großzügiger nie.
- Kommt etwas **dazu**, wird es zuerst hier als Regel mit Testfällen
  aufgeschrieben, dann in die Firmware gebaut. **Die App bekommt es erst,
  wenn das Gerät es kann.** Aufgeschrieben wird zuerst, weil sonst beide
  Seiten nach dem Gedächtnis gebaut werden und die Firmware nichts hat,
  wogegen sie geprüft werden kann.
- Weicht das Regelwerk von der Firmware ab, ohne dass es dabeisteht
  (**[Gerät folgt]**), ist das Regelwerk falsch und wird berichtigt.

**Stand.** Abgeglichen mit dem Sketch auf `main`, `ORA_VERSION` **V26.12.21**,
am 2026-12-31. Wo eine Regel aus dem Gerät stammt, steht die Funktion dabei.
Ändert sich eine davon, wird hier neu abgeglichen und der Stand erhöht.

**[Gerät folgt]** heißt: Die Regel ist entschieden, das Gerät kennt sie noch
nicht. Zurzeit gilt das für keine. Beim Tippen und Prüfen haben App und
Gerät seit V26.12.10 dieselben Regeln, empfangen kann ORA seit V26.12.13, ein
Roadbook herausgeben seit V26.12.14. Befunde zur Firmware stehen in Abschnitt 9.

---

## 1. Begriffe

| Wort | Bedeutung |
|---|---|
| **Datensatz** | Alles, was übertragen wird: ein Name und die acht Prüfungen. In der App und in jeder Meldung heißt er **Roadbook**; „Datensatz“ steht nur in der Technik. ORA hält genau einen, die App beliebig viele. |
| **Prüfung** | Einer der acht Plätze `1` bis `8`. Leer oder mit Wegpunkten. Hat keinen eigenen Namen. |
| **Wegpunkt** | `A` ist der Start und steht immer bei 0 m / 0:00 – er wird nicht eingetragen. Eingetragen werden `B` bis `Z`, also **höchstens 25**. |
| **Zeit** | Sollzeit des Wegpunkts **ab A**, in Millisekunden. Immer ein Vielfaches von 100 (Zehntelsekunde). |
| **Strecke** | Strecke des Wegpunkts **ab A**, in Metern. Darf fehlen. |
| **Abschnitt** | Von einem Wegpunkt zum nächsten: Abschnittszeit = Zeit[k] − Zeit[k−1], Abschnittsstrecke ebenso. |
| **getippt / geerbt** | Ein Feld ist *getippt*, wenn jemand einen Wert eingegeben hat. Sonst *erbt* es den Wert des Wegpunkts davor. |
| **Eingabeart** | `AB A` oder `ABSCHNITT`, je Prüfung. Bestimmt nur, wie **getippt** wird – gespeichert wird immer ab A. |

## 2. Gespeichert wird immer ab A

Zeit und Strecke liegen kumuliert ab A vor, so wie die meisten Roadbooks sie
drucken. Die Eingabeart `ABSCHNITT` rechnet beim Tippen um und ändert nichts
an der Ablage (`eingabeUebernehmen()`).

Eine **reine Zeit-Prüfung** oder ein **reiner Zeit-Abschnitt** ist gewollt:
Die Strecke bleibt ungetippt, erbt den Wert davor, der Abschnitt hat die
Strecke null und keinen Sollschnitt. Die Zeitwertung läuft normal
(`wpGehoertZumLauf()` fragt nur nach der Zeit).

## 3. Schreibweisen beim Tippen

Ein Feld nimmt **höchstens 9 Zeichen** an, Ziffern und Trenner zusammen.
Eine Taste, die nichts mehr annimmt, bleibt stumm.

Es gibt **eine** Trennertaste. Sie setzt das Zeichen, das an dieser Stelle
gebraucht wird (`trennerZeichen()`):

| Feld | 1. Trenner | 2. Trenner | danach |
|---|---|---|---|
| Zeit | `:` | `,` (Zehntel) | keiner |
| Strecke | `,` | keiner | – |

### 3.1 Zeit (`eingabeMillis()`, `zifferPasst()`)

- **Ohne Doppelpunkt** füllen die Ziffern von rechts wie an einer
  Mikrowelle: die letzten zwei sind Sekunden, alles davor Minuten.
  Sekunden über 59 werden **nicht abgewiesen, sondern weitergetragen**.

  | getippt | ergibt |
  |---|---|
  | `5` | 0:05 |
  | `111` | 1:11 |
  | `82` | 1:22 (= 82 s) |
  | `199` | 2:39 (1 min + 99 s) |
  | `500` | 5:00 |

- **Mit Doppelpunkt:** Minuten vor, Sekunden nach dem `:`. Auch hier keine
  Grenze bei 59: `1:75` ergibt 2:15. Ein `:` am Anfang heißt 0 Minuten.
- **Zehntel:** nach dem `:` ein `,` und **genau eine** Ziffer. Eine zweite
  nimmt die Taste nicht an. Zehntelsekunden sind **immer** erlaubt, es gibt
  keinen Schalter mehr (ABGLEICH.md 46).

  | getippt | ergibt |
  |---|---|
  | `:15,5` | 0:15,5 |
  | `1:10,5` | 1:10,5 |
  | `12:00` | 12:00 |

- Ohne `:` gibt es kein Komma – die Trennertaste setzt zuerst den `:`.

### 3.2 Strecke (`eingabeMeter()`)

- **Ohne Komma** sind die Ziffern **Meter**: `155` = 155 m, `1000` = 1000 m.
- **Mit Komma** Kilometer; die erste Nachkommastelle ist 100 m:

  | getippt | ergibt |
  |---|---|
  | `0,78` | 780 m |
  | `3,38` | 3380 m |
  | `12,345` | 12 345 m |
  | `,5` | 500 m |
  | `1,` | 1000 m |

- **Höchstens drei Nachkommastellen**, also auf den Meter. Eine vierte
  Ziffer nimmt die Taste nicht an, sie bleibt stumm.

### 3.3 Eingabeart ABSCHNITT

Getippt wird die **Dauer bzw. Länge des Abschnitts**. Der gespeicherte Wert
ist der getippte plus der Wert des Wegpunkts davor. Beispiel: B = 5:00,
bei C in `ABSCHNITT` getippt `700` → C = 12:00 ab A.

Der Wechsel der Eingabeart ändert **keinen** Wert, er beginnt nur die
Eingabe neu.

## 4. Bearbeiten

### 4.1 Tippen ersetzt, und alle folgenden rücken mit

Wer einen Wegpunkt zum Bearbeiten öffnet, beginnt mit leerer Eingabe: die
erste Ziffer **ersetzt** den alten Wert, sie hängt nicht an ihn an.

Ändert sich der Wert eines Wegpunkts um *d*, ändern sich **alle folgenden
Wegpunkte um dasselbe *d*** – getippte wie geerbte (`eingabeUebernehmen()`).
Gründe: Beim Eintippen von oben nach unten stehen die folgenden ohnehin auf
dem geerbten Wert, und eine gemeinsame Verschiebung kann die Reihenfolge
nicht zerstören. Würde nur dieser eine Wegpunkt geändert, könnte er einen
späteren überholen – und der fiele dann stillschweigend aus dem Lauf.

Das gilt für Zeit und Strecke getrennt: Eine getippte Zeit verschiebt nur
die Zeiten, eine getippte Strecke nur die Strecken. Ein Wert, der dabei
unter 0 fiele, wird 0.

Gerechnet wird nach jeder Ziffer; das Endergebnis ist dasselbe, als wäre der
ganze Wert auf einmal übernommen worden.

### 4.2 Feld leeren (`C` kurz, `eingabeFeldLeeren()`)

Das Feld fällt auf den Wert des Wegpunkts davor zurück (bei B auf 0) und ist
danach **nicht mehr getippt**. Die folgenden rücken um dieselbe Differenz
mit. Eine geleerte **Zeit** macht den Wegpunkt ungültig (6.1); eine geleerte
**Strecke** macht ihn zum reinen Zeit-Abschnitt.

### 4.3 Wegpunkt entfernen (`C` 2 s, `wpZeileLoeschen()`)

Der Wegpunkt verschwindet, die folgenden rücken einen Buchstaben auf: D wird
C. **Kein getippter Wert ändert sich** – die Werte liegen ab A und bleiben
richtig. Die Regel aus 4.1 gilt hier ausdrücklich **nicht**.

Was nicht getippt ist, **erbt neu** von seinem neuen Vorgänger (seit
V26.12.5, ABGLEICH.md 59). Sonst brächte eine geerbte Strecke den Wert des
entfernten Wegpunkts mit.

### 4.4 Neuer Wegpunkt

Neu angelegt wird nur **direkt hinter dem letzten zählenden Wegpunkt**
(`uebersichtZeile()`), höchstens bis Z. Er beginnt mit den geerbten Werten
des letzten, nichts getippt.

### 4.5 Weiter nur mit gültigem Wegpunkt

Zum nächsten Wegpunkt geht es nur, wenn der aktuelle gültig ist (6). Fertig
ist die Eingabe, wenn der aktuelle gültig **oder ganz unberührt** ist –
hinter dem letzten Wegpunkt steht immer ein leerer, und ohne diese Ausnahme
käme man aus der Eingabe nie heraus. Zurück geht immer.

## 5. Darstellung

| Wert | Schreibweise |
|---|---|
| Zeit | `m:ss`, Minute ohne führende Null, über 59 Minuten weiter in Minuten (`75:00`). Zehntel nur, wenn nicht null: `1:10,5`, aber `1:10` (`zeitText()`). |
| Strecke | `12,345 km`, ab 100 km zwei Nachkommastellen (`streckeText()`). Komma, nie Punkt. |
| Sollschnitt | Abschnittsstrecke ÷ Abschnittszeit in km/h, eine Nachkommastelle. Ohne Strecke oder bei ungültigem Wegpunkt `---`. |

## 6. Gültigkeit

Geprüft wird jeder Wegpunkt gegen den davor; A zählt als 0 m / 0:00.

### 6.1 Zeit (`wpZeitGueltig()`, `wpGehoertZumLauf()`)

Gültig, wenn **getippt** und **streng größer** als die Zeit davor. Gleich
ist ungültig. Höchstens **`999:59,9`** ab A.

### 6.2 Strecke (`wpStreckeGueltig()`)

- **Nicht getippt:** immer gültig (reiner Zeit-Abschnitt).
- **Getippt:** streng größer als die Strecke davor – wobei die Strecke davor
  auch eine geerbte sein kann. Gleich ist ungültig: Wer dieselbe Zahl
  ausdrücklich tippt, hat sich vertippt; wer einen Zeit-Abschnitt will, lässt
  das Feld leer. Folge: In `ABSCHNITT` ist eine getippte `0` ungültig.
  Höchstens **`999,999 km`** ab A.

### 6.3 Was zählt

Eine Prüfung besteht aus den Wegpunkten ab B **bis zum ersten mit ungültiger
Zeit** (`aktiveWpAnzahl()`). Alles dahinter fällt aus dem Lauf. Eine leere
Prüfung hat null Wegpunkte.

### 6.4 Meldungen beim Tippen

Wortgleich auf Gerät und App. `X` ist der Buchstabe des Wegpunkts davor.

| Eingabeart | Zeit ungültig | Strecke ungültig |
|---|---|---|
| `AB A` | `nicht größer als X` | `nicht größer als X` |
| `ABSCHNITT` | `Abschnitt ist null` | `Strecke wird kleiner` |
| beide, über der Grenze | `höchstens 999:59,9` | `höchstens 999,999 km` |

Verletzt ein Wert beides, gewinnt die Grenze.

Einziger Unterschied, ohne Folgen: Über der Grenze hält das Gerät den
kleinsten zu großen Wert fest (`1000:00`, `1000,00 km`), die App zeigt den
getippten. Rot und gesperrt ist beides.

## 7. Datensatz, Datei und Übertragung

### 7.1 Aufbau

Ein Datensatz ist JSON in UTF-8:

```json
{
  "format": 1,
  "name": "Ennstal-Classic Tag 2",
  "geaendert": "2026-12-17T18:30:00Z",
  "pruefungen": [
    { "modus": "abA", "wegpunkte": [
        { "zeit": 300000, "strecke": 5000 },
        { "zeit": 720000, "strecke": null }
    ] },
    { "modus": "abA", "wegpunkte": [] },
    ...
  ]
}
```

| Feld | Regel |
|---|---|
| `format` | Ganze Zahl. Diese Fassung: **1**. |
| `name` | 1 bis 24 Zeichen, ohne Leerzeichen am Anfang und Ende. Erlaubt sind die druckbaren Zeichen von Latin-1 (`U+0020`–`U+007E`, `U+00A0`–`U+00FF`) – genau die, die ORAs Schrift hat; Umlaute also ja, Emojis nein. Die App nimmt andere Zeichen und ein 25. gar nicht erst an. |
| `geaendert` | Wahlfrei, ISO 8601. Für die Liste in der App; ORA wertet es nicht aus. |
| `pruefungen` | Genau **8** Einträge, der erste ist Prüfung 1. |
| `modus` | `"abA"` oder `"abschnitt"` – die Eingabeart dieser Prüfung. |
| `wegpunkte` | 0 bis 25 Einträge, der erste ist B. Nur die zählenden Wegpunkte (6.3), nichts dahinter. |
| `zeit` | Ganze Zahl, Millisekunden ab A, Vielfaches von 100. Höchstens `59 999 900` (= `999:59,9`). |
| `strecke` | Ganze Zahl, Meter ab A, oder `null` = nicht getippt (erbt den Wert davor). Höchstens `999 999` (= `999,999 km`). |

Unbekannte zusätzliche Felder werden **überlesen**, nicht abgelehnt. Das ist
nur für Beiwerk der App gedacht, wie `geaendert`. Alles, was auf ORA etwas
bewirken soll, folgt der Grundregel: `format` steigt, und die App schreibt
das neue Format erst, wenn die Firmware es kann. Sonst trüge jemand etwas ein, das ORA stillschweigend weglässt.

### 7.2 Annehmen oder ablehnen

ORA prüft beim Empfang **den ganzen Datensatz** und lehnt ihn **ganz** ab,
wenn auch nur eine Regel verletzt ist. Ein halber Datensatz wird nie
geschrieben. Was angenommen ist, wird erst nach `ÜBERNEHMEN` am Gerät
geschrieben (`APP_KONZEPT.md`, Übertragen); eine Ablehnung steht am Handy.
Die App prüft vor dem Senden nach denselben Regeln; maßgeblich
bleibt ORA. Ist der Datensatz leer oder steht darin ein roter Wegpunkt,
sendet die App nicht: Hinter einer roten Zeit fielen die Wegpunkte sonst
stillschweigend weg (6.3).

Gemeldet wird der **erste** Fehler in dieser Reihenfolge: Format, Aufbau,
Name, leerer Datensatz, dann Prüfung 1 bis 8, darin Wegpunkt B bis Z, darin
erst die Zeit, dann die Strecke.

| Code | Wann | Meldung |
|---|---|---|
| `FORMAT_UNBEKANNT` | `format` ist nicht 1 | Diese App ist neuer als ORA. ORA muss aktualisiert werden. |
| `AUFBAU` | kein JSON, Pflichtfeld fehlt, falscher Typ, nicht genau 8 Prüfungen, unbekannter `modus` | Die Daten sind beschädigt. Bitte noch einmal senden. |
| `NAME` | Name verletzt 7.1 | Der Name ist leer, zu lang oder enthält Zeichen, die ORA nicht darstellen kann. |
| `LEER` | keine einzige Prüfung hat einen Wegpunkt | Das Roadbook ist leer. |
| `ZU_VIELE_WEGPUNKTE` | mehr als 25 in einer Prüfung | Prüfung *p*: mehr als 25 Wegpunkte. |
| `ZEIT_RASTER` | `zeit` kein Vielfaches von 100 oder negativ | Prüfung *p*, Wegpunkt *W*: Zeit genauer als eine Zehntelsekunde. |
| `ZEIT_ZU_GROSS` | über der Grenze | Prüfung *p*, Wegpunkt *W*: Zeit über 999:59,9. |
| `ZEIT_NICHT_GROESSER` | 6.1 verletzt | Prüfung *p*, Wegpunkt *W*: Zeit nicht größer als *X*. |
| `STRECKE_RASTER` | `strecke` keine ganze Zahl | Prüfung *p*, Wegpunkt *W*: Strecke genauer als ein Meter. |
| `STRECKE_ZU_GROSS` | über der Grenze | Prüfung *p*, Wegpunkt *W*: Strecke über 999,999 km. |
| `STRECKE_NICHT_GROESSER` | 6.2 verletzt (auch: negativ, oder `0` bei B) | Prüfung *p*, Wegpunkt *W*: Strecke nicht größer als *X*. |

Dazu kommt eine Antwort, die nichts über den Datensatz sagt, und darum in
`testfaelle.json` fehlt: `BESETZT`, „ORA fragt schon. Weiter am Gerät.“, wenn
schon ein Roadbook auf die Bestätigung am Gerät wartet.

*p* ist die Nummer der Prüfung, *W* der Buchstabe des Wegpunkts, *X* der
Buchstabe davor.

Hinweis zur Reihenfolge im Wegpunkt: Für jeden Wegpunkt wird zuerst
`ZEIT_RASTER`, `ZEIT_ZU_GROSS`, `ZEIT_NICHT_GROESSER` geprüft, dann
`STRECKE_RASTER`, `STRECKE_ZU_GROSS`, `STRECKE_NICHT_GROESSER`.

### 7.3 Datei

Dateiname: der Name des Datensatzes, Zeichen, die in Dateinamen nicht gehen
(`/ \ : * ? " < > |`), durch `-` ersetzt, dazu `.ora.txt`. Beispiel:
`Ennstal-Classic Tag 2.ora.txt`. Inhalt wie 7.1.

`.txt`, obwohl JSON darin steht: Chrome auf Android gibt nur bestimmte
Dateiarten an andere Apps weiter, `.json` gehört nicht dazu. Mit `.json`
ginge das Teilen über WhatsApp dort nicht.

### 7.4 Link an ORA

```
http://192.168.4.1/empfang#<Datensatz>
```

`<Datensatz>` ist das JSON aus 7.1 als UTF-8, kodiert in **Base64url ohne
Auffüllzeichen** (RFC 4648 §5). Es steht hinter dem `#`, damit es nicht in
Server-Protokollen landet und keine Längengrenze für Anfragen trifft; die
Seite auf ORA liest es selbst aus und schickt es an die Firmware.

### 7.5 Rückweg: Roadbook von ORA holen

Solange am Gerät `VERBINDEN` offen ist, gibt ORA sein Roadbook heraus. Der
Weg führt über eine Datei, weil das iPhone einer Seite keinen Zugriff auf die
abgelegte App gibt.

| Adresse | Antwort |
|---|---|
| `http://192.168.4.1/holen` | Seite für das Handy: Name, Zahl der Prüfungen und Wegpunkte, Taste „Auf dem Handy sichern“ |
| `http://192.168.4.1/roadbook` | Die Datei selbst: Inhalt nach 7.1, Name nach 7.3, `Content-Type: text/plain; charset=utf-8`, `Content-Disposition: attachment` |

- **Was hinausgeht, muss die App annehmen** (7.2). Und: Was ORA übernommen
  hat, gibt es unverändert wieder aus, mit zwei Ausnahmen: `geaendert` fehlt,
  denn das Gerät hat keine Uhr. Und eine Prüfung ohne Wegpunkte kommt immer
  mit `modus` `abA` zurück, denn leere Prüfungen speichert ORA nicht.
- Ausgegeben werden die zählenden Wegpunkte (6.3), `strecke` als ganze Meter
  oder `null`, wenn nicht getippt.
- **Name:** der des geladenen Roadbooks. Ist es am Gerät eingetippt und hat
  keinen, heißt es `Vom Gerät`.
- **Kein Roadbook heraus** gibt es, wenn eine Strecke rot ist oder nichts
  eingetragen: `/holen` sagt dann „Erst Prüfung *p* am Gerät berichtigen.“
  bzw. „ORA ist leer.“, `/roadbook` antwortet mit 409 und demselben Satz.
  **Leer geht vor**, wie in 7.2: Hat keine Prüfung einen zählenden Wegpunkt,
  ist ORA leer, auch wenn irgendwo eine rote Strecke steht. Danach zählt die
  erste Prüfung mit einer roten Strecke, und zwar nur unter ihren zählenden
  Wegpunkten. Was hinter einer roten Zeit steht, zeigt auch das Gerät nicht
  an und geht nicht mit hinaus.
- Am Gerät ändert das Holen nichts, auch nicht den Merker „seit der letzten
  Übertragung geändert“.

### 7.6 Verbindung erkennen

Auf „An ORA senden“ und „Von ORA holen“ zeigt die App, ob das Handy gerade im
WLAN von ORA ist. Eine gewöhnliche Anfrage an `http://192.168.4.1` darf sie
dafür nicht stellen, Browser sperren das für Seiten mit `https`. Erlaubt ist
die Frage, die der Browser für Videogespräche an einen STUN-Server stellt
(RFC 8489), und die beantwortet ORA seit V26.12.20:

- ORA lauscht auf **UDP, Port 3478**, genau so lange, wie sein WLAN an ist.
- **Frage:** mindestens 20 Bytes, beginnt mit `00 01`, ab Byte 4 steht
  `21 12 A4 42`. Alles andere bleibt ohne Antwort.
- **Antwort, 32 Bytes:** `01 01 00 0C 21 12 A4 42`, dann die Bytes 8 bis 19
  der Frage unverändert, dann `00 20 00 08 00 01 6E 40 E1 12 A6 0D`.
  Sie geht an Adresse und Port, von denen die Frage kam.

Das Ende der Antwort bedeutet Adresse `192.0.2.79`, Port `20306`. Diese
Adresse gibt es im Internet nicht, daran erkennt die App ORA. Die echte
Adresse des Handys taugt nicht: Der Browser ließe die Antwort als doppelt weg.

- Verbunden ist, wer diese Antwort bekommt. Gefragt wird nur, solange einer
  der beiden Schirme offen ist, etwa jede zweite Sekunde. Eine einzelne
  ausgebliebene Antwort zählt nicht, erst die zweite hintereinander.
- Ohne Verbindung bietet die App das Senden nicht an. Hat „Aktualisieren“
  nichts gefunden, bleibt „Trotzdem senden“ als Ausweg für Handys, die die
  Frage nicht stellen dürfen.
- Am Gerät ändert die Frage nichts, auch nicht die Anzeige `verbunden`.

### 7.7 Direkt holen und senden

Seit V26.12.21. Ohne Seite von ORA und ohne Datei. 7.4 und 7.5 bleiben, für Handys, die das
hier nicht zulassen.

Der Weg ist derselbe wie in 7.6, nur stellt der Browser die Frage an einen
TURN-Server (RFC 8656) unter derselben Adresse, **UDP 3478**. In seinem
Benutzernamen steht, was die App will, in der zugeteilten Adresse steht die
Antwort. Je Antwort sind das 14 Bytes. Alle Zahlen: höchstwertiges Byte zuerst.

**Frage.** Beginnt mit `00 03`, ab Byte 4 `21 12 A4 42`, die Bytes 8 bis 19
sind die Kennung. Danach Felder: Art (2 Bytes), Länge (2 Bytes), Inhalt, auf
ein Vielfaches von 4 aufgefüllt. Gebraucht wird nur Feld `00 06`, der
Benutzername, höchstens 509 Zeichen. Eine Frage hat höchstens 640 Bytes. Was
nicht dazu passt, bleibt ohne Antwort.

**Antwort ohne Benutzername:** `01 13`, Länge, `21 12 A4 42`, Kennung,
Fehler 401 (`00 09`), `ora` als Bereich (`00 14`) und als Einmalwert
(`00 15`). Der Browser fragt danach von selbst noch einmal, mit Benutzername.

**Antwort mit Benutzername:** `01 03`, Länge, `21 12 A4 42`, Kennung, dann

| Feld | Inhalt |
|---|---|
| `00 16` | `00 02`, Port XOR `21 12`, dann 16 Bytes XOR (`21 12 A4 42` + Kennung). Die 16 Bytes sind `20 01` und die **14 Nutzbytes**, hinten mit 0 aufgefüllt. |
| `00 20` | fest `00 01 6E 40 E1 12 A6 0D` |
| `00 0D` | fest `00 00 02 58` |
| `00 08` | HMAC-SHA1 über alles davor, die Länge im Kopf schon mit diesem Feld gerechnet. Schlüssel ist MD5 von `<Benutzername>:ora:ora`. |

Der Port ist **20306**, bei einer Absage auf `H` **20307**. Beispiele Byte für
Byte stehen in `testfaelle.json`, Teil `funk`.

**Holen: `H<n>`** gibt das Stück *n* des Pakets, ab 0, je 14 Bytes. Das Paket:

| Bytes | Inhalt |
|---|---|
| 0–1 | Länge der Kurzform |
| 2–5 | CRC-32 der Kurzform (wie in zip) |
| ab 6 | die Kurzform |

| Kurzform | Inhalt |
|---|---|
| 1 Byte | `1`, Nummer dieser Form |
| 1 Byte, dann Name | Länge und Name in Latin-1. Hat das Roadbook am Gerät keinen, `Vom Gerät` (7.5). |
| 1 Byte | Eingabeart: Bit 0 steht für Prüfung 1, gesetzt heißt `abschnitt` |
| 8 Bytes | Zahl der zählenden Wegpunkte je Prüfung |
| je Wegpunkt 5 Bytes | 20 Bit Zeit in Zehntelsekunden, 20 Bit Strecke in Metern, beides ab A. Nicht getippte Strecke: `FFFFF`. |

Das sind höchstens 1041 Bytes, 75 Stücke. `H0` legt das Paket neu an, alle
anderen Stücke kommen aus demselben. Stimmt die Prüfsumme nicht, beginnt die
App von vorn. Was hinausgeht und wann nicht, sagt 7.5. Absage: `1` = ORA ist
leer, `2` und die Nummer der Prüfung = dort ist eine Strecke rot.

**Senden: `S<id>.<i>.<n>.<Text>`.** Der Text ist der Datensatz aus dem Link in
7.4, in *n* Stücke geteilt, höchstens 24, *i* ab 0. Jedes Stück außer dem
letzten hat genau 480 Zeichen. *id* sind vier Zeichen `a`–`z`, `0`–`9`, für
jedes Senden neue. Reihenfolge und Wiederholung sind egal. Ist das letzte
Stück da, prüft ORA den Datensatz **einmal**, genau wie bei `/empfang` (7.2).
Die Nutzbytes der Antwort:

| 1. Byte | heißt |
|---|---|
| `0` | es fehlen noch Stücke |
| `1` | angenommen, ORA fragt am Gerät |
| `2` | abgelehnt; dann Nummer des Codes nach der Tabelle in 7.2 (`FORMAT_UNBEKANNT` = 1), Prüfung, Buchstabe des Wegpunkts, sonst 0 |
| `3` | `BESETZT` |

Auf jedes Stück einer schon entschiedenen *id* kommt dieselbe Entscheidung
noch einmal, für die letzten vier. Auch `BESETZT` ist eine Entscheidung: Ein
neuer Versuch braucht eine neue *id*. Eine neue *id* verwirft ein angefangenes
Senden. Lässt sich der Text nicht entziffern, heißt es `2` mit `AUFBAU`.

- Ein Auftrag, der nicht passt, bleibt ohne Antwort: ein anderer Buchstabe,
  *n* über 24, *i* nicht kleiner als *n*, ein zu langes Stück, `H` über das
  Paket hinaus oder vor `H0`.
- Das Paket und das Empfangene hält ORA nur, solange sein WLAN an ist.
- Die App fragt höchstens fünf Stücke zugleich. Bleibt eine Antwort aus,
  fragt sie noch einmal, und klappt es gar nicht, nimmt sie den alten Weg.

## 8. Testfälle

`testfaelle.json` liegt neben dieser Datei und hat fünf Teile:

| Teil | prüft | wer prüft |
|---|---|---|
| `eingabe` | Schreibweisen (3): Tastenfolge → Millisekunden bzw. Meter | App, mit `test/index.html` |
| `bearbeiten` | Bearbeiten (4) und Gültigkeit (6): eine Folge von Schritten ab leerer Prüfung → Wegpunkte, was zählt, was rot ist | App, ebenso |
| `datensatz` | Annehmen und Ablehnen (7.2) | App vor dem Senden **und** ORA beim Empfang: ein Skript schickt jeden Fall übers WLAN an das echte Gerät und vergleicht Code und Meldung |
| `kurzform` | Datensatz ↔ Paket beim Holen (7.7) | App beim Lesen, ORA beim Schreiben |
| `funk` | Frage und Antwort Byte für Byte (7.6, 7.7) | ORA, mit einem Skript am Gerät |

Für `eingabe` und `bearbeiten` ist die Firmware die Vorlage, aus der die
Erwartungen stammen; am Gerät werden sie nicht automatisch geprüft, weil es
dafür keinen Zugang über WLAN gibt.

Jeder Erwartungswert wurde beim Schreiben gegen einen Nachbau der
Firmware-Funktionen nachgerechnet. Der Nachbau liegt bewusst **nicht** im
Repo – er wäre eine dritte Abschrift.

## 9. Befunde beim Herauslesen

Was hier steht, ist **keine Regel**, sondern fiel beim Herauslesen auf. Es
gehört auf die Liste in `ABGLEICH.md`, nicht stillschweigend in den Code –
gebaut wird erst nach Freigabe.

1. **Strecke mit mehr als drei Nachkommastellen.** `eingabeMeter()` nimmt
   bis zu acht an: `1,2345` ergibt 1234,5 m. Angezeigt wird auf den Meter
   gerundet, gerechnet mit dem Bruchteil. Kein Roadbook druckt Bruchteile
   eines Meters. Dazu kommt: Das Gerät rechnet in `float`, die App in
   doppelter Genauigkeit – nur ganze Meter sind auf beiden Seiten exakt
   gleich. **Entschieden:** höchstens drei Nachkommastellen (3.2).
   **Am Gerät gebaut** in V26.12.10, ABGLEICH.md 65.
2. **Überlauf bei langer Zeit.** Neun Ziffern ohne Doppelpunkt
   (`999999999`) ergeben rund 10 Millionen Minuten; `eingabeUebernehmen()`
   rechnet in `int32_t` und läuft über. Ebenso bei sehr langer Strecke
   (`float` verliert ab 16 777 km die Meter). **Entschieden:** Grenzen
   aus 6.1 und 6.2, beim Tippen rot. **Am Gerät gebaut** in
   V26.12.10, ABGLEICH.md 66 (Zeit) und 67 (Strecke).
3. ~~Nach dem Entfernen erbt nichts mehr.~~ **Am Gerät behoben** in V26.12.5
   (ABGLEICH.md 59), die Regel steht in 4.3.
4. ~~Zwei Antworten auf „zählt B?“.~~ **Am Gerät behoben** in V26.12.10:
   `wpGehoertZumLauf()` fragt jetzt `wpZeitGueltig()`, für B wie für alle
   (ABGLEICH.md 66).
5. **Rote Strecke schlüpfte durch.** Über den Pfeil zurück und `FERTIG` kam
   man mit einer roten Strecke hinaus, und der Lauf fuhr sie mit. **Am Gerät
   behoben** in V26.12.10 (ABGLEICH.md 68): Die Strecke bleibt im Roadbook
   rot und sperrt den Start. Die App sperrt ebenso das Weitergeben (7.2), und
   ORA gibt so ein Roadbook nicht heraus (7.5).
6. **Meldung mit `oe`.** Das Gerät schreibt `nicht groesser als`, obwohl
   die Plex-Schrift Umlaute kann. **Entschieden** (2026-12-22): `größer`,
   wie in 6.4. **Am Gerät gebaut** in V26.12.10, ABGLEICH.md 69.
