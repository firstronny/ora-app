// Damit die App ohne Internet laeuft: Beim ersten Oeffnen legt sie alle ihre
// Dateien im Handy ab und nimmt sie danach von dort. STAND aendert sich mit
// dem Inhalt (python stand.py), daran merkt das Handy eine neue Fassung.
const STAND = '228c8946f1d9';
const DATUM = '2026-12-25';
const SUMME = '1660b4bcbade2a9526086f56a0e4a81f2fbf059eb524d595de812fec8d1befd8';     // aller Dateien hintereinander, in dieser Reihenfolge
const DATEIEN = ['./', 'app.css', 'app.js', 'regeln.js', 'speicher.js', 'manifest.webmanifest',
  'symbole/ora-180.png', 'symbole/ora-192.png', 'symbole/ora-512.png', 'symbole/ora-512-rand.png'];
const LAGER = `ora-app-${DATUM}-${STAND}`;

// Holt alle Dateien und legt sie nur ab, wenn sie zusammengehoeren: Kurz nach
// dem Veroeffentlichen kann der Server noch einzelne alte liefern. Passt die
// Summe nicht, bleibt die bisherige Fassung, und das naechste Oeffnen
// versucht es wieder.
async function einlagern() {
  const antworten = await Promise.all(DATEIEN.map((d) => fetch(`${d}?${STAND}`, { cache: 'reload' })));
  if (!antworten.every((a) => a.ok)) throw new Error('Datei fehlt');
  const bytes = await new Blob(await Promise.all(antworten.map((a) => a.clone().arrayBuffer()))).arrayBuffer();
  const summe = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (summe !== SUMME) throw new Error('gemischte Fassungen');
  const lager = await caches.open(LAGER);
  await Promise.all(DATEIEN.map((d, i) => lager.put(d, antworten[i])));
}

self.addEventListener('install', (e) => {
  e.waitUntil(einlagern().then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((alle) => Promise.all(alle.filter((n) => n.startsWith('ora-app-') && n !== LAGER).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Die Pruefung der Regeln (test/) muss sehen, was gerade in den Dateien
  // steht, und haengt darum ?frisch an.
  if (new URL(e.request.url).searchParams.has('frisch')) return;
  e.respondWith(caches.open(LAGER).then((l) => l.match(e.request, { ignoreSearch: true })).then((da) => da ?? fetch(e.request)));
});
