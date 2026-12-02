/* Colour-theory reference outfits.
   Each line is an outfit plus the result(s) a stylist would expect. Run after ANY change to the
   colour rules so nothing quietly gets worse:

       node tests/colour-reference.js            (from the project folder)
       node tests/colour-reference.js --show     (also prints every score)

   "ok" is the set of acceptable tiers: excellent, good, acceptable, weak, clash (rejected).
   The engine is loaded straight from index.html, so this tests the real code. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const file = path.join(__dirname, '..', 'index.html');
const src = fs.readFileSync(file, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const noop = () => {};
const store = new Map();
const ctx = {
  console, setTimeout, requestAnimationFrame: noop, performance: { now: () => 0 },
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: () => null, get length() { return store.size; } },
  document: { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add: noop, remove: noop, toggle: noop } }, documentElement: {} },
  navigator: {}, matchMedia: () => ({ matches: false }), history: { state: null, pushState: noop, replaceState: noop }, location: { protocol: 'http:' },
  addEventListener: noop, scrollTo: noop, URL, Blob: function () {}, File: function () {}, FileReader: function () {}, confirm: () => true,
};
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(src + '\n;globalThis.E = { scoreOutfit, withTraits, sanitizeItem };', ctx);
const E = ctx.E;
let n = 0;
const item = (type, color) => E.withTraits(E.sanitizeItem({ id: 'r' + (++n), name: color + ' ' + type, type, color, createdAt: '2026-01-01T00:00:00Z' }));

const G = ['excellent', 'good'], GA = ['excellent', 'good', 'acceptable'], A = ['acceptable'], AW = ['acceptable', 'weak'], W = ['weak', 'clash'], X = ['clash'];
/* [name, top, bottom, shoes, ok, extras]   extras: { jacket, hoodie, belt, occasion, feel } (a colour name each) */
const TABLE = [
  // Classics that should always read well
  ['white tee, black jeans, white shoes',          ['tshirt', 'white'],  ['jeans', 'black'],  'white',  G],
  ['navy tee, beige pants, brown shoes',           ['tshirt', 'navy'],   ['pants', 'beige'],  'brown',  G],
  ['grey tee, black jeans, black shoes',           ['tshirt', 'grey'],   ['jeans', 'black'],  'black',  G],
  ['white tee, denim jeans, white shoes',          ['tshirt', 'white'],  ['jeans', 'denim'],  'white',  G],
  ['olive tee, beige pants, brown shoes',          ['tshirt', 'olive'],  ['pants', 'beige'],  'brown',  GA],
  ['light blue shirt, navy pants, brown shoes',    ['shirt', 'light-blue'], ['pants', 'navy'], 'brown', G],
  ['white shirt, navy pants, brown shoes',         ['shirt', 'white'],   ['pants', 'navy'],   'brown',  G],
  ['beige tee, navy pants, white shoes',           ['tshirt', 'beige'],  ['pants', 'navy'],   'white',  G],
  ['burgundy tee, black jeans, white shoes',       ['tshirt', 'burgundy'], ['jeans', 'black'], 'white', G],
  ['white tee, olive pants, white shoes',          ['tshirt', 'white'],  ['pants', 'olive'],  'white',  GA],
  ['black tee, black jeans, black shoes',          ['tshirt', 'black'],  ['jeans', 'black'],  'black',  GA],
  ['cream tee, brown pants, brown shoes',          ['tshirt', 'cream'],  ['pants', 'brown'],  'brown',  GA],
  ['red tee, black jeans, white shoes (one statement colour)', ['tshirt', 'red'], ['jeans', 'black'], 'white', GA],
  // Near misses and hard mixes
  ['navy tee, black jeans, black shoes (near-miss darks)', ['tshirt', 'navy'], ['jeans', 'black'], 'black', AW],
  ['brown tee, black jeans, white shoes (brown + black)',  ['tshirt', 'brown'], ['jeans', 'black'], 'white', AW],
  ['white tee, black jeans, brown shoes (brown shoes on black)', ['tshirt', 'white'], ['jeans', 'black'], 'brown', GA],
  ['black tee, brown pants, black shoes',          ['tshirt', 'black'],  ['pants', 'brown'],  'black',  AW],
  ['grey tee, grey pants, grey shoes (flat)',      ['tshirt', 'grey'],   ['pants', 'grey'],   'grey',   AW],
  ['beige tee, beige pants, white shoes (flat)',   ['tshirt', 'beige'],  ['pants', 'beige'],  'white',  AW],
  ['olive tee, burgundy pants, white shoes (earthy, no neutral anchor)', ['tshirt', 'olive'], ['pants', 'burgundy'], 'white', GA],
  ['pink tee, blue jeans: pastel against vivid',   ['tshirt', 'pink'],   ['jeans', 'blue'],   'white',  AW],
  ['denim shirt + denim jeans, same wash',         ['shirt', 'denim'],   ['jeans', 'denim'],  'white',  GA],
  // Clashes
  ['red tee, green pants, white shoes',            ['tshirt', 'red'],    ['pants', 'green'],  'white',  W],
  ['yellow tee, purple pants, white shoes',        ['tshirt', 'yellow'], ['pants', 'purple'], 'white',  W],
  ['blue tee, red pants, white shoes',             ['tshirt', 'blue'],   ['pants', 'red'],    'white',  W],
  ['orange tee, green jeans, black shoes',         ['tshirt', 'orange'], ['jeans', 'green'],  'black',  W],
  // Jackets (always open: the top is the frame)
  ['black jacket, white tee, black jeans, white shoes',   ['tshirt', 'white'], ['jeans', 'black'], 'white', G, { jacket: 'black' }],
  ['navy jacket, grey tee, beige pants, brown shoes',     ['tshirt', 'grey'],  ['pants', 'beige'], 'brown', G, { jacket: 'navy' }],
  ['olive jacket, white tee, black jeans, white shoes',   ['tshirt', 'white'], ['jeans', 'black'], 'white', G, { jacket: 'olive' }],
  ['green jacket, red tee, black jeans (loud frame)',     ['tshirt', 'red'],   ['jeans', 'black'], 'white', W, { jacket: 'green' }],
  ['denim jacket, white tee, black jeans, white shoes',   ['tshirt', 'white'], ['jeans', 'black'], 'white', G, { jacket: 'denim' }],
  ['denim jacket + denim jeans, same wash, white tee',    ['tshirt', 'white'], ['jeans', 'denim'], 'white', GA, { jacket: 'denim' }],
  ['dark-denim jacket + denim jeans (one wash apart)',    ['tshirt', 'white'], ['jeans', 'denim'], 'white', AW, { jacket: 'dark-denim' }],
  ['dark-denim jacket + light-denim jeans (clear contrast)', ['tshirt', 'white'], ['jeans', 'light-denim'], 'white', GA, { jacket: 'dark-denim' }],
  ['all black: jacket, tee, jeans, shoes',                ['tshirt', 'black'], ['jeans', 'black'], 'black', GA, { jacket: 'black' }],
  ['brown jacket, white tee, black jeans (a normal leather-jacket look)', ['tshirt', 'white'], ['jeans', 'black'], 'white', GA, { jacket: 'brown' }],
  // Hoodies (the top is hidden)
  ['grey hoodie, black jeans, white shoes',        ['tshirt', 'red'],    ['jeans', 'black'],  'white',  G, { hoodie: 'grey' }],
  ['red hoodie, black jeans, white shoes',         ['tshirt', 'white'],  ['jeans', 'black'],  'white',  GA, { hoodie: 'red' }],
  ['pink hoodie, green pants (light/dark contrast makes it intentional)', ['tshirt', 'white'], ['pants', 'green'], 'white', GA, { hoodie: 'pink' }],
  // Smart occasion
  ['white shirt, navy pants, brown shoes (smart)', ['shirt', 'white'],   ['pants', 'navy'],   'brown',  G, { occasion: 'smart' }],
  ['grey shirt, grey pants, black shoes (smart, flat)', ['shirt', 'grey'], ['pants', 'grey'], 'black',  AW, { occasion: 'smart' }],
  // Belts
  ['khaki + navy tee, black belt with brown shoes', ['tshirt', 'navy'],  ['pants', 'beige'],  'brown',  GA, { belt: 'black' }],
  ['khaki + navy tee, brown belt with brown shoes', ['tshirt', 'navy'],  ['pants', 'beige'],  'brown',  G,  { belt: 'brown' }],
];

