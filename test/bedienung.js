// Bedient die App in einem Rahmen, wie ein Mensch es taete, und misst jeden
// Schirm in mehreren Groessen. Nur auf dem eigenen Rechner: Der Test loescht
// alle Roadbooks dieser Adresse.
import * as R from '../regeln.js';

// ?nur=Senden laesst nur Ablaeufe laufen, deren Name so beginnt, ?ohne=Affe
// laesst sie weg, mehrere mit Komma. ?keim=7 gibt dem Affentest andere Tipper.
const wahl = new URLSearchParams(location.search);
const passt = (n, liste) => (wahl.get(liste) ?? '').split(',').some((x) => x && n.startsWith(x));
const aus = document.getElementById('ergebnis');
const rahmen = document.getElementById('app');
const fehler = [];
let anzahl = 0;
let wo = '';
const w = () => rahmen.contentWindow;
const d = () => rahmen.contentDocument;
const warte = (ms) => new Promise((r) => { setTimeout(r, ms); });
const text = (x) => JSON.stringify(x);
const gleich = (was, ist, soll) => { anzahl++; if (text(ist) !== text(soll)) fehler.push(`${wo}: ${was}\n  soll ${text(soll)}\n  ist  ${text(ist)}`); };
const wahr = (was, x) => gleich(was, Boolean(x), true);

const finde = (t) => {
  const boden = d().querySelector('dialog') ?? d();
  const alle = [...boden.querySelectorAll('button, a')];
  return alle.find((b) => b.textContent.trim() === t || b.getAttribute('aria-label') === t)
    ?? alle.find((b) => b.textContent.trim().startsWith(t) || (b.getAttribute('aria-label') ?? '').startsWith(t));
};
async function tippe(...namen) {
  for (const t of namen) {
    const b = finde(t);
    if (!b) throw new Error(`"${t}" fehlt auf ${w().location.hash}`);
    if (b.disabled) throw new Error(`"${t}" ist gesperrt auf ${w().location.hash}`);
    b.click();
    await warte(0);
    for (let i = 0; i < 50 && d().getElementById('app').inert; i++) await warte(10);   // Schirmwechsel
  }
  await warte(30);
}
// Ein Finger: Er trifft, was an der Stelle gerade liegt, nicht was er treffen wollte.
function finger(x, y) {
  const e = d().elementFromPoint(x, y);
  if (!e || e.closest('input')) return;
  const lage = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, detail: 1 };
  e.dispatchEvent(new (w().PointerEvent)('pointerdown', lage));
  const ziel = e.isConnected ? e.closest('button, a') ?? e : null;
  if (ziel && !ziel.disabled) ziel.dispatchEvent(new (w().PointerEvent)('click', lage));
}
function stelle(b) {
  b.scrollIntoView({ block: 'nearest' });
  const r = b.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}
async function doppelt(t) {
  const [x, y] = stelle(finde(t));
  finger(x, y); await warte(120); finger(x, y); await warte(80);
}
const gesperrt = (t) => finde(t)?.disabled;
// Stellt ORA nach (REGELWERK 7.6 und 7.7): Antwortet es, was gibt es heraus,
// wie entscheidet es ueber ein gesendetes Roadbook?
const [, beispiel, groesstes] = (await fetch('../testfaelle.json').then((a) => a.json())).kurzform;
const alsBytes = (hex) => hex.match(/../g).map((x) => parseInt(x, 16));
let oraAn = false;
let gefragt = 0;
const geraet = { direkt: true, paket: [], absage: null, urteil: [1], empfangen: [], teile: {}, langsam: 5, verliert: 0 };
function auftrag(name) {
  if (name[0] === 'H') {
    if (geraet.absage) return [20307, geraet.absage];
    const n = Number(name.slice(1)) * 14;
    return [20306, geraet.paket.slice(n, n + 14)];
  }
  const [, id, k, n, inhalt] = /^S([a-z0-9]{4})\.(\d+)\.(\d+)\.([\w-]{1,480})$/.exec(name);
  const t = geraet.teile[id] ??= {};
  t[k] = inhalt;
  if (Object.keys(t).length < Number(n)) return [20306, [0]];
  if (!t.fertig) { Object.defineProperty(t, 'fertig', { value: true }); geraet.empfangen.push(Array.from({ length: Number(n) }, (_, x) => t[x]).join('')); }
  return [20306, geraet.urteil];
}
function ora(an, mehr = {}) {
  oraAn = an;
  Object.assign(geraet, { direkt: true, paket: alsBytes(beispiel.paket), absage: null, urteil: [1], empfangen: [], teile: {}, langsam: 5, verliert: 0 }, mehr);
  w().RTCPeerConnection = class extends EventTarget {
    constructor(k) {
      super(); gefragt++; [this.server] = k.iceServers;
      if (!/^(stun:192\.168\.4\.1:3478|turn:192\.168\.4\.1:3478\?transport=udp)$/.test(this.server.urls) || (this.server.username ?? '').length > 509) throw new Error('falsche Frage');
    }
    createDataChannel() {}
    async createOffer() { return {}; }
    async setLocalDescription() {
      const melde = (candidate) => { const e = new Event('icecandidate'); e.candidate = candidate && { candidate }; this.dispatchEvent(e); };
      const turn = this.server.urls.startsWith('turn');
      setTimeout(() => {
        if (!turn) melde('candidate:1 1 udp 2113937151 x.local 5000 typ host');
        if (!oraAn || (turn && !geraet.direkt) || (geraet.verliert && gefragt % geraet.verliert === 0)) { melde(null); return; }
        if (!turn) { melde('candidate:2 1 udp 1677729535 192.0.2.79 20306 typ srflx raddr 0.0.0.0 rport 0'); return; }
        const [port, nutz] = auftrag(this.server.username);
        const b = [0x20, 0x01, ...nutz, ...Array(14).fill(0)].slice(0, 16);
        const adresse = Array.from({ length: 8 }, (_, x) => (b[x * 2] * 256 + b[x * 2 + 1]).toString(16)).join(':');
        melde(`candidate:3 1 udp 50342399 ${adresse} ${port} typ relay raddr 0.0.0.0 rport 0`);
      }, turn ? geraet.langsam : 5);
    }
    close() {}
  };
}
const auspacken = (x) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
const steht = () => d().querySelector('.zustand')?.textContent;
const links = () => [...d().querySelectorAll('main a')].map((a) => a.textContent);
const bis = async (f, ms = 4000) => { for (let t = 0; t < ms && !f(); t += 40) await warte(40); };
// Tut, als liefe die App auf einem Handy: im Browser oder, mit -app, installiert.
function handy(art) {
  const app = art.endsWith('-app');
  if (art.startsWith('iphone')) w().navigator.standalone = app;
  w().matchMedia = (q) => ({ matches: q.includes('coarse') || (app && art.startsWith('android') && q.includes('standalone')) });
  w().dispatchEvent(new (w().PopStateEvent)('popstate'));
}
const ziffern = (s) => tippe(...[...s].map((z) => (z === ',' ? (finde('Komma') ? 'Komma' : 'Doppelpunkt') : z === ':' ? 'Doppelpunkt' : z)));
const ueberschrift = () => d().querySelector('main h1')?.textContent;
const blatt = () => d().querySelector('dialog h2')?.textContent;
const rbs = () => Object.keys(localStorage).filter((k) => k.startsWith('ora.roadbook.')).map((k) => JSON.parse(localStorage.getItem(k)));
const wps = (nr) => rbs()[0].pruefungen[nr - 1].wegpunkte;

