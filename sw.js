// Grenzsteinfinder – Offline-Speicher (Pabst Precision Farming Kit)
const VERSION = 'gsf-v5';
const APP = [
  './', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://unpkg.com/shpjs@4.0.4/dist/shp.js'
];
const TILES = 'gsf-karte';
const MAX_TILES = 1500;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(APP.map(u =>
    fetch(u, {mode: u.startsWith('http') ? 'cors' : 'same-origin', cache: 'reload'})
      .then(r => r.ok ? c.put(u, r) : null).catch(() => null)))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== TILES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trimTiles(){
  const c = await caches.open(TILES); const ks = await c.keys();
  for(let i = 0; i < ks.length - MAX_TILES; i++) await c.delete(ks[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request; if(req.method !== 'GET') return;
  const url = new URL(req.url);
  // App-Seite: erst Netz (neueste Version), sonst Speicher
  if(req.mode === 'navigate'){
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put('./index.html', cp)); return r; })
      .catch(() => caches.match('./index.html', {ignoreSearch: true})));
    return;
  }
  // Kartenkacheln: erst Netz, angesehene Kacheln merken, offline aus dem Speicher
  if(/geoservices\.bayern\.de|tile\.openstreetmap\.org/.test(url.hostname)){
    e.respondWith(fetch(req).then(r => {
      const cp = r.clone();
      caches.open(TILES).then(c => c.put(req, cp)).then(trimTiles).catch(() => {});
      return r;
    }).catch(() => caches.match(req).then(m => m || new Response('', {status: 504}))));
    return;
  }
  // Programmdateien und Bibliotheken: erst Speicher, sonst Netz
  e.respondWith(caches.match(req, {ignoreSearch: url.origin === location.origin}).then(m => m || fetch(req).then(r => {
    if(r.ok && (url.origin === location.origin || /cdnjs|unpkg/.test(url.hostname))){ const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
    return r;
  })));
});
