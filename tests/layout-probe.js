/* Bottom-bars layout check. Paste this whole file into the browser console (or run it with the browser tool)
   on the Decide screen. It tests that the Previous/Bad/Good/Reroll bar and the tab bar never overlap and that
   a tap in the middle of every button lands on that button, at several text sizes.
   Expected result: every line says "wrong taps: none" and "gap" is a positive number.
   It builds a tiny test closet only if yours is empty, and it never saves anything else. */
(async () => {
  const w = (ms) => new Promise(r => setTimeout(r, ms));
  document.querySelector('[data-tab=today]').click(); await w(400);
  if (!document.querySelector('#btnRerollBar')) { document.querySelector('#btnGenerate').click(); await w(900); }
  const lines = [];
  for (const px of [16, 20, 24, 32]) {
    document.documentElement.style.fontSize = px + 'px'; await w(350);
    const bad = []; let maxOverlap = -999;
    for (const y of [0, 250, 600, 5000]) {
      window.scrollTo(0, y); await w(200);
      const tb = document.querySelector('nav.tabbar').getBoundingClientRect();
      const ab = document.querySelector('.actionbar').getBoundingClientRect();
      maxOverlap = Math.max(maxOverlap, Math.round(ab.bottom - tb.top));
      const probe = (el, label) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!hit || (!el.contains(hit) && hit !== el)) bad.push(label + ' at scroll ' + y); };
      document.querySelectorAll('.actionbar button').forEach(b => probe(b, 'action:' + (b.textContent.trim() || b.id)));
      document.querySelectorAll('nav.tabbar button').forEach(b => probe(b, 'tab:' + b.dataset.tab));
    }
    lines.push(`${px}px text: gap between bars ${-maxOverlap}px, wrong taps: ${bad.length ? bad.join('; ') : 'none'}, sideways scroll: ${document.documentElement.scrollWidth > innerWidth}`);
  }
  document.documentElement.style.fontSize = '';
  console.log(innerWidth + 'x' + innerHeight + '\n' + lines.join('\n'));
  return lines;
})();
