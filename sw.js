// Damit die App ohne Internet laeuft: Beim ersten Oeffnen legt sie alle ihre
// Dateien im Handy ab und nimmt sie danach von dort. STAND aendert sich mit
// dem Inhalt (python stand.py), daran merkt das Handy eine neue Fassung. Sie
// gilt ab dem naechsten Oeffnen.
const STAND = '67a5d89a1be2';
const DATEIEN = ['./', 'app.css', 'app.js', 'regeln.js', 'speicher.js', 'manifest.webmanifest',
  'symbole/ora-180.png', 'symbole/ora-192.png', 'symbole/ora-512.png', 'symbole/ora-512-rand.png'];
const LAGER = `ora-app-${STAND}`;

self.addEventListener('install', (e) => {
  // reload: am Zwischenspeicher des Browsers vorbei, sonst mischen sich Staende.
  e.waitUntil(caches.open(LAGER).then((l) => l.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
