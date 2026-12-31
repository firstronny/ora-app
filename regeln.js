// Die Regeln der ORA-App. Umsetzung von REGELWERK.md, sonst nichts: kein
// Bildschirm, kein Speicher. Jede Regel steht genau einmal hier, die Schirme
// fragen sie ab und rechnen nicht selbst.
//
// Die Firmware gibt vor, was die App hoechstens darf (REGELWERK 0).
// Geprueft wird gegen testfaelle.json, siehe test/.
//
// Eine Pruefung ist { modus, wegpunkte }. wegpunkte beginnt bei B und reicht
// bis zum letzten Wegpunkt mit einem getippten Feld. Jeder Wegpunkt ist
// { zeit, strecke, zeitGetippt, streckeGetippt }, Werte immer ab A, in
// Millisekunden und Metern. Was dahinter kommt, erbt und steht nicht da.

export const FORMAT = 1;
export const PRUEFUNGEN = 8;
export const WEGPUNKTE = 25;
export const NAME_MAX = 24;
export const ZEIT_MAX = 59999900;      // 999:59,9
export const STRECKE_MAX = 999999;     // 999,999 km
const ZEICHEN_MAX = 9;
const KOMMASTELLEN = 3;

export const buchstabe = (i) => String.fromCharCode(66 + i);        // 0 -> B
export const davor = (i) => String.fromCharCode(65 + i);            // 0 -> A

// --- 3. Schreibweisen ------------------------------------------------------
// Der Puffer haelt das Komma als ',', die Taste ist fuer beide Trenner dieselbe.

export function trenner(feld, puffer) {
  const komma = puffer.includes(',');
  if (feld === 'strecke') return komma ? null : ',';
  if (!puffer.includes(':')) return ':';
  return komma ? null : ',';
}

function zifferPasst(feld, puffer) {
  if (puffer.length >= ZEICHEN_MAX) return false;
  const k = puffer.indexOf(',');
  if (k < 0) return true;
  return puffer.length - k - 1 < (feld === 'zeit' ? 1 : KOMMASTELLEN);
}

// Naechster Puffer, oder null, wenn die Taste nichts annimmt. taste ist eine
// Ziffer oder 'trenner'.
export function druecken(feld, puffer, taste) {
  if (taste !== 'trenner') return zifferPasst(feld, puffer) ? puffer + taste : null;
  const t = puffer.length < ZEICHEN_MAX ? trenner(feld, puffer) : null;
  return t ? puffer + t : null;
}

export function millis(puffer) {
  const [vorn, zehntel = ''] = puffer.split(',');
  const z = Number(zehntel || 0) * 100;
  const dp = vorn.indexOf(':');
  if (dp < 0) {
    // Von rechts gefuellt wie an der Mikrowelle; ueber 59 wird weitergetragen.
    const n = Number(vorn || 0);
    return (Math.floor(n / 100) * 60 + (n % 100)) * 1000 + z;
  }
  return (Number(vorn.slice(0, dp) || 0) * 60 + Number(vorn.slice(dp + 1) || 0)) * 1000 + z;
}

export function meter(puffer) {
  const k = puffer.indexOf(',');
  if (k < 0) return Number(puffer || 0);
  // Ueber Ziffern statt ueber Bruchzahlen, damit 0,78 genau 780 ergibt.
  return Number(puffer.slice(0, k) || 0) * 1000 + Number(puffer.slice(k + 1).padEnd(3, '0'));
}

// --- 4. Bearbeiten ---------------------------------------------------------
// Alle geben eine neue Pruefung zurueck und lassen die alte, wie sie ist.

export const leerePruefung = () => ({ modus: 'abA', wegpunkte: [] });

const NULLPUNKT = { zeit: 0, strecke: 0 };
const geerbt = (v) => ({ zeit: v.zeit, strecke: v.strecke, zeitGetippt: false, streckeGetippt: false });

function voll(p) {
  const w = p.wegpunkte.map((x) => ({ ...x }));
  while (w.length < WEGPUNKTE) w.push(geerbt(w[w.length - 1] ?? NULLPUNKT));
  return w;
}

