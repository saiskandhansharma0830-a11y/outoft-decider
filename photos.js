/* photos.js: everything about item photos lives here, so index.html does not get huge.

   What is in this file, in the order you will meet it:
     1. Colour reading   extractColour(pixels): guess the garment's colour from a picture (pure maths, no browser needed)
     2. Storage          put / get / url / remove / sweep / clear / estimate: keep photos in a big drawer (IndexedDB)
     3. Shrinking        process(file): turn a big phone photo into a small one + a tiny thumbnail + a colour guess

   Plain script (not a module). In the browser it creates window.Photos. In Node (for tests) it is require()-able.
   Nothing here ever uploads anything: photos stay on the device. */
(function (root) {
  'use strict';

  const DB_NAME = 'outfitDecider.photos';
  const STORE = 'photos';
  const DB_VERSION = 1;
  const FULL_EDGE = 640;               // longest side of the stored photo, in pixels
  const THUMB_EDGE = 128;              // longest side of the tiny list copy
  const FULL_MAX_BYTES = 60 * 1024;    // aim for 30-60 KB
  const THUMB_MAX_BYTES = 12 * 1024;
  const MAX_INPUT_BYTES = 40 * 1024 * 1024;   // refuse absurdly large files
  const URL_CACHE_LIMIT = 60;

  /* =====================================================================
     1. Colour reading
     We work in OKLab: a colour space where "how different two colours look to a person"
     is close to plain distance. That makes grouping colours into piles work well.
     ===================================================================== */
  const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const toGamma = (v) => { v = Math.max(0, Math.min(1, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
  function rgbToOklab(r, g, b) {
    const R = toLin(r), G = toLin(g), B = toLin(b);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  /* OKLab -> "linear" red/green/blue (the physical amount of light, before the screen's gamma curve). */
  function oklabToLin(L, a, b) {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
    return [+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  function linToHex(lin) {
    return '#' + lin.map(v => Math.round(toGamma(v) * 255).toString(16).padStart(2, '0')).join('');
  }
  function oklabToHex(L, a, b) { return linToHex(oklabToLin(L, a, b)); }
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const median = (arr) => { const s = arr.slice().sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const percentile = (arr, p) => { const s = arr.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  /* Guess the garment's colour from picture pixels.
       rgba    flat list of pixel values: r, g, b, a, r, g, b, a, ...
       w, h    picture size in pixels
     Returns { hex, candidates, confidence, level, flags }
       hex         the best guess, like "#1d2a47" (null if the picture had nothing usable)
       candidates  the best guess first, then up to 2 other strong colours (for prints and stripes)
       confidence  0 to 1;  level is "high" or "low" (low = ask the person to pick)
       flags       plain-text hints: "matches-background", "multi-colour", "no-pixels"
     It is deterministic: the same picture always gives the same answer. */
  function extractColour(rgba, w, h) {
    const empty = (flag) => ({ hex: null, candidates: [], confidence: 0, level: 'low', flags: [flag] });
    if (!rgba || !(w > 0) || !(h > 0) || rgba.length < w * h * 4) return empty('no-pixels');

    // 1. Look at roughly a 64 x 64 sample, however big the picture is.
    const step = Math.max(1, Math.floor(Math.max(w, h) / 64));
    const pts = [];   // each: { c: [L,a,b], wt, ring, core }
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const i = (y * w + x) * 4;
        if (rgba[i + 3] < 128) continue;                            // see-through pixel: skip
        // 2. How far from the middle is this pixel? 0 = centre, 1 = the edge of the picture.
        const nx = (x + 0.5) / w * 2 - 1, ny = (y + 0.5) / h * 2 - 1;
        const r = Math.sqrt(nx * nx + ny * ny);
        // The middle counts fully, then it fades to nothing at the edge: the garment is usually centred.
        const wt = r <= 0.5 ? 1 : Math.max(0, (1 - r) / 0.5);
        pts.push({ c: rgbToOklab(rgba[i], rgba[i + 1], rgba[i + 2]), lin: [toLin(rgba[i]), toLin(rgba[i + 1]), toLin(rgba[i + 2])], wt, ring: Math.max(Math.abs(nx), Math.abs(ny)) >= 0.84, core: r <= 0.5 });
      }
    }
    if (pts.length < 4) return empty('no-pixels');

    // 3. Sort the colours into piles (k-means, a few rounds). The starting piles are chosen by a fixed rule,
    //    never at random, so the result never changes between runs.
    const usable = pts.filter(p => p.wt > 0);
    const base = usable.length >= 8 ? usable : pts;
    let totalW = 0, mean = [0, 0, 0];
    for (const p of base) { totalW += p.wt; mean[0] += p.c[0] * p.wt; mean[1] += p.c[1] * p.wt; mean[2] += p.c[2] * p.wt; }
    mean = mean.map(v => v / totalW);
    const K = 4;
    const centres = [];
    let first = base[0];
    for (const p of base) if (dist(p.c, mean) < dist(first.c, mean)) first = p;
    centres.push(first.c.slice());
    while (centres.length < K) {
      let best = null, bestD = -1;
      for (const p of base) {
        if (p.wt < 0.05) continue;                                  // start piles from anywhere except the very edge
        const d = Math.min(...centres.map(c => dist(p.c, c)));
        if (d > bestD) { bestD = d; best = p; }
      }
      if (!best || bestD < 0.02) break;
      centres.push(best.c.slice());
    }
    const assign = new Array(pts.length).fill(0);
    for (let iter = 0; iter < 10; iter++) {
      const sums = centres.map(() => [0, 0, 0, 0]);
      pts.forEach((p, idx) => {
        let bi = 0, bd = Infinity;
        centres.forEach((c, ci) => { const d = dist(p.c, c); if (d < bd) { bd = d; bi = ci; } });
        assign[idx] = bi;
        const wt = Math.max(p.wt, 0.05);
        sums[bi][0] += p.c[0] * wt; sums[bi][1] += p.c[1] * wt; sums[bi][2] += p.c[2] * wt; sums[bi][3] += wt;
      });
      sums.forEach((s, ci) => { if (s[3] > 0) centres[ci] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    }
    // Two piles that are really ONE colour get merged:
    //  - nearly the same colour, or
    //  - a shadow: the same colour, just darker (a shadowed fold of lit fabric). Same hue (or both colourless) and not
    //    hugely different in lightness. Without this, a dark red hoodie with shadowed folds looked "two-coloured".
    //    Real stripes still stay apart: their hues differ, or one is black and the other white.
    const alias = centres.map((_, i) => i);
    const root = (i) => { while (alias[i] !== i) i = alias[i]; return i; };
    const chroma = (c) => Math.hypot(c[1], c[2]);
    const hueGap = (p, q) => { const d = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1])) * 180 / Math.PI; return d > 180 ? 360 - d : d; };
    for (let i = 0; i < centres.length; i++) for (let j = i + 1; j < centres.length; j++) {
      const ri = root(i), rj = root(j);
      if (ri === rj) continue;
      const a = centres[ri], b = centres[rj];
      const sameColour = dist(a, b) < 0.05;
      const shadow = Math.abs(a[0] - b[0]) <= 0.3
        && ((chroma(a) >= 0.03 && chroma(b) >= 0.03 && hueGap(a, b) <= 25) || (chroma(a) < 0.03 && chroma(b) < 0.03));
      if (sameColour || shadow) alias[rj] = ri;
    }
    for (let i = 0; i < alias.length; i++) alias[i] = root(i);

    // 4. Work out facts about each pile.
    const piles = new Map();
    const totalRing = pts.filter(p => p.ring).length, totalCore = pts.filter(p => p.core).length;
    pts.forEach((p, idx) => {
      const id = alias[assign[idx]];
      p.pile = id;
      if (!piles.has(id)) piles.set(id, { id, members: [], weight: 0, ring: 0, core: 0 });
      const pile = piles.get(id);
      pile.members.push(p); pile.weight += p.wt;
      if (p.ring) pile.ring++;
      if (p.core) pile.core++;
    });
    const list = [...piles.values()].map(p => ({ ...p,
      ringShare: totalRing ? p.ring / totalRing : 0, coreShare: totalCore ? p.core / totalCore : 0 }));

    // 5. Background: a pile that fills the edges but is NOT the main thing in the middle is probably the bed or floor.
    const flags = [];
    let keep = list.filter(p => !(p.ringShare >= 0.4 && p.coreShare < 0.5));
    if (!keep.length) keep = list;
    // A white shirt on a white sheet: the middle pile is also the edge pile. Keep it, but be less sure.
    // Only when almost EVERY edge pixel is that colour. A garment that fills the frame still has other things (a bed, other
    // clothes) at some edges, so that is not a matching background.
    const matchesBackground = keep.some(p => p.ringShare >= 0.95 && p.coreShare >= 0.5);
    if (matchesBackground) flags.push('matches-background');

    // 6. The biggest remaining pile (by weight) is the garment.
    const totalKeep = keep.reduce((s, p) => s + p.weight, 0) || 1;
    keep.sort((a, b) => (b.weight - a.weight) || (a.id - b.id));
    const main = keep[0];

    // 6b. Room light tints the whole photo (a warm bulb adds yellow, which turns red into brown). The bright, nearly
    //     colourless pixels that are NOT the garment (a bed sheet, a wall) show that tint, so we estimate it from them
    //     and undo it. We only do this with enough evidence, and never push a channel by more than about a quarter. A faint tint (a cream sheet) is left alone.
    let fix = null;
    const refs = pts.filter(p => p.pile !== main.id && p.c[0] > 0.8 && Math.hypot(p.c[1], p.c[2]) < 0.09);
    if (refs.length >= Math.max(8, pts.length * 0.02)) {
      const avg = [0, 1, 2].map(k => refs.reduce((s, p) => s + p.lin[k], 0) / refs.length);
      const grey = (avg[0] + avg[1] + avg[2]) / 3;
      const f = avg.map(v => Math.max(0.78, Math.min(1.28, grey / Math.max(v, 1e-4))));
      if (Math.max(...f) / Math.min(...f) > 1.12) { fix = f; flags.push('light-corrected'); }
    }

    // 6c. A pile's colour: its typical hue, and a lightness taken from the brighter (lit) part rather than the shadows
    //     (the 75th percentile), then the light correction above.
    const colourOf = (pile) => {
      const m = pile.members.filter(p => p.wt >= 0.3);
      const src = m.length >= 3 ? m : pile.members;
      const L = percentile(src.map(p => p.c[0]), 0.75), a = median(src.map(p => p.c[1])), b = median(src.map(p => p.c[2]));
      const lin = oklabToLin(L, a, b);
      return linToHex(fix ? lin.map((v, i) => Math.max(0, Math.min(1, v * fix[i]))) : lin.map(v => Math.max(0, Math.min(1, v))));
    };
    const mainHex = colourOf(main);
    const s1 = main.weight / totalKeep;
    const s2 = keep[1] ? keep[1].weight / totalKeep : 0;
    const candidates = [mainHex];
    for (const p of keep.slice(1)) {
      if (candidates.length >= 3) break;
      if (p.weight / totalKeep < 0.15) continue;
      const hex = colourOf(p);
      if (!candidates.includes(hex)) candidates.push(hex);
    }
    if (s2 >= 0.25) flags.push('multi-colour');

// 7. How sure are we? Sure = one pile clearly beats the others.
    let confidence = clamp01(0.5 * s1 + 0.9 * (s1 - s2));
    if (matchesBackground) confidence *= 0.5;
    confidence = Math.round(confidence * 100) / 100;
    return { hex: mainHex, candidates, confidence, level: confidence >= 0.6 ? 'high' : 'low', flags };
  }

  /* =====================================================================
     2. Storage: a big drawer for photos (IndexedDB), plus a pretend drawer for tests
     ===================================================================== */
  function createMemoryAdapter() {
    const m = new Map();
    return {
      name: 'memory',
      get: async (id) => m.get(id) || null,
      put: async (rec) => { m.set(rec.id, rec); },
      delete: async (id) => { m.delete(id); },
      keys: async () => [...m.keys()],
      clear: async () => { m.clear(); },
    };
  }
  function createIdbAdapter() {
    let dbPromise = null;
    const open = () => dbPromise || (dbPromise = new Promise((resolve, reject) => {
      const rq = root.indexedDB.open(DB_NAME, DB_VERSION);
      rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE, { keyPath: 'id' }); };
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => reject(rq.error || new Error('Could not open the photo storage'));
      rq.onblocked = () => reject(new Error('Photo storage is blocked by another tab'));
    }));
    const run = async (mode, fn) => {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(req && req.result !== undefined ? req.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('Photo storage transaction aborted'));
      });
    };
    return {
      name: 'indexeddb',
      open,
      get: async (id) => (await run('readonly', s => s.get(id))) || null,
      put: (rec) => run('readwrite', s => s.put(rec)),
      delete: (id) => run('readwrite', s => s.delete(id)),
      keys: async () => (await run('readonly', s => s.getAllKeys())) || [],
      clear: () => run('readwrite', s => s.clear()),
    };
  }

  let adapter = null;
  let readyPromise = null;
  const urlCache = new Map();           // "id:kind" -> object URL, oldest first (a small "recently used" list)

  /* True once we know the big drawer works. In private browsing it may not, and the app then works without photos. */
  function ready() {
    if (readyPromise) return readyPromise;
    readyPromise = (async () => {
      if (adapter) return true;
      if (!root.indexedDB) return false;
      try { const a = createIdbAdapter(); await a.open(); adapter = a; return true; } catch (e) { return false; }
    })();
    return readyPromise;
  }
  const errReason = (e) => (e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')))) ? 'quota' : 'error';

  /* Save a processed photo (the result of process()) under the item's id. */
  async function put(id, processed) {
    if (!id || !processed || !processed.full || !processed.thumb) return { ok: false, reason: 'error' };
    if (!(await ready())) return { ok: false, reason: 'unsupported' };
    try {
      await adapter.put({ id, full: processed.full, thumb: processed.thumb, w: processed.w, h: processed.h,
        bytes: processed.bytes, hex: processed.hex || null, createdAt: new Date().toISOString(), v: 1 });
      revokeUrls(id);                                  // a replaced photo must not show the old picture
      return { ok: true };
    } catch (e) { return { ok: false, reason: errReason(e) }; }
  }
  async function get(id) {
    if (!(await ready())) return null;
    try { return await adapter.get(id); } catch (e) { return null; }
  }
  /* A temporary web address for showing the photo in an <img>. "kind" is "thumb" (lists) or "full" (big view). */
  async function url(id, kind) {
    kind = kind === 'full' ? 'full' : 'thumb';
    const key = id + ':' + kind;
    if (urlCache.has(key)) { const u = urlCache.get(key); urlCache.delete(key); urlCache.set(key, u); return u; }
    const rec = await get(id);
    if (!rec || !rec[kind]) return null;
    const u = root.URL.createObjectURL(rec[kind]);
    urlCache.set(key, u);
    while (urlCache.size > URL_CACHE_LIMIT) {           // too many open: let go of the oldest
      const [oldKey, oldUrl] = urlCache.entries().next().value;
      urlCache.delete(oldKey); try { root.URL.revokeObjectURL(oldUrl); } catch (e) { /* ignore */ }
    }
    return u;
  }
  function revokeUrls(id) {
    for (const kind of ['thumb', 'full']) {
      const key = id + ':' + kind;
      if (urlCache.has(key)) { try { root.URL.revokeObjectURL(urlCache.get(key)); } catch (e) { /* ignore */ } urlCache.delete(key); }
    }
  }
  async function remove(id) {
    revokeUrls(id);
    if (!(await ready())) return { ok: false, reason: 'unsupported' };
    try { await adapter.delete(id); return { ok: true }; } catch (e) { return { ok: false, reason: 'error' }; }
  }
  /* Tidy up: delete every photo whose item no longer exists. Returns how many were removed.
     minAgeMs is a safety net: a photo saved less than that long ago is never touched (it may belong to an item
     that is still being added and is not in the closet list yet). */
  async function sweep(validIds, minAgeMs) {
    if (!(await ready())) return 0;
    const valid = new Set(validIds || []);
    const minAge = Number(minAgeMs) > 0 ? Number(minAgeMs) : 0;
    let n = 0;
    try {
      for (const id of await adapter.keys()) {
        if (valid.has(id)) continue;
        if (minAge) {
          const rec = await adapter.get(id);
          const made = rec && Date.parse(rec.createdAt);
          if (rec && (!isFinite(made) || Date.now() - made < minAge)) continue;   // too new (or no date): leave it
        }
        revokeUrls(id); await adapter.delete(id); n++;
      }
    } catch (e) { /* tidy-up is best effort */ }
    return n;
  }
  /* Let go of every temporary picture address (used when photos are replaced wholesale). */
  function clearUrls() {
    for (const k of [...urlCache.keys()]) { try { root.URL.revokeObjectURL(urlCache.get(k)); } catch (e) { /* ignore */ } }
    urlCache.clear();
  }
  async function clear() {
    clearUrls();
    if (!(await ready())) return { ok: false, reason: 'unsupported' };
    try { await adapter.clear(); return { ok: true }; } catch (e) { return { ok: false, reason: 'error' }; }
  }
  /* How much room the browser says we use and have. */
  async function estimate() {
    try { if (root.navigator && root.navigator.storage && root.navigator.storage.estimate) { const e = await root.navigator.storage.estimate(); return { usage: e.usage || 0, quota: e.quota || 0 }; } } catch (e) { /* ignore */ }
    return { usage: 0, quota: 0 };
  }

  /* ---- Backups: photos travel inside the backup file as text ("data URLs") ---- */
  const JPEG_URL = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;
  const IMPORT_CAPS = { full: 300 * 1024, thumb: 80 * 1024, maxPhotos: 500 };

  /* A picture as text, for the backup file. */
  async function blobToDataUrl(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return 'data:image/jpeg;base64,' + btoa(s);
  }
  /* Text back into a picture, or null unless it is a real, reasonably small JPEG. A backup file is not trusted:
     it might be damaged or made up, so anything that is not clearly a small JPEG is refused. */
  function dataUrlToBlob(url, maxBytes) {
    if (typeof url !== 'string' || url.length > maxBytes * 1.4 + 64) return null;
    const m = JPEG_URL.exec(url);
    if (!m) return null;
    let bin;
    try { bin = atob(m[1]); } catch (e) { return null; }
    if (bin.length < 4 || bin.length > maxBytes) return null;
    if (bin.charCodeAt(0) !== 0xFF || bin.charCodeAt(1) !== 0xD8 || bin.charCodeAt(2) !== 0xFF) return null;   // JPEG files start with FF D8 FF
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: 'image/jpeg' });
  }
  /* The photos for these item ids, as { itemId: { full, thumb, w, h, hex, createdAt } } ready to put in a backup file. */
  async function exportPhotos(ids) {
    const out = {};
    if (!(await ready())) return out;
    for (const id of ids || []) {
      try {
        const rec = await adapter.get(id);
        if (!rec || !rec.full || !rec.thumb) continue;
        out[id] = { full: await blobToDataUrl(rec.full), thumb: await blobToDataUrl(rec.thumb), w: rec.w, h: rec.h, hex: rec.hex || null, createdAt: rec.createdAt || null };
      } catch (e) { /* one unreadable photo should not stop the backup */ }
    }
    return out;
  }
  /* Check the photos in a backup file BEFORE anything is changed. Returns { records, skipped } where records are ready
     to store and skipped says which photos were refused and why. Nothing is written here. */
  function prepareImport(map, validIds) {
    const records = [], skipped = [];
    if (!map || typeof map !== 'object' || Array.isArray(map)) return { records, skipped };
    const valid = new Set(validIds || []);
    for (const id of Object.keys(map)) {
      if (records.length >= IMPORT_CAPS.maxPhotos) { skipped.push({ id, reason: 'too-many' }); continue; }
      if (!valid.has(id)) { skipped.push({ id, reason: 'no-such-item' }); continue; }
      const p = map[id];
      if (!p || typeof p !== 'object') { skipped.push({ id, reason: 'bad' }); continue; }
      const full = dataUrlToBlob(p.full, IMPORT_CAPS.full), thumb = dataUrlToBlob(p.thumb, IMPORT_CAPS.thumb);
      const w = Math.round(Number(p.w)), h = Math.round(Number(p.h));
      if (!full || !thumb || !(w > 0 && h > 0 && w <= 4096 && h <= 4096)) { skipped.push({ id, reason: 'bad' }); continue; }
      records.push({ id, full, thumb, w, h, bytes: full.size + thumb.size,
        hex: typeof p.hex === 'string' && /^#[0-9a-f]{6}$/i.test(p.hex) ? p.hex.toLowerCase() : null,
        createdAt: typeof p.createdAt === 'string' ? p.createdAt.slice(0, 40) : new Date().toISOString(), v: 1 });
    }
    return { records, skipped };
  }
  /* Store the imported photos and remove photos of items that are no longer in the closet (keepIds). All or nothing:
     the current photos are held in memory first, and if anything fails they are put back exactly as they were. */
  async function applyImport(records, keepIds) {
    if (!(await ready())) return records.length ? { ok: false, stored: 0, reason: 'unsupported' } : { ok: true, stored: 0 };
    const snapshot = [];
    try { for (const id of await adapter.keys()) { const r = await adapter.get(id); if (r) snapshot.push(r); } }
    catch (e) { return { ok: false, stored: 0, reason: 'error' }; }
    try {
      for (const r of records) await adapter.put(r);
      const keep = new Set(keepIds || []);
      for (const id of await adapter.keys()) if (!keep.has(id)) await adapter.delete(id);
      clearUrls();                                     // never show an old picture for a replaced photo
      return { ok: true, stored: records.length };
    } catch (e) {
      try { await adapter.clear(); for (const r of snapshot) await adapter.put(r); } catch (e2) { /* nothing more we can do */ }
      clearUrls();
      return { ok: false, stored: 0, reason: errReason(e) };
    }
  }
  /* How many photos are stored and roughly how much room they take. */
  async function stats() {
    let count = 0, bytes = 0;
    if (!(await ready())) return { count, bytes };
    try {
      for (const id of await adapter.keys()) {
        const r = await adapter.get(id);
        if (r) { count++; bytes += r.bytes || ((r.full && r.full.size) || 0) + ((r.thumb && r.thumb.size) || 0); }
      }
    } catch (e) { /* best effort */ }
    return { count, bytes };
  }

  /* =====================================================================
     3. Shrinking a phone photo (browser only)
     ===================================================================== */
  const hasBrowser = () => typeof root.document !== 'undefined' && typeof root.URL !== 'undefined';
  function makeCanvas(w, h) {
    if (typeof root.OffscreenCanvas === 'function') return new root.OffscreenCanvas(w, h);
    const c = root.document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  function canvasToBlob(canvas, quality) {
    if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/jpeg', quality });
    return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not encode the photo')), 'image/jpeg', quality));
  }
  /* Load a file into something we can draw. Photos with a rotation note (EXIF) are turned the right way up. */
  async function decode(file) {
    if (typeof root.createImageBitmap === 'function') {
      try {
        const bmp = await root.createImageBitmap(file, { imageOrientation: 'from-image' });
        return { src: bmp, w: bmp.width, h: bmp.height, done: () => { try { bmp.close(); } catch (e) { /* ignore */ } } };
      } catch (e) { /* fall through to the older way */ }
    }
    const u = root.URL.createObjectURL(file);
    const img = new root.Image();
    img.src = u;
    try { await img.decode(); } catch (e) { root.URL.revokeObjectURL(u); throw new Error('decode-failed'); }
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => root.URL.revokeObjectURL(u) };
  }
  /* Draw smaller in steps of one half, so a 12-megapixel photo shrinks smoothly instead of looking jagged. */
  function drawScaled(src, sw, sh, tw, th) {
    let cur = src, cw = sw, ch = sh;
    while (cw / 2 >= tw && ch / 2 >= th) {
      const nw = Math.floor(cw / 2), nh = Math.floor(ch / 2);
      const c = makeCanvas(nw, nh); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, nw, nh);
      cur = c; cw = nw; ch = nh;
    }
    const out = makeCanvas(tw, th); const g = out.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, tw, th);               // see-through photos get a white background (JPEG has none)
    g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, tw, th);
    return out;
  }
  /* Save as JPEG, lowering the quality a little until it is small enough. Re-saving also wipes hidden notes (EXIF),
     including where the photo was taken. */
  async function encode(canvas, maxBytes) {
    let q = 0.82, blob = await canvasToBlob(canvas, q);
    while (blob.size > maxBytes && q > 0.6) { q = Math.max(0.6, q - 0.07); blob = await canvasToBlob(canvas, q); }
    return blob;
  }
  function fit(w, h, edge) { const s = Math.min(1, edge / Math.max(w, h)); return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) }; }

  /* Turn a photo file into everything the app needs:
       { ok: true, full, thumb, w, h, bytes, hex, candidates, confidence, level, flags }
     or { ok: false, reason }  where reason is "unsupported", "not-image", "too-big" or "decode-failed". */
  async function process(file) {
    if (!hasBrowser() || !(root.OffscreenCanvas || root.document.createElement)) return { ok: false, reason: 'unsupported' };
    if (!file || (file.type && !/^image\//.test(file.type))) return { ok: false, reason: 'not-image' };
    if (file.size > MAX_INPUT_BYTES) return { ok: false, reason: 'too-big' };
    let dec;
    try { dec = await decode(file); } catch (e) { return { ok: false, reason: 'decode-failed' }; }
    try {
      const f = fit(dec.w, dec.h, FULL_EDGE), t = fit(dec.w, dec.h, THUMB_EDGE);
      const fullCanvas = drawScaled(dec.src, dec.w, dec.h, f.w, f.h);
      const thumbCanvas = drawScaled(fullCanvas, f.w, f.h, t.w, t.h);
      const full = await encode(fullCanvas, FULL_MAX_BYTES);
      const thumb = await encode(thumbCanvas, THUMB_MAX_BYTES);
      const s = fit(f.w, f.h, 64);
      const small = drawScaled(fullCanvas, f.w, f.h, s.w, s.h);
      const px = small.getContext('2d').getImageData(0, 0, s.w, s.h);
      const colour = extractColour(px.data, s.w, s.h);
      return { ok: true, full, thumb, w: f.w, h: f.h, bytes: full.size + thumb.size, hex: colour.hex,
        candidates: colour.candidates, confidence: colour.confidence, level: colour.level, flags: colour.flags };
    } catch (e) {
      return { ok: false, reason: 'decode-failed' };
    } finally { dec.done(); }
  }

  const api = {
    extractColour, process, put, get, url, remove, sweep, clear, estimate, ready, exportPhotos, prepareImport, applyImport, stats,
    get supported() { return !!root.indexedDB || !!adapter; },
    // Used by the tests only: swap the big drawer for a pretend one.
    _setAdapter(a) { adapter = a; readyPromise = null; urlCache.clear(); },
    _adapter() { return adapter; },
    _memoryAdapter: createMemoryAdapter,
    _constants: { FULL_EDGE, THUMB_EDGE, FULL_MAX_BYTES, THUMB_MAX_BYTES, URL_CACHE_LIMIT },
    _color: { rgbToOklab, oklabToHex },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Photos = api;
})(typeof window !== 'undefined' ? window : globalThis);
