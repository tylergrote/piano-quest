// Connects the game to Firebase, runs first-time setup, and keeps the app working offline.
// The game itself only calls window.claude.use('db') (set up in index.html); this file answers that call.
import { firebaseConfig } from './firebase-config.js';

// Which game this copy is. Family documents say which game they belong to (no 'app' means piano, the first game).
const APP = 'piano';
const FAMILY = 'pq-family';

const $ = s => document.querySelector(s);
const KEY_OK = k => /^[A-Za-z0-9_-]{24,64}$/.test(k || '');
const familyLink = k => location.origin + location.pathname + '?f=' + k;

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});   // the page's first script reloads into a new version when one takes over
}

let fbPromise = null;
function firebase() {
  if (!fbPromise) fbPromise = (async () => {
    if (!firebaseConfig) throw new Error('not-configured');
    const F = await import('./vendor/firebase.js');
    const app = F.initializeApp(firebaseConfig);
    const auth = F.getAuth(app);
    // Memory cache only. The game keeps its own offline copy (localStorage) and re-sends changes when back online.
    // Firestore's IndexedDB cache let an earlier copy of the page (setup screen, back/forward cache, a second tab)
    // hold the connection, so the game sat on "offline" with live data a tap away.
    const fs = F.initializeFirestore(app, {});
    // Anonymous sign-in: no account for the player. A device that signed in before stays signed in offline.
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('auth-timeout')), 12000);
      const stop = F.onAuthStateChanged(auth, u => { if (u) { clearTimeout(t); stop(); resolve(u); } });
      F.signInAnonymously(auth).catch(() => {});
    });
    return { F, fs };
  })();
  return fbPromise;
}

// The same shape the game already uses: doc().get / set / onSnapshot, with snap.exists, snap.data(), snap.metadata.fromCache.
// docKey is the save of the player on this device: the family key for the first player, family key + '-' + id for the others.
function adapter(F, fs, docKey, key) {
  const ref = F.doc(fs, 'families', docKey);
  // A family link opened in the other game (a guitar link in Piano Quest, say) moves to its own game
  // before this one shows or saves anything.
  let checked = false;
  const rerouted = s => {
    if (checked || s.metadata.fromCache) return false;
    checked = true;
    const app = s.exists() ? (s.data().app || 'piano') : APP;
    if (app === APP || !/^[a-z]{2,20}$/.test(app)) return false;
    try { if (localStorage.getItem(FAMILY) === key) { if (window.__pqPrev) localStorage.setItem(FAMILY, window.__pqPrev); else localStorage.removeItem(FAMILY); } } catch (e) {}
    location.replace(new URL('../' + app + '-quest/?f=' + encodeURIComponent(key), location.href).href);
    return true;
  };
  const wrap = s => ({ exists: s.exists(), data: () => s.data(), metadata: { fromCache: s.metadata.fromCache } });
  return { doc: () => ({
    get: async () => wrap(await F.getDoc(ref)),
    set: d => F.setDoc(ref, d),
    // includeMetadataChanges: also tell the game when a cached copy is confirmed by the server,
    // even if nothing in it changed. Without it the game can wait forever for that confirmation.
    onSnapshot: (cb, err) => F.onSnapshot(ref, { includeMetadataChanges: true }, s => { if (!rerouted(s)) cb(wrap(s)); }, err)
  }) };
}

// QR code for the family link (Parent corner and setup)
let qrLib = null;
function loadQR() {
  if (!qrLib) qrLib = new Promise(res => { const s = document.createElement('script'); s.src = 'vendor/qrcode.js'; s.onload = () => res(window.qrcode); s.onerror = () => res(null); document.head.appendChild(s); });
  return qrLib;
}
window.__pqQR = async (el, text) => {
  const q = await loadQR(); if (!q || !el) return;
  const qr = q(0, 'M'); qr.addData(text); qr.make(); el.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
};
window.__pqLink = () => window.__pqKey ? familyLink(window.__pqKey) : '';

// ---------- players: the shared list (names, pictures, order), the family's parent code and each player's rank ----------
// Kept in its own document (family key + '-roster'); the game keeps a copy on the device so the picker works offline.
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
function roster(F, fs, key) {
  const ref = F.doc(fs, 'families', key + '-roster');
  F.onSnapshot(ref, s => {
    if (!s.exists()) return;
    const r = s.data();
    try { localStorage.setItem(window.__pqRK, JSON.stringify(r)); } catch (e) {}
    window.dispatchEvent(new CustomEvent('roster-update', { detail: r }));
  }, () => {});
}
window.__pqRoster = window.__pqKey ? {
  // Merge a change into the list. Resolves true once the database has it.
  async write(patch) {
    try {
      const { F, fs } = await firebase();
      await withTimeout(F.setDoc(F.doc(fs, 'families', window.__pqKey + '-roster'), { ...patch, v: 1, app: APP, updatedAt: Date.now() }, { merge: true }), 12000);
      return true;
    } catch (e) { return false; }
  },
  // Start a new player's save, with the family's settings copied in.
  async newPlayer(id, data) {
    try {
      const { F, fs } = await firebase();
      await withTimeout(F.setDoc(F.doc(fs, 'families', window.__pqKey + '-' + id), { ...data, v: 2, app: APP, updatedAt: Date.now() }), 15000);
      return true;
    } catch (e) { return false; }
  }
} : null;

const key = window.__pqKey;
if (key) {
  firebase().then(({ F, fs }) => { window.__resolveDb(adapter(F, fs, window.__pqDoc || key, key)); roster(F, fs, key); }).catch(() => window.__resolveDb(null));
} else {
  window.__resolveDb(null);
  setup();
}

// ---------- first-time setup: create the family's game and its link ----------
function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function setup() {
  const ov = $('#setup'); if (!ov) return;
  ov.hidden = false;
  const err = $('#suErr');
  $('#suCreate').addEventListener('click', async () => {
    const name = $('#suName').value.trim().slice(0, 20);
    if (!name) { err.textContent = "Type the player's first name."; $('#suName').focus(); return; }
    const btn = $('#suCreate'); btn.disabled = true; btn.textContent = 'Creating…'; err.textContent = '';
    try {
      const { F, fs } = await firebase();
      const k = newKey();
      await Promise.race([
        F.setDoc(F.doc(fs, 'families', k), { v: 2, name, app: APP, updatedAt: Date.now() }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))
      ]);
      localStorage.setItem(FAMILY, k);
      const link = familyLink(k);
      $('#suStep1').hidden = true; $('#suStep2').hidden = false;
      $('#suLink').value = link; $('#suGo').dataset.href = link;
      window.__pqQR($('#suQR'), link);
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Create our game';
      err.textContent = e && e.message === 'not-configured'
        ? "This copy of the game isn't connected to its database yet."
        : "Couldn't reach the database. Check the internet connection and try again.";
    }
  });
  $('#suCopy').addEventListener('click', async () => {
    const i = $('#suLink');
    try { await navigator.clipboard.writeText(i.value); $('#suCopy').textContent = 'Copied'; }
    catch (e) { i.select(); }
  });
  $('#suGo').addEventListener('click', () => { location.href = $('#suGo').dataset.href; });
}