async function oeffne(hash = '') {
  rahmen.src = 'about:blank';
  await new Promise((r) => { rahmen.onload = r; });
  rahmen.src = `../${hash}`;
  await new Promise((r) => { rahmen.onload = r; });
  for (let i = 0; i < 50 && !d().querySelector('main'); i++) await warte(20);
}
const leeren = () => Object.keys(localStorage).forEach((k) => localStorage.removeItem(k));
function ablegen(id, name, pruefungen, modus = 'abA') {
  const voll = Array.from({ length: 8 }, (_, i) => {
    let bisher = 0;
    return { modus, wegpunkte: (pruefungen[i] ?? []).map(([zeit, strecke]) => {
      bisher = strecke ?? bisher;
      return { zeit, strecke: bisher, zeitGetippt: true, streckeGetippt: strecke !== undefined };
    }) };
  });
  localStorage.setItem(`ora.roadbook.${id}`, text({ id, name, geaendert: new Date().toISOString(), pruefungen: voll }));
}
async function waehleDatei(inhalt) {
  const alt = w().HTMLInputElement.prototype.click;
  w().HTMLInputElement.prototype.click = function klick() {
    const t = new (w().DataTransfer)();
    t.items.add(new (w().File)([inhalt], 'x.ora.txt', { type: 'text/plain' }));
    this.files = t.files;
    this.dispatchEvent(new (w().Event)('change'));
  };
  await tippe('Datei öffnen');
  w().HTMLInputElement.prototype.click = alt;
  await warte(50);
}
async function name(n, extra = {}) {
  const e = d().getElementById('name');
  e.value = n;
  e.dispatchEvent(new (w().InputEvent)('input', extra));
  await warte(0);
  return e.value;
}

