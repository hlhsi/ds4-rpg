/* End-to-end flow test: victory -> reward -> learn -> map, plus shop/rest/chest/death. */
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

async function openPage(url) {
  const port = 10500 + Math.floor(Math.random() * 300);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pbe-flow-'));
  const proc = spawn(
    EDGE,
    ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--remote-debugging-port=' + port, '--user-data-dir=' + profile, 'about:blank'],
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
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 720,
    screenOrientation: { type: 'landscapePrimary', angle: 90 },
  });
  await send('Page.navigate', { url });
  await sleep(400);
  for (let i = 0; i < 50; i++) {
    const st = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
    if (st.result && st.result.value === 'complete') break;
    await sleep(120);
  }
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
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
    await sleep(200);
    try { proc.kill(); } catch (e) {}
  };
  return { evaluate, shot, close };
}

async function flowNewRun() {
  console.log('\n--- new run from title ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html');
  await sleep(1600);
  await page.evaluate("document.querySelector('[data-action=start-run]').click()");
  await sleep(400);
  const starterOpen = await page.evaluate("!document.querySelector('#starter-overlay').classList.contains('hidden')");
  if (starterOpen) {
    await page.evaluate("document.querySelector('[data-starter]').click()");
    await sleep(80);
    await page.evaluate("document.querySelector('[data-starter]:not(.on)').click()");
    await sleep(80);
    await page.evaluate("document.querySelector('#starter-confirm').click()");
    await sleep(500);
  }
  const modalOpen = await page.evaluate("!document.querySelector('#modal').classList.contains('hidden')");
  if (modalOpen) {
    await page.shot('qa_flow_tutorial.png');
    await page.evaluate("document.querySelector('[data-modal=ok]').click()");
    await sleep(400);
  }
  const mapScreen = await page.evaluate("document.querySelector('.screen.active').id");
  await page.evaluate("document.querySelector('.map-node.current').click()");
  await sleep(1200);
  const battleScreen = await page.evaluate("document.querySelector('.screen.active').id");
  const enemy = await page.evaluate("document.querySelector('#enemy-name').textContent");
  await page.shot('qa_flow_newrun_battle.png');
  await page.evaluate("__PBE.battle.enemy.hp = 1; __PBE.battle.player.atk = 99; __PBE.doAttack('left')");
  await sleep(3300);
  const rewardScreen = await page.evaluate("document.querySelector('.screen.active').id");
  await page.evaluate("document.querySelector('[data-card-index]').click()");
  await page.evaluate("document.querySelector('[data-action=take-reward]').click()");
  await sleep(1000);
  const learnVisible = await page.evaluate("!document.querySelector('#learn-overlay').classList.contains('hidden')");
  if (learnVisible) {
    await page.evaluate("document.querySelector('[data-action=close-learn]').click()");
    await sleep(900);
  }
  const afterScreen = await page.evaluate("document.querySelector('.screen.active').id");
  const state = await page.evaluate('({floor:__PBE.run.floor, shards:__PBE.run.shards, runs:__PBE.save.stats.runs, hp:__PBE.run.player.hp})');
  console.log({ modalOpen, mapScreen, battleScreen, enemy, rewardScreen, learnVisible, afterScreen, state });
  await page.close();
  return { modalOpen, mapScreen, battleScreen, enemy, rewardScreen, learnVisible, afterScreen, state };
}

async function clearLevelUp(page) {
  for (let i = 0; i < 4; i++) {
    const open = await page.evaluate("!document.querySelector('#levelup-overlay').classList.contains('hidden')");
    if (!open) return;
    await page.evaluate("document.querySelector('[data-levelup=hp]').click()");
    await sleep(700);
  }
}

async function flowBossWin() {
  console.log('\n--- boss victory ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=boss');
  await sleep(1800);
  await page.evaluate("__PBE.battle.enemy.hp = 1; __PBE.battle.player.atk = 99; __PBE.doAttack('left')");
  await sleep(4000);
  await clearLevelUp(page);
  const rewardScreen = await page.evaluate("document.querySelector('.screen.active').id");
  if (rewardScreen === 'screen-reward') {
    await page.evaluate("document.querySelector('[data-card-index]').click()");
    await page.evaluate("document.querySelector('[data-action=take-reward]').click()");
    await sleep(800);
    await clearLevelUp(page);
  }
  const screen = await page.evaluate("document.querySelector('.screen.active').id");
  const title = await page.evaluate("document.querySelector('#end-title').textContent");
  const shards = await page.evaluate("document.querySelector('#end-shards').textContent");
  await page.shot('qa_flow_boss_end.png');
  console.log({ screen, title, shards });
  await page.close();
  return { screen, title, shards };
}

