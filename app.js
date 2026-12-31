// Die Schirme der ORA-App. Entwurf: Canvas "ORA-App - Entwurf der Schirme".
// Gerechnet und geprueft wird nur in regeln.js, gespeichert nur in speicher.js.
import * as R from './regeln.js';
import * as S from './speicher.js';
import { oraDa, vonOra, anOra, erschoepft } from './verbindung.js';

// --- Bausteine -------------------------------------------------------------
// Texte kommen nur als Textknoten auf den Schirm, nie als HTML: Namen stehen
// auch in Dateien, die jemand anderes geschickt hat.

function h(art, eigenschaften, ...kinder) {
  const e = document.createElement(art);
  for (const [k, w] of Object.entries(eigenschaften ?? {})) {
    if (w === null || w === undefined || w === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), w);
    else e.setAttribute(k, w === true ? '' : w);
  }
  e.append(...kinder.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

function bild(klasse, breite, hoehe, inhalt) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `0 0 ${breite} ${hoehe}`);
  s.setAttribute('class', klasse);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = inhalt;                      // nur feste Zeichnungen von hier
  return s;
}
const pfeil = (links) => bild('pfeil', 24, 24, `<path d="${links ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'}"/>`);
const punkte = () => bild('punkte', 24, 24, '<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>');

const taste = (text, bei, klasse = '', mehr) => h('button', { type: 'button', class: `taste ${klasse}`, onclick: bei, ...mehr }, text);
const zurueckTaste = (text, ziel) => h('button', { type: 'button', class: 'zurueck', onclick: () => hinauf(ziel) }, pfeil(true), text);
const kopf = (...k) => h('header', null, ...k);
const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const wegpunkteText = (n) => anzahl(n, 'Wegpunkt', 'Wegpunkte');

function inhaltText(rb) {
  const belegt = rb.pruefungen.filter((p) => p.wegpunkte.length);
  if (!belegt.length) return 'noch leer';
  return `${anzahl(belegt.length, 'Prüfung', 'Prüfungen')}, ${wegpunkteText(belegt.reduce((n, p) => n + p.wegpunkte.length, 0))}`;
}

function datumText(iso) {
  const d = new Date(iso);
  const tag = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const vor = Math.round((tag(new Date()) - tag(d)) / 86400000);
  const uhr = d.toLocaleTimeString('de', { hour: '2-digit', minute: '2-digit' });
  if (vor === 0) return `heute, ${uhr}`;
  if (vor === 1) return `gestern, ${uhr}`;
  const jahr = d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
  return d.toLocaleDateString('de', { day: 'numeric', month: 'long', ...jahr });
}

// --- Wege ------------------------------------------------------------------
// Der Ort steht hinter dem #, damit die Zurueck-Geste von Android dasselbe
// tut wie der Pfeil oben links.

const wurzel = document.getElementById('app');
const rollstand = {};
let leiste = null;       // { ort, text, zurueck } - "Rueckgaengig" unten
let tastatur = null;     // Tastatur am PC, nur auf dem Wegpunkt-Schirm
let sperre = 0;
let neueFassung = false; // liegt bereit, wird in der Uebersicht uebernommen
const ort = () => location.hash || '#/';
const tiefe = () => history.state?.tiefe ?? 0;