const ablauf = {
  async 'Anlegen und Name'() {
    leeren(); await oeffne();
    const tasten = [...d().querySelectorAll('footer button')].map((b) => b.textContent);
    gleich('Erster Start: nur die drei Wege', [ueberschrift(), tasten, d().querySelectorAll('li').length], ['Meine Roadbooks', ['Roadbook anlegen', 'Datei öffnen', 'Von ORA holen'], 0]);
    await tippe('Roadbook anlegen');
    wahr('ohne Name gesperrt', gesperrt('Anlegen'));
    await name('   '); wahr('nur Leerzeichen gesperrt', gesperrt('Anlegen'));
    gleich('Zeichen gesäubert', await name('Rallye „Süd“ – Tag 1🚗'), 'Rallye "Süd" - Tag 1');
    await name('Tag', { isComposing: true }); gleich('beim Zusammensetzen frei', gesperrt('Anlegen'), false);
    await name(' Ötztal  Tag 1 '); await tippe('Anlegen');
    gleich('Name', ueberschrift(), 'Ötztal Tag 1');
    wahr('leer nicht zu senden', gesperrt('An ORA senden'));
    await tippe('Roadbooks', 'Neues Roadbook'); await name('Ötztal Tag 1');
    wahr('doppelter Name gesperrt', gesperrt('Anlegen'));
    await tippe('Roadbooks'); gleich('genau eins', rbs().length, 1);
  },
  async 'Eintragen bis Z'() {
    leeren(); ablegen('a', 'Voll', []); await oeffne('#/r/a/1');
    await tippe('Wegpunkt B eintragen');
    for (let i = 0; i < 25; i++) {
      await ziffern(`${i + 1}00`); await tippe('Strecke'); await ziffern(`${i + 1},`);
      if (i < 24) await tippe('Weiter');
    }
    wahr('hinter Z geht es nicht weiter', gesperrt('Weiter'));
    await tippe('Fertig');
    gleich('25 Wegpunkte', [wps(1).length, wps(1)[24].zeit, wps(1)[24].strecke], [25, 1500000, 25000]);
    gleich('kein 26.', finde('Wegpunkt [') ?? finde('Wegpunkt A') ?? null, null);
    await tippe('Wegpunkt Z ändern', 'Entfernen'); gleich('24', wps(1).length, 24);
    await tippe('Rückgängig'); gleich('wieder 25', wps(1).length, 25);
    await tippe('Wegpunkt B ändern', 'Entfernen'); gleich('aufgerückt', wps(1)[0].zeit, 120000);
    await tippe('Rückgängig', 'Prüfung leeren'); gleich('geleert', wps(1).length, 0);
    await tippe('Rückgängig'); gleich('zurückgeholt', wps(1).length, 25);
    await tippe('Roadbook'); gleich('Zeile im Roadbook', finde('P1').textContent.includes('25 Wegpunkte'), true);
  },
  async 'Abschnitt, C und Tastatur'() {
    leeren(); ablegen('a', 'Eins', [[[300000, 5000]]]); await oeffne('#/r/a/1/C');
    await tippe('Abschnitt'); await ziffern('700'); await tippe('Strecke'); await ziffern('2,5');
    gleich('ab A gespeichert', [wps(1)[1].zeit, wps(1)[1].strecke], [720000, 7500]);
    await ziffern('678'); gleich('vierte Nachkommastelle stumm', wps(1)[1].strecke, 7567 + 0);
    await tippe('Feld leeren'); gleich('Strecke geerbt', [wps(1)[1].strecke, wps(1)[1].streckeGetippt], [5000, false]);
    await tippe('Ab A', 'Zeit');
    for (const key of ['Backspace', '1', '2', ':', '3', '0', '.', '5']) d().dispatchEvent(new (w().KeyboardEvent)('keydown', { key, bubbles: true }));
    gleich('Tastatur am PC', wps(1)[1].zeit, 750500);
    const vorher = wps(1)[1].zeit;
    d().dispatchEvent(new (w().KeyboardEvent)('keydown', { key: '7', ctrlKey: true, bubbles: true }));
    gleich('Strg+7 zählt nicht', wps(1)[1].zeit, vorher);
  },
  async 'Rot sperrt'() {
    leeren(); ablegen('a', 'Rot', [[[300000, 5000], [720000, 10000], [900000, 12000]]]); await oeffne('#/r/a/1/C');
    await tippe('Strecke'); await ziffern('4,');
    wahr('Fertig gesperrt', gesperrt('Fertig')); wahr('Weiter gesperrt', gesperrt('Weiter'));
    wahr('Meldung', d().querySelector('main').textContent.includes('nicht größer als B'));
    await tippe('Zurück zu Wegpunkt B', 'Fertig');
    wahr('neuer Wegpunkt gesperrt', gesperrt('Erst Wegpunkt C berichtigen'));
    await tippe('Roadbook'); wahr('Senden gesperrt', gesperrt('An ORA senden'));
    await tippe('Mehr zu'); wahr('Teilen gesperrt', gesperrt('Teilen')); await tippe('Schließen');
    w().location.hash = '#/r/a/senden'; await warte(50); gleich('auch nicht auf Umwegen', ueberschrift(), 'Meine Roadbooks');
    await oeffne('#/r/a/1/C'); await tippe('Strecke', 'Feld leeren', 'Zeit', 'Feld leeren');
    wahr('geleert in der Mitte ist rot', d().querySelector('.feld.falsch'));
  },
  async 'Doppeltipp'() {
    leeren(); ablegen('a', 'Doppelt', [[[60000], [120000], [180000]]]); await oeffne('#/r/a');
    await tippe('P1', 'Wegpunkt C ändern');
    const b = finde('Entfernen'); b.click(); b.click(); await warte(200);
    gleich('nur einer weg', wps(1).length, 2); gleich('nur einen Schirm zurück', w().location.hash, '#/r/a/1');
    await tippe('Wegpunkt B ändern'); const f = finde('Fertig'); f.click(); f.click(); await warte(200);
    gleich('Fertig zweimal', w().location.hash, '#/r/a/1');
    // Dasselbe mit dem Finger: Der zweite Tipp trifft, was nun dort liegt.
    leeren(); ablegen('a', 'Doppelt', [[[60000], [120000], [180000]]]); await oeffne();
    await doppelt('Mehr zu'); gleich('Menü bleibt offen', blatt(), 'Doppelt'); await warte(420);
    await doppelt('Löschen'); gleich('nicht ohne Rückfrage gelöscht', [rbs().length, blatt()], [1, 'Doppelt löschen?']); await warte(420);
    await doppelt('Behalten'); gleich('Behalten zweimal', [rbs().length, blatt() ?? null, ueberschrift()], [1, null, 'Meine Roadbooks']);
    await oeffne('#/r/a/1'); await doppelt('Wegpunkt E eintragen'); gleich('keine Ziffer vom zweiten Tipp', wps(1).length, 3);
    await oeffne('#/r/a/1/B'); const [x, y] = stelle(finde('1')); finger(x, y); finger(x, y); finger(x, y);
    gleich('dieselbe Ziffer dreimal zählt', wps(1)[0].zeit, 71000);
    await oeffne('#/r/a/1/B'); const [vx, vy] = stelle(finde('Weiter')); finger(vx, vy); await warte(60); finger(vx, vy); await warte(60);
    gleich('schnelles Blättern', w().location.hash, '#/r/a/1/D');
  },
  async 'Datei hin und zurück'() {
    leeren(); ablegen('a', 'Ä/ö: "Tag" 1', [[[45500, 780], [90200], [285000, 12345]], [], [[60000]]], 'abschnitt'); await oeffne();
    let datei = null; let art = '';
    w().navigator.canShare = () => true; w().navigator.share = async (x) => { [datei] = x.files; art = Object.keys(x).join(); };
    await tippe('Mehr zu', 'Teilen'); await warte(30);
    gleich('Datei', [datei.name, datei.type, art], ['Ä-ö- -Tag- 1.ora.txt', 'text/plain', 'files']);
    const inhalt = await datei.text(); const vorher = rbs()[0].pruefungen;
    await waehleDatei('Unsinn'); gleich('Unsinn', blatt(), 'Nicht geöffnet'); await tippe('Schließen');
    await waehleDatei(inhalt.replace('"format": 1', '"format": 9')); wahr('neueres Format', d().querySelector('dialog').textContent.includes('neueren Fassung')); await tippe('Schließen');
    await waehleDatei(inhalt); gleich('Rückfrage', blatt(), 'Dieses Roadbook gibt es schon'); await tippe('Abbrechen'); gleich('noch eins', rbs().length, 1);
    await waehleDatei(inhalt); await tippe('Beide behalten'); gleich('zwei', rbs().map((r) => r.name).sort(), ['Ä/ö: "Tag" 1', 'Ä/ö: "Tag" 1 (2)']);
    gleich('Inhalt gleich', rbs().map((r) => r.pruefungen), [vorher, vorher]);
    leeren(); await oeffne(); await waehleDatei(`\ufeff${inhalt}`); gleich('mit Kennung am Anfang', rbs().length, 1);
  },
  async 'Menü'() {
    leeren(); ablegen('a', 'Eins', [[[60000]]]); await oeffne();
    await tippe('Mehr zu', 'Kopieren'); await name('Zwei'); await tippe('Übernehmen'); gleich('Kopie', rbs().map((r) => r.name).sort(), ['Eins', 'Zwei']);
    await tippe('Mehr zu Zwei', 'Umbenennen'); await name('Eins'); wahr('Name vergeben', gesperrt('Übernehmen')); await name('Drei'); await tippe('Übernehmen');
    await tippe('Mehr zu Drei', 'Löschen', 'Behalten'); gleich('behalten', rbs().length, 2);
    await tippe('Drei', 'Mehr zu', 'Löschen', 'Löschen'); await warte(100);
    gleich('gelöscht', rbs().map((r) => r.name), ['Eins']); gleich('in der Übersicht', ueberschrift(), 'Meine Roadbooks');
    await tippe('Hilfe'); wahr('Schreibweisen', d().querySelector('main').textContent.includes('So wird getippt')); await tippe('Roadbooks');
  },
  async 'Senden'() {
    leeren(); ablegen('a', 'Öß °ÿ >?~', [[[45500, 780], [90200]], [], [], [], [], [], [], [[59999900, 999999]]]); await oeffne('#/r/a'); ora(true);
    await tippe('An ORA senden'); await bis(() => steht() === 'Mit ORA verbunden');
    gleich('verbunden: nur Haken und Senden', [steht(), d().querySelectorAll('ol').length, links(), Boolean(finde('Aktualisieren'))], ['Mit ORA verbunden', 0, [], false]);
    finde('An ORA senden').click(); await warte(60); gleich('zu früh', geraet.empfangen.length, 0); await warte(420);
    geraet.langsam = 120; finde('An ORA senden').click(); await warte(30); gleich('während es sendet', gesperrt('Sendet …'), true);
    await bis(() => steht()?.startsWith('Weiter am Gerät')); gleich('danach', [steht(), geraet.empfangen.length], ['Weiter am GerätAm ORA auf ÜBERNEHMEN tippen.', 1]);
    const x = auspacken(geraet.empfangen[0]);
    gleich('Inhalt', [x.name, x.pruefungen[0].wegpunkte, x.pruefungen[7].wegpunkte], ['Öß °ÿ >?~', [{ zeit: 45500, strecke: 780 }, { zeit: 90200, strecke: null }], [{ zeit: 59999900, strecke: 999999 }]]);
    const vorher = gefragt; oraAn = false; await warte(2500); gleich('bleibt stehen und fragt nicht mehr', [steht().slice(0, 15), gefragt], ['Weiter am Gerät', vorher]);
    await tippe('Fertig'); gleich('zurück beim Roadbook', w().location.hash, '#/r/a');
    // Das groesste Roadbook, und jede vierte Frage geht verloren
    const lang = Array.from({ length: 25 }, (_, i) => [58000000 + i * 79900, 100000 + i * 37499]); leeren(); ablegen('g', 'W'.repeat(24), Array(8).fill(lang));
    await oeffne('#/r/g'); ora(true, { verliert: 4 }); await tippe('An ORA senden'); await bis(() => steht() === 'Mit ORA verbunden'); await warte(450);
    await tippe('An ORA senden'); await bis(() => steht()?.startsWith('Weiter')); gleich('groß', [geraet.empfangen.length, auspacken(geraet.empfangen[0]).pruefungen.flatMap((p) => p.wegpunkte).length], [1, 200]);
  },
  async 'Senden geht nicht'() {
    leeren(); ablegen('a', 'Eins', [[[60000]]]);
    const versuch = async (mehr) => { await oeffne('#/r/a'); ora(true, mehr); await tippe('An ORA senden'); await bis(() => steht() === 'Mit ORA verbunden'); await warte(450); await tippe('An ORA senden'); };
    await versuch({ urteil: [3] }); await bis(blatt); gleich('besetzt', blatt(), 'ORA fragt schon'); await tippe('Schließen'); gleich('noch einmal möglich', gesperrt('An ORA senden'), false);
    await versuch({ urteil: [2, 8, 2, 67] }); await bis(blatt); gleich('abgelehnt', [blatt(), d().querySelector('dialog').textContent.includes('Prüfung 2, Wegpunkt C')], ['Nicht angenommen', true]);
    await versuch({ direkt: false }); await bis(() => links().length); gleich('Umweg über die Seite', [links(), d().querySelector('footer').textContent.includes('Seite von ORA')], [['An ORA senden'], true]);
    const a = finde('An ORA senden'); const [adresse, paket] = a.href.split('#'); gleich('Link', [adresse, a.target, auspacken(paket).name], ['http://192.168.4.1/empfang', '_blank', 'Eins']);
    a.addEventListener('click', (e) => e.preventDefault()); a.click(); await warte(900); gleich('danach beim Roadbook', w().location.hash, '#/r/a');
    // Neu verbunden, neu versucht
    await versuch({ direkt: false }); await bis(() => links().length); oraAn = false; await bis(() => steht() === 'Noch keine Verbindung zu ORA', 9000); geraet.direkt = true; oraAn = true;
    await bis(() => steht() === 'Mit ORA verbunden'); await warte(450); await tippe('An ORA senden'); await bis(() => steht()?.startsWith('Weiter')); gleich('nach dem Wiederverbinden wieder direkt', geraet.empfangen.length, 1);
    // Mittendrin weggegangen: Das Ergebnis gehoert niemandem mehr.
    await versuch({ langsam: 300 }); await tippe('Roadbook'); await warte(700); gleich('weggegangen', [ueberschrift(), blatt() ?? null], ['Eins', null]);
  },
  async 'Verbindung'() {
    leeren(); ablegen('a', 'Eins', [[[60000]]]); await oeffne('#/r/a'); ora(false);
    await tippe('An ORA senden'); await bis(() => steht() !== 'Suche ORA …');
    gleich('keine Verbindung', [steht(), d().querySelectorAll('ol li').length, links(), gesperrt('Aktualisieren')], ['Noch keine Verbindung zu ORA', 3, [], false]);
    await tippe('Aktualisieren'); await bis(() => links().length);
    gleich('vergeblich: Ausweg', [steht(), links()], ['Noch keine Verbindung zu ORA', ['Trotzdem senden']]);
    wahr('Hinweis', d().querySelector('.ausweg').textContent.includes('mobilen Daten'));
    oraAn = true; await bis(() => steht() === 'Mit ORA verbunden'); gleich('schaltet von selbst um', [steht(), links(), gesperrt('An ORA senden')], ['Mit ORA verbunden', [], false]);
    oraAn = false; await bis(() => steht() !== 'Mit ORA verbunden', 9000); gleich('und zurück, ohne alten Ausweg', [steht(), links()], ['Noch keine Verbindung zu ORA', []]);
    oraAn = true; await tippe('Aktualisieren'); await bis(() => steht() === 'Mit ORA verbunden'); gleich('Aktualisieren findet', steht(), 'Mit ORA verbunden');
    await tippe('Roadbook', 'An ORA senden'); gleich('neu geöffnet, neu gefragt', ['Suche ORA …', 'Mit ORA verbunden'].includes(steht()), true);
    // Schaltet der Schirm um, waehrend es schon zurueck geht, bleibt er trotzdem gesperrt.
    await oeffne('#/r/a'); ora(false); await tippe('An ORA senden'); await bis(() => steht() === 'Noch keine Verbindung zu ORA');
    const echt = w().history.back; w().history.back = () => {}; finde('Roadbook').click(); oraAn = true; await warte(900);
    gleich('gesperrt, bis der Wechsel da ist', [d().getElementById('app').inert, steht()], [true, 'Noch keine Verbindung zu ORA']); w().history.back = echt;
    // Ein Blatt bleibt offen, auch wenn sich darunter etwas aendert.
    await oeffne(); ora(false); await tippe('Von ORA holen'); await bis(() => steht() === 'Noch keine Verbindung zu ORA');
    const b = d().createElement('dialog'); d().body.append(b); oraAn = true; await warte(1800); gleich('Blatt bleibt', [b.isConnected, steht()], [true, 'Noch keine Verbindung zu ORA']); b.remove();
    await bis(() => steht() === 'Mit ORA verbunden'); gleich('danach', steht(), 'Mit ORA verbunden');
    // Ein Browser, der gar nicht fragen darf
    await oeffne('#/r/a'); w().RTCPeerConnection = undefined; await tippe('An ORA senden'); await warte(50); await tippe('Aktualisieren'); await bis(() => links().length);
    gleich('ohne Erkennung bleibt der Ausweg', links(), ['Trotzdem senden']);
  },
  async 'Von ORA holen'() {
    const holen = async (mehr) => { await oeffne(); ora(true, mehr); await tippe('Von ORA holen'); await bis(() => steht() === 'Mit ORA verbunden'); await warte(450); await tippe('Roadbook holen'); };
    const inhalt = (rb) => JSON.parse(R.zuDatensatz(rb)).pruefungen;
    leeren(); await oeffne(); ora(true); await tippe('Von ORA holen'); await bis(() => steht() === 'Mit ORA verbunden');
    gleich('nur eine Taste', [ueberschrift(), [...d().querySelectorAll('footer button, footer a')].map((b) => b.textContent), d().querySelectorAll('ol').length], ['Von ORA holen', ['Roadbook holen'], 0]);
    ablegen('alt', 'Älteres', [[[60000]]]); await warte(450); await tippe('Roadbook holen'); await bis(() => finde('Weiter'));
    const fertig = () => [d().querySelector('.zustand p')?.textContent, d().querySelector('.zustand b')?.textContent, [...d().querySelectorAll('button, a')].map((b) => b.textContent)];
    gleich('bestätigt', fertig(), ['Erfolgreich übertragen', beispiel.datensatz.name, ['Weiter']]);
    const da = () => rbs().find((r) => r.name === beispiel.datensatz.name);
    gleich('liegt da', [rbs().length, inhalt(da())], [2, beispiel.datensatz.pruefungen]);
    const vorher = gefragt; oraAn = false; await warte(2500); gleich('bleibt stehen und fragt nicht mehr', [fertig()[0], gefragt], ['Erfolgreich übertragen', vorher]);
    await tippe('Weiter'); gleich('im Hauptmenü, ganz oben', [ueberschrift(), d().querySelector('.karte b').textContent], ['Meine Roadbooks', beispiel.datensatz.name]); localStorage.removeItem('ora.roadbook.alt');
    await holen({ verliert: 3 }); await bis(() => finde('Weiter')); gleich('unverändert: keine Frage, keine Kopie', [...fertig(), rbs().length, blatt() ?? null], ['Schon auf dem Handy', beispiel.datensatz.name, ['Weiter'], 1, null]);
    const meins = rbs()[0]; localStorage.setItem(`ora.roadbook.${meins.id}`, text({ ...meins, pruefungen: [R.leerePruefung(), ...meins.pruefungen.slice(1)] }));
    await holen(); await bis(blatt); gleich('hier geändert: Rückfrage', [blatt(), Boolean(finde('Durch das von ORA ersetzen'))], ['Dieses Roadbook gibt es schon', true]);
    await tippe('Durch das von ORA ersetzen'); gleich('ersetzt', [fertig()[0], rbs().length, inhalt(rbs()[0]), blatt() ?? null], ['Erfolgreich übertragen', 1, beispiel.datensatz.pruefungen, null]);
    localStorage.setItem(`ora.roadbook.${meins.id}`, text({ ...meins, pruefungen: [R.leerePruefung(), ...meins.pruefungen.slice(1)] })); await holen(); await bis(blatt); await tippe('Beide behalten'); gleich('beide', [fertig()[1], rbs().length], [`${beispiel.datensatz.name} (2)`, 2]);
    await oeffne(); ora(true); await tippe('Von ORA holen'); await bis(() => steht() === 'Mit ORA verbunden'); await warte(450); await tippe('Roadbook holen'); await bis(blatt); await tippe('Abbrechen'); gleich('abgebrochen', [steht(), gesperrt('Roadbook holen')], ['Mit ORA verbunden', false]);
    await holen({ absage: [1] }); await bis(blatt); gleich('leer', [blatt(), d().querySelector('dialog p').textContent], ['Nichts zu holen', 'ORA ist leer.']);
    await holen({ absage: [2, 3] }); await bis(blatt); gleich('rot', d().querySelector('dialog p').textContent, 'Erst Prüfung 3 am Gerät berichtigen.');
    await holen({ paket: alsBytes(beispiel.paket).map((b, k) => (k === 20 ? b ^ 4 : b)) }); await bis(() => links().length); gleich('kommt nicht heil an: Umweg', links(), ['ORA-Seite öffnen']);

    // Der Umweg ueber die Datei
    leeren(); await holen({ direkt: false }); await bis(() => links().length);
    gleich('Umweg', [links(), d().querySelectorAll('ol li').length, Boolean(finde('Datei öffnen'))], [['ORA-Seite öffnen'], 2, true]);
    const a = finde('ORA-Seite öffnen'); gleich('Adresse', [a.href, a.target], ['http://192.168.4.1/holen', '_blank']);
    a.addEventListener('click', (e) => e.preventDefault()); a.click(); await warte(700);
    oraAn = false; await warte(6500); gleich('ORA wieder aus: die Schritte bleiben', [links(), Boolean(finde('Datei öffnen'))], [['ORA-Seite öffnen'], true]);
    // So kommt die Datei vom Geraet: ohne "geaendert", ohne Zeilenumbrueche.
    await waehleDatei(text({ format: 1, name: 'Vom Gerät', pruefungen: Array.from({ length: 8 }, (_, i) => ({ modus: 'abA', wegpunkte: i ? [] : [{ zeit: 60000, strecke: null }, { zeit: 90000, strecke: 780 }] })) }));
    gleich('hereingeholt', [...fertig().slice(0, 2), rbs().length, wps(1).length, wps(1)[1].strecke], ['Erfolgreich übertragen', 'Vom Gerät', 1, 2, 780]); await tippe('Weiter'); gleich('auch über die Datei ins Hauptmenü', ueberschrift(), 'Meine Roadbooks');
    await oeffne(); ora(false); await tippe('Von ORA holen'); await bis(() => steht() === 'Noch keine Verbindung zu ORA');
    wahr('Wörter wie am Gerät', d().querySelector('main').textContent.includes('GERÄT tippen, dann bei HANDY auf VERBINDEN'));
    gleich('ohne Verbindung', [...d().querySelectorAll('footer button, footer a')].map((b) => b.textContent), ['Aktualisieren']);
    await tippe('Aktualisieren'); await bis(() => links().length); const v = finde('Trotzdem öffnen'); v.addEventListener('click', (e) => e.preventDefault()); v.click(); await warte(700);
    gleich('trotzdem', [links(), Boolean(finde('Datei öffnen'))], [['ORA-Seite öffnen'], true]);
  },
  // Im Browser eines Handys gibt es nur die Anleitung zum Installieren.
  async 'Installieren'() {
    leeren(); ablegen('a', 'Altes', [[[60000, 500]]]); ablegen('b', 'Leeres', []);
    const tasten = () => [...d().querySelectorAll('button, a')].map((b) => b.childNodes[0].textContent);
    const zeigt = (x) => d().querySelector('main').textContent.includes(x);
    for (const ziel of ['', '#/r/a', '#/r/a/1/B', '#/neu', '#/quatsch']) {
      await oeffne(ziel); handy('android');
      gleich(`Android ${ziel}`, [ueberschrift(), tasten()], ['Zuerst die App installieren', []]);
    }
    wahr('Weg übers Menü', zeigt('Menü des Browsers') && zeigt('Startbildschirm') && zeigt('Chrome'));
    const bietet = (prompt) => { const e = new (w().Event)('beforeinstallprompt'); e.prompt = prompt; w().dispatchEvent(e); };
    let gefragt = 0;
    bietet(async () => { gefragt++; return { outcome: 'dismissed' }; }); gleich('Taste erscheint', tasten(), ['App installieren']);
    await tippe('App installieren'); gleich('gefragt, danach wieder übers Menü', [gefragt, tasten(), zeigt('Menü des Browsers')], [1, [], true]);
    bietet(async () => { throw new Error('nicht jetzt'); }); await tippe('App installieren'); gleich('Absage des Browsers', [tasten(), zeigt('Menü des Browsers')], [[], true]);
    bietet(async () => ({ outcome: 'accepted' })); await tippe('App installieren'); gleich('zugesagt', [ueberschrift(), tasten(), zeigt('Menü des Browsers')], ['Die App ist installiert', [], false]);
    await oeffne(); handy('android'); w().dispatchEvent(new (w().Event)('appinstalled')); gleich('übers Menü installiert', [ueberschrift(), zeigt('Menü des Browsers')], ['Die App ist installiert', false]);

    await oeffne(); handy('iphone');
    wahr('iPhone', zeigt('Auf Teilen tippen') && zeigt('„Zum Home-Bildschirm“ wählen') && zeigt('Safari') && !zeigt('Startbildschirm'));
    gleich('was hier noch liegt', [tasten().sort(), gesperrt('Leeres'), gesperrt('Altes')], [['Altes', 'Leeres'], true, false]);
    let datei = null; w().navigator.canShare = () => true; w().navigator.share = async (x) => { [datei] = x.files; };
    await tippe('Altes'); await warte(30); gleich('als Datei', [datei.name, R.datensatzPruefen(await datei.text()).ergebnis], ['Altes.ora.txt', 'angenommen']);
    leeren(); await oeffne(); handy('iphone'); gleich('nichts mehr da', [tasten(), zeigt('Hier liegen')], [[], false]);

    for (const [was, art] of [['iPhone', 'iphone-app'], ['Android', 'android-app']]) { await oeffne(); handy(art); gleich(`installiert, ${was}`, [ueberschrift(), tasten().includes('Roadbook anlegen')], ['Meine Roadbooks', true]); }
  },
  async 'Speicher und falsche Orte'() {
    leeren(); ablegen('a', 'Eins', [[[60000]]]); localStorage.setItem('ora.roadbook.kaputt', '{"x":'); await oeffne();
    gleich('Beschädigtes stört nicht', d().querySelectorAll('.karte').length, 1);
    for (const h of ['#/r/gibtsnicht', '#/r/a/9', '#/r/a/1/Q', '#/r/a/1/A', '#/r/a/x', '#/quatsch', '#/r/gibtsnicht/senden']) { await oeffne(h); gleich(h, ueberschrift(), 'Meine Roadbooks'); }
    await oeffne('#/r/a/1/B'); const alt = w().Storage.prototype.setItem;
    w().Storage.prototype.setItem = () => { throw new Error('voll'); };
    await tippe('Entfernen'); gleich('Meldung bleibt', blatt(), 'Nicht gespeichert'); w().Storage.prototype.setItem = alt; await tippe('Schließen');
    gleich('nichts verloren', JSON.parse(localStorage.getItem('ora.roadbook.a')).pruefungen[0].wegpunkte.length, 1);
  },
  // Tippt wahllos und prueft nach jedem Schritt, was immer gelten muss.
  async 'Affentest'() {
    leeren(); ablegen('a', 'Eins', [[[60000, 500], [120000, 900]]]); await oeffne(); ora(true);
    const geworfen = []; w().addEventListener('error', (e) => geworfen.push(e.message)); w().addEventListener('unhandledrejection', (e) => geworfen.push(String(e.reason)));
    d().addEventListener('click', (x) => { if (x.target.closest('a')) x.preventDefault(); });
    w().HTMLInputElement.prototype.click = () => {}; w().HTMLAnchorElement.prototype.click = () => {};
    w().navigator.canShare = () => true; w().navigator.share = async () => {};
    let keim = Number(wahl.get('keim') ?? 20261225); const zufall = (n) => { keim = (keim * 1103515245 + 12345) % 2147483648; return Math.floor(keim / 2147483648 * n); };
    const weg = []; let gesendet = 0; let zeit = 1000;           // eigene Uhr, damit es schneller geht als mit echtem Finger
    for (let k = 0; k < 600 && fehler.length < 5; k++) {
      // Aus Getipptem wird selten etwas, das man senden darf. Darum ab und zu ein gutes.
      if (k % 50 === 25) { ablegen('z', 'Zwei', [[[60000, 500]]]); w().location.hash = zufall(2) ? '#/r/z' : '#/holen'; await warte(40); }
      const boden = d().querySelector('dialog') ?? d();
      let ziele = [...boden.querySelectorAll('button:not(:disabled), a[href]')];
      // Ziffern gibt es zwoelf, alles andere einmal: ausgleichen.
      if (zufall(2)) { const andere = ziele.filter((b) => !b.closest('.ziffern')); if (andere.length) ziele = andere; }
      // Bis hierher findet Zufall selten, und dann soll er auch senden und holen.
      const haupt = d().querySelector('main.senden footer .taste:not(:disabled)');
      if (haupt && !d().querySelector('dialog') && zufall(3)) ziele = [haupt];
      else if (!d().querySelector('dialog') && !zufall(6)) { const hin = ziele.filter((b) => /^(An ORA senden|Von ORA holen)$/.test(b.textContent)); if (hin.length) ziele = hin; }
      const feld = d().getElementById('name');
      if (feld && zufall(2)) await name(['Tag 1', 'Ö', '', 'x'.repeat(30), ' a  b ', 'Eins'][zufall(6)] + zufall(9));
      const b = ziele[zufall(ziele.length)]; weg.push(b.getAttribute('aria-label') ?? b.textContent.slice(0, 20));
      if (b.tagName === 'A') { gesendet++; const x = b.href.split('#')[1]; if (x) gleich('Link gilt', R.datensatzPruefen(new TextDecoder().decode(Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))).ergebnis, 'angenommen'); } else {
        const [x, y] = stelle(b); w().performance.now = () => zeit;
        zeit += 500; finger(x, y);
        if (!zufall(4)) oraAn = !oraAn;
        if (!zufall(8)) { geraet.direkt = !geraet.direkt; geraet.urteil = [[1], [3], [2, 3, 0, 0]][zufall(3)]; }
        if (!zufall(10)) { zeit += 100; await warte(0); finger(x, y); }          // auch mal doppelt
      }
      // Zurueck-Geste. Nicht vom ersten Schirm aus, das verliesse diese Seite.
      if (!zufall(25) && w().history.state?.tiefe > 0 && !d().getElementById('app').inert) { const da = new Promise((r) => { w().addEventListener('popstate', r, { once: true }); }); w().history.back(); await Promise.race([da, warte(3000)]); }
      for (let i = 0; i < 60 && (i < 2 || d().getElementById('app').inert); i++) await warte(18);   // langsamer als 200 Schirmwechsel in 10 s, sonst bremst der Browser
      const spur = () => weg.slice(-8).join(' > ');
      const alle = rbs();
      for (const r of alle) {
        const gut = r.pruefungen.length === 8 && R.nameGueltig(r.name) && r.pruefungen.every((p) => p.wegpunkte.length <= 25
          && p.wegpunkte.every((x) => Number.isInteger(x.zeit) && x.zeit >= 0 && x.zeit % 100 === 0 && Number.isInteger(x.strecke) && x.strecke >= 0)
          && (!p.wegpunkte.length || p.wegpunkte.at(-1).zeitGetippt || p.wegpunkte.at(-1).streckeGetippt)
          && p.wegpunkte.every((x, i) => (x.zeitGetippt || x.zeit === (p.wegpunkte[i - 1]?.zeit ?? 0)) && (x.streckeGetippt || x.strecke === (p.wegpunkte[i - 1]?.strecke ?? 0))));
        if (!gut) wahr(`Gespeichertes stimmt nicht nach ${spur()}: ${text(r).slice(0, 300)}`, false);
        if (!R.hindernis(r) && R.datensatzPruefen(R.zuDatensatz(r)).ergebnis !== 'angenommen') wahr(`Frei, aber nicht sendbar nach ${spur()}`, false);
      }
      if (new Set(alle.map((r) => r.name)).size !== alle.length) wahr(`Name doppelt nach ${spur()}`, false);
      if (!d().querySelector('main') || d().querySelectorAll('dialog').length > 1) wahr(`Schirm fehlt oder zwei Blätter nach ${spur()}`, false);
      if (geworfen.length) wahr(`${geworfen.pop()} nach ${spur()}`, false);
    }
    wahr('auch Links oder direkt gesendet', gesendet + geraet.empfangen.length > 0);
    for (const x of geraet.empfangen) gleich('Gesendetes gilt', R.datensatzPruefen(JSON.stringify(auspacken(x))).ergebnis, 'angenommen');
  },
  async 'Schirme vermessen'() {
    const lang = Array.from({ length: 25 }, (_, i) => [58000000 + i * 79900, 100000 + i * 37499]);
    const falsch = [[59000000, 5000], [59100000, 4000], [59200000]];
    const groessen = [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024], [844, 390]];
    for (const modus of ['abA', 'abschnitt']) {
      leeren(); ablegen('a', 'WWWWWWWWWWWWWWWWWWWWWWWW', [lang, falsch], modus); ablegen('b', 'Ennstal-Classic Tag 2', [lang, lang, lang]);
      const schirme = { Übersicht: [''], Hilfe: ['#/hilfe'], Neu: ['#/neu'], Roadbook: ['#/r/a'], 'Roadbook frei': ['#/r/b'], 'Prüfung lang': ['#/r/a/1'], 'Prüfung rot': ['#/r/a/2'], 'Prüfung leer': ['#/r/a/3'],
        'Wegpunkt Z': ['#/r/a/1/Z'], 'Wegpunkt rot': ['#/r/a/2/C'], Menü: ['#/r/b', 'Mehr zu'], Löschen: ['#/r/a', 'Mehr zu', 'Löschen'], Umbenennen: ['#/r/a', 'Mehr zu', 'Umbenennen'], 
        Senden: ['#/r/b', 'An ORA senden', false], 'Senden vergeblich': ['#/r/b', 'An ORA senden', 'Aktualisieren', false], 'Senden verbunden': ['#/r/b', 'An ORA senden', true], 'Senden weiter': ['#/r/b', 'An ORA senden', true, 'An ORA senden', 'Weiter am Gerät'], 'Senden Umweg': ['#/r/b', 'An ORA senden', true, 'An ORA senden', 'Direkt'],
        Holen: ['#/hilfe', 'Roadbooks', 'Von ORA holen', false], 'Holen verbunden': ['#/hilfe', 'Roadbooks', 'Von ORA holen', true], 'Holen fertig': ['#/hilfe', 'Roadbooks', 'Von ORA holen', true, 'Roadbook holen', 'Erfolgreich'], 'Holen Umweg': ['#/hilfe', 'Roadbooks', 'Von ORA holen', true, 'Roadbook holen', 'Direkt'], 'Installieren iPhone': [''], 'Installieren Android': [''], 'Erster Start': [''] };
      for (const [n, [hash, ...weg]] of Object.entries(schirme)) {
        const merke = n === 'Erster Start' ? Object.entries(localStorage) : []; if (merke.length) leeren();
        const stelle2 = weg.findIndex((x) => typeof x === 'boolean'); const [verbunden = null, dann, wort] = stelle2 < 0 ? [] : weg.splice(stelle2);
        await oeffne(hash); if (verbunden !== null) { ora(verbunden, { direkt: wort !== 'Direkt', paket: alsBytes(groesstes.paket) }); [...Object.keys(localStorage)].filter((x) => localStorage.getItem(x).includes(groesstes.datensatz.name)).forEach((x) => localStorage.removeItem(x)); }
        if (weg.length) await tippe(...weg);
        if (verbunden !== null) { const soll = verbunden ? 'Mit ORA verbunden' : 'Noch keine Verbindung zu ORA'; await bis(() => steht() === soll && (!weg.includes('Aktualisieren') || links().length)); gleich(`${n}: Zustand`, steht(), soll); }
        if (dann) { await warte(450); await tippe(dann); await bis(() => d().querySelector('main').textContent.includes(wort)); wahr(`${n}: ${wort}`, d().querySelector('main').textContent.includes(wort)); }
        if (n.startsWith('Installieren')) handy(n.endsWith('iPhone') ? 'iphone' : 'android');
        for (const [b, h] of groessen) {
          rahmen.width = b; rahmen.height = h; await warte(20); wo = `${n} ${modus} ${b}x${h}`;
          const boden = d().querySelector('dialog') ?? d().querySelector('main');
          wahr('rollt nicht seitlich', d().documentElement.scrollWidth <= b);
          for (const e of boden.querySelectorAll('*')) {
            if (e.closest('svg') || !e.getClientRects().length) continue;
            const r = e.getBoundingClientRect(); const was = `${e.tagName.toLowerCase()}.${e.className} "${e.textContent.trim().slice(0, 24)}"`;
            if (r.right > b + 1 || r.left < -1) wahr(`${was} ragt hinaus (${Math.round(r.left)}..${Math.round(r.right)})`, false);
            if (/^(BUTTON|A)$/.test(e.tagName) && (r.width < 40 || r.height < 40)) wahr(`${was} nur ${Math.round(r.width)}x${Math.round(r.height)}`, false);
            if (e.tagName !== 'INPUT' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline') wahr(`${was} läuft über (${e.scrollWidth} in ${e.clientWidth})`, false);
          }
          // Nebeneinander stehende Texte duerfen sich nicht ueberdecken.
          for (const z of boden.querySelectorAll('.zeile, .feld, .schnitt, .summe, header')) {
            const k = [...z.children].filter((e) => !e.matches('svg')).map((e) => { const g = d().createRange(); g.selectNodeContents(e); return [g.getBoundingClientRect(), e]; }).filter(([r]) => r.width);
            for (let i = 1; i < k.length; i++) if (k[i][0].left < k[i - 1][0].right - 1 && k[i][0].top < k[i - 1][0].bottom - 1 && k[i][0].bottom > k[i - 1][0].top + 1) wahr(`"${k[i - 1][1].textContent}" stößt an "${k[i][1].textContent}"`, false);
          }
          if (n.startsWith('Wegpunkt')) wahr('Ziffernfeld ganz zu sehen', d().querySelector('nav').getBoundingClientRect().bottom <= h + 1);
        }
        rahmen.width = 390; rahmen.height = 844; merke.forEach(([k, x]) => localStorage.setItem(k, x));
      }
    }
  },
};

if (!['localhost', '127.0.0.1'].includes(location.hostname)) aus.textContent = 'Läuft nur auf dem eigenen Rechner: Der Test löscht alle Roadbooks dieser Adresse.';
else if (history.length > 40) aus.textContent = 'Bitte in einem neuen Tab öffnen: Der Verlauf ist fast voll (50 Einträge), dann führt Zurück aus der Prüfung hinaus.';
else {
  for (const r of await navigator.serviceWorker?.getRegistrations() ?? []) await r.unregister();
  for (const n of await caches.keys()) await caches.delete(n);
  for (const [n, f] of Object.entries(ablauf)) {
    if ((wahl.has('nur') && !passt(n, 'nur')) || passt(n, 'ohne')) continue;
    wo = n; aus.textContent = `läuft … ${n}`;
    try { await f(); } catch (e) { anzahl++; fehler.push(`${wo}: ${e.message}`); }
  }
  leeren();
  document.title = fehler.length ? `${fehler.length} Fehler` : 'alles richtig';
  aus.textContent = `${anzahl} geprüft, ${fehler.length} Fehler\n\n${fehler.join('\n')}`;
}
