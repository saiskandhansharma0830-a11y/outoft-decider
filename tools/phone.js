/* Talks to the phone's Chrome through the USB link (port 9222), but ONLY to tabs on our test copy (localhost:8765).
   Every other tab on the phone is ignored on purpose.
   Usage:
     node phone.js tabs                         list our test tabs
     node phone.js eval "<javascript>"          run JavaScript in our test tab and print the result
     node phone.js shot out.png                 screenshot of our test tab's page only
     node phone.js open <url>                   navigate our test tab to a url (must be on localhost:8765)
     node phone.js console [ms]                 print console messages / errors for a while  */
const fs = require('fs');
const ALLOWED = /^http:\/\/localhost:8765\//;

async function ourTabs() {
  const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  return list.filter(t => t.type === 'page' && ALLOWED.test(t.url));
}
function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0; const pending = new Map(); const listeners = [];
    ws.onopen = () => resolve({
      send: (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }),
      on: (fn) => listeners.push(fn),
      close: () => ws.close(),
    });
    ws.onerror = (e) => reject(new Error('could not connect: ' + (e.message || 'error')));
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.rej(new Error(msg.error.message)) : p.res(msg.result); }
      else listeners.forEach(f => f(msg));
    };
  });
}
(async () => {
  const [cmd, arg, arg2] = process.argv.slice(2);
  const tabs = await ourTabs();
  if (cmd === 'tabs') { console.log(tabs.map(t => `${t.id}  ${t.title}  ${t.url}`).join('\n') || '(no test tab open)'); return; }
  if (!tabs.length) { console.log('No test tab (localhost:8765) is open in the phone Chrome.'); process.exit(2); }
  const tab = tabs[0];
  const cdp = await connect(tab.webSocketDebuggerUrl);
  if (cmd === 'eval') {
    const r = await cdp.send('Runtime.evaluate', { expression: arg, awaitPromise: true, returnByValue: true, timeout: 60000 });
    if (r.exceptionDetails) { console.log('ERROR:', r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text); process.exitCode = 1; }
    else console.log(typeof r.result.value === 'string' ? r.result.value : JSON.stringify(r.result.value, null, 2));
  } else if (cmd === 'shot') {
    const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(arg, Buffer.from(r.data, 'base64')); console.log('saved ' + arg);
  } else if (cmd === 'tap') {
    // A real touch at the centre of an element (hit-tested by the phone browser, like a finger)
    const r = await cdp.send('Runtime.evaluate', { expression: '(()=>{const e=document.querySelector(' + JSON.stringify(arg) + '); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.left+b.width/2, y:b.top+b.height/2};})()', returnByValue: true });
    if (!r.result.value) { console.log('no such element: ' + arg); process.exit(4); }
    const { x, y } = r.result.value;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    console.log('tapped ' + arg + ' at ' + Math.round(x) + ',' + Math.round(y));
  } else if (cmd === 'open') {
    if (!ALLOWED.test(arg)) { console.log('Refusing: only localhost:8765 pages are allowed.'); process.exit(3); }
    await cdp.send('Page.navigate', { url: arg }); console.log('navigated');
  } else if (cmd === 'console') {
    await cdp.send('Runtime.enable'); await cdp.send('Log.enable');
    cdp.on(m => {
      if (m.method === 'Runtime.consoleAPICalled') console.log('[console.' + m.params.type + ']', m.params.args.map(a => a.value ?? a.description).join(' '));
      if (m.method === 'Runtime.exceptionThrown') console.log('[exception]', m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded') console.log('[log.' + m.params.entry.level + ']', m.params.entry.text, m.params.entry.url || '');
    });
    await new Promise(r => setTimeout(r, Number(arg) || 5000));
  } else console.log('unknown command');
  cdp.close();
})().catch(e => { console.log('FAILED:', e.message); process.exit(1); });