const show = process.argv.includes('--show');
let bad = 0;
for (const [name, t, b, shoeColour, ok, ex = {}] of TABLE) {
  const o = { top: item(t[0], t[1]), bottom: item(b[0], b[1]), shoes: item('shoes', shoeColour), hoodie: null, jacket: null, belt: null };
  if (ex.jacket) o.jacket = item('jacket', ex.jacket);
  if (ex.hoodie) o.hoodie = item('hoodie', ex.hoodie);
  if (ex.belt) o.belt = item('belt', ex.belt);
  const r = E.scoreOutfit(o, { feel: ex.feel || 'mild', occasion: ex.occasion || 'casual' }, null);
  const tier = r.rejected ? 'clash' : r.colourTier;   // colour tier: this table tests the colour theory, not formality or warmth
  const pass = ok.includes(tier);
  if (!pass) bad++;
  if (!pass || show) console.log((pass ? 'ok   ' : 'FAIL ') + name.padEnd(62) + ' ' + String(r.colour).padStart(5) + '  ' + tier.padEnd(10) + (pass ? '' : '  expected ' + ok.join('/')) + (r.rejected ? '  [' + (r.clash || '').slice(0, 60) + ']' : ''));
}
console.log(`\n${TABLE.length - bad}/${TABLE.length} reference outfits match the expected tier${bad ? '  (' + bad + ' differ)' : ''}`);
process.exit(bad ? 1 : 0);
