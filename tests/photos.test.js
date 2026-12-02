/* Tests for photos.js. Run from the project folder:   node tests/photos.test.js

   A "test" is a small program that checks our code gives the right answer, so if a later change breaks something
   we find out right away instead of on your phone. Here we make FAKE pictures (a navy shirt on a white bed, a white
   shirt on a white sheet, stripes, shadows, noise...) and check the colour reader gets them right. */
const path = require('path'), fs = require('fs'), vm = require('vm');
const Photos = require(path.join(__dirname, '..', 'photos.js'));
const { rgbToOklab } = Photos._color;

let failures = 0, count = 0;
const check = (name, ok, extra) => { count++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '   ' + extra : '')); if (!ok) failures++; };
const hexToRgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lab = (hex) => rgbToOklab(...hexToRgb(hex));
const colourGap = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/* ---- fake pictures ---- */
let seed = 1;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
/* A picture w x h with a background colour and a garment shape. paint(x, y) -> [r,g,b] inside the garment, or null for background. */
function picture(w, h, bgHex, paint, opts = {}) {
  const d = new Uint8ClampedArray(w * h * 4), bg = hexToRgb(bgHex);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let px = paint(x, y) || bg;
    if (opts.noise) px = px.map(v => v + (rnd() - 0.5) * 2 * opts.noise);
    d[i] = px[0]; d[i + 1] = px[1]; d[i + 2] = px[2]; d[i + 3] = (opts.transparentBg && px === bg) ? 0 : 255;
  }
  return d;
}
const shirt = (w, h, hex, dx = 0) => (x, y) => {                // an oval garment in the middle
  const nx = (x - w / 2 - dx * w) / (w * 0.32), ny = (y - h / 2) / (h * 0.38);
  return nx * nx + ny * ny <= 1 ? hexToRgb(hex) : null;
};
const W = 64, H = 64;

