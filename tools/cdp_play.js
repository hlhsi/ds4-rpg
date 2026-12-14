/*
 * Interactive smoke test via CDP: clicks through one physical attack and one
 * drawn spell, captures screenshots, and prints the resulting battle state.
 *
 *   node tools/cdp_play.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'shots');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, timeout) {
  const end = Date.now() + (timeout || 15000);
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch (e) {}
    await sleep(120);
  }
  throw new Error('timeout ' + url);
}

async function openPage(url, width = 1280, height = 720) {
  const port = 10100 + Math.floor(Math.random() * 300);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pbe-play-'));
  const proc = spawn(
    EDGE,
    [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
      '--no-default-browser-check', '--disable-extensions',
      '--remote-debugging-port=' + port, '--user-data-dir=' + profile, 'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true }
  );
  await waitFor('http://127.0.0.1:' + port + '/json/version');
  let target = null;
  for (let i = 0; i < 60 && !target; i++) {
    const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    target = list.find((t) => t.type === 'page');
    if (!target) await sleep(120);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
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
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false, screenWidth: width, screenHeight: height,
    screenOrientation: { type: width > height ? 'landscapePrimary' : 'portraitPrimary', angle: width > height ? 90 : 0 },
  });
  await send('Page.navigate', { url });
  await sleep(500);
  for (let i = 0; i < 60; i++) {
    const st = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
    if (st.result && st.result.value === 'complete') break;
    await sleep(120);
  }
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' :: ' + expression.slice(0, 80));
    return r.result ? r.result.value : undefined;
  };
  const shot = async (name) => {
    const s = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(s.data, 'base64'));
    console.log('shot', name);
  };
  const close = async () => {
    try { await send('Browser.close'); } catch (e) {}
    try { ws.close(); } catch (e) {}
    await sleep(250);
    try { proc.kill(); } catch (e) {}
  };
  return { send, evaluate, shot, close };
}

async function mouse(page, type, x, y) {
  await page.send('Input.dispatchMouseEvent', {
    type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mousePressed' ? 1 : 0,
  });
}

async function testAttack() {
  console.log('\n--- physical attack ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=battle');
  await sleep(2200);
  await page.evaluate("document.querySelector('[data-action=attack]').click()");
  await sleep(350);
  await page.shot('qa_attack_menu.png');
  await page.evaluate("document.querySelector('[data-attack=thrust]').click()");
  await sleep(320);
  const floats = await page.evaluate(
    "Array.from(document.querySelectorAll('.dmg')).map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,cls:e.className,x:r.x,y:r.y,w:r.width,h:r.height};})"
  );
  console.log('floats:', JSON.stringify(floats));
  await page.shot('qa_attack_hit.png');
  await sleep(2600);
  const state = await page.evaluate(
    '({enemyHp:__PBE.battle.enemy.hp, weakHits:__PBE.battle.enemy.weaknesses.map(w=>w.hits), tried:Object.keys(__PBE.battle.enemy.tried), phase:__PBE.battle.phase, playerHp:__PBE.battle.player.hp, busy:__PBE.busy})'
  );
  console.log(JSON.stringify(state));
  await page.shot('qa_attack_after.png');
  await page.close();
  return state;
}

async function testSpell() {
  console.log('\n--- spell drawing ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=spell');
  await sleep(2200);
  const rect = await page.evaluate(
    "(()=>{const r=document.querySelector('#spell-board').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()"
  );
  const mapPt = (p) => [
    rect.x + ((82 + p[0] * ((640 - 164) / 3)) / 640) * rect.w,
    rect.y + ((82 + p[1] * ((640 - 164) / 3)) / 640) * rect.h,
  ];
  async function drawStroke(dots) {
    const pts = dots.map(mapPt);
    await mouse(page, 'mouseMoved', pts[0][0], pts[0][1]);
    await mouse(page, 'mousePressed', pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (let k = 1; k <= 6; k++) {
        await mouse(page, 'mouseMoved', a[0] + (b[0] - a[0]) * (k / 6), a[1] + (b[1] - a[1]) * (k / 6));
        await sleep(16);
      }
    }
    await mouse(page, 'mouseReleased', pts[pts.length - 1][0], pts[pts.length - 1][1]);
    await sleep(160);
  }
  // Fireball split into two strokes; the second starts a new stroke, which
  // auto-commits the first one.
  await drawStroke([[0, 3], [1, 3], [1, 2]]);
  await drawStroke([[1, 2], [2, 2], [2, 1], [3, 1]]);
  await page.evaluate("document.querySelector('[data-action=confirm-stroke]').click()");
  await sleep(350);
  const drawn = await page.evaluate(
    '({strokes:__PBE.magicState.strokes.length, current:__PBE.magicState.current.length, atk:__PBE.battle.player.atk, mp:__PBE.battle.player.mp, enemyHp:__PBE.battle.enemy.hp})'
  );
  console.log('drawn state:', JSON.stringify(drawn));
  await page.shot('qa_spell_drawn.png');
  await page.evaluate("document.querySelector('[data-action=cast-spell]').click()");
  await sleep(1100);
  await page.shot('qa_spell_cast.png');
  await sleep(2800);
  const state = await page.evaluate(
    '({enemyHp:__PBE.battle.enemy.hp, mp:__PBE.battle.player.mp, playerHp:__PBE.battle.player.hp, log:__PBE.battle.log.slice(-4), phase:__PBE.battle.phase, busy:__PBE.busy})'
  );
  console.log(JSON.stringify(state));
  await page.shot('qa_spell_after.png');
  await page.close();
  return Object.assign({ drawn }, state);
}

(async () => {
  const a = await testAttack();
  const s = await testSpell();
  const ok = a && a.enemyHp < 68 && s && s.enemyHp < 68;
  console.log('\nRESULT', ok ? 'PASS' : 'CHECK', JSON.stringify({ a, s }));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

