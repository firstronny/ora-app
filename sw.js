// Damit die App ohne Internet laeuft: Beim ersten Oeffnen legt sie alle ihre
// Dateien im Handy ab und nimmt sie danach von dort. STAND aendert sich mit
// dem Inhalt (python stand.py), daran merkt das Handy eine neue Fassung.
const STAND = '0661fa3e532a';
const DATUM = '2026-12-31';
const SUMME = '892e88cb060147fee494f4a08bb696e219f61b117a1efa93fba2a1ec5436f0b5';     // aller Dateien hintereinander, in dieser Reihenfolge
const DATEIEN = ['./', 'app.css', 'app.js', 'regeln.js', 'speicher.js', 'verbindung.js', 'manifest.webmanifest',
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
