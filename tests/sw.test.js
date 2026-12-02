/* Tests for sw.js (the "offline helper" that lets the app open without internet).
   Run from the project folder:   node tests/sw.test.js
   It uses a fake browser (fake cache, fake network), so we can try "internet off" on a laptop. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const code = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const VERSION = /CACHE_VERSION = '([^']+)'/.exec(code)[1];

const stores = { 'old-cache': new Map() };
const keyOf = (r) => typeof r === 'string' ? new URL(r, 'http://x/').pathname : new URL(r.url).pathname;
const mkCache = (n) => stores[n] || (stores[n] = new Map());
const caches = {
  open: async (n) => { const m = mkCache(n); return { addAll: async (l) => l.forEach(u => m.set(keyOf(u), 'cached:' + u)), put: async (k, v) => m.set(keyOf(k), v), keys: async () => [...m.keys()] }; },
  keys: async () => Object.keys(stores),
  delete: async (n) => delete stores[n],
  match: async (r) => { for (const m of Object.values(stores)) if (m.has(keyOf(r))) return m.get(keyOf(r)); },
};
const handlers = {};
let online = true, claimed = false;
const self = { location: { origin: 'http://x' }, addEventListener: (t, h) => handlers[t] = h, clients: { claim: async () => { claimed = true; } }, skipWaiting: () => {} };
const fetchFn = async (req) => { if (!online) throw new Error('offline'); return { clone() { return this; }, body: 'network:' + (req.url || req) }; };
vm.runInNewContext(code, { self, caches, fetch: fetchFn, URL, Promise });
/* Fire an event; returns what the worker answered, or undefined if it chose not to handle it. */
const fire = async (type, ev) => { let p, handled = false; handlers[type]({ ...ev, waitUntil: (x) => p = x, respondWith: (x) => { handled = true; p = x; } }); const v = await p; return { handled, v }; };
const nav = (url) => ({ request: { method: 'GET', mode: 'navigate', url } });

let failures = 0, n = 0;
const check = (name, ok, extra) => { n++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '   ' + extra : '')); if (!ok) failures++; };

(async () => {
  await fire('install', {});
  const shell = [...stores[VERSION].keys()];
  check('install saves the app files, including photos.js', ['/', '/index.html', '/photos.js', '/manifest.webmanifest'].every(p => shell.includes(p)), shell.join(' '));
  await fire('activate', {});
  check('activate removes old caches', !stores['old-cache'] && claimed);

  online = true;
  let r = await fire('fetch', nav('http://x/'));
  check('online: the app page comes from the network', r.handled && r.v.body === 'network:http://x/');
  const cachedApp = stores[VERSION].get('/index.html');

  online = false;
  r = await fire('fetch', nav('http://x/'));
  check('offline: the app page comes from the saved copy', r.handled && r.v === cachedApp);

  // The problem we fixed: opening another page must NOT replace the app's saved copy.
  online = true;
  r = await fire('fetch', nav('http://x/photos-lab.html'));
  check('the photo lab page is left alone (not handled by the offline helper)', r.handled === false);
  check('opening the lab page did not overwrite the app\'s saved copy', stores[VERSION].get('/index.html') === cachedApp);
  online = false;
  r = await fire('fetch', nav('http://x/'));
  check('offline again: the app still opens the app (not the lab page)', r.handled && r.v === cachedApp);

  // photos.js is served from the saved copy (cache first)
  r = await fire('fetch', { request: { method: 'GET', mode: 'no-cors', url: 'http://x/photos.js' } });
  check('offline: photos.js comes from the saved copy', r.handled && r.v === 'cached:./photos.js');

  let ignored = true;
  handlers.fetch({ request: { method: 'POST', url: 'http://x/' }, respondWith: () => ignored = false });
  handlers.fetch({ request: { method: 'GET', url: 'http://other/x' }, respondWith: () => ignored = false });
  check('posts and other websites are ignored', ignored);

  console.log(`\n${n - failures}/${n} checks passed` + (failures ? `  (${failures} FAILED)` : ''));
  process.exit(failures ? 1 : 0);
})();