// Der zweite Tipp eines Doppeltipps gehoert dem Schirm, auf dem der erste
// sass. Ohne das traf er, was danach an derselben Stelle steht: Die Rueckfrage
// zum Loeschen liegt genau unter dem Finger. Verschluckt wird nur, was gleich
// danach und an derselben Stelle kommt. Von Wegpunkt zu Wegpunkt gilt es
// nicht, dort blaettert man so.
const DOPPELT_MS = 400;
const DOPPELT_PX = 40;
let tipp = { x: -999, y: -999, um: -9999 };
let wechsel = null;
let verschluckt = false;
const schirmWechselt = () => { wechsel = { x: tipp.x, y: tipp.y, um: performance.now() }; };
addEventListener('pointerdown', (e) => {
  verschluckt = Boolean(wechsel) && performance.now() - wechsel.um < DOPPELT_MS
    && Math.hypot(e.clientX - wechsel.x, e.clientY - wechsel.y) < DOPPELT_PX;
  tipp = { x: e.clientX, y: e.clientY, um: performance.now() };
  if (verschluckt) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
addEventListener('click', (e) => {
  // Der Klick, der zum verschluckten Tipp gehoert. Spaeter ist es ein anderer.
  if (verschluckt && performance.now() - tipp.um < 1000) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);

function gehe(ziel) {
  schirmWechselt();
  rollstand[ort()] = scrollY;
  history.pushState({ tiefe: tiefe() + 1 }, '', ziel);
  zeichnen();
  scrollTo(0, 0);
}
function ersetze(ziel) {
  history.replaceState({ tiefe: tiefe() }, '', ziel);
  zeichnen();
  scrollTo(0, 0);
}

// history.back() wirkt erst einen Augenblick spaeter. Bis dahin nimmt der alte
// Schirm nichts mehr an, sonst zaehlt ein Doppeltipp zweimal.
function hinauf(ziel) {
  schirmWechselt();
  if (tiefe() === 0) { ersetze(ziel); return; }
  wurzel.inert = true;
  clearTimeout(sperre);
  sperre = setTimeout(() => { wurzel.inert = false; }, 1000);   // falls der Wechsel ausbleibt
  for (const d of document.querySelectorAll('dialog')) d.remove();
  tastatur = null;
  history.back();
}

function zeichnen() {
  for (const d of document.querySelectorAll('dialog')) d.remove();
  tastatur = null;
  if (nurInstallieren()) {
    if (neueFassung) { location.reload(); return; }
    wurzel.replaceChildren(installieren());
    wurzel.inert = false;
    return;
  }
  if (leiste && leiste.ort !== ort()) leiste = null;
  const [, was, id, nr, wp] = ort().split('/');
  if (was !== 'holen' && nr !== 'senden') { runde++; lage = LEER; }
  else if (lage.ort !== ort()) { lage = { ...LEER, ort: ort() }; beobachten(); }
  let schirm = null;
  if (was === 'neu') schirm = neuesRoadbook();
  else if (was === 'hilfe') schirm = hilfe();
  else if (was === 'holen') schirm = holen();
  else if (was === 'r') {
    const rb = S.lesen(id);
    const k = Number(nr) - 1;
    if (rb && !nr) schirm = roadbook(rb);
    else if (rb && nr === 'senden') schirm = senden(rb);
    else if (rb?.pruefungen[k] && !wp) schirm = pruefung(rb, k);
    else if (rb?.pruefungen[k]) schirm = wegpunkt(rb, k, wp.charCodeAt(0) - 66);
  }
  if (!schirm) {
    // Nicht ueber ersetze(): Browser ignorieren replaceState, wenn es zu oft
    // kommt, und dann riefen sich die beiden endlos gegenseitig.
    if (ort() !== '#/') { leiste = null; history.replaceState({ tiefe: tiefe() }, '', '#/'); }
    if (neueFassung) { location.reload(); return; }
    schirm = roadbooks();
  }
  wurzel.replaceChildren(schirm);
  wurzel.inert = false;
}

// --- Aendern ---------------------------------------------------------------

function sichern(rb) {
  try {
    S.schreiben({ ...rb, geaendert: new Date().toISOString() });
    return true;
  } catch {
    hinweis('Nicht gespeichert', 'Der Speicher dieses Handys ist voll oder gesperrt. Die letzte Änderung ist nicht gesichert.');
    return false;
  }
}

function pruefungSetzen(rb, k, p) {
  rb.pruefungen[k] = p;
  return sichern(rb);
}

// Aendern mit "Rueckgaengig" unten auf dem Schirm der Pruefung. Gemeldet wird
// nur, was auch gespeichert ist; sonst bliebe der Fehler ungesehen.
function mitRueckgaengig(rb, k, neu, text) {
  const vorher = rb.pruefungen[k];
  if (!pruefungSetzen(rb, k, neu)) { rb.pruefungen[k] = vorher; return false; }
  leiste = {
    ort: `#/r/${rb.id}/${k + 1}`, text,
    zurueck: () => { if (pruefungSetzen(rb, k, vorher)) { leiste = null; zeichnen(); } },
  };
  return true;
}

const nameVergeben = (name, ausser) => S.alle().some((r) => r.name === name && r.id !== ausser);

function freierName(name) {
  for (let n = 2; ; n++) {
    const zusatz = ` (${n})`;
    const neu = name.slice(0, R.NAME_MAX - zusatz.length).trimEnd() + zusatz;
    if (!nameVergeben(neu)) return neu;
  }
}

// --- Blaetter von unten ----------------------------------------------------

function blatt(titel, ...inhalt) {
  schirmWechselt();
  const d = h('dialog', { class: 'blatt', 'aria-label': titel }, h('h2', null, titel), ...inhalt);
  // Daneben getippt? Luecken und Rand gehoeren auch zum dialog, darum zaehlt
  // die Stelle und nicht nur das Ziel.
  d.addEventListener('click', (e) => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right)) weg(d);
  });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
const weg = (d) => { schirmWechselt(); d.close(); d.remove(); };
const zu = (e) => weg(e.currentTarget.closest('dialog'));
const hinweis = (titel, text) => blatt(titel, h('p', null, text), taste('Schließen', zu, 'rahmen'));

function menue(rb) {
  const grund = R.hindernis(rb);
  const punkt = (text, unter, bei, aus) => h('button', { type: 'button', class: 'punkt', disabled: aus, onclick: (e) => { zu(e); bei(); } },
    text, unter && h('small', null, unter));
  blatt(rb.name,
    punkt('Teilen', grund ?? 'als Datei, etwa über WhatsApp oder Mail', () => teilen(rb), Boolean(grund)),
    punkt('Umbenennen', null, () => umbenennen(rb)),
    punkt('Kopieren', null, () => {
      const kopie = { ...rb, id: S.neueId(), name: freierName(rb.name) };
      if (!sichern(kopie)) return;
      if (ort() === '#/') zeichnen(); else ersetze(`#/r/${kopie.id}`);
      umbenennen(kopie);          // gleich einen Namen geben, der etwas sagt
    }),
    punkt('Löschen', 'fragt vorher nach', () => loeschenFragen(rb)),
    taste('Schließen', zu, 'rahmen leise'));
}

function loeschenFragen(rb) {
  blatt(`${rb.name} löschen?`,
    h('p', null, `${inhaltText(rb)}. Das lässt sich nicht rückgängig machen.`),
    h('p', null, 'Auf ORA ändert sich dadurch nichts.'),
    taste('Löschen', () => { S.loeschen(rb.id); if (ort() === '#/') zeichnen(); else hinauf('#/'); }, 'rahmen amber'),
    taste('Behalten', zu));
}

// Namensfeld fuer Anlegen und Umbenennen. fertig(name) bekommt nur gueltige.
function namensfeld(wert, knopf, fertig, id) {
  const eingabe = h('input', { id: 'name', type: 'text', value: wert, maxlength: R.NAME_MAX, autocomplete: 'off', enterkeyhint: 'done' });
  const stand = h('p', { class: 'stand', 'aria-live': 'polite' });
  const los = h('button', { type: 'submit', class: 'taste' }, knopf);
  // setztZusammen: Android-Tastaturen bauen jedes Wort erst zusammen. Solange
  // nicht ins Feld eingreifen, Zaehler und Taste aber mitfuehren.
  const pruefen = (setztZusammen) => {
    const sauber = R.nameSaeubern(eingabe.value);
    if (sauber !== eingabe.value && !setztZusammen) {
      const stelle = Math.max(0, eingabe.selectionStart - (eingabe.value.length - sauber.length));
      eingabe.value = sauber;
      eingabe.setSelectionRange(stelle, stelle);
    }
    const name = sauber.trim().replace(/ {2,}/g, ' ');
    const doppelt = nameVergeben(name, id);
    stand.textContent = doppelt ? 'Diesen Namen gibt es schon.' : `${sauber.length} von ${R.NAME_MAX} Zeichen. ORA zeigt ihn auch an.`;
    stand.classList.toggle('rot', doppelt);
    los.disabled = !R.nameGueltig(name) || doppelt;
    return name;
  };
  eingabe.addEventListener('input', (e) => pruefen(e.isComposing));
  eingabe.addEventListener('compositionend', () => pruefen(false));
  const form = h('form', {
    class: 'name',
    onsubmit: (e) => { e.preventDefault(); const name = pruefen(false); if (!los.disabled) fertig(name); },
  }, h('label', { for: 'name' }, 'Name der Rallye oder des Tages'), eingabe, stand, los);
  pruefen(false);
  return form;
}

function umbenennen(rb) {
  const d = blatt('Name des Roadbooks', namensfeld(rb.name, 'Übernehmen', (name) => {
    if (sichern({ ...rb, name })) { weg(d); zeichnen(); }
  }, rb.id), taste('Abbrechen', zu, 'rahmen leise'));
  d.querySelector('input').focus();
}

// --- Teilen und Oeffnen ----------------------------------------------------

async function teilen(rb) {
  // .txt und nicht .json: Android gibt nur bestimmte Dateiarten an andere
  // Apps weiter, und .json ist nicht dabei (REGELWERK 7.3).
  const datei = new File([R.zuDatensatz(rb)], R.dateiname(rb.name), { type: 'text/plain' });
  if (navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return; } catch (e) {
      if (e.name === 'AbortError') return;    // selbst abgebrochen
    }
  }
  const a = h('a', { href: URL.createObjectURL(datei), download: datei.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

function dateiOeffnen() {
  // Eingehaengt, weil Safari ein loses Feld waehrend der Auswahl wegraeumen
  // kann. Ein liegengebliebenes raeumt der naechste Aufruf weg.
  document.getElementById('dateiwahl')?.remove();
  const wahl = h('input', { id: 'dateiwahl', type: 'file', hidden: true, accept: '.txt,.json,text/plain,application/json' });
  document.body.append(wahl);
  wahl.addEventListener('change', async () => {
    try { await annehmen(await wahl.files[0].text()); } catch { hinweis('Nicht geöffnet', 'Die Datei lässt sich nicht lesen.'); }
  });
  wahl.click();
}

function annehmen(text, vomGeraet = false) {
  const p = R.datensatzPruefen(text);
  if (p.ergebnis !== 'angenommen') {
    // Diese beiden Saetze sprechen beim Empfang auf ORA, hier passt anderes.
    const eigene = {
      AUFBAU: 'Das ist kein Roadbook für ORA, oder die Datei ist beschädigt.',
      FORMAT_UNBEKANNT: 'Die Datei kommt von einer neueren Fassung der App. Bitte die App mit Internet einmal neu öffnen.',
    };
    hinweis('Nicht geöffnet', eigene[p.code] ?? p.meldung);
    return;
  }
  const neu = R.ausDatensatz(text);
  const ablegen = (rb) => {
    try { S.schreiben(rb); } catch { hinweis('Nicht gespeichert', 'Der Speicher dieses Handys ist voll oder gesperrt.'); return; }
    abgelegt(rb);
  };
  const alt = S.alle().find((r) => r.name === neu.name);
  if (!alt) { ablegen({ ...neu, id: S.neueId() }); return; }
  // Unveraendert zurueck vom Geraet: nichts zu fragen, es ist schon da.
  if (vomGeraet && R.gleicherInhalt(alt, neu)) { abgelegt(alt, true); return; }
  blatt('Dieses Roadbook gibt es schon',
    h('p', null, `${neu.name} ist schon in der App, geändert ${datumText(alt.geaendert)}. ${vomGeraet ? 'Auf ORA steht etwas anderes.' : `Die Datei ist von ${datumText(neu.geaendert)}.`}`),
    taste('Beide behalten', () => ablegen({ ...neu, id: S.neueId(), name: freierName(neu.name) })),
    taste(vomGeraet ? 'Durch das von ORA ersetzen' : 'Durch die Datei ersetzen', () => ablegen({ ...neu, id: alt.id }), 'rahmen'),
    taste('Abbrechen', zu, 'rahmen leise'));
}
// Nach dem Holen nicht gleich ins Roadbook: Dort steht "An ORA senden", und
// eben kam es von dort. Erst bestaetigen, wo es liegt.
function abgelegt(rb, schonDa = false) {
  if (ort() !== '#/holen') { gehe(`#/r/${rb.id}`); return; }
  schirmWechselt();
  lage = { ...lage, geholt: { name: rb.name, schonDa } };
  zeichnen();
  scrollTo(0, 0);
}

// --- Installieren ----------------------------------------------------------
// Am Handy laesst sich nur die installierte App bedienen, im Browser steht
// allein, wie man sie installiert. Der Grund ist das iPhone: Dort hat die App
// auf dem Home-Bildschirm einen eigenen Speicher, und was im Browser entsteht,
// findet man in ihr nicht wieder. Am PC bleibt der Browser benutzbar.

let angebot = null;          // Chrome bietet das Installieren selbst an, oft erst nach einer Weile
let ebenInstalliert = false;
const istApp = () => navigator.standalone === true
  || ['standalone', 'minimal-ui', 'fullscreen'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
const nurInstallieren = () => matchMedia('(pointer: coarse)').matches && !istApp();
const auffrischenWennRuhig = () => { if ((ort() === '#/' || nurInstallieren()) && !document.querySelector('dialog')) zeichnen(); };
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); angebot = e; auffrischenWennRuhig(); });
addEventListener('appinstalled', () => { angebot = null; ebenInstalliert = true; auffrischenWennRuhig(); });

const zeichen = (inhalt) => h('span', { class: 'zeichen' }, inhalt);
const TEILEN = '<path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/>';
const DAZU = '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>';

function installieren() {
  const iphone = 'standalone' in navigator;
  const wo = iphone ? 'Home-Bildschirm' : 'Startbildschirm';
  const schritte = [];
  if (iphone) {
    schritte.push([bild('strich', 24, 24, TEILEN), 'Auf Teilen tippen', 'Fehlt das Zeichen, zuerst auf die drei Punkte.'],
      [bild('strich', 24, 24, DAZU), '„Zum Home-Bildschirm“ wählen', '„Als Web-App öffnen“ eingeschaltet lassen.']);
  } else if (angebot) schritte.push([bild('strich', 24, 24, DAZU), 'App installieren', 'Unten tippen und bestätigen.']);
  else if (!ebenInstalliert) schritte.push([punkte(), 'Menü des Browsers öffnen', 'Dort auf „App installieren“ oder „Zum Startbildschirm“ tippen.']);
  schritte.push([h('img', { src: 'symbole/ora-192.png', alt: '' }), `ORA vom ${wo} öffnen`, ebenInstalliert ? 'Das Symbol erscheint gleich. Beim ersten Mal noch mit Internet öffnen.' : 'Beim ersten Mal noch mit Internet.']);

  return h('main', { class: 'hilfe' },
    h('h1', null, ebenInstalliert ? 'Die App ist installiert' : 'Zuerst die App installieren'),
    h('ol', null, schritte.map(([z, titel, text], i) => h('li', null, zeichen(z),
      h('div', null, h('h2', null, schritte.length > 1 ? `${i + 1}. ${titel}` : titel), h('p', null, text))))),
    angebot && taste('App installieren', async () => {
      const a = angebot;
      angebot = null;                        // gilt nur einmal
      // Zugesagt heisst: Das Symbol kommt gleich. appinstalled meldet sich erst danach.
      try { ebenInstalliert = (await a.prompt())?.outcome === 'accepted'; } catch { /* der Browser will gerade nicht: dann ueber sein Menue */ }
      zeichnen();
    }),
    nochHier(iphone),
    !ebenInstalliert && h('footer', null, h('h2', null, 'Schon installiert?'), h('p', null, `Dann ORA vom ${wo} öffnen, nicht hier.`),
      h('p', null, `Klappt es nicht? Diese Seite in ${iphone ? 'Safari' : 'Chrome'} öffnen.`)));
}

// Was frueher hier im Browser entstanden ist. Am Android sieht die App
// denselben Speicher, am iPhone kommt es nur als Datei hinueber.
function nochHier(iphone) {
  const liste = iphone && S.geht() ? S.alle() : [];
  return liste.length > 0 && h('section', { class: 'kasten' }, h('h2', null, 'Hier liegen noch Roadbooks'),
    h('p', null, 'Als Datei sichern, dann in der App auf „Datei öffnen“ tippen.'),
    liste.map((rb) => {
      const grund = R.hindernis(rb);
      return h('button', { type: 'button', class: 'punkt', disabled: Boolean(grund), onclick: () => teilen(rb) }, rb.name, h('small', null, grund ?? inhaltText(rb)));
    }));
}

// --- Schirme ---------------------------------------------------------------

function roadbooks() {
  const liste = S.alle();
  const oben = kopf(h('h1', null, 'Meine Roadbooks'), h('button', { type: 'button', class: 'eck', 'aria-label': 'Hilfe', onclick: () => gehe('#/hilfe') }, '?'));
  // Beim ersten Mal nur die drei Wege. Erklaert wird erst dort, wo es dran ist.
  if (!liste.length) {
    return h('main', null, oben, h('p', null, 'Noch keines da.'),
      h('footer', null, taste('Roadbook anlegen', () => gehe('#/neu')), dateiTaste(), holenTaste()));
  }
  return h('main', null,
    oben,
    h('ul', null, liste.map((rb) => h('li', { class: 'karte' },
      h('button', { type: 'button', class: 'haupt', onclick: () => gehe(`#/r/${rb.id}`) },
        h('b', null, rb.name), h('small', null, inhaltText(rb)), h('small', null, `geändert ${datumText(rb.geaendert)}`)),
      h('button', { type: 'button', class: 'eck', 'aria-label': `Mehr zu ${rb.name}`, onclick: () => menue(rb) }, punkte())))),
    h('footer', null, taste('Neues Roadbook', () => gehe('#/neu')), h('div', { class: 'paar' }, dateiTaste(), holenTaste())));
}

const dateiTaste = () => taste('Datei öffnen', dateiOeffnen, 'rahmen');
const holenTaste = () => taste('Von ORA holen', () => gehe('#/holen'), 'rahmen');

// Zeichnungen, 150 x 105
const GERAET = '<rect x="2" y="2" width="146" height="101" rx="12" fill="#2a2f36" stroke="#4a525c" stroke-width="2"/><rect x="12" y="12" width="126" height="81" rx="3" fill="#000"/>';
const HAKEN = '<path d="M52 54l16 16 32-36" fill="none" stroke="#4db8ff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>';
const HANDY = '<rect x="47" y="2" width="56" height="101" rx="9" fill="#2a2f36" stroke="#4a525c" stroke-width="2"/><rect x="53" y="11" width="44" height="80" rx="3" fill="#000"/>';
const HANDY_HAKEN = '<path d="M62 52l9 9 18-20" fill="none" stroke="#4db8ff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>';
const FRAGE = '<rect x="24" y="26" width="76" height="6" rx="3" fill="#fff"/><rect x="24" y="38" width="54" height="5" rx="2.5" fill="#4a525c"/><rect x="21" y="65" width="48" height="18" rx="4" fill="none" stroke="#4a525c" stroke-width="2"/><rect x="80" y="64" width="50" height="20" rx="4" fill="#4db8ff"/>';
const KREUZ = '<path d="M55 32l40 40M95 32l-40 40" fill="none" stroke="#ff6b6b" stroke-width="7" stroke-linecap="round"/>';
// Nur ein Bild von einem QR-Code, lesbar ist er nicht.
const QR = (() => {
  const zeilen = ['1111111010101111111', '1000001011001000001', '1011101001101011101', '1011101010001011101', '1011101011101011101',
    '1000001000101000001', '1111111010101111111', '0000000011000000000', '1011011101011011010', '0100110010110100101',
    '1101011011001011011', '0000000010110010110', '1111111011010110101', '1000001000111010010', '1011101010100111011',
    '1011101011011000101', '1011101001101101110', '1000001011010010011', '1111111010111101101'];
  const punkte = zeilen.flatMap((z, y) => [...z].map((p, x) => (p === '1' ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return `<rect x="41" y="18.5" width="68" height="68" fill="#fff"/><path transform="translate(45.5 23) scale(3.1)" shape-rendering="crispEdges" d="${punkte}" fill="#000"/>`;
})();

function hilfe() {
  const T = [0, 1, 2, 3].flatMap((j) => [0, 1, 2].map((i) => `<rect x="${57 + i * 13}" y="${44 + j * 13}" width="10" height="10" rx="2" fill="#4a525c"/>`)).join('');
  const handy = `<rect x="47" y="2" width="56" height="101" rx="9" fill="#0d1216" stroke="#4a525c" stroke-width="2"/><rect x="55" y="14" width="40" height="22" rx="3" fill="#071722" stroke="#4db8ff" stroke-width="2"/>${T}`;
  const schritt = (zeichnung, titel, text) => h('li', null, bild('zeichnung', 150, 105, zeichnung), h('div', null, h('h2', null, titel), h('p', null, text)));
  return h('main', { class: 'hilfe' },
    kopf(zurueckTaste('Roadbooks', '#/')),
    h('h1', null, 'Roadbook am Handy eintragen, auf ORA fahren'),
    h('ol', null,
      schritt(handy, '1. Eintragen', 'Zeiten und Strecken aus dem Roadbook abtippen. Auch zu Hause, ohne Internet.'),
      schritt(GERAET + QR, '2. Verbinden', 'Am ORA auf GERÄT, dann bei HANDY auf VERBINDEN tippen. Den Code mit der Handykamera scannen.'),
      schritt(GERAET + HAKEN, '3. Senden', 'In der App auf „An ORA senden“ tippen und am Gerät bestätigen.')),
    h('section', { class: 'schreibweisen' }, h('h2', null, 'So wird getippt'),
      h('dl', null, [['111', '1:11'], ['82', '1:22, also 82 Sekunden'], ['1:10,5', '1:10,5 mit Zehntel'], ['155', '155 m'], ['0,78', '780 m']]
        .map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
      h('h2', null, 'Sichern und weitergeben'),
      h('p', null, 'Die Roadbooks liegen nur auf diesem Handy. „Teilen“ hinter den drei Punkten macht eine Datei daraus, für den Beifahrer oder als Sicherung. Was am Gerät eingetippt wurde, kommt mit „Von ORA holen“ aufs Handy.'),
      fassung()));
}

// Welche Fassung laeuft, fuer Rueckfragen. Steht im Namen des Lagers (sw.js).
function fassung() {
  const zeile = h('p', { class: 'fassung' });
  globalThis.caches?.keys().then((namen) => {
    const m = namen.map((n) => /^ora-app-(\d+)-(\d+)-(\d+)-(\w{4})/.exec(n)).filter(Boolean).pop();
    if (m) zeile.textContent = `App vom ${Number(m[3])}.${Number(m[2])}.${m[1]}, Stand ${m[4]}`;
  }).catch(() => {});
  return zeile;
}

function neuesRoadbook() {
  return h('main', null, kopf(zurueckTaste('Roadbooks', '#/')), h('h1', null, 'Neues Roadbook'),
    namensfeld('', 'Anlegen', (name) => {
      const rb = { id: S.neueId(), name, pruefungen: Array.from({ length: R.PRUEFUNGEN }, R.leerePruefung) };
      if (sichern(rb)) ersetze(`#/r/${rb.id}`);
    }));
}

const strecke = (p) => p.wegpunkte[p.wegpunkte.length - 1].strecke;
const zeit = (p) => p.wegpunkte[p.wegpunkte.length - 1].zeit;

function roadbook(rb) {
  const grund = R.hindernis(rb);
  return h('main', { class: 'dicht' },
    kopf(zurueckTaste('Roadbooks', '#/'), h('button', { type: 'button', class: 'eck', 'aria-label': 'Mehr zu diesem Roadbook', onclick: () => menue(rb) }, punkte())),
    h('h1', null, rb.name),
    h('ul', null, rb.pruefungen.map((p, k) => {
      const n = p.wegpunkte.length;
      const rot = R.rote(p)[0];
      let unter = null;
      if (rot) unter = h('small', { class: 'rot' }, `Wegpunkt ${rot.wp} ist ungültig`);
      else if (n) unter = h('small', { class: 'zahl' }, `${R.zeitText(zeit(p))}  ${strecke(p) ? R.streckeText(strecke(p)) : 'nur Zeit'}`);
      return h('li', null, h('button', { type: 'button', class: `zeile ${n ? '' : 'leer'}`, onclick: () => gehe(`#/r/${rb.id}/${k + 1}`) },
        h('span', { class: 'marke' }, `P${k + 1}`), h('span', { class: 'mitte' }, n ? wegpunkteText(n) : 'leer', unter), pfeil(false)));
    })),
    h('footer', null, grund && h('p', { class: 'grund' }, grund), taste('An ORA senden', () => gehe(`#/r/${rb.id}/senden`), '', { disabled: Boolean(grund) })));
}

// --- Senden und Holen ------------------------------------------------------
// Beide zeigen, ob das Handy gerade mit ORA verbunden ist, und schalten von
// selbst um. da: null heisst noch nicht gefragt. Uebertragen wird direkt
// (REGELWERK 7.7). umweg: Das hat nicht geklappt, dann geht es ueber die Seite
// von ORA (7.4, 7.5). raus: Diese Seite wurde schon geoeffnet. gesendet und
// geholt: fertig, ab da zaehlt die Verbindung nicht mehr.

const LEER = { ort: null, da: null, vergeblich: false, umweg: false, raus: false, arbeitet: false, gesendet: false, geholt: null, seit: 0 };
let lage = LEER;
let runde = 0;                               // eine neue Runde beendet die alte
const warte = (ms) => new Promise((r) => { setTimeout(r, ms); });

function lageSetzen(neu) {
  // Nicht unter einem Blatt wegzeichnen, und nicht, waehrend es schon zurueck
  // geht: Das hoebe die Sperre aus hinauf() auf. Die naechste Runde holt es nach.
  if (wurzel.inert || document.querySelector('dialog')) return;
  if (neu.da && !lage.da) neu.seit = performance.now();
  lage = { ...lage, ...neu };
  zeichnen();
}

const zuBeobachten = () => lage.ort === ort() && !lage.arbeitet && !lage.gesendet && !lage.geholt;
async function beobachten() {
  const meine = ++runde;
  const gilt = () => meine === runde && zuBeobachten();
  let daneben = 0;
  while (!document.hidden) {
    if (erschoepft() && !document.querySelector('dialog')) { location.reload(); return; }
    const da = await oraDa();
    if (!gilt()) return;
    daneben = da ? 0 : daneben + 1;
    // Eine einzelne ausgebliebene Antwort heisst noch nicht getrennt.
    if (da !== lage.da && (da || lage.da === null || daneben > 1)) lageSetzen({ da, ...(da && { vergeblich: false, umweg: false }) });
    await warte(da ? 4000 : 1000);
    if (!gilt()) return;
  }
}
// Zurueck von der Kamera: gleich nachsehen, nicht erst in der naechsten Runde.
document.addEventListener('visibilitychange', () => { if (!document.hidden && zuBeobachten()) beobachten(); });

async function aktualisieren(e) {
  const b = e.currentTarget;
  const meine = ++runde;                     // haelt das Beobachten an
  b.disabled = true;
  b.textContent = 'Suche ORA …';
  const da = await oraDa(3000);
  b.disabled = false;
  b.textContent = 'Aktualisieren';
  if (meine !== runde || lage.ort !== ort()) return;
  lageSetzen({ da, vergeblich: !da });
  beobachten();
}

const schritt = (titel, text) => h('li', null, h('div', null, h('h2', null, titel), h('p', null, text)));

function zustand() {
  let [zeichnung, wort] = [KREUZ, 'Noch keine Verbindung zu ORA'];
  if (lage.da === null) [zeichnung, wort] = ['', 'Suche ORA …'];
  if (lage.da) [zeichnung, wort] = [HAKEN, 'Mit ORA verbunden'];
  return h('div', { class: 'zustand', role: 'status' }, bild('zeichnung', 150, 105, GERAET + zeichnung), h('p', null, wort));
}

const soVerbinden = () => h('ol', null,
  schritt('1. QR-Code zeigen', 'Am ORA auf GERÄT tippen, dann bei HANDY auf VERBINDEN.'),
  schritt('2. Mit der Handykamera scannen', 'Die Meldung antippen. „Kein Internet“ ist dabei richtig.'),
  schritt('3. Hierher zurück', 'Sobald du verbunden bist, geht es hier weiter.'));

// Eben erst von selbst erschienen? Dann wollte der Finger noch "Aktualisieren".
const zuFrueh = () => lage.da && performance.now() - lage.seit < DOPPELT_MS;

// Fuehrt tun() aus und gibt dessen Ergebnis zurueck. null heisst: weggegangen,
// oder es hat nicht geklappt, dann steht der Umweg da.
async function direkt(tun) {
  if (zuFrueh()) return null;
  const hier = ort();
  runde++;                                   // solange fragt niemand dazwischen
  lageSetzen({ arbeitet: true });
  let ergebnis = null;
  try { ergebnis = await tun(); } catch { /* bleibt null */ }
  if (lage.ort !== hier || !lage.arbeitet) return null;
  lageSetzen({ arbeitet: false, umweg: !ergebnis });
  return ergebnis;
}

async function sendeJetzt(rb) {
  const e = await direkt(() => anOra(R.oraPaket(rb)));
  if (e?.[0] === 1) { lageSetzen({ gesendet: true }); return; }
  if (e?.[0] === 2) hinweis('Nicht angenommen', `ORA hat das Roadbook abgelehnt${e[2] ? ` (Prüfung ${e[2]}, Wegpunkt ${String.fromCharCode(e[3])})` : ''}. Bitte die App mit Internet einmal neu öffnen.`);
  if (e?.[0] === 3) hinweis('ORA fragt schon', 'Am Gerät wartet noch ein Roadbook. Dort zuerst ÜBERNEHMEN oder ABBRECHEN tippen.');
  if (zuBeobachten()) beobachten();
}

async function holeJetzt() {
  const e = await direkt(async () => {
    const a = await vonOra();
    if (a.absage) return a;
    const text = R.ausKurzform(a.kurz);
    return text && { text };
  });
  if (e?.text) annehmen(e.text, true);
  if (e?.absage) hinweis('Nichts zu holen', e.absage[0] === 1 ? 'ORA ist leer.' : `Erst Prüfung ${e.absage[1]} am Gerät berichtigen.`);
  if (zuBeobachten()) beobachten();
}

// Der Umweg: Die Seite von ORA in einem eigenen Fenster, damit die App
// dahinter stehen bleibt. Ein echter Verweis, denn oeffnen darf ein Browser
// eine Seite mit http, nur nicht dahinter mit ihr reden.
const oraSeite = (adresse, text, klasse, danach) => h('a', { class: klasse, href: adresse, target: '_blank', rel: 'noopener',
  onclick: (e) => {
    if (zuFrueh()) { e.preventDefault(); return; }
    setTimeout(() => { if (lage.ort === ort() && !wurzel.inert) danach(); }, 600);
  } }, text);

// Hat Aktualisieren nichts gefunden, darf das Handy vielleicht nur nicht
// fragen. Ohne diesen Weg kaeme man dort nie mehr zum Senden.
const ausweg = (adresse, text, danach) => lage.vergeblich && h('div', { class: 'ausweg' },
  h('p', null, 'Zeigt ORA „verbunden“ an? Dann die mobilen Daten kurz ausschalten.'), oraSeite(adresse, text, 'verweis', danach));

const nochmal = () => taste('Aktualisieren', aktualisieren, 'rahmen');
const klasse = () => `senden${lage.da ? ' da' : ''}${lage.da === null ? ' sucht' : ''}`;

function senden(rb) {
  if (R.hindernis(rb)) return null;
  const zurueck = () => hinauf(`#/r/${rb.id}`);
  const oben = [kopf(zurueckTaste('Roadbook', `#/r/${rb.id}`)), h('h1', null, 'An ORA senden'), h('p', { class: 'was' }, rb.name)];
  // Bleibt stehen, auch wenn ORA nach dem Uebernehmen sein WLAN ausmacht.
  if (lage.gesendet) {
    return h('main', { class: 'senden da' }, oben,
      h('div', { class: 'zustand', role: 'status' }, bild('zeichnung', 150, 105, GERAET + FRAGE), h('p', null, 'Weiter am Gerät'), h('small', null, 'Am ORA auf ÜBERNEHMEN tippen.')),
      h('footer', null, taste('Fertig', zurueck, 'rahmen')));
  }
  let unten = [ausweg(R.oraLink(rb), 'Trotzdem senden', zurueck), nochmal()];
  if (lage.da) unten = taste(lage.arbeitet ? 'Sendet …' : 'An ORA senden', () => sendeJetzt(rb), '', { disabled: lage.arbeitet });
  if (lage.da && lage.umweg) unten = [h('p', { class: 'grund' }, 'Direkt hat es nicht geklappt. So öffnet sich eine Seite von ORA.'), oraSeite(R.oraLink(rb), 'An ORA senden', 'taste', zurueck)];
  return h('main', { class: klasse() }, oben, zustand(), !lage.da && soVerbinden(), h('footer', null, unten));
}

function holen() {
  if (lage.geholt) {
    const { name, schonDa } = lage.geholt;
    return h('main', { class: 'senden da' }, kopf(), h('h1', null, 'Von ORA holen'),
      h('div', { class: 'zustand', role: 'status' }, bild('zeichnung', 150, 105, HANDY + HANDY_HAKEN), h('p', null, schonDa ? 'Schon auf dem Handy' : 'Erfolgreich übertragen'), h('b', null, name),
        h('small', null, schonDa ? 'Auf ORA steht dasselbe. Du findest es unter „Meine Roadbooks“.' : 'Es ist jetzt auf deinem Handy, unter „Meine Roadbooks“.')),
      h('footer', null, taste('Weiter', () => hinauf('#/'))));
  }
  const oben = [kopf(zurueckTaste('Roadbooks', '#/')), h('h1', null, 'Von ORA holen')];
  // Der Umweg laeuft ueber eine Datei: Eine Seite von ORA kommt auf dem iPhone
  // nicht an den Speicher der abgelegten App. Wer sie schon offen hatte, sieht
  // weiter, was danach kommt, auch wenn das WLAN aus ist.
  if (lage.raus || (lage.da && lage.umweg)) {
    return h('main', { class: 'senden' }, oben, h('p', null, 'Direkt hat es nicht geklappt. So geht es über eine Datei:'),
      h('ol', null,
        schritt('1. Sichern', 'Auf „ORA-Seite öffnen“ tippen und dort auf „Auf dem Handy sichern“.'),
        schritt('2. Öffnen', 'Zurück in die App, auf „Datei öffnen“ tippen und die Datei wählen. Sie liegt meist unter Downloads.')),
      h('footer', null, oraSeite(R.ORA_HOLEN, 'ORA-Seite öffnen', 'taste', () => lageSetzen({ raus: true })), dateiTaste()));
  }
  return h('main', { class: klasse() }, oben, zustand(), !lage.da && soVerbinden(),
    h('footer', null, lage.da
      ? taste(lage.arbeitet ? 'Holt …' : 'Roadbook holen', holeJetzt, '', { disabled: lage.arbeitet })
      : [ausweg(R.ORA_HOLEN, 'Trotzdem öffnen', () => lageSetzen({ raus: true })), nochmal()]));
}

function pruefung(rb, k) {
  const p = rb.pruefungen[k];
  const n = p.wegpunkte.length;
  const hier = `#/r/${rb.id}/${k + 1}`;
  const rote = R.rote(p);
  const wert = (t, w, klasse = '') => h('div', null, h('dt', null, t), h('dd', { class: klasse }, w));
  const zeileVon = (w, i) => {
    const b = R.buchstabe(i);
    const v = R.vorgaenger(p, i);
    const zr = R.meldung(p, i, 'zeit');
    const sr = R.meldung(p, i, 'strecke');
    const rot = zr ?? sr;
    return h('li', null, h('button', { type: 'button', class: `zeile wp ${rot ? 'falsch' : ''}`, 'aria-label': `Wegpunkt ${b} ändern, ${R.zeitText(w.zeit)}${rot ? ', ungültig' : ''}`, onclick: () => gehe(`${hier}/${b}`) },
      h('span', { class: 'marke' }, b), h('span', { class: `zeit ${zr ? 'rot' : ''}` }, R.zeitText(w.zeit)),
      h('span', { class: 'rechts zahl' },
        h('span', { class: sr ? 'rot' : w.streckeGetippt ? '' : 'grau' }, w.streckeGetippt ? R.streckeText(w.strecke) : 'ohne Strecke'),
        h('span', { class: rot ? 'rot satz' : w.streckeGetippt ? 'amber' : 'grau' }, rot ?? (w.streckeGetippt ? R.schnittText(w.strecke - v.strecke, w.zeit - v.zeit) : 'nur Zeit'))),
      pfeil(false)));
  };
  return h('main', null,
    kopf(zurueckTaste('Roadbook', `#/r/${rb.id}`), h('span', { class: 'marke gross' }, `P${k + 1}`)),
    h('h1', null, `Prüfung ${k + 1}`),
    n ? h('dl', { class: 'summe' }, wert('Zeit', R.zeitText(zeit(p))), wert('Strecke', strecke(p) ? R.streckeText(strecke(p)) : 'nur Zeit'),
      rote.length ? wert('Schnitt', '---', 'grau') : wert('Schnitt', R.schnittText(strecke(p), zeit(p)), strecke(p) ? 'amber' : 'grau')) : null,
    n ? h('ul', null, p.wegpunkte.map(zeileVon)) : h('p', null, 'Noch kein Wegpunkt. A ist der Start, eingetragen wird ab B.'),
    n < R.WEGPUNKTE && (rote.length
      ? taste(`Erst Wegpunkt ${rote[0].wp} berichtigen`, null, 'rahmen', { disabled: true })
      : taste(`Wegpunkt ${R.buchstabe(n)} eintragen`, () => gehe(`${hier}/${R.buchstabe(n)}`), 'rahmen blau')),
    n ? taste('Prüfung leeren', () => {
      if (mitRueckgaengig(rb, k, { ...p, wegpunkte: [] }, `Prüfung ${k + 1} geleert`)) { zeichnen(); scrollTo(0, 0); }
    }, 'rahmen leise') : null,
    leiste && h('div', { class: 'leiste', role: 'status' }, h('span', null, leiste.text), taste('Rückgängig', leiste.zurueck, 'rahmen blau')));
}

function wegpunkt(rb, k, i) {
  const hier = `#/r/${rb.id}/${k + 1}`;
  const anfang = rb.pruefungen[k];
  const n = anfang.wegpunkte.length;
  // Neu entsteht nur der eine direkt hinter dem letzten (REGELWERK 4.4).
  if (!(i >= 0 && i < R.WEGPUNKTE && i <= n) || (i === n && R.rote(anfang).length)) return null;

  let feld = 'zeit';
  let puffer = '';
  const p = () => rb.pruefungen[k];
  const setzen = (neu) => { pruefungSetzen(rb, k, neu); auffrischen(); };
  const waehlen = (f) => { feld = f; puffer = ''; auffrischen(); };
  const art = (modus) => { if (p().modus !== modus) { puffer = ''; setzen({ ...p(), modus }); } };
  const druck = (t) => {
    if (t === 'C') { puffer = ''; if (!istLeer()) setzen(R.leeren(p(), i, feld)); return; }
    const neu = R.druecken(feld, puffer, t);
    if (neu === null) return;
    puffer = neu;
    setzen(R.tippen(p(), i, feld, puffer));
  };
  const istLeer = () => !R.wegpunkt(p(), i)[`${feld}Getippt`];
  const kannFertig = () => R.gueltig(p(), i) || R.unberuehrt(p(), i);
  const kannWeiter = () => R.gueltig(p(), i) && i + 1 < R.WEGPUNKTE && (i + 1 < p().wegpunkte.length || !R.rote(p()).length);
  const weiter = () => { if (kannWeiter()) ersetze(`${hier}/${R.buchstabe(i + 1)}`); };

  // Gedrueckt zaehlt der Aufsetzer, nicht das Abheben: So geht beim Tippen
  // mit zwei Daumen keine Ziffer verloren. click bleibt fuer Tastatur und
  // Bedienhilfen (detail 0).
  const ziffer = (t, name) => h('button', {
    type: 'button', class: /\d/.test(t) ? '' : 'sonder', 'aria-label': name,
    onpointerdown: (e) => { if (e.button === 0) druck(t); }, onclick: (e) => { if (e.detail === 0) druck(t); },
  }, t === 'trenner' ? ':' : t);

  const trennTaste = ziffer('trenner');
  const abA = h('button', { type: 'button', onclick: () => art('abA') }, 'Ab A');
  const abschnitt = h('button', { type: 'button', onclick: () => art('abschnitt') }, 'Abschnitt');
  const fertig = taste('Fertig', () => { if (kannFertig()) hinauf(hier); }, 'klein');
  const vor = taste([R.buchstabe(i + 1), pfeil(false)], weiter, 'rahmen', { 'aria-label': `Weiter zu Wegpunkt ${R.buchstabe(i + 1)}` });
  const entfernen = taste('Entfernen', () => {
    if (mitRueckgaengig(rb, k, R.entfernen(p(), i), `Wegpunkt ${R.buchstabe(i)} entfernt`)) hinauf(hier);
  }, 'rahmen leise');
  const schnitt = h('span', { class: 'zahl' });
  const felder = Object.fromEntries(['zeit', 'strecke'].map((f) => {
    const teile = { titel: h('span', { class: 'titel' }), wert: h('span', { class: 'wert' }), unter: h('span', { class: 'unter' }) };
    teile.kasten = h('button', { type: 'button', class: 'feld', onclick: () => waehlen(f) }, teile.titel, h('span', { class: 'rechts' }, teile.wert, teile.unter));
    return [f, teile];
  }));

  function auffrischen() {
    const pr = p();
    const w = R.wegpunkt(pr, i);
    const v = R.vorgaenger(pr, i);
    const jeAbschnitt = pr.modus === 'abschnitt';
    const neu = R.unberuehrt(pr, i);
    for (const f of ['zeit', 'strecke']) {
      const t = felder[f];
      const text = f === 'zeit' ? R.zeitText : R.streckeText;
      const teil = text(Math.max(0, w[f] - v[f]));
      const rot = i >= pr.wegpunkte.length ? null : R.meldung(pr, i, f);
      t.titel.textContent = `${f === 'zeit' ? 'Zeit' : 'Strecke'} ${jeAbschnitt ? 'im Abschnitt' : 'ab A'}`;
      t.wert.textContent = jeAbschnitt ? teil : text(w[f]);
      t.unter.textContent = rot ?? (jeAbschnitt ? `ab A ${text(w[f])}` : `Abschnitt ${teil}`);
      t.kasten.className = `feld ${feld === f ? 'aktiv' : ''} ${rot ? 'falsch' : ''} ${w[`${f}Getippt`] ? '' : 'geerbt'}`;
      t.kasten.setAttribute('aria-pressed', feld === f);
    }
    const s = R.gueltig(pr, i) ? R.schnittText(w.strecke - v.strecke, w.zeit - v.zeit) : '---';
    schnitt.textContent = s;
    schnitt.className = `zahl ${s === '---' ? 'grau' : 'amber'}`;
    abA.setAttribute('aria-pressed', !jeAbschnitt);
    abschnitt.setAttribute('aria-pressed', jeAbschnitt);
    const tr = R.trenner(feld, puffer);
    trennTaste.textContent = tr ?? ',';
    trennTaste.setAttribute('aria-label', tr === ':' ? 'Doppelpunkt' : 'Komma');
    trennTaste.classList.toggle('stumm', !tr);
    fertig.disabled = !kannFertig();
    vor.disabled = !kannWeiter();
    entfernen.disabled = neu && i >= pr.wegpunkte.length;
  }

  tastatur = (e) => {
    if (/^\d$/.test(e.key)) druck(e.key);
    else if (e.key === ',' || e.key === '.' || e.key === ':') druck('trenner');
    else if (e.key === 'Backspace' || e.key === 'Delete') druck('C');
    else return;
    e.preventDefault();
  };

  auffrischen();
  return h('main', { class: 'eingabe' },
    kopf(h('h1', { class: 'marke gross', 'aria-label': `Prüfung ${k + 1}, Wegpunkt ${R.buchstabe(i)}` }, `P${k + 1}·${R.buchstabe(i)}`), fertig),
    h('div', { class: 'haelften' }, abA, abschnitt),
    felder.zeit.kasten, felder.strecke.kasten,
    h('p', { class: 'schnitt' }, h('span', null, 'Schnitt'), schnitt),
    h('div', { class: 'ziffern' }, [...'789456123'].map((t) => ziffer(t)), ziffer('C', 'Feld leeren'), ziffer('0'), trennTaste),
    h('nav', null,
      taste([pfeil(true), R.davor(i)], () => ersetze(`${hier}/${R.buchstabe(i - 1)}`), 'rahmen', { disabled: i === 0, 'aria-label': `Zurück zu Wegpunkt ${R.davor(i)}` }),
      entfernen, vor));
}

// --- Los -------------------------------------------------------------------

history.scrollRestoration = 'manual';
// inert haelt Finger ab, aber nicht jede Bedienhilfe. Siehe hinauf().
for (const art of ['click', 'pointerdown']) {
  wurzel.addEventListener(art, (e) => { if (wurzel.inert) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
addEventListener('popstate', () => { zeichnen(); scrollTo(0, rollstand[ort()] ?? 0); });
// Ein zweites Fenster hat etwas geaendert.
addEventListener('storage', (e) => { if (e.key !== 'ora.probe' && !document.querySelector('dialog')) zeichnen(); });
addEventListener('keydown', (e) => {
  if (tastatur && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog')) tastatur(e);
});
navigator.storage?.persist?.();

// Eine neue Fassung holt sich das Handy im Hintergrund. Gewechselt wird nur in
// der Uebersicht, nie mitten im Eintragen.
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  const erneuert = Boolean(sw.controller);     // beim allerersten Mal ist nichts zu wechseln
  sw.addEventListener('controllerchange', () => { neueFassung = erneuert; auffrischenWennRuhig(); });
  sw.register('./sw.js').then((r) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }, () => { /* ohne Netz oder in einem Browser, der das sperrt: laeuft trotzdem */ });
}

if (nurInstallieren() || S.geht()) zeichnen();
else {
  wurzel.replaceChildren(h('main', null, h('h1', null, 'Dieser Browser speichert nichts'),
    h('p', null, 'ORA legt die Roadbooks auf dem Handy ab, das ist hier gesperrt. Bitte in den Einstellungen des Browsers Cookies und Websitedaten erlauben, oder das private Fenster verlassen.')));
}