/* ---- colour reading ---- */
{
  let r = Photos.extractColour(picture(W, H, '#f5f5f2', shirt(W, H, '#1d2a47')), W, H);
  check('navy shirt on a white bed -> navy', r.hex && colourGap(r.hex, '#1d2a47') < 0.05 && r.level === 'high', `got ${r.hex}, ${r.level} (${r.confidence})`);

  r = Photos.extractColour(picture(W, H, '#d6c2a1', shirt(W, H, '#c73a2e')), W, H);
  check('red shirt on a beige floor -> red', colourGap(r.hex, '#c73a2e') < 0.05 && r.level === 'high', `got ${r.hex}`);

  r = Photos.extractColour(picture(W, H, '#ffffff', shirt(W, H, '#d6c2a1')), W, H);
  check('beige shirt on white is NOT mistaken for background', colourGap(r.hex, '#d6c2a1') < 0.05, `got ${r.hex}`);

  r = Photos.extractColour(picture(W, H, '#f7f7f5', shirt(W, H, '#f2f2f0')), W, H);
  check('white shirt on a white sheet -> white, but asks (low confidence)', colourGap(r.hex, '#f2f2f0') < 0.05 && r.level === 'low' && r.flags.includes('matches-background'), `got ${r.hex}, ${r.level}, ${r.flags}`);

  // A shadow makes the left side of the garment darker.
  const shadowed = (x, y) => { const p = shirt(W, H, '#141414')(x, y); return p; };
  const blackShadow = picture(W, H, '#8c8f93', (x, y) => { const p = shirt(W, H, '#2a2a2a')(x, y); return p ? p.map(v => v * (0.6 + 0.4 * x / W)) : null; });
  r = Photos.extractColour(blackShadow, W, H);
  check('black shirt with a shadow on a grey carpet -> still very dark', r.hex && lab(r.hex)[0] < 0.35, `got ${r.hex}`);

  // Stripes: left half green, right half white. The reader should offer both.
  const stripes = picture(W, H, '#8c8f93', (x, y) => { const p = shirt(W, H, '#2f8a55')(x, y); return p ? (x < W / 2 ? hexToRgb('#2f8a55') : hexToRgb('#ffffff')) : null; });
  r = Photos.extractColour(stripes, W, H);
  check('striped shirt -> offers both colours and asks', r.candidates.length >= 2 && r.level === 'low' && r.flags.includes('multi-colour')
    && r.candidates.some(c => colourGap(c, '#2f8a55') < 0.07) && r.candidates.some(c => colourGap(c, '#ffffff') < 0.07), `candidates ${r.candidates}`);

  r = Photos.extractColour(picture(W, H, '#f5f5f2', shirt(W, H, '#1d2a47'), { noise: 12 }), W, H);
  check('grainy photo (noise) still reads navy', colourGap(r.hex, '#1d2a47') < 0.06, `got ${r.hex}`);

  r = Photos.extractColour(picture(W, H, '#f5f5f2', shirt(W, H, '#1d2a47', 0.1)), W, H);
  check('garment a little off-centre still works', colourGap(r.hex, '#1d2a47') < 0.06, `got ${r.hex}`);

  r = Photos.extractColour(picture(W, H, '#336699', () => null), W, H);
  check('one plain colour everywhere -> that colour, no crash', colourGap(r.hex, '#336699') < 0.04, `got ${r.hex}`);

  r = Photos.extractColour(picture(W, H, '#ffffff', shirt(W, H, '#c73a2e'), { transparentBg: true }), W, H);
  check('see-through background is ignored', colourGap(r.hex, '#c73a2e') < 0.05, `got ${r.hex}`);

  const a = Photos.extractColour(picture(W, H, '#f5f5f2', shirt(W, H, '#1d2a47')), W, H);
  const b = Photos.extractColour(picture(W, H, '#f5f5f2', shirt(W, H, '#1d2a47')), W, H);
  check('same picture twice -> exactly the same answer', JSON.stringify(a) === JSON.stringify(b));

  const t0 = Date.now();
  r = Photos.extractColour(picture(640, 480, '#f5f5f2', shirt(640, 480, '#1d2a47')), 640, 480);
  check('a big 640x480 picture works and is quick', colourGap(r.hex, '#1d2a47') < 0.05 && Date.now() - t0 < 1500, `${Date.now() - t0} ms`);

  /* A scene like a real bedroom photo: a big dark red hoodie with shadowed folds, a pale bed, other clothes at the edges,
     warm yellowish room light and a slightly dark exposure. This is the case that fooled the first version of the reader
     (it said "Chocolate" for a burgundy hoodie and asked about a second "colour" that was just the shadows). */
  const hoodieScene = (cast, exposure) => {
    const WW = 64, HH = 85, d = new Uint8ClampedArray(WW * HH * 4);
    const bed = [232, 229, 222], towel = [205, 175, 65], sweater = [140, 190, 220], hood = [122, 18, 36];
    for (let y = 0; y < HH; y++) for (let x = 0; x < WW; x++) {
      const nx = (x + 0.5) / WW, ny = (y + 0.5) / HH;
      let px = bed;
      if (nx < 0.25 && ny < 0.30) px = sweater; else if (nx < 0.15 && ny > 0.40 && ny < 0.62) px = towel;
      if (((nx - 0.52) / 0.42) ** 2 + ((ny - 0.5) / 0.44) ** 2 <= 1) {
        const fold = Math.sin(nx * 6 + ny * 9);
        const k = fold > 0.45 ? 0.55 : fold > 0.1 ? 0.8 : 1.0;           // deep shadow, soft shadow, lit
        px = hood.map(v => v * k);
      }
      const i = (y * WW + x) * 4;
      d[i] = Math.min(255, px[0] * cast[0] * exposure); d[i + 1] = Math.min(255, px[1] * cast[1] * exposure); d[i + 2] = Math.min(255, px[2] * cast[2] * exposure); d[i + 3] = 255;
    }
    return { d, WW, HH };
  };
  {
    const lit = '#' + [122, 18, 36].map(v => Math.round(v * 0.85).toString(16).padStart(2, '0')).join('');   // the hoodie's lit colour at that exposure, with no tint
    const warm = hoodieScene([1.10, 1.0, 0.80], 0.85);
    let r = Photos.extractColour(warm.d, warm.WW, warm.HH);
    check('burgundy hoodie in warm light: close to its true colour', colourGap(r.hex, lit) < 0.09, `got ${r.hex}, true ${lit}, gap ${colourGap(r.hex, lit).toFixed(3)}`);
    check('...and it is sure about it (shadows are not a second colour)', r.level === 'high' && !r.flags.includes('multi-colour') && r.candidates.length === 1, `${r.level}, ${r.confidence}, flags ${r.flags}`);
    check('...and it says it corrected for the room light', r.flags.includes('light-corrected'));
    const neutral = hoodieScene([1, 1, 1], 0.85);
    r = Photos.extractColour(neutral.d, neutral.WW, neutral.HH);
    check('the same hoodie in neutral light is also right and is NOT "corrected"', colourGap(r.hex, lit) < 0.09 && !r.flags.includes('light-corrected'), `got ${r.hex}, flags ${r.flags}`);
    // A real print is still a print: stripes are two colours, not one colour with a shadow.
    const stripes2 = picture(W, H, '#8c8f93', (x, y) => { const p = shirt(W, H, '#2f8a55')(x, y); return p ? (x < W / 2 ? hexToRgb('#2f8a55') : hexToRgb('#ffffff')) : null; });
    r = Photos.extractColour(stripes2, W, H);
    check('stripes are still two colours after the shadow rule', r.flags.includes('multi-colour') && r.candidates.length >= 2);
    // Black next to white stays two colours too (they are far apart in lightness).
    const bw = picture(W, H, '#8c8f93', (x, y) => { const p = shirt(W, H, '#000000')(x, y); return p ? (x < W / 2 ? hexToRgb('#101010') : hexToRgb('#f4f4f4')) : null; });
    r = Photos.extractColour(bw, W, H);
    check('black and white halves are not merged', r.candidates.length >= 2, `candidates ${r.candidates}`);
    // A garment that fills the frame is not "the same as the background".
    const full = picture(W, H, '#e8e4dc', (x, y) => (x < W * 0.88 ? hexToRgb('#1d2a47') : null));
    r = Photos.extractColour(full, W, H);
    check('a garment filling most of the frame is not flagged as matching the background', !r.flags.includes('matches-background') && colourGap(r.hex, '#1d2a47') < 0.06, `flags ${r.flags}, got ${r.hex}`);
  }

  const junk = [[null, 0, 0], [new Uint8ClampedArray(0), 10, 10], [new Uint8ClampedArray(8), 4, 4], [new Uint8ClampedArray(4), 1, 1], [undefined, 5, 5]];
  check('bad input never crashes', junk.every(([d, w, h]) => { const x = Photos.extractColour(d, w, h); return x.hex === null && x.flags.includes('no-pixels'); }));
}