async function flowVictory() {
  console.log('\n--- victory / reward / learn / map ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=battle');
  await sleep(1800);
  await page.evaluate("__PBE.battle.enemy.hp = 1; __PBE.battle.player.atk = 99; __PBE.doAttack('left')");
  await sleep(3200);
  const screen1 = await page.evaluate("document.querySelector('.screen.active').id");
  await page.shot('qa_flow_reward.png');
  const cardInfo = await page.evaluate("Array.from(document.querySelectorAll('[data-card-index]')).map(el=>el.querySelector('.loot-name').textContent)");
  await page.evaluate("document.querySelector('[data-card-index]').click()");
  await sleep(200);
  await page.evaluate("document.querySelector('[data-action=take-reward]').click()");
  await sleep(900);
  const learnVisible = await page.evaluate("!document.querySelector('#learn-overlay').classList.contains('hidden')");
  if (learnVisible) {
    await page.shot('qa_flow_learn.png');
    await page.evaluate("document.querySelector('[data-action=close-learn]').click()");
    await sleep(900);
  }
  const screen2 = await page.evaluate("document.querySelector('.screen.active').id");
  const state = await page.evaluate('({floor:__PBE.run.floor, shards:__PBE.run.shards, gold:__PBE.run.player.gold, hp:__PBE.run.player.hp})');
  await page.shot('qa_flow_map.png');
  console.log({ screen1, cards: cardInfo, learnVisible, screen2, state });
  await page.close();
  return { screen1, screen2, learnVisible, state };
}

async function flowShop() {
  console.log('\n--- shop ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=shop');
  await sleep(1600);
  const before = await page.evaluate("__PBE.run.player.gold");
  await page.shot('qa_flow_shop.png');
  await page.evaluate("document.querySelector('[data-buy]:not([disabled])').click()");
  await sleep(900);
  const learnVisible = await page.evaluate("!document.querySelector('#learn-overlay').classList.contains('hidden')");
  if (learnVisible) {
    await page.evaluate("document.querySelector('[data-action=close-learn]').click()");
    await sleep(500);
  }
  const after = await page.evaluate("({gold:__PBE.run.player.gold, sold:document.querySelectorAll('.shop-item.sold').length, screen:document.querySelector('.screen.active').id})");
  await page.evaluate("document.querySelector('[data-action=leave-shop]').click()");
  await sleep(700);
  const screen = await page.evaluate("document.querySelector('.screen.active').id");
  console.log({ before, ...after, screen });
  await page.close();
  return { learnVisible, ...after, screen };
}

async function flowRest() {
  console.log('\n--- rest ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=rest');
  await sleep(1500);
  await page.evaluate("document.querySelector('[data-rest=sleep]').click()");
  await sleep(400);
  await page.shot('qa_flow_rest.png');
  const before = await page.evaluate('({hp:__PBE.run.player.hp, mp:__PBE.run.player.mp})');
  await page.evaluate("document.querySelector('[data-action=leave-rest]').click()");
  await sleep(700);
  const screen = await page.evaluate("document.querySelector('.screen.active').id");
  console.log({ before, screen });
  await page.close();
  return screen;
}

async function flowChest() {
  console.log('\n--- chest ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=chest');
  await sleep(1500);
  await page.evaluate("document.querySelector('[data-action=open-chest]').click()");
  await sleep(900);
  await page.shot('qa_flow_chest.png');
  const loot = await page.evaluate("Array.from(document.querySelectorAll('.loot-line')).map(x=>x.textContent)");
  await page.evaluate("document.querySelector('[data-action=leave-chest]').click()");
  await sleep(700);
  const screen = await page.evaluate("document.querySelector('.screen.active').id");
  console.log({ loot, screen });
  await page.close();
  return { loot, screen };
}

async function flowDeath() {
  console.log('\n--- death ---');
  const page = await openPage('file:///G:/ds4-rpg/index.html?demo=battle');
  await sleep(1800);
  await page.evaluate("__PBE.battle.player.hp = 1; __PBE.battle.player.shield = 0; __PBE.battle.enemy.intent = {id:'test', kind:'attack', name:'处刑', dmg:99, hits:1}; __PBE.doDefend()");
  await sleep(3200);
  const screen = await page.evaluate("document.querySelector('.screen.active').id");
  const title = await page.evaluate("document.querySelector('#end-title').textContent");
  await page.shot('qa_flow_end.png');
  console.log({ screen, title });
  await page.close();
  return { screen, title };
}

(async () => {
  const newrun = await flowNewRun();
  const boss = await flowBossWin();
  const victory = await flowVictory();
  const shop = await flowShop();
  const rest = await flowRest();
  const chest = await flowChest();
  const death = await flowDeath();
  console.log('\nFLOW RESULT', JSON.stringify({ newrun, boss, victory, shop, rest, chest, death }));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});


