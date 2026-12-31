// Prueft regeln.js gegen testfaelle.json. Laeuft im Browser (test/index.html)
// und braucht kein Werkzeug. R ist das Modul regeln.js, hereingereicht, damit
// die Seite es an jedem Zwischenspeicher vorbei laden kann.
// V ist ebenso verbindung.js.
// Rueckgabe: { anzahl, fehler: [Text] }.

const text = (x) => JSON.stringify(x, (_, w) => (w && typeof w === 'object' && !Array.isArray(w)
  ? Object.fromEntries(Object.entries(w).sort(([a], [b]) => (a < b ? -1 : 1))) : w));

export function pruefen(R, faelle, V) {
  const puffer = (feld, tasten) => [...tasten].reduce((p, t) => R.druecken(feld, p, /\d/.test(t) ? t : 'trenner') ?? p, '');

  function bearbeiten(schritte) {
    let p = R.leerePruefung();
    for (const s of schritte) {
      const i = s.wp.charCodeAt(0) - 66;
      if (s.eingabeart) p = { ...p, modus: s.eingabeart };
      if (s.aktion === 'tippen') {
        // Taste fuer Taste, wie in der App.
        for (let n = 1; n <= s.tasten.length; n++) p = R.tippen(p, i, s.feld, puffer(s.feld, s.tasten.slice(0, n)));
      } else if (s.aktion === 'leeren') p = R.leeren(p, i, s.feld);
      else p = R.entfernen(p, i);
    }
    return { eingabeart: p.modus, wegpunkte: p.wegpunkte, zaehlt: R.zaehlt(p), rot: R.rote(p) };
  }

  const fehler = [];
  let anzahl = 0;
  const gleich = (was, ist, soll) => { anzahl++; if (text(ist) !== text(soll)) fehler.push(`${was}\n  soll ${text(soll)}\n  ist  ${text(ist)}`); };

  for (const f of faelle.eingabe) {
    const p = puffer(f.feld, f.tasten);
    gleich(`Eingabe ${f.feld} ${f.tasten}`, f.feld === 'zeit' ? R.millis(p) : R.meter(p), f.ergebnis);
  }
  for (const f of faelle.bearbeiten) gleich(`Bearbeiten: ${f.name}`, bearbeiten(f.schritte), f.ergebnis);
  for (const f of faelle.datensatz) {
    const roh = f.roh ?? JSON.stringify(f.datensatz);
    gleich(`Datensatz: ${f.name}`, R.datensatzPruefen(roh), f.erwartet);
    // Was angenommen wird, muss die App oeffnen und unveraendert weitergeben.
    if (f.erwartet.ergebnis !== 'angenommen') continue;
    const rb = R.ausDatensatz(roh);
    gleich(`Hin und zurück: ${f.name}`, JSON.parse(R.zuDatensatz(rb)).pruefungen,
      f.datensatz.pruefungen.map((p) => ({ modus: p.modus, wegpunkte: p.wegpunkte.map(({ zeit, strecke }) => ({ zeit, strecke })) })));
    gleich(`Ohne Hindernis: ${f.name}`, R.hindernis(rb), null);
    // Der Link muss beim Auspacken wieder denselben Datensatz ergeben.
    const [adresse, paket] = R.oraLink(rb).split('#');
    gleich(`Link, Adresse: ${f.name}`, [adresse, /^[\w-]+$/.test(paket)], ['http://192.168.4.1/empfang', true]);
    const roh2 = new TextDecoder().decode(Uint8Array.from(atob(paket.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
    gleich(`Link, Inhalt: ${f.name}`, JSON.parse(roh2), JSON.parse(R.zuDatensatz(rb)));
    gleich(`Link, angenommen: ${f.name}`, R.datensatzPruefen(roh2), f.erwartet);
  }

  // Direkt von ORA (7.7): Paket -> Kurzform -> Datensatz, und den nimmt die App an.
  for (const f of faelle.kurzform) {
    const paket = f.paket.match(/../g).map((x) => parseInt(x, 16));
    const kurz = V.auspacken([...paket, 0, 0, 0]);                   // hinten aufgefuellt, wie es ankommt
    gleich(`Paket heil: ${f.name}`, Boolean(kurz), true);
    const roh = R.ausKurzform(kurz ?? []);
    gleich(`Kurzform: ${f.name}`, JSON.parse(roh), f.datensatz);
    gleich(`Kurzform angenommen: ${f.name}`, R.datensatzPruefen(roh).ergebnis, 'angenommen');
    gleich(`Ein Byte falsch: ${f.name}`, V.auspacken(paket.map((b, i) => (i === paket.length - 1 ? b ^ 1 : b))), null);
    gleich(`Abgeschnitten: ${f.name}`, [V.auspacken(paket.slice(0, -1)), R.ausKurzform(kurz.slice(0, -1)), R.ausKurzform([...kurz, 0]), R.ausKurzform([2, ...kurz.slice(1)])], [null, null, null, null]);
    const rb = R.ausDatensatz(roh);
    gleich(`Gleicher Inhalt: ${f.name}`, [R.gleicherInhalt(rb, { ...rb, name: 'x' }), R.gleicherInhalt(rb, { ...rb, pruefungen: [R.tippen(rb.pruefungen[0], 0, 'zeit', '3'), ...rb.pruefungen.slice(1)] })], [true, false]);
  }
  for (const [t, soll] of [['2001:db8::1', [32, 1, 13, 184, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]], ['2001::', [32, 1, ...Array(14).fill(0)]], ['2001:1:2:3:4:5:6:7', [32, 1, 0, 1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6, 0, 7]], ['192.0.2.79', null], ['2001:1:2', null]]) gleich(`Adresse ${t}`, V.adressBytes(t), soll);
  gleich('Leere Kurzform', R.ausKurzform([]), null);

  // Was nicht in testfaelle.json steht, weil es nur Darstellung ist.
  gleich('Zeit 1:10,5', R.zeitText(70500), '1:10,5');
  gleich('Zeit 75:00', R.zeitText(4500000), '75:00');
  gleich('Strecke 12,345', R.streckeText(12345), '12,345 km');
  gleich('Strecke ab 100 km', R.streckeText(123456), '123,46 km');
  gleich('Schnitt', R.schnittText(5000, 420000), '42,9 km/h');
  gleich('Schnitt ohne Strecke', R.schnittText(0, 420000), '---');
  gleich('Name säubern', R.nameSaeubern('Rallye „Süd“ – Tag 1 🚗'), 'Rallye "Süd" - Tag 1 ');
  gleich('Dateiname', R.dateiname('Tag 1/2'), 'Tag 1-2.ora.txt');
  const rot = R.tippen(R.tippen(R.leerePruefung(), 0, 'zeit', '500'), 1, 'zeit', '400');
  gleich('Hindernis rot', R.hindernis({ pruefungen: [R.leerePruefung(), rot] }), 'Erst Prüfung 2 berichtigen');
  return { anzahl, fehler };
}
