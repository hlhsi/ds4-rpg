/*
 * Headless screenshot helper using the Chrome DevTools Protocol.
 * Emulates exact viewport sizes (including portrait phones), waits for the
 * game to settle, optionally evaluates a JS snippet, and captures a PNG.
 *
 * Usage:
 *   node tools/cdp_shot.js --url "file:///G:/ds4-rpg/index.html?demo=battle" \
 *     --out shots/battle.png --w 390 --h 844 --delay 2500
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return def;
  return process.argv[i + 1];
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(url, timeout) {
  const end = Date.now() + (timeout || 15000);
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch (e) {}
    await sleep(120);
  }
  throw new Error('timeout waiting for ' + url);
}

async function main() {
  const url = arg('url');
  const out = arg('out');
  const width = Number(arg('w', 1280));
  const height = Number(arg('h', 720));
  const delay = Number(arg('delay', 2800));
  const evalScript = arg('eval', '');
  const mobile = arg('mobile', width < height ? '1' : '0') === '1';
  const motion = arg('motion', 'no-preference');
  if (!url || !out) throw new Error('need --url and --out');

  const port = 9500 + Math.floor(Math.random() * 400);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pbe-cdp-'));
  const proc = spawn(
    EDGE,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--remote-debugging-port=' + port,
      '--user-data-dir=' + profile,
      'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true }
  );

  let ws;
  try {
    await waitFor('http://127.0.0.1:' + port + '/json/version', 15000);
    let target = null;
    for (let i = 0; i < 60 && !target; i++) {
      const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      target = list.find((t) => t.type === 'page');
      if (!target) await sleep(150);
    }
    if (!target) throw new Error('no page target');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    let nextId = 0;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      }
    });
    const send = (method, params) =>
      new Promise((resolve, reject) => {
        const id = ++nextId;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params: params || {} }));
      });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] });
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
      screenWidth: width,
      screenHeight: height,
      screenOrientation: { type: width > height ? 'landscapePrimary' : 'portraitPrimary', angle: width > height ? 90 : 0 },
    });
    if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

    await send('Page.navigate', { url });
    await sleep(400);
    for (let i = 0; i < 50; i++) {
      const st = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
      if (st.result && st.result.value === 'complete') break;
      await sleep(150);
    }
    if (evalScript) {
      const r = await send('Runtime.evaluate', { expression: evalScript, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) console.error('eval error:', JSON.stringify(r.exceptionDetails));
      else if (r.result && r.result.value !== undefined) console.log('eval:', JSON.stringify(r.result.value));
    }
    await sleep(delay);

    const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    console.log('saved', out, fs.statSync(out).size);
    await send('Browser.close').catch(() => {});
  } finally {
    try {
      if (ws) ws.close();
    } catch (e) {}
    await sleep(250);
    try {
      proc.kill();
    } catch (e) {}
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