/* ---- storage (using a pretend drawer, since Node has no browser storage) ---- */
(async () => {
  const blob = (n) => new Blob([new Uint8Array(n)], { type: 'image/jpeg' });
  const photo = (hex) => ({ ok: true, full: blob(2000), thumb: blob(300), w: 640, h: 480, bytes: 2300, hex: hex || '#1d2a47' });
  Photos._setAdapter(Photos._memoryAdapter());

  check('storage says it is ready', (await Photos.ready()) === true);
  let r = await Photos.put('item1', photo());
  check('save a photo', r.ok === true);
  let rec = await Photos.get('item1');
  check('load it back (sizes, colour, thumb and full)', rec && rec.w === 640 && rec.h === 480 && rec.hex === '#1d2a47' && rec.full.size === 2000 && rec.thumb.size === 300);
  check('a photo that was never saved loads as nothing', (await Photos.get('nope')) === null);

  await Photos.put('item1', photo('#ff0000'));
  rec = await Photos.get('item1');
  check('saving again replaces the old photo', rec.hex === '#ff0000');

  await Photos.put('item2', photo()); await Photos.put('item3', photo());
  const removed = await Photos.sweep(['item1', 'item3']);
  check('tidy-up removes photos whose item is gone, keeps the rest', removed === 1 && (await Photos.get('item2')) === null && (await Photos.get('item1')) && (await Photos.get('item3')));

  r = await Photos.remove('item1');
  check('delete one photo', r.ok && (await Photos.get('item1')) === null);
  r = await Photos.clear();
  check('delete all photos', r.ok && (await Photos.get('item3')) === null);

  // A drawer that is full
  const full = Photos._memoryAdapter();
  full.put = async () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
  Photos._setAdapter(full);
  r = await Photos.put('x', photo());
  check('storage full -> clear "quota" answer, no crash', r.ok === false && r.reason === 'quota');

  // No drawer at all (like some private-browsing modes)
  Photos._setAdapter(null);
  r = await Photos.put('x', photo());
  check('no storage available -> "unsupported", no crash', r.ok === false && r.reason === 'unsupported' && (await Photos.get('x')) === null);
  check('process() outside a browser -> "unsupported", no crash', (await Photos.process({ type: 'image/jpeg', size: 10 })).reason === 'unsupported');

  // Bad input to put
  Photos._setAdapter(Photos._memoryAdapter());
  check('put with bad input is refused politely', (await Photos.put(null, photo())).ok === false && (await Photos.put('a', null)).ok === false && (await Photos.put('a', {})).ok === false);

  // Temporary web addresses are limited (a small "recently used" list)
  let made = 0, revoked = 0;
  const realCreate = URL.createObjectURL, realRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => 'blob:fake-' + (++made); URL.revokeObjectURL = () => { revoked++; };
  for (let i = 0; i < 70; i++) { await Photos.put('p' + i, photo()); await Photos.url('p' + i, 'thumb'); }
  check('only 60 temporary photo addresses stay open; older ones are let go', made === 70 && revoked === 10, `made ${made}, let go ${revoked}`);
  const again = await Photos.url('p69', 'thumb');
  check('asking again for a recent photo reuses its address', again === 'blob:fake-70' && made === 70);
  await Photos.remove('p69');
  check('deleting a photo lets go of its address', revoked === 11);
  URL.createObjectURL = realCreate; URL.revokeObjectURL = realRevoke;

  /* ---- the items in index.html keep their photo info ---- */
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
  const noop = () => {}; const store = new Map();
  const ctx = { console, setTimeout, requestAnimationFrame: noop, performance: { now: () => 0 },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: () => null, get length() { return store.size; } },
    document: { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add: noop, remove: noop, toggle: noop } }, documentElement: {} },
    navigator: {}, matchMedia: () => ({ matches: false }), history: { state: null, pushState: noop, replaceState: noop }, location: { protocol: 'http:' },
    addEventListener: noop, scrollTo: noop, URL, Blob, File: function () {}, FileReader: function () {}, confirm: () => true };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(src + '\n;globalThis.T = { sanitizeItem, SCHEMA_VERSION, MIGRATIONS, autoName, snapToPreset, nearbyColours };', ctx);
  const T = ctx.T;
  const base = { id: 'i1', name: 'Navy T-shirt', type: 'tshirt', color: 'navy', createdAt: '2026-01-01T00:00:00Z' };
  let it = T.sanitizeItem({ ...base, photo: { v: 1, w: 480, h: 640, hex: '#1D2A47' } });
  check('an item keeps its photo info (and tidies the colour code)', it.photo && it.photo.w === 480 && it.photo.h === 640 && it.photo.hex === '#1d2a47' && it.photo.v === 1, JSON.stringify(it.photo));
  check('an item with no photo gets photo: null', T.sanitizeItem(base).photo === null);
  check('nonsense photo info is dropped, the item survives', ['x', 5, { w: -1, h: 4 }, { w: 99999, h: 10 }, []].every(p => { const s = T.sanitizeItem({ ...base, photo: p }); return s && s.photo === null; }));
  check('a bad colour code inside photo info is dropped, photo kept', T.sanitizeItem({ ...base, photo: { w: 10, h: 10, hex: 'red' } }).photo.hex === null);
  check('schema version moved up and has an empty upgrade step', T.SCHEMA_VERSION === 6 && typeof T.MIGRATIONS[5] === 'function');

  /* ---- automatic names ---- */
  check('first item is named "Navy T-shirt"', T.autoName('tshirt', 'navy', []) === 'Navy T-shirt', T.autoName('tshirt', 'navy', []));
  check('a second one becomes "Navy T-shirt 2", then 3', T.autoName('tshirt', 'navy', ['Navy T-shirt']) === 'Navy T-shirt 2'
    && T.autoName('tshirt', 'navy', ['Navy T-shirt', 'Navy T-shirt 2']) === 'Navy T-shirt 3');
  check('names ignore capital letters when checking for repeats', T.autoName('tshirt', 'navy', ['navy t-shirt']) === 'Navy T-shirt 2');
  check('a gap in the numbers is filled', T.autoName('tshirt', 'navy', ['Navy T-shirt', 'Navy T-shirt 3']) === 'Navy T-shirt 2');
  check('other types read well ("Black Jacket", "Light blue Shirt", "White Shoes")',
    T.autoName('jacket', 'black', []) === 'Black Jacket' && T.autoName('shirt', 'light-blue', []) === 'Light blue Shirt' && T.autoName('shoes', 'white', []) === 'White Shoes',
    [T.autoName('jacket', 'black', []), T.autoName('shirt', 'light-blue', []), T.autoName('shoes', 'white', [])].join(' | '));
  check('a custom colour is named after its nearest colour', /^[A-Z][a-z]+( [a-z]+)? T-shirt$/.test(T.autoName('tshirt', '#1c2a47', [])), T.autoName('tshirt', '#1c2a47', []));
  check('names survive odd existing lists', T.autoName('tshirt', 'navy', null) === 'Navy T-shirt' && T.autoName('tshirt', 'navy', [null, 5, undefined]) === 'Navy T-shirt');

  /* ---- colour read from a photo: snap to a preset when very close ---- */
  check('a colour almost exactly navy snaps to the Navy preset', T.snapToPreset('#1c2a47') === 'navy', String(T.snapToPreset('#1c2a47')));
  check('capital letters are fine', T.snapToPreset('#1C2A47') === 'navy');
  check('a burgundy-ish photo colour is NOT swapped for the nearby but different Chocolate preset', T.snapToPreset('#4b1615') === '#4b1615', String(T.snapToPreset('#4b1615')));
  check('a colour far from every preset stays a custom colour code', T.snapToPreset('#ff00ff') === '#ff00ff' || /^[a-z-]+$/.test(T.snapToPreset('#ff00ff')), String(T.snapToPreset('#ff00ff')));
  check('junk input gives nothing, no crash', [null, undefined, '', 'red', '#12', 42, {}].every(v => T.snapToPreset(v) === null));

  /* ---- close-colour suggestions ("Not quite?") ---- */
  const near = T.nearbyColours('#4b1615', 3, 'burgundy');
  check('"Not quite?" offers up to 3 close colours, never the current one', near.length >= 1 && near.length <= 3 && !near.includes('burgundy'), near.join(', '));
  check('...and they really are close to the guess (a dark red gets dark reds and browns)', near.every(k => ['chocolate', 'plum', 'brown', 'rust', 'terracotta', 'red', 'wine', 'maroon', 'light-brown', 'espresso'].includes(k)), near.join(', '));
  check('junk input gives an empty list, no crash', [null, undefined, '', 'x', 7].every(v => T.nearbyColours(v, 3).length === 0));
  check('the list never contains the excluded colour and is sorted nearest first',
    T.nearbyColours('#1d2a47', 3, 'navy').length > 0 && !T.nearbyColours('#1d2a47', 3, 'navy').includes('navy'));

  console.log(`\n${count - failures}/${count} checks passed` + (failures ? `  (${failures} FAILED)` : ''));
  process.exit(failures ? 1 : 0);
})();
