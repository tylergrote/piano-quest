// Offline support: serve the app from the cache and refresh it in the background.
// Change VERSION on each release so old files are cleared. Only this game's caches (pq-) are touched:
// Guitar Quest lives on the same website and keeps its own (gq-).
const VERSION = 'pq-2026-12-18j';
const ART = ['map-bg.webp','av-a.png','av-b.png','av-c.png','mk-a.png','mk-b.png','mk-c.png','crest.png','coin.png','chest.png','d20.png',
  'lm0.png','lm1.png','lm2.png','lm3.png','lm4.png','lm5.png','lm6.png',
  ...[1,2,3,4,5,6].flatMap(n => [`boss-${n}.png`, `boss-${n}-down.png`]),
  ...['tempo','memory','detective','drama','composer','comeback','repertoire','recording','explorer'].map(b => `badge-${b}.png`)].map(f => 'art/' + f);
const SHELL = ['./', 'index.html', 'cloud.js', 'firebase-config.js', 'vendor/firebase.js', 'vendor/qrcode.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', ...ART];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's own short-term cache, so a new version never stores old files
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pq-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const mine = u.origin === location.origin;
  const fonts = u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  if (!mine && !fonts) return;            // the database talks to Firebase directly
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: mine });
    const net = (mine ? fetch(u.href, { cache: 'no-cache' }) : fetch(e.request)).then(r => { if (r.ok) c.put(mine ? new Request(u.origin + u.pathname) : e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