function kurz(p, w) {
  let n = w.length;
  while (n > 0 && !w[n - 1].zeitGetippt && !w[n - 1].streckeGetippt) n--;
  return { ...p, wegpunkte: w.slice(0, n) };
}

// Der Wegpunkt i, auch der eine leere hinter dem letzten.
export const wegpunkt = (p, i) => p.wegpunkte[i] ?? geerbt(p.wegpunkte[p.wegpunkte.length - 1] ?? NULLPUNKT);
export const vorgaenger = (p, i) => (i > 0 ? wegpunkt(p, i - 1) : NULLPUNKT);

function setzen(p, i, feld, wert, getippt) {
  const w = voll(p);
  const d = wert - w[i][feld];
  for (let k = i; k < w.length; k++) w[k][feld] = Math.max(0, w[k][feld] + d);
  w[i][feld + 'Getippt'] = getippt;
  return kurz(p, w);
}

export function tippen(p, i, feld, puffer) {
  if (!puffer) return p;
  const basis = p.modus === 'abschnitt' ? vorgaenger(p, i)[feld] : 0;
  return setzen(p, i, feld, basis + (feld === 'zeit' ? millis(puffer) : meter(puffer)), true);
}

export const leeren = (p, i, feld) => setzen(p, i, feld, vorgaenger(p, i)[feld], false);

export function entfernen(p, i) {
  const w = voll(p);
  w.splice(i, 1);
  w.push(geerbt(NULLPUNKT));
  for (let k = i; k < w.length; k++) {
    const v = k > 0 ? w[k - 1] : NULLPUNKT;
    if (!w[k].zeitGetippt) w[k].zeit = v.zeit;
    if (!w[k].streckeGetippt) w[k].strecke = v.strecke;
  }
  return kurz(p, w);
}

// --- 5. Darstellung --------------------------------------------------------

