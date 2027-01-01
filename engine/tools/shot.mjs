// Headless play-tester: node engine/tools/shot.mjs <url> <outdir> '[["wait",2],["shot","a"],["key","KeyE"],["hold","KeyW",1.5],["eval","1+1"]]'
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [url, out, steps, size = '1440x860'] = process.argv.slice(2), [W, H] = size.split('x').map(Number), dir = mkdtempSync(path.join(tmpdir(), 'astrid-')); mkdirSync(out, { recursive: true });
const ch = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=metal', '--enable-gpu', ...(process.env.UNCAPPED ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), '--mute-audio', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
for (const g of ['SIGALRM', 'SIGTERM', 'SIGINT']) process.on(g, () => { ch.kill('SIGKILL'); process.exit(124); }); // a time limit must not leave the browser running
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000)); let code = 0;
try {
  const pf = path.join(dir, 'DevToolsActivePort'); for (let i = 0; i < 80 && !existsSync(pf); i++) await sleep(.1); const port = readFileSync(pf, 'utf8').split('\n')[0];
  const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') { code = 1; console.log('EXCEPTION', (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 900)); } else if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) console.log(d.params.type, d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 1800)); };
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await cmd('Page.navigate', { url });
  const key = (type, c) => cmd('Input.dispatchKeyEvent', { type, code: c, key: /^(Key|Digit)/.test(c) ? c.replace(/^Key|^Digit/, '').toLowerCase() : c, ...(type === 'keyDown' ? { text: c === 'Enter' ? '\r' : '' } : {}) });
  for (const [op, a, b] of JSON.parse(steps)) {
    if (op === 'wait') await sleep(Math.min(a, 60)); /* seconds */ else if (op === 'key') { await key('keyDown', a); await sleep(.06); await key('keyUp', a); } else if (op === 'hold') { await key('keyDown', a); await sleep(b); await key('keyUp', a); } else if (op === 'down') await key('keyDown', a); else if (op === 'up') await key('keyUp', a);
    else if (op === 'until') { for (const t = Date.now(); Date.now() - t < (b || 60) * 1000; await sleep(.25)) if ((await cmd('Runtime.evaluate', { expression: a, returnByValue: true })).result?.result?.value) break; } else if (op === 'type') await cmd('Input.insertText', { text: a }); else if (op === 'eval') { const r = await cmd('Runtime.evaluate', { expression: a, awaitPromise: true, returnByValue: true }); console.log('eval', JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description)); } else if (op === 'shot') { const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(path.join(out, a + '.jpg'), Buffer.from(r.result.data, 'base64')); }
  }
} finally { ch.kill(); await sleep(.4); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(code);