export function zeitText(ms) {
  const s = Math.floor(ms / 1000);
  const z = Math.floor((ms % 1000) / 100);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${z ? ',' + z : ''}`;
}

export const streckeText = (m) => `${(m / 1000).toFixed(m >= 100000 ? 2 : 3).replace('.', ',')} km`;

export function schnittText(m, ms) {
  return m > 0 && ms > 0 ? `${((m / ms) * 3600).toFixed(1).replace('.', ',')} km/h` : '---';
}

// --- 6. Gueltigkeit --------------------------------------------------------

export function zeitGueltig(p, i) {
  const w = wegpunkt(p, i);
  return w.zeitGetippt && w.zeit <= ZEIT_MAX && w.zeit > vorgaenger(p, i).zeit;
}

export function streckeGueltig(p, i) {
  const w = wegpunkt(p, i);
  return !w.streckeGetippt || (w.strecke <= STRECKE_MAX && w.strecke > vorgaenger(p, i).strecke);
}

export const gueltig = (p, i) => zeitGueltig(p, i) && streckeGueltig(p, i);

export function unberuehrt(p, i) {
  const w = wegpunkt(p, i);
  return !w.zeitGetippt && !w.streckeGetippt;
}

export function zaehlt(p) {
  let n = 0;
  while (n < p.wegpunkte.length && zeitGueltig(p, n)) n++;
  return n;
}

// Der Satz neben einem roten Feld, oder null, wenn es gilt.
export function meldung(p, i, feld) {
  const zeit = feld === 'zeit';
  if (zeit ? zeitGueltig(p, i) : streckeGueltig(p, i)) return null;
  if (wegpunkt(p, i)[feld] > (zeit ? ZEIT_MAX : STRECKE_MAX)) {
    return zeit ? 'höchstens 999:59,9' : 'höchstens 999,999 km';
  }
  if (p.modus === 'abschnitt') return zeit ? 'Abschnitt ist null' : 'Strecke wird kleiner';
  return `nicht größer als ${davor(i)}`;
}

export function rote(p) {
  const r = [];
  p.wegpunkte.forEach((_, i) => {
    for (const feld of ['zeit', 'strecke']) {
      const m = meldung(p, i, feld);
      if (m) r.push({ wp: buchstabe(i), feld, meldung: m });
    }
  });
  return r;
}

// --- 7. Name, Datensatz, Datei ---------------------------------------------

const nichtDarstellbar = /[^\u0020-\u007E\u00A0-\u00FF]/g;

// Fuer das Eingabefeld: Handytastaturen setzen gern typografische Zeichen.
// Die werden ersetzt, was ORA nicht darstellen kann, faellt weg.
export function nameSaeubern(text) {
  return text.normalize('NFC')
    .replace(/[\u2018\u2019\u201A]/g, "'").replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2010-\u2015]/g, '-').replace(nichtDarstellbar, '').slice(0, NAME_MAX);
}

export function nameGueltig(name) {
  return name.length >= 1 && name.length <= NAME_MAX && name === name.trim()
    && name === name.replace(nichtDarstellbar, '');
}

const nein = (code, text, pruefung, wp) => ({
  ergebnis: 'abgelehnt', code, meldung: text,
  ...(pruefung && { pruefung }), ...(wp && { wegpunkt: wp }),
});
const istObjekt = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);

function aufbauStimmt(d) {
  return typeof d.name === 'string' && Array.isArray(d.pruefungen) && d.pruefungen.length === PRUEFUNGEN
    && d.pruefungen.every((p) => istObjekt(p) && (p.modus === 'abA' || p.modus === 'abschnitt')
      && Array.isArray(p.wegpunkte) && p.wegpunkte.every((w) => istObjekt(w)
        && typeof w.zeit === 'number' && (w.strecke === null || typeof w.strecke === 'number')));
}

// Prueft einen Datensatz als Text (REGELWERK 7.2), der erste Fehler gewinnt.
export function datensatzPruefen(text) {
  let d = null;
  try { d = JSON.parse(text); } catch { /* kein JSON: faellt unten durch */ }
  const kaputt = nein('AUFBAU', 'Die Daten sind beschädigt. Bitte noch einmal senden.');
  if (!istObjekt(d) || !Number.isInteger(d.format)) return kaputt;
  if (d.format !== FORMAT) return nein('FORMAT_UNBEKANNT', 'Diese App ist neuer als ORA. ORA muss aktualisiert werden.');
  if (!aufbauStimmt(d)) return kaputt;
  if (!nameGueltig(d.name)) {
    return nein('NAME', 'Der Name ist leer, zu lang oder enthält Zeichen, die ORA nicht darstellen kann.');
  }
  if (d.pruefungen.every((p) => p.wegpunkte.length === 0)) return nein('LEER', 'Das Roadbook ist leer.');
  for (const [k, p] of d.pruefungen.entries()) {
    const nr = k + 1;
    if (p.wegpunkte.length > WEGPUNKTE) return nein('ZU_VIELE_WEGPUNKTE', `Prüfung ${nr}: mehr als ${WEGPUNKTE} Wegpunkte.`, nr);
    let zeit = 0;
    let strecke = 0;
    for (const [i, w] of p.wegpunkte.entries()) {
      const fehler = (code, was) => nein(code, `Prüfung ${nr}, Wegpunkt ${buchstabe(i)}: ${was}.`, nr, buchstabe(i));
      if (!Number.isInteger(w.zeit) || w.zeit < 0 || w.zeit % 100) return fehler('ZEIT_RASTER', 'Zeit genauer als eine Zehntelsekunde');
      if (w.zeit > ZEIT_MAX) return fehler('ZEIT_ZU_GROSS', 'Zeit über 999:59,9');
      if (w.zeit <= zeit) return fehler('ZEIT_NICHT_GROESSER', `Zeit nicht größer als ${davor(i)}`);
      if (w.strecke !== null) {
        if (!Number.isInteger(w.strecke)) return fehler('STRECKE_RASTER', 'Strecke genauer als ein Meter');
        if (w.strecke > STRECKE_MAX) return fehler('STRECKE_ZU_GROSS', 'Strecke über 999,999 km');
        if (w.strecke <= strecke) return fehler('STRECKE_NICHT_GROESSER', `Strecke nicht größer als ${davor(i)}`);
        strecke = w.strecke;
      }
      zeit = w.zeit;
    }
  }
  return { ergebnis: 'angenommen' };
}

// Roadbook der App -> Text der Datei. Nur fuer Roadbooks ohne Hindernis.
// einzug 0 laesst die Zeilenumbrueche weg, fuer den Link.
export function zuDatensatz(rb, einzug = 1) {
  return JSON.stringify({
    format: FORMAT, name: rb.name, geaendert: rb.geaendert,
    pruefungen: rb.pruefungen.map((p) => ({
      modus: p.modus,
      wegpunkte: p.wegpunkte.map((w) => ({ zeit: w.zeit, strecke: w.streckeGetippt ? w.strecke : null })),
    })),
  }, null, einzug);
}

const ORA = 'http://192.168.4.1';
export const ORA_HOLEN = `${ORA}/holen`;

// Das Roadbook, wie es an ORA geht (REGELWERK 7.4): Base64url ohne
// Auffuellzeichen. Nur fuer Roadbooks ohne Hindernis.
export function oraPaket(rb) {
  const bytes = new TextEncoder().encode(zuDatensatz(rb, 0));
  const b = btoa(Array.from(bytes, (x) => String.fromCharCode(x)).join(''));
  return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const oraLink = (rb) => `${ORA}/empfang#${oraPaket(rb)}`;

// Die Kurzform, in der ORA sein Roadbook direkt herausgibt (REGELWERK 7.7),
// -> Datensatz als Text, oder null. Geprueft wird er wie jeder andere.
export function ausKurzform(bytes) {
  let i = 0;
  const zahl = (n) => { let x = 0; for (; n > 0; n--) x = x * 256 + (bytes[i++] ?? NaN); return x; };
  if (zahl(1) !== 1) return null;
  const name = Array.from({ length: zahl(1) || 0 }, () => String.fromCharCode(zahl(1))).join('');
  const abschnitt = zahl(1);
  const anzahl = Array.from({ length: PRUEFUNGEN }, () => zahl(1));
  const pruefungen = anzahl.map((n, k) => ({
    modus: (abschnitt >> k) & 1 ? 'abschnitt' : 'abA',
    wegpunkte: Array.from({ length: n || 0 }, () => {
      const w = zahl(5);
      const strecke = w % 0x100000;
      return { zeit: Math.floor(w / 0x100000) * 100, strecke: strecke === 0xFFFFF ? null : strecke };
    }),
  }));
  return i === bytes.length && !anzahl.some(Number.isNaN) ? JSON.stringify({ format: FORMAT, name, pruefungen }) : null;
}

// Steht dasselbe drin? Die Eingabeart einer leeren Pruefung zaehlt nicht, die
// speichert ORA nicht (REGELWERK 7.5).
export function gleicherInhalt(a, b) {
  const kern = (rb) => JSON.stringify(JSON.parse(zuDatensatz(rb, 0)).pruefungen.map((p) => (p.wegpunkte.length ? p : null)));
  return kern(a) === kern(b);
}

// Text einer angenommenen Datei -> Name, Zeitstempel, Pruefungen.
export function ausDatensatz(text) {
  const d = JSON.parse(text);
  const t = typeof d.geaendert === 'string' ? Date.parse(d.geaendert) : NaN;
  return {
    name: d.name,
    geaendert: new Date(Number.isNaN(t) ? Date.now() : t).toISOString(),
    pruefungen: d.pruefungen.map((p) => {
      let strecke = 0;
      return {
        modus: p.modus,
        wegpunkte: p.wegpunkte.map((w) => {
          strecke = w.strecke ?? strecke;
          return { zeit: w.zeit, strecke, zeitGetippt: true, streckeGetippt: w.strecke !== null };
        }),
      };
    }),
  };
}

// Was dem Weitergeben im Weg steht, in Worten - oder null. Eine rote Zeit
// wuerde alles dahinter stillschweigend abschneiden (REGELWERK 7.2).
export function hindernis(rb) {
  const k = rb.pruefungen.findIndex((p) => rote(p).length > 0);
  if (k >= 0) return `Erst Prüfung ${k + 1} berichtigen`;
  if (rb.pruefungen.every((p) => p.wegpunkte.length === 0)) return 'Noch kein Wegpunkt eingetragen';
  return null;
}

export const dateiname = (name) => `${name.replace(/[/\\:*?"<>|]/g, '-')}.ora.txt`;
