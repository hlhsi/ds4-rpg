?/* ============================================================
   像素魔刃：回�?�?game controller
   ============================================================ */
(function () {
  'use strict';

  const C = window.PBE_CORE;
  const SPRITES = window.SPRITES || {};
  const SPRITE_SIZES = window.SPRITE_SIZES || {};
  const Audio = window.PBE_AUDIO;
  const Scene = window.PBE_SCENE;
  const SAVE_KEY = 'pbe_save_v1';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (n) => Math.floor(Math.random() * n);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let save = C.defaultSave();
  let rng = C.makeRng((Date.now() ^ 0x51ed270b) >>> 0);
  let run = null;
  let battle = null;
  const barStates = new Map();
  let levelUpResolver = null;
  let levelUpMode = 'attr';
  let levelUpSpells = [];
  let busy = false;
  let attackOpen = false;
  let screenName = 'title';
  let returnStack = [];
  let rewardCards = [];
  let selectedReward = -1;
  let shopState = null;
  let restResolved = false;
  let chestOpened = false;
  let magicState = null;
  let codexTab = 'spell';
  let learnState = null;
  let learnCb = null;
  let modalOnOk = null;
  let bannerTimer = null;
  let lastTicker = '';
  let DEMO = false;
  let currentEnemyId = null;

  /* -------------------------------------------------------------- storage */
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return C.normalizeSave(JSON.parse(raw));
    } catch (e) {}
    return C.defaultSave();
  }
  function persist() {
    if (DEMO) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) {}
  }
  function ensureCodex() {
    if (!Array.isArray(save.codex)) save.codex = [];
    if (save.codex.indexOf('heal') === -1) save.codex.push('heal');
    persist();
  }
  function addCodex(spellId) {
    if (save.codex.indexOf(spellId) === -1) save.codex.push(spellId);
    persist();
  }

  /* -------------------------------------------------------------- helpers */
  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '"><use href="#i-' + name + '"/></svg>';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function toast(text, ms) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), ms || 2100);
  }
  function shake(strong) {
    if (!save.settings.shake) return;
    const app = $('#app');
    const cls = strong ? 'shake-strong' : 'shake';
    app.classList.remove('shake', 'shake-strong');
    void app.offsetWidth;
    app.classList.add(cls);
    setTimeout(() => app.classList.remove(cls), strong ? 560 : 380);
  }
  function setTicker(text, tone) {
    if (!text) return;
    lastTicker = text;
    const el = $('#log-ticker');
    el.innerHTML = '<span class="' + (tone ? 'tone-' + tone : '') + '">' + esc(text) + '</span>';
  }
  function showBanner(title, sub, tone, ms) {
    const el = $('#battle-banner');
    el.querySelector('b').textContent = title;
    el.querySelector('span').textContent = sub || '';
    el.classList.remove('hidden', 'enemy');
    if (tone === 'enemy') el.classList.add('enemy');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.add('hidden'), ms || 1400);
  }
  function showFloat(text, target, cls, color) {
    const layer = $('#damage-layer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'dmg ' + (cls || '');
    let x;
    let y;
    if (target === 'player') {
      const rect = $('#player-hud').getBoundingClientRect();
      x = rect.left + rect.width / 2 + (Math.random() * 40 - 20);
      y = rect.top + 8;
    } else {
      const rect = $('#enemy-sprite').getBoundingClientRect();
      // Damage numbers are anchored to the enemy's right side.
      x = Math.min(window.innerWidth - 58, rect.right + 22);
      y = rect.top + rect.height * 0.42 + (Math.random() * 26 - 13);
      el.classList.add('enemy-side');
    }
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    if (color) el.style.color = color;
    el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }
  function syncBindings() {
    $$('[data-bind="shards"]').forEach((n) => (n.textContent = save.shards));
    $$('[data-bind="gold"]').forEach((n) => (n.textContent = run ? run.player.gold : 0));
    $$('[data-bind="floor"]').forEach((n) => (n.textContent = run ? Math.min(17, run.floor + 1) : 1));
    $$('.shard-count').forEach((n) => (n.textContent = save.shards));
  }

  /* -------------------------------------------------------------- screens */
  function showScreen(name) {
    screenName = name;
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    Scene.setMode(name === 'battle' ? 'battle' : name === 'title' ? 'title' : 'none');
    if (name !== 'battle') {
      if (window.PBE_DAMAGE_FX) window.PBE_DAMAGE_FX.clear();
      resetDualBars();
      const lowHp = $('#low-hp-vignette');
      if (lowHp) lowHp.classList.remove('on');
      closeAttackMenu();
    }
    document.body.dataset.screen = name;
    syncBindings();
  }
  function openSheet(name) {
    returnStack.push(screenName);
    showScreen(name);
    renderSheet(name);
    Audio.play('open');
  }
  function renderSheet(name) {
    if (name === 'shrine') renderShrine();
    else if (name === 'codex') renderCodex();
    else if (name === 'settings') renderSettings();
  }
  function goBack() {
    const target = returnStack.pop() || 'title';
    Audio.play('back');
    if (target === 'battle' && battle) {
      showScreen('battle');
      renderBattle();
    } else if (target === 'map' && run) {
      showScreen('map');
      renderMap();
    } else if (target === 'reward') {
      showScreen('reward');
    } else {
      showScreen('title');
      renderTitle();
    }
  }
  function goTitle() {
    run = null;
    battle = null;
    busy = false;
    returnStack = [];
    magicState = null;
    learnState = null;
    learnCb = null;
    $('#spell-overlay').classList.add('hidden');
    $('#learn-overlay').classList.add('hidden');
    closeModal();
    showScreen('title');
    renderTitle();
    Audio.play('back');
  }
  function confirmModal(title, text, okLabel, onOk, danger) {
    $('#modal-title').textContent = title;
    $('#modal-text').textContent = text;
    $('#modal-actions').innerHTML =
      '<button class="btn btn-ghost" data-modal="cancel">取消</button>' +
      '<button class="btn ' + (danger ? 'btn-primary' : 'btn-primary') + '" data-modal="ok">' + esc(okLabel) + '</button>';
    modalOnOk = onOk;
    $('#modal').classList.remove('hidden');
  }
  function closeModal() {
    $('#modal').classList.add('hidden');
    modalOnOk = null;
  }

  /* -------------------------------------------------------------- title */
  function renderTitle() {
    ensureCodex();
    syncBindings();
    const st = save.stats || {};
    const totals = codexTotals();
    const known = totals.spell.known + totals.monster.known + totals.item.known;
    const total = totals.spell.total + totals.monster.total + totals.item.total;
    $('#title-stats').innerHTML =
      '<span>�?深抵�?<b>�?' + (st.bestFloor || 0) + ' �?/b></span>' +
      '<span>通关 <b>' + (st.wins || 0) + '</b> �?/span>' +
      '<span>图鉴 <b>' + known + ' / ' + total + '</b></span>';
  }

  /* -------------------------------------------------------------- shrine */
  function renderShrine() {
    syncBindings();
    const html = C.UPGRADES.map((u) => {
      const lvl = save.upgrades[u.id] || 0;
      const maxed = lvl >= u.max;
      const cost = maxed ? null : u.costs[lvl];
      const afford = !maxed && save.shards >= cost;
      const pips = Array.from({ length: u.max }, (_, i) => '<i class="' + (i < lvl ? 'on' : '') + '"></i>').join('');
      const right = maxed
        ? '<span class="maxed">已铭�?/span>'
        : '<span class="upgrade-cost">' + icon('shard') + cost + '</span>' +
          '<button class="btn btn-small ' + (afford ? 'btn-primary' : '') + '" data-upgrade="' + u.id + '" ' + (afford ? '' : 'disabled') + '>�?��</button>';
      return (
        '<div class="upgrade-row">' +
        '<div class="upgrade-icon">' + icon(u.icon) + '</div>' +
        '<div class="upgrade-info"><b>' + u.name + '</b><span>' + u.desc + '</span><div class="upgrade-pips">' + pips + '</div></div>' +
        '<div class="upgrade-buy">' + right + '</div>' +
        '</div>'
      );
    }).join('');
    $('#upgrade-list').innerHTML = html;
  }
  function buyUpgrade(id) {
    const res = C.buyUpgrade(save, id);
    if (!res.ok) {
      toast(res.reason === 'poor' ? '回响碎片不足�? : '已经�?��到极限�??);
      Audio.play('back');
      return;
    }
    persist();
    Audio.play('level');
    renderShrine();
    syncBindings();
    toast('�?��完成�? + (C.UPGRADES.find((u) => u.id === id) || {}).name);
  }

  /* -------------------------------------------------------------- codex */
  function codexEnemies() {
    return Object.values(C.ENEMIES).filter((e) => e.tier !== 'test');
  }
  function codexTotals() {
    return {
      spell: { known: save.codex.length, total: C.SPELL_LIST.length },
      monster: { known: codexEnemies().filter((e) => save.bestiary[e.id] && save.bestiary[e.id].seen).length, total: codexEnemies().length },
      item: {
        known: C.RELIC_LIST.filter((r) => save.items.relics[r.id]).length + C.ESSENCES.filter((e) => save.items.essences[e.id]).length,
        total: C.RELIC_LIST.length + C.ESSENCES.length,
      },
    };
  }
  function codexProgressText() {
    const t = codexTotals()[codexTab] || codexTotals().spell;
    return t.known + ' / ' + t.total;
  }
  function ensureBestiary(enemyId) {
    if (!save.bestiary[enemyId]) save.bestiary[enemyId] = { seen: true, weaknesses: {}, intents: {} };
    save.bestiary[enemyId].seen = true;
    if (!save.bestiary[enemyId].weaknesses) save.bestiary[enemyId].weaknesses = {};
    if (!save.bestiary[enemyId].intents) save.bestiary[enemyId].intents = {};
    return save.bestiary[enemyId];
  }
  function recordMonsterSeen(enemy) {
    if (!enemy || enemy.tier === 'test') return;
    ensureBestiary(enemy.id);
    persist();
  }
  function recordBattleWeaknesses() {
    if (!battle || !battle.enemy || battle.enemy.tier === 'test') return;
    const rec = ensureBestiary(battle.enemy.id);
    let changed = false;
    battle.enemy.weaknesses.forEach((w) => {
      if (w.revealed && !rec.weaknesses[w.type]) {
        rec.weaknesses[w.type] = true;
        changed = true;
      }
    });
    if (changed) persist();
  }
  function recordIntent(intent) {
    if (!battle || !battle.enemy || !intent || battle.enemy.tier === 'test') return;
    const rec = ensureBestiary(battle.enemy.id);
    if (!rec.intents[intent.id]) {
      rec.intents[intent.id] = true;
      persist();
    }
  }
  function recordItem(kind, id) {
    if (kind === 'relic') save.items.relics[id] = true;
    else if (kind === 'essence') save.items.essences[id] = true;
    else return;
    persist();
  }

  function renderCodex() {
    syncBindings();
    const tabs = $$('#codex-tabs button');
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.codexTab === codexTab));
    const ledes = {
      spell: '符阵、�??��与遗物�?�你见过的，才会留在这里�?,
      monster: '�?��的弱点只有在战斗�?���?��才会�??录；�?能则在敌人使用后归档�?,
      item: '拾取过的遗物与精华会�??入这里�?�未见之物仍�?��团模糊的回响�?,
    };
    $('#codex-lede').textContent = ledes[codexTab] || ledes.spell;
    $('#codex-progress').textContent = codexProgressText();
    const tips = {
      spell: '<div class="tip"><b>多笔</b><span>�?��手后�?��继续下一笔；已定的笔画不会因为交叉�?�消失�??/span></div><div class="tip"><b>精确</b><span>符阵必须与�?设完全一致，不存在�?错偏移�??/span></div><div class="tip"><b>记忆</b><span>高级魔法每局�?��在战斗中查看 3 次；终极魔法战斗�?���?��看�??/span></div>',
      monster: '<div class="tip"><b>弱点</b><span>用�?应斩击命�?��点后，图鉴会永久记录该弱点�??/span></div><div class="tip"><b>�?�?/b><span>敌人每使用一�?��能，图鉴就会归档�?�?��能条�???/span></div><div class="tip"><b>直面</b><span>战斗�?��法打�?图鉴—�?��?忆也�?��斗的�?部分�?/span></div>',
      item: '<div class="tip"><b>遗物</b><span>遗物永久生效，会在后�?��斗与商店�?���?��现�??/span></div><div class="tip"><b>精华</b><span>精华立即生效，�?�常来自三�?�一奖励�?/span></div><div class="tip"><b>构筑</b><span>图鉴�??录获得过的物品，不�?录只看�?过的商品�?/span></div>',
    };
    $('#codex-tips').innerHTML = tips[codexTab] || tips.spell;

    if (codexTab === 'monster') {
      $('#codex-grid').innerHTML = codexEnemies()
        .map((e) => {
          const rec = save.bestiary[e.id];
          const seen = !!(rec && rec.seen);
          if (!seen) {
            return (
              '<div class="spell-card monster-card locked" style="--accent:#8a79a0">' +
              '<div class="spell-card-head"><div class="ico">' + icon('lock') + '</div><b>�??录的�?��</b></div>' +
              '<div class="monster-thumb"></div>' +
              '<p>�?��之后，它的弱点与�?能才会�?回响记录�?/p>' +
              '<div class="locked-label">' + icon('lock') + '尚未�?��</div>' +
              '</div>'
            );
          }
          const weaknessHtml = e.weakness
            .map((w) => {
              const known = rec.weaknesses[w.type];
              const atk = C.ATTACK_MAP[w.type];
              return '<span class="entry-line' + (known ? '' : ' dim') + '">' + (known ? icon('atk-' + w.type) + atk.name + '�? + w.need + ' 次击破）' : '???') + '</span>';
            })
            .join('');
          const skillHtml = e.intents
            .map((it) => '<span class="entry-line' + (rec.intents[it.id] ? '' : ' dim') + '">' + (rec.intents[it.id] ? '· ' + esc(it.name) : '· ???') + '</span>')
            .join('');
          return (
            '<div class="spell-card monster-card" style="--accent:' + (e.tier === 'boss' ? '#e0a1ff' : e.tier === 'elite' ? '#ff6a8a' : '#ffb28a') + '">' +
            '<div class="spell-card-head"><div class="ico">' + icon('skull') + '</div><b>' + esc(e.name) + '</b><span class="spell-tier">' + (e.tier === 'boss' ? 'BOSS' : e.tier === 'elite' ? '精英' : '�?��') + '</span></div>' +
            '<div class="monster-thumb"><img src="' + (SPRITES[e.sprite] || '') + '" alt="' + esc(e.name) + '"></div>' +
            '<div class="monster-stats"><span class="monster-stat">HP <b>' + e.hp + '</b></span><span class="monster-stat">攻击 <b>' + e.atk + '</b></span><span class="monster-stat">护甲 <b>' + (e.armor || 0) + '</b></span></div>' +
            '<div class="entry-label">弱点</div><div class="entry-line">' + weaknessHtml + '</div>' +
            '<div class="entry-label">�?�?/div><div class="entry-line">' + skillHtml + '</div>' +
            '</div>'
          );
        })
        .join('');
      return;
    }

    if (codexTab === 'item') {
      const relics = C.RELIC_LIST.map((r) => ({ kind: 'relic', data: r, found: !!save.items.relics[r.id], tag: '遗物' }));
      const essences = C.ESSENCES.map((es) => ({ kind: 'essence', data: es, found: !!save.items.essences[es.id], tag: '精华' }));
      $('#codex-grid').innerHTML = relics
        .concat(essences)
        .map((row) => {
          const d = row.data;
          return (
            '<div class="spell-card item-card ' + (row.found ? '' : 'locked') + '" style="--accent:' + d.color + '">' +
            '<div class="spell-card-head"><div class="ico">' + icon(row.found ? d.icon : 'lock') + '</div><b>' + (row.found ? esc(d.name) : '�?��现的' + row.tag) + '</b><span class="spell-tier">' + row.tag + '</span></div>' +
            '<div class="item-icon">' + icon(row.found ? d.icon : 'lock') + '</div>' +
            '<p>' + (row.found ? esc(d.desc) : '这件物品还没有留下回响�??) + '</p>' +
            (row.found ? '' : '<div class="locked-label">' + icon('lock') + '尚未获得</div>') +
            '</div>'
          );
        })
        .join('');
      return;
    }

    const known = save.codex;
    $('#codex-grid').innerHTML = C.SPELL_LIST.map((sp) => {
      const has = known.indexOf(sp.id) !== -1;
      const tier = C.MAGIC_TIERS[sp.tier] || C.MAGIC_TIERS.basic;
      const cat = { attack: '攻击', status: '状�??, defense: '防御' }[sp.category] || '';
      return (
        '<div class="spell-card ' + (has ? '' : 'locked') + '" style="--accent:' + sp.color + '">' +
        '<div class="spell-card-head"><div class="ico">' + icon(has ? sp.icon : 'lock') + '</div><b>' + (has ? sp.name : '�?��符阵') + '</b><span class="spell-tier ' + sp.tier + '">' + tier.label + (cat ? ' · ' + cat : '') + '</span><span class="spell-cost">' + (has ? sp.mp + ' MP' : '???') + '</span></div>' +
        '<canvas width="320" height="200" data-pattern="' + (has ? sp.id : '') + '"></canvas>' +
        '<p>' + (has ? sp.desc : '尚未记起的�?阵�?�在战斗�?��得它，或让回响替你�?住�??) + '</p>' +
        '<p class="flavor">' + (has ? (sp.flavor ? '�? + sp.flavor + '�? : '') : '「�?��?�空白�?�连光都绕开了这里�?��??) + '</p>' +
        (has ? '' : '<div class="locked-label">' + icon('lock') + '尚未记起</div>') +
        '</div>'
      );
    }).join('');
    $$('#codex-grid canvas').forEach((cv) => {
      const id = cv.dataset.pattern;
      drawPattern(cv, id ? C.SPELLS[id] : null);
    });
  }
  function drawPattern(canvas, spell) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const cell = Math.min((w - 64) / 3, (h - 54) / 3);
    const ox = (w - cell * 3) / 2;
    const oy = (h - cell * 3) / 2;
    const pt = (p) => [ox + p[0] * cell, oy + p[1] * cell];
    // grid
    ctx.strokeStyle = 'rgba(120,96,160,0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + cell * 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + cell * 3, oy + i * cell); ctx.stroke();
    }
    if (spell) {
      ctx.save();
      ctx.strokeStyle = spell.color;
      ctx.lineWidth = 3;
      ctx.shadowColor = spell.color;
      ctx.shadowBlur = 10;
      ctx.lineJoin = 'round';
      C.spellStrokes(spell).forEach((stroke) => {
        ctx.beginPath();
        stroke.forEach((p, i) => {
          const [x, y] = pt(p);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      });
      ctx.restore();
    }
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        const [px, py] = pt([x, y]);
        ctx.fillStyle = spell ? 'rgba(232,220,255,0.8)' : 'rgba(120,100,150,0.35)';
        ctx.beginPath();
        ctx.arc(px, py, spell ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* -------------------------------------------------------------- spell memory */
  function showLearn(spellId, cb) {
    const sp = C.SPELLS[spellId];
    if (!sp) {
      if (cb) cb();
      return;
    }
    if (learnState) cancelAnimationFrame(learnState.raf);
    learnCb = cb || null;
    $('#learn-panel').style.setProperty('--accent', sp.color);
    $('#learn-name').textContent = sp.name;
    $('#learn-name').style.color = sp.color;
    $('#learn-desc').textContent = sp.desc;
    $('#learn-overlay').classList.remove('hidden');
    learnState = { sp, start: performance.now(), raf: 0 };
    animateLearn();
    Audio.play('magic');
  }
  function animateLearn() {
    if (!learnState) return;
    const t = Math.min(1, (performance.now() - learnState.start) / 1500);
    drawLearnBoard(t);
    if (t < 1) learnState.raf = requestAnimationFrame(animateLearn);
  }
  function drawLearnBoard(t) {
    if (!learnState) return;
    const cv = $('#learn-canvas');
    const ctx = cv.getContext('2d');
    const sp = learnState.sp;
    const size = 480;
    const pad = 66;
    const step = (size - pad * 2) / 3;
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(130,105,170,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(pad + i * step, pad); ctx.lineTo(pad + i * step, size - pad); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad, pad + i * step); ctx.lineTo(size - pad, pad + i * step); ctx.stroke();
    }
    const gridStrokes = C.spellStrokes(sp);
    const reachedSet = new Set(gridStrokes.flat().map((p) => p[0] + ',' + p[1]));
    const allStrokes = gridStrokes.map((stroke) => stroke.map((p) => [pad + p[0] * step, pad + p[1] * step]));
    const totalSegs = allStrokes.reduce((n, pts) => n + Math.max(0, pts.length - 1), 0);
    let progress = t * totalSegs;
    let lastPoint = null;
    ctx.save();
    ctx.strokeStyle = sp.color;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = sp.color;
    ctx.shadowBlur = 24;
    allStrokes.forEach((pts) => {
      if (!pts.length || progress <= 0) return;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < pts.length - 1; i++) {
        lastPoint = pts[i];
        if (progress >= i + 1) {
          ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
          lastPoint = pts[i + 1];
        } else {
          const f = Math.max(0, progress - i);
          if (f > 0) {
            ctx.lineTo(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f);
          }
          break;
        }
      }
      ctx.stroke();
      progress -= Math.max(0, pts.length - 1);
    });
    ctx.restore();
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        const px = pad + x * step;
        const py = pad + y * step;
        const reached = reachedSet.has(x + ',' + y) && t > 0;
        ctx.beginPath();
        ctx.arc(px, py, reached ? 6 : 4, 0, Math.PI * 2);
        ctx.fillStyle = reached ? sp.color : 'rgba(190,170,220,0.4)';
        ctx.fill();
        if (!reached) {
          ctx.beginPath();
          ctx.arc(px, py, 12, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(150,125,190,0.18)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    if (t >= 1 && lastPoint) {
      ctx.beginPath();
      ctx.arc(lastPoint[0], lastPoint[1], 22 + Math.sin(performance.now() / 300) * 4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,246,220,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  function closeLearn() {
    if (!learnState) return;
    cancelAnimationFrame(learnState.raf);
    learnState = null;
    $('#learn-overlay').classList.add('hidden');
    Audio.play('ui');
    const cb = learnCb;
    learnCb = null;
    if (cb) cb();
  }

  /* -------------------------------------------------------------- settings */
  function renderSettings() {
    const s = save.settings;
    $('#toggle-shake').setAttribute('aria-checked', String(!!s.shake));
    $('#volume').value = Math.round((s.volume == null ? 0.7 : s.volume) * 100);
    $('#volume-val').textContent = $('#volume').value;
  }
  function applySettings() {
    if (!save.settings) save.settings = { shake: true, volume: 0.7 };
    Audio.setVolume(save.settings.volume == null ? 0.7 : save.settings.volume);
    renderSettings();
  }

  /* -------------------------------------------------------------- run/map */
  function startRun() {
    Audio.init();
    Audio.startAmbient();
    Audio.play('open');
    returnStack = [];
    save.stats.runs = (save.stats.runs || 0) + 1;
    persist();
    run = {
      player: C.newPlayer(save),
      map: C.genMap(rng),
      floor: 0,
      shards: 0,
      kills: 0,
      level: 1,
      xp: 0,
      lane: null,
      path: [],
      reachable: [0, 1, 2],
      cleared: [],
      spellViews: {},
      node: null,
    };
    battle = null;
    busy = false;
    goMap();
    if (!save.seenIntro) {
      save.seenIntro = true;
      persist();
      setTimeout(() => {
        confirmModal(
          '踏入回响',
          '观察敌人头顶的意图；用五种斩击试探隐藏弱点；三击破防，�?敌人失衡。魔力不�?��来治疗�?��?�画符，�?��真�?的�?器�??,
          '踏入地牢',
          closeModal
        );
      }, 350);
    }
  }

  function goMap() {
    if (!run) return goTitle();
    if (run.floor >= 17) {
      showEnd(true);
      return;
    }
    showScreen('map');
    renderMap();
  }

  function enterMapNode(layer, lane) {
    if (!run || busy || !battle && screenName === 'battle') return;
    if (layer !== run.floor || !(run.reachable || [0, 1, 2]).includes(lane)) return;
    const node = run.map.layers[layer].nodes[lane];
    run.lane = lane;
    run.path[layer] = lane;
    run.node = node;
    busy = true;
    if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
      startBattle(node.type);
      return;
    }
    if (node.type === 'rest') return enterRest();
    if (node.type === 'shop') return enterShop();
    if (node.type === 'magic') return enterMagicNode();
    if (node.type === 'unknown') return enterUnknown();
    run.node = null;
    advanceNode();
  }

  function renderMap() {
    if (!run) return;
    syncBindings();
    const layerCount = 17;
    const nodes = [];
    const edges = [];
    run.map.layers.forEach((layer, li) => {
      layer.nodes.forEach((node) => {
        const x = 16.666 + node.lane * 33.333;
        const y = ((li + 0.5) / layerCount) * 100;
        const visitedLane = run.path[li];
        const isPast = li < run.floor;
        const isPath = isPast && visitedLane === node.lane;
        const isLayerCurrent = li === run.floor;
        const reachable = isLayerCurrent && (run.reachable || [0, 1, 2]).includes(node.lane);
        const cls = [
          'map-node',
          node.type,
          isPath ? 'done' : '',
          isLayerCurrent && reachable ? 'reachable' : isLayerCurrent ? 'locked' : isPast ? 'locked' : 'locked',
          isLayerCurrent && reachable ? 'current' : '',
        ].join(' ');
        nodes.push(
          '<button class="' + cls + '" style="left:' + x + '%;top:' + y + '%" title="�?' + (li + 1) + ' �?· ' + C.NODE_TYPES[node.type].name + '"' +
          (reachable ? ' data-map-layer="' + li + '" data-map-lane="' + node.lane + '"' : ' disabled') +
          '>' + icon(C.NODE_TYPES[node.type].icon) + '</button>'
        );
        if (li < 16) {
          node.next.forEach((nextLane) => {
            const nx = 16.666 + nextLane * 33.333;
            const ny = ((li + 1 + 0.5) / layerCount) * 100;
            const done = run.path[li] === node.lane && run.path[li + 1] === nextLane;
            edges.push('<line x1="' + x + '" y1="' + y + '" x2="' + nx + '" y2="' + ny + '"' + (done ? ' class="done"' : '') + '/>');
          });
        }
      });
    });
    $('#map-graph').innerHTML =
      '<svg class="map-edge" viewBox="0 0 100 100" preserveAspectRatio="none">' + edges.join('') + '</svg>' + nodes.join('');
    $('#map-legend')?.remove();
    const legend = document.createElement('div');
    legend.id = 'map-legend';
    legend.className = 'map-legend';
    legend.innerHTML = [
      ['battle', '战斗'], ['unknown', '�?��事件'], ['rest', '营火'], ['shop', '商店'], ['elite', '精英'], ['magic', '魔法学习'], ['boss', 'Boss'],
    ].map(([type, label]) => '<span>' + icon(C.NODE_TYPES[type].icon) + label + '</span>').join('');
    $('#map-graph-wrap').insertAdjacentElement('afterend', legend);
    const current = document.querySelector('.map-node.current');
    if (current) setTimeout(() => current.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);

    const p = run.player;
    const hpRatio = p.hp / p.maxHp;
    $('#map-sub').textContent = '�?���?· 17 �?���?· 三条�?���? +
      (run.floor >= 15 ? '王座就在前方�? : hpRatio < 0.35 ? '伤口还在渗�?，下�?步�?更小心�?? : '选择�?条可走的�?���?);
    const relicIcons = p.relics.length
      ? p.relics.map((id) => '<span title="' + esc(C.RELICS[id].name + '�? + C.RELICS[id].desc) + '">' + icon(C.RELICS[id].icon) + '</span>').join('')
      : '<span class="strip-empty">�?/span>';
    $('#run-strip').innerHTML =
      '<span class="strip-item">' + icon('heart') + '<b>' + p.hp + '</b>/' + p.maxHp + '</span>' +
      '<span class="strip-item">' + icon('drop') + '<b>' + p.mp + '</b>/' + p.maxMp + '</span>' +
      '<span class="strip-item">' + icon('coin') + '<b>' + p.gold + '</b></span>' +
      '<span class="strip-item">' + icon('shard') + '<b>' + run.shards + '</b></span>' +
      '<span class="strip-item">遗物 <span class="strip-relics">' + relicIcons + '</span></span>';

    const spellChips = p.spells
      .map((id) => {
        const sp = C.SPELLS[id];
        return '<span class="build-chip" style="--accent:' + sp.color + '">' + icon(sp.icon) + '<b>' + sp.name + '</b><small>' + sp.mp + ' MP</small></span>';
      })
      .join('');
    const relicChips = p.relics.length
      ? p.relics.map((id) => '<span class="build-chip">' + icon(C.RELICS[id].icon) + '<b>' + C.RELICS[id].name + '</b></span>').join('')
      : '<span class="build-empty">尚未拾得遗物�?/span>';
    const quotes = [
      '回响不会说谎，但它会重�?�?,
      '�?会钝，�?会散，只有�?�择留了下来�?,
      '地牢不�?得�?者，�??得�?法�??,
      '你听见的每一声回响，都曾�?��人的�?后一句话�?,
    ];
    const quote = quotes[(run.floor + run.kills) % quotes.length];
    $('#map-build').innerHTML =
      '<div class="build-block">' +
      '<div class="build-head"><span class="kicker">YOUR ECHO</span><span class="build-label">当前构筑</span></div>' +
      '<div class="build-row">' + spellChips + '</div>' +
      '<div class="build-row">' + relicChips + '</div>' +
      '</div>' +
      '<div class="build-quote">�? + quote + '�?/div>';
  }

  function advanceNode() {
    if (!run || !run.node) return;
    const node = run.node;
    run.path[run.floor] = run.lane;
    run.cleared[run.floor] = node.type;
    run.shards += C.shardsForNode(node.type, run.floor + 1);
    run.floor += 1;
    run.node = null;
    battle = null;
    busy = false;
    if (run.floor >= 17) {
      showEnd(true);
      return;
    }
    run.reachable = [run.lane - 1, run.lane, run.lane + 1].filter((lane) => lane >= 0 && lane < 3);
    goMap();
  }

  function leaveRun() {
    if (!run) {
      goTitle();
      return;
    }
    if (run.test) {
      run = null;
      battle = null;
      busy = false;
      returnStack = [];
      goTitle();
      return;
    }
    const gained = run.shards;
    save.shards += gained;
    save.stats.bestFloor = Math.max(save.stats.bestFloor || 0, Math.min(17, run.floor + 1));
    persist();
    run = null;
    battle = null;
    busy = false;
    returnStack = [];
    showScreen('title');
    renderTitle();
    toast('你带�? ' + gained + ' 枚回响�?片回到了地面�?);
    Audio.play('back');
  }

  /* -------------------------------------------------------------- battle */
  function startBattle(kind) {
    const floor = Math.min(17, run.floor + 1);
    const enemyId = C.pickEnemy(floor, kind, rng);
    const opts = C.encounterOpts(floor, kind);
    battle = C.createBattle(run.player, enemyId, C.makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0), opts);
    battle.kind = kind;
    recordMonsterSeen(battle.enemy);
    currentEnemyId = null;
    busy = false;
    attackOpen = false;
    showScreen('battle');
    Scene.setMode('battle');
    renderBattle();
    setTicker(battle.intro);
    showBanner(
      battle.enemy.name,
      kind === 'boss' ? '王座 · �?终回�? : kind === 'elite' ? '精英 · 守层�? : '�?' + floor + ' �?· �?��',
      kind === 'boss' ? 'enemy' : '',
      1600
    );
    Audio.startAmbient();
    Audio.play('open');
  }

  function startTestBattle() {
    Audio.init();
    Audio.startAmbient();
    Audio.play('open');
    returnStack = [];
    const p = C.newPlayer(save);
    p.maxHp = 300;
    p.hp = 300;
    p.maxMp = 200;
    p.mp = 200;
    p.atk = 20;
    p.baseShield = 20;
    p.spells = C.SPELL_LIST.map((s) => s.id);
    run = {
      player: p,
      map: [],
      floor: 0,
      shards: 0,
      kills: 0,
      level: 1,
      xp: 0,
      lane: 0,
      path: [],
      reachable: [0, 1, 2],
      cleared: [],
      spellViews: {},
      node: { type: 'battle' },
      test: true,
    };
    battle = C.createBattle(p, 'test_knight', C.makeRng((Date.now() ^ 0x7a11e) >>> 0), {});
    battle.kind = 'test';
    battle.test = true;
    battle.enemy.atk = 20;
    currentEnemyId = null;
    busy = false;
    attackOpen = false;
    showScreen('battle');
    Scene.setMode('battle');
    renderBattle();
    setTicker(battle.intro);
    showBanner('特效测试', '500 HP · 攻击 20 · 防御 20 · 弱点：刺 / �?��', '', 2200);
  }

  function setBarWidth(el, pct, duration) {
    // Duration lives in a CSS variable so reduced-motion overrides cannot squash the bar animation.
    el.style.setProperty('--bar-dur', duration ? duration + 'ms' : '0ms');
    el.style.width = clamp(pct, 0, 100) + '%';
  }

  function setDualBar(key, barEl, fillEl, lagEl, value, max, step, onUpper) {
    const stateBattle = battle;
    let st = barStates.get(key);
    const ratio = max > 0 ? clamp(value / max, 0, 1) : 0;
    const upperChanged = (next, duration) => {
      if (onUpper) onUpper(next, duration == null ? 0.2 : duration);
    };
    if (!st || st.battle !== stateBattle || st.max !== max) {
      if (st) clearTimeout(st.timer);
      st = { battle: stateBattle, value, max, upper: ratio, lag: ratio, timer: 0 };
      barStates.set(key, st);
      setBarWidth(fillEl, ratio * 100, 0);
      setBarWidth(lagEl, ratio * 100, 0);
      barEl.classList.toggle('no-ticks', !(step > 0));
      if (step > 0) barEl.style.setProperty('--tick-w', max > 0 ? (step / max) * 100 + '%' : '10%');
      upperChanged(ratio, 0.2);
      return;
    }
    barEl.classList.toggle('no-ticks', !(step > 0));
    if (step > 0) barEl.style.setProperty('--tick-w', max > 0 ? (step / max) * 100 + '%' : '10%');
    if (st.value === value) {
      upperChanged(st.upper, 0.2);
      return;
    }

    const oldUpper = st.upper;
    const oldLag = st.lag;
    st.value = value;
    clearTimeout(st.timer);
    st.timer = 0;

    if (ratio < oldUpper) {
      // damage / mana spent: upper drops now; lower waits 0.3s, then catches up over 0.5s
      st.upper = ratio;
      setBarWidth(fillEl, ratio * 100, 70, 'linear');
      upperChanged(ratio, 0.15);
      if (st.lag < oldUpper) st.lag = oldUpper;
      setBarWidth(lagEl, st.lag * 100, 0);
      st.timer = setTimeout(() => {
        st.lag = ratio;
        setBarWidth(lagEl, ratio * 100, 500, 'linear');
      }, 300);
    } else if (ratio > oldUpper) {
      // heal / mana restored: lower rises now; upper waits 0.3s, then catches up over 0.5s
      st.lag = ratio;
      setBarWidth(lagEl, ratio * 100, 70, 'linear');
      setBarWidth(fillEl, oldUpper * 100, 0);
      upperChanged(oldUpper, 0.2);
      st.timer = setTimeout(() => {
        st.upper = ratio;
        setBarWidth(fillEl, ratio * 100, 500, 'linear');
        upperChanged(ratio, 0.5);
      }, 300);
    } else {
      st.upper = ratio;
      st.lag = ratio;
      setBarWidth(fillEl, ratio * 100, 0);
      setBarWidth(lagEl, ratio * 100, 0);
      upperChanged(ratio, 0.2);
    }
  }

  function setShieldBar(el, hpPct, shield, max, duration) {
    const width = max > 0 ? clamp((shield / max) * 100, 0, 100) : 0;
    const left = clamp(Math.min(hpPct, 100 - width), 0, 100);
    const oldWidth = parseFloat(el.dataset.shieldWidth || '0');
    const oldLeft = parseFloat(el.dataset.shieldLeft || '');
    const widthChanged = Math.abs(width - oldWidth) > 0.01;
    const leftChanged = !Number.isFinite(oldLeft) || Math.abs(left - oldLeft) > 0.01;
    if (!widthChanged && !leftChanged) return;
    const leftDur = duration == null ? 0.2 : duration;
    let widthDur = parseFloat(el.dataset.shieldWidthDur || '0.2');
    if (widthChanged) {
      // gaining a shield grows over 0.5s; losing/absorbing it settles quickly
      widthDur = width > oldWidth ? 0.5 : 0.2;
      el.dataset.shieldWidth = String(width);
      el.dataset.shieldWidthDur = String(widthDur);
    }
    el.style.setProperty('--shield-left-dur', leftDur + 's');
    el.style.setProperty('--shield-width-dur', widthDur + 's');
    if (leftChanged) {
      el.style.left = left + '%';
      el.dataset.shieldLeft = String(left);
    }
    if (widthChanged) el.style.width = width + '%';
  }

  function resetDualBars() {
    for (const st of barStates.values()) clearTimeout(st.timer);
    barStates.clear();
  }

  function xpNeed(level) {
    return 3 + (level || 1);
  }
  function renderXp() {
    if (!run) return;
    const level = run.level || 1;
    const need = xpNeed(level);
    const pct = clamp(((run.xp || 0) / need) * 100, 0, 100);
    const fill = $('#xp-fill');
    const text = $('#xp-text');
    const lv = $('#player-level');
    if (fill) fill.style.width = pct + '%';
    if (text) text.textContent = (run.xp || 0) + ' / ' + need;
    if (lv) lv.textContent = level;
  }

  function levelUpCards(level) {
    if (levelUpMode === 'spell') {
      return levelUpSpells
        .map((sp) => {
          const tier = C.MAGIC_TIERS[sp.tier];
          return (
            '<button class="loot-card" style="--accent:' + sp.color + '" data-levelup-spell="' + sp.id + '">' +
            '<span class="loot-tag">' + tier.label + '魔法</span>' +
            '<div class="loot-icon">' + icon(sp.icon) + '</div>' +
            '<div class="loot-text"><div class="loot-name">' + sp.name + '</div>' +
            '<div class="loot-desc">' + sp.desc + '</div>' +
            '<div class="loot-sub">' + sp.mp + ' MP</div></div></button>'
          );
        })
        .join('');
    }
    const attrs = [
      { id: 'hp', name: '生命上限 +5', desc: '�?大生命提�?5 点，并回�?5 点生命�??, icon: 'heart' },
      { id: 'atk', name: '攻击�?+1', desc: '物理攻击与攻击魔法的基�?攻击力提�?1 点�??, icon: 'blade' },
      { id: 'mp', name: '魔力上限 +3', desc: '�?大魔力提�?3 点，并回�?3 点魔力�??, icon: 'drop' },
    ];
    return attrs
      .map(
        (a) =>
          '<button class="loot-card" data-levelup="' + a.id + '">' +
          '<span class="loot-tag">属�??/span><div class="loot-icon">' + icon(a.icon) + '</div>' +
          '<div class="loot-text"><div class="loot-name">' + a.name + '</div>' +
          '<div class="loot-desc">' + a.desc + '</div></div></button>'
      )
      .join('');
  }

  function renderLevelUp(level) {
    const runLevel = level || (run ? run.level : 1);
    $('#levelup-title').textContent = '等级提升 · LV' + runLevel;
    $('#levelup-lede').textContent =
      levelUpMode === 'spell'
        ? '放弃属�?��?励，从下列魔法中选择�?道�?习�??
        : runLevel % 4 === 0
        ? '选择�?项属性；也可以放弃属性�?励，改为学习魔法�?
        : '选择�?项属性强化�??;
    $('#levelup-cards').innerHTML = levelUpCards(runLevel);
    const canSpell = levelUpMode === 'attr' && runLevel % 4 === 0 && C.pickLevelSpells(run.player, runLevel, 3, rng).length > 0;
    const btn = $('#levelup-spell-btn');
    btn.classList.toggle('hidden', !canSpell);
    btn.disabled = !canSpell;
  }

  function showLevelUp(level) {
    levelUpMode = 'attr';
    levelUpSpells = [];
    renderLevelUp(level);
    $('#levelup-overlay').classList.remove('hidden');
    return new Promise((resolve) => {
      levelUpResolver = resolve;
    });
  }

  function closeLevelUp() {
    $('#levelup-overlay').classList.add('hidden');
    const resolve = levelUpResolver;
    levelUpResolver = null;
    levelUpMode = 'attr';
    levelUpSpells = [];
    if (resolve) resolve();
  }

  function chooseLevelAttr(id) {
    if (!levelUpResolver || levelUpMode !== 'attr') return;
    const p = run.player;
    if (id === 'hp') {
      p.maxHp += 5;
      p.hp += 5;
    } else if (id === 'atk') {
      p.atk += 1;
    } else if (id === 'mp') {
      p.maxMp += 3;
      p.mp += 3;
    }
    Audio.play('level');
    toast('等级提升�? + ({ hp: '生命上限 +5', atk: '攻击�?+1', mp: '魔力上限 +3' }[id] || '属�?�提�?));
    renderBattle();
    closeLevelUp();
  }

  function openLevelSpells() {
    if (!levelUpResolver || levelUpMode !== 'attr' || run.level % 4 !== 0) return;
    levelUpSpells = C.pickLevelSpells(run.player, run.level, 3, rng);
    if (!levelUpSpells.length) return;
    levelUpMode = 'spell';
    renderLevelUp(run.level);
    Audio.play('open');
  }

  function learnLevelSpell(id) {
    if (!levelUpResolver || levelUpMode !== 'spell') return;
    const sp = C.SPELLS[id];
    if (!sp || run.player.spells.indexOf(id) !== -1) return;
    run.player.spells.push(id);
    Audio.play('level');
    toast('学会了�?? + sp.name + '�?);
    renderBattle();
    closeLevelUp();
  }

  async function grantXp(amount) {
    if (!run || run.test) return;
    run.xp = (run.xp || 0) + amount;
    renderXp();
    while (run.xp >= xpNeed(run.level || 1)) {
      run.xp -= xpNeed(run.level || 1);
      run.level = (run.level || 1) + 1;
      if (run.level % 5 === 0) {
        run.player.bonusDef = (run.player.bonusDef || 0) + 1;
        toast('等级 ' + run.level + '：防御力 +1');
        renderBattle();
      }
      await showLevelUp(run.level);
    }
    renderXp();
    renderBattle();
  }

  function renderBattle() {
    if (!battle) return;
    const b = battle;
    const p = b.player;
    const e = b.enemy;
    const def = e.def;
    syncBindings();

    const img = $('#enemy-sprite');
    if (currentEnemyId !== e.id || !img.getAttribute('src')) {
      img.src = SPRITES[def.sprite] || '';
      currentEnemyId = e.id;
      img.dataset.enemy = e.id;
      img.classList.remove('dead');
    }
    const hdSprite = def.sprite === 'test_knight';
    img.style.height = hdSprite ? '84%' : def.scale >= 1.3 ? '100%' : def.scale < 0.9 ? '72%' : '94%';
    img.classList.toggle('sprite-hd', hdSprite);
    img.alt = e.name;
    const floorPill = $('#battle-floor-pill');
    if (floorPill) floorPill.innerHTML = battle.test ? '测试关卡' : '�?<b>' + Math.min(8, (run ? run.floor : 0) + 1) + '</b> �?;
    $('#enemy-name').textContent = e.name;
    $('#enemy-en').textContent = def.en;
    const enemyShield = $('#enemy-shield-fill');
    setDualBar(
      'enemy-hp',
      $('#enemy-hp-fill').parentElement,
      $('#enemy-hp-fill'),
      $('#enemy-hp-lag'),
      e.hp,
      e.maxHp,
      0,
      (upper, duration) => setShieldBar(enemyShield, upper * 100, e.shield, e.maxHp, duration)
    );
    $('#enemy-hp-text').textContent = Math.max(0, e.hp) + ' / ' + e.maxHp;

    const shieldChip = $('#enemy-shield-chip');
    if (e.shield > 0) {
      shieldChip.classList.remove('hidden');
      shieldChip.querySelector('span').textContent = e.shield;
    } else shieldChip.classList.add('hidden');

    const bubble = $('#intent-bubble');
    const info = intentInfo();
    bubble.className = 'intent-bubble ' + info.cls;
    bubble.innerHTML = icon(info.icon) + '<b>' + esc(info.name) + '</b><span class="val">' + esc(info.val) + '</span><span class="intent-tag">' + info.tag + '</span>';

    let weakHtml = '';
    e.weaknesses.forEach((w) => {
      const atk = C.ATTACK_MAP[w.type] || { name: '?' };
      if (w.broken) {
        weakHtml +=
          '<div class="weak-icon broken" title="' + esc(atk.name) + ' · 已击�?><div class="wx">' + icon('atk-' + w.type) + '</div><div class="pips"></div></div>';
      } else if (w.revealed) {
        const pips = Array.from({ length: w.need }, (_, i) => '<i class="' + (i < w.hits ? 'on' : '') + '"></i>').join('');
        weakHtml +=
          '<div class="weak-icon revealed" title="弱点�? + esc(atk.name) + '"><div class="wx">' + icon('atk-' + w.type) + '</div><div class="pips">' + pips + '</div></div>';
      } else {
        weakHtml += '<div class="weak-icon hidden-w" title="用不同的斩击试探"><div class="wx">?</div><span class="wlabel">弱点�?���?/span></div>';
      }
    });
    if (e.atkDownTurns > 0) {
      const downTurns = e.atkDownTurns >= 99 ? '�?��' : e.atkDownTurns;
      weakHtml += '<span class="chip" style="align-self:center;color:#8fd8ff;border-color:rgba(143,216,255,.35)" title="敌人攻击力降�?' + Math.round(e.atkDownPct * 100) + '%">' + icon('frost') + '攻击 -' + Math.round(e.atkDownPct * 100) + '% · ' + downTurns + '</span>';
    }
    $('#weakness-row').innerHTML = weakHtml;

    $('#player-atk').textContent = p.atk;
    $('#player-def').textContent = C.getDefense(p);
    const playerShield = $('#player-shield-fill');
    setDualBar(
      'player-hp',
      $('#player-hp-fill').parentElement,
      $('#player-hp-fill'),
      $('#player-hp-lag'),
      p.hp,
      p.maxHp,
      10,
      (upper, duration) => setShieldBar(playerShield, upper * 100, p.shield, p.maxHp, duration)
    );
    $('#player-hp-text').textContent = p.hp + ' / ' + p.maxHp;
    setDualBar('player-mp', $('#player-mp-fill').parentElement, $('#player-mp-fill'), $('#player-mp-lag'), p.mp, p.maxMp, 5);
    $('#player-mp-text').textContent = p.mp + ' / ' + p.maxMp;
    renderXp();

    const lowHp = $('#low-hp-vignette');
    if (lowHp) lowHp.classList.toggle('on', p.hp > 0 && p.hp < p.maxHp * 0.15);

    const psh = $('#player-shield-chip');
    psh.innerHTML = icon('shield') + '�?<b>' + p.shield + '</b>';
    psh.classList.toggle('hidden', p.shield <= 0);
    const st = $('#player-status-chip');
    st.classList.toggle('hidden', !(p.statuses.weak > 0));
    if (p.statuses.weak > 0) st.innerHTML = '衰弱 <b>' + p.statuses.weak + '</b>';

    $('#relic-row').innerHTML = p.relics
      .map((id) => {
        const r = C.RELICS[id];
        return '<span title="' + esc(r.name + '�? + r.desc) + '">' + icon(r.icon) + '</span>';
      })
      .join('');

    const canAct = !busy && b.phase === 'player' && !b.over;
    $('#btn-attack').disabled = !canAct;
    $('#btn-defend').disabled = !canAct;
    $('#btn-magic').disabled = !canAct;
    if (attackOpen) renderAttackMenu();
  }

  function intentInfo() {
    const e = battle.enemy;
    if (e.stunned) return { cls: 'stun', icon: 'spark', name: '失衡', val: '跳过行动', tag: 'BREAK' };
    const it = e.intent;
    if (!it) return { cls: '', icon: 'spark', name: '观察', val: '…�??, tag: 'INTENT' };
    const bonus = Math.max(0, e.atk - e.def.atk);
    const down = e.atkDownTurns > 0 ? e.atkDownPct : 0;
    if (it.kind === 'attack') {
      const d = Math.max(1, Math.round(((it.dmg || 0) + bonus) * (1 - down)));
      const val = it.hits > 1 ? d + ' × ' + it.hits : String(d);
      return {
        cls: 'attack',
        icon: 'swords',
        name: it.name,
        val: val + (it.pierceShield ? ' · 破盾' : ''),
        tag: '攻击',
      };
    }
    if (it.kind === 'defend') return { cls: 'defend', icon: 'shield', name: it.name, val: '+' + it.shield, tag: '防御' };
    if (it.kind === 'heal') return { cls: 'heal', icon: 'heal', name: it.name, val: '+' + it.heal, tag: '回�?' };
    if (it.kind === 'buff') return { cls: 'skill', icon: 'spark', name: it.name, val: '攻击 �?, tag: '强化' };
    if (it.kind === 'curse') return { cls: 'skill', icon: 'magic', name: it.name, val: '衰弱 ' + it.curse, tag: '诅咒' };
    if (it.kind === 'drain') return { cls: 'skill', icon: 'drain', name: it.name, val: (it.dmg || 0) + ' · 吸�?', tag: '�?�? };
    return { cls: '', icon: 'spark', name: it.name || '�?, val: '', tag: '意图' };
  }

  function renderAttackMenu() {
    if (!battle) return;
    const e = battle.enemy;
    const html = C.ATTACKS.map((a) => {
      const tried = !!e.tried[a.id];
      const weak = e.weaknesses.some((w) => w.type === a.id && w.revealed && !w.broken);
      return (
        '<button class="attack-btn ' + (tried ? 'tried ' : '') + (weak ? 'weak' : '') + '" data-attack="' + a.id + '" title="' + esc(a.desc) + '">' +
        '<span class="tried-mark"></span>' +
        icon('atk-' + a.id) +
        '<b>' + a.name + '</b><small>[' + a.key + ']</small>' +
        '</button>'
      );
    }).join('');
    $('#attack-menu').innerHTML = html;
  }
  function toggleAttackMenu() {
    if (!battle || busy || battle.phase !== 'player' || battle.over) return;
    attackOpen = !attackOpen;
    const menu = $('#attack-menu');
    $('#screen-battle').classList.toggle('menu-open', attackOpen);
    if (attackOpen) {
      renderAttackMenu();
      menu.classList.remove('hidden');
    } else {
      menu.classList.add('hidden');
    }
    Audio.play('ui');
  }
  function closeAttackMenu() {
    attackOpen = false;
    const menu = $('#attack-menu');
    if (menu) menu.classList.add('hidden');
    $('#screen-battle').classList.remove('menu-open');
  }

  function canAct() {
    return !!(battle && !busy && battle.phase === 'player' && !battle.over);
  }

  function getEnemyEl() {
    return $('#enemy-sprite');
  }

  async function doAttack(id) {
    if (!canAct()) return;
    closeAttackMenu();
    busy = true;
    renderBattle();
    const res = C.playerAttack(battle, id);
    if (!res.ok) {
      busy = false;
      renderBattle();
      return;
    }
    Audio.play('slash');
    Scene.slash(id, getEnemyEl());
    await sleep(110);
    Scene.freeze(70);
    await sleep(70);
    applyPlayerResult(res);
    renderBattle();
    await sleep(760);
    if (!battle) return;
    await afterPlayerAction(res);
  }

  function applyPlayerResult(res) {
    const sprite = getEnemyEl();
    const dmg = res.events.find((ev) => ev.type === 'damage' && ev.target === 'enemy');
    if (dmg) {
      sprite.classList.remove('hit-normal', 'hit-weak');
      void sprite.offsetWidth;
      sprite.classList.add(dmg.weak ? 'hit-weak' : 'hit-normal');
      if (window.PBE_DAMAGE_FX && dmg.amount > 0) window.PBE_DAMAGE_FX.spawn(sprite, dmg.amount, { weak: dmg.weak });
      if (dmg.blocked) setTimeout(() => showFloat('�?-' + dmg.blocked, 'enemy', 'shield'), 90);
      Audio.play(dmg.weak ? 'crit' : 'hit');
      setTimeout(() => sprite.classList.remove('hit-normal', 'hit-weak'), 460);
    }
    const br = res.events.find((ev) => ev.type === 'break');
    if (br) {
      setTimeout(() => {
        showBanner('弱点击破', '失衡 · 下一回合无法行动', '', 1400);
        Audio.play('break');
        shake(true);
      }, 210);
    }
    const phaseEv = res.events.find((ev) => ev.type === 'phase');
    if (phaseEv) {
      setTimeout(() => {
        showBanner('�?��阶�?', phaseEv.text, 'enemy', 1700);
        Audio.play('level');
        shake(true);
      }, 430);
    }
    const healed = res.events.find((ev) => ev.type === 'heal' && ev.target === 'player');
    if (healed) {
      setTimeout(() => showFloat('+' + healed.amount, 'player', 'heal'), 260);
      Audio.play('heal');
    }
    recordBattleWeaknesses();
    const lastLog = res.logs.length ? res.logs[res.logs.length - 1] : '';
    setTicker(lastLog, br ? 'gold' : dmg && dmg.weak ? 'gold' : '');
  }

  async function doDefend() {
    if (!canAct()) return;
    closeAttackMenu();
    busy = true;
    renderBattle();
    const res = C.playerDefend(battle);
    if (!res.ok) {
      busy = false;
      renderBattle();
      return;
    }
    Audio.play('shield');
    const ev = res.events[0];
    showFloat('+' + ev.amount + ' �?, 'player', 'shield');
    setTicker(res.logs.length ? res.logs[res.logs.length - 1] : '你举起了盾牌�?);
    renderBattle();
    await sleep(680);
    if (!battle) return;
    await afterPlayerAction(res);
  }

  async function afterPlayerAction(res) {
    if (!battle) return;
    if (res && res.over) {
      finishBattle();
      return;
    }
    if (battle.extraActions > 0) {
      battle.extraActions -= 1;
      battle.phase = 'player';
      busy = false;
      renderBattle();
      toast('时之沙：额�?行动 ' + (battle.extraActions + 1) + ' �?);
      setTicker('时间�?��长�?��?�你还能行动 ' + (battle.extraActions + 1) + ' 次�??);
      return;
    }
    await enemyPhase();
  }

  async function enemyPhase() {
    if (!battle) return;
    busy = true;
    const res = C.enemyTurn(battle);
    const actionEvent = res.events.find((ev) => ev.type === 'enemyAction');
    if (actionEvent) recordIntent(actionEvent.intent);
    await playEnemyResult(res);
    if (!battle) return;
    renderBattle();
    if (res.over) {
      finishBattle();
      return;
    }
    await sleep(380);
    if (!battle) return;
    C.startPlayerTurn(battle);
    busy = false;
    renderBattle();
    const lastLog = res.logs.length ? res.logs[res.logs.length - 1] : '';
    if (lastLog) setTicker(lastLog);
  }

  async function playEnemyResult(res) {
    const sprite = getEnemyEl();
    const act = res.events.find((ev) => ev.type === 'enemyAction');
    const dmgEvents = res.events.filter((ev) => ev.type === 'damage' && ev.target === 'player');
    const healEv = res.events.find((ev) => ev.type === 'heal' && ev.target === 'enemy');
    const shieldEv = res.events.find((ev) => ev.type === 'shield' && ev.target === 'enemy');
    const curse = res.events.find((ev) => ev.type === 'curse');
    const buff = res.events.find((ev) => ev.type === 'buff');
    const stunned = res.events.some((ev) => ev.type === 'stunned');
    const curseNote = '';
    const lastLog = res.logs.length ? res.logs[res.logs.length - 1] : '';

    if (stunned) {
      showFloat('失衡', 'enemy', 'miss');
      Audio.play('shield');
      setTicker(lastLog || '敌人无法行动�?, 'gold');
      await sleep(620);
      return;
    }
    if (!act) return;

    if (act.intent.kind === 'attack' || act.intent.kind === 'drain') {
      sprite.classList.remove('lunge');
      void sprite.offsetWidth;
      sprite.classList.add('lunge');
      setTimeout(() => sprite.classList.remove('lunge'), 560);
      Audio.play('enemyAttack');
      await sleep(225);
      Scene.freeze(55);
      await sleep(55);
      let total = 0;
      for (const dmg of dmgEvents) {
        if (dmg.pierce) showFloat('破盾', 'player', 'miss');
        if (dmg.blocked) showFloat('�?-' + dmg.blocked, 'player', 'shield');
        if (res.events.some((ev) => ev.type === 'dodge')) {
          showFloat('�?��', 'player', 'miss');
          Audio.play('dodge');
          setTicker('你侧�?��过�?��?�攻击落空�??, 'good');
        } else {
          total += dmg.amount;
          if (dmg.amount > 0) {
            shake(true);
            Audio.play('hurt');
          }
        }
        await sleep(190);
      }
      const counterDmgs = res.events.filter((ev) => ev.type === 'damage' && ev.target === 'enemy' && ev.counter);
      if (counterDmgs.length) {
        counterDmgs.forEach((ev) => {
          if (window.PBE_DAMAGE_FX && ev.amount > 0) window.PBE_DAMAGE_FX.spawn(sprite, ev.amount, {});
        });
        showFloat('反击', 'enemy', 'miss');
        Audio.play('hit');
      }
      if (battle && battle.test && total === 0) shake(true);
      if (res.events.some((ev) => ev.type === 'oath')) {
        showBanner('守誓', '致命伤�?挡下 · 生命剩余 1', '', 1200);
        Audio.play('level');
      }
      if (healEv) {
        showFloat('+' + healEv.amount, 'enemy', 'heal');
        Audio.play('heal');
      }
      if (lastLog) setTicker(lastLog, total > 0 ? 'bad' : '');
      await sleep(360);
    } else if (act.intent.kind === 'defend') {
      sprite.classList.remove('guard');
      void sprite.offsetWidth;
      sprite.classList.add('guard');
      if (shieldEv) showFloat('+' + shieldEv.amount + ' �?, 'enemy', 'shield');
      Audio.play('shield');
      setTicker(lastLog || '敌人举起了盾�?);
      renderBattle();
      await sleep(600);
      sprite.classList.remove('guard');
    } else if (act.intent.kind === 'heal') {
      sprite.classList.remove('heal');
      void sprite.offsetWidth;
      sprite.classList.add('heal');
      if (healEv) showFloat('+' + healEv.amount, 'enemy', 'heal');
      Audio.play('heal');
      setTicker(lastLog || '敌人回�?了生命�??);
      renderBattle();
      await sleep(640);
      sprite.classList.remove('heal');
    } else if (act.intent.kind === 'buff') {
      Scene.cast('#ffd27a', sprite);
      showBanner('攻击提升', '敌人的下�?击会更重', 'enemy', 1200);
      Audio.play('level');
      setTicker(lastLog || '敌人强化了自己�??, 'bad');
      await sleep(720);
    } else if (act.intent.kind === 'curse') {
      Scene.cast('#d79bff', sprite);
      if (curse) showFloat('衰弱 ' + curse.turns, 'player', 'shield');
      Audio.play('curse');
      setTicker(lastLog || '你�?诅咒了�??, 'bad');
      await sleep(700);
    } else {
      if (lastLog) setTicker(lastLog);
      await sleep(400);
    }
    renderBattle();
  }

  async function finishBattle() {
    if (!battle) return;
    busy = true;
    renderBattle();
    const victory = battle.victory;
    if (victory) {
      Audio.play('victory');
      const sprite = getEnemyEl();
      sprite.classList.add('dead');
      setTicker(battle.deathLine || '敌人倒下了�??, 'gold');
      await sleep(900);
      if (!run) return;
      if (battle.test) {
        toast('特效测试结束�?);
        await sleep(500);
        goTitle();
        return;
      }
      const kind = battle.kind;
      const floor = Math.min(17, run.floor + 1);
      const xpGain = kind === 'boss' ? 5 : kind === 'elite' ? 3 : 1;
      await grantXp(xpGain);
      let gold = 14 + floor * 3 + rand(7);
      if (kind === 'elite') gold = 34 + floor * 3 + rand(6);
      if (kind === 'boss') gold = 60;
      run.player.gold += gold;
      run.kills += 1;
      save.stats.kills = (save.stats.kills || 0) + 1;
      persist();
      Audio.play('coin');
      if (kind === 'boss') {
        showEnd(true);
        return;
      }
      openReward(kind);
    } else {
      Audio.play('defeat');
      await sleep(900);
      if (battle && battle.test) {
        goTitle();
        toast('测试结束�?);
        return;
      }
      showEnd(false);
    }
  }

  /* -------------------------------------------------------------- rewards */
  function openReward(kind) {
    busy = false;
    rewardCards = C.genRewards(run.player, Math.min(17, run.floor + 1), rng, { elite: kind === 'elite' });
    selectedReward = -1;
    renderReward();
    showScreen('reward');
    Audio.play('open');
  }
  function renderReward() {
    syncBindings();
    $('#reward-cards').innerHTML = rewardCards
      .map((card, i) => {
        return (
          '<button class="loot-card ' + (selectedReward === i ? 'selected' : '') + '" style="--accent:' + card.color + '" data-card-index="' + i + '">' +
          '<span class="loot-tag">' + card.tag + '</span>' +
          '<div class="loot-icon">' + icon(card.icon) + '</div>' +
          '<div class="loot-text"><div class="loot-name">' + card.name + '</div>' +
          '<div class="loot-desc">' + card.desc + '</div>' +
          '<div class="loot-sub">' + card.sub + '</div></div>' +
          '</button>'
        );
      })
      .join('');
    $('#take-reward').disabled = selectedReward < 0;
  }
  function selectReward(i) {
    if (i < 0 || i >= rewardCards.length) return;
    selectedReward = i;
    renderReward();
    Audio.play('ui');
  }
  function takeReward() {
    if (selectedReward < 0 || busy) return;
    const card = rewardCards[selectedReward];
    busy = true;
    const res = C.applyCard(run.player, card);
    if (!res.ok) {
      busy = false;
      toast('这件东西已经无法再�?带走�?);
      return;
    }
    if (card.kind === 'relic') recordItem('relic', card.ref);
    if (card.kind === 'essence') recordItem('essence', card.ref);
    if (card.kind === 'spell') {
      addCodex(card.ref);
      Audio.play('magic');
      toast('获得�? + card.name);
      persist();
      showLearn(card.ref, () => {
        busy = false;
        advanceNode();
      });
      return;
    }
    Audio.play(card.kind === 'relic' ? 'level' : 'heal');
    toast('获得�? + card.name);
    persist();
    setTimeout(() => {
      busy = false;
      advanceNode();
    }, 260);
  }
  function skipReward() {
    if (busy) return;
    busy = true;
    run.shards += 15;
    toast('你放弃了战利品，拾起 15 枚回响�?片�??);
    Audio.play('coin');
    setTimeout(() => {
      busy = false;
      advanceNode();
    }, 200);
  }

  /* -------------------------------------------------------------- shop */
  function enterShop() {
    shopState = C.genShop(run.player, Math.min(17, run.floor + 1), rng);
    renderShop();
    showScreen('shop');
    Audio.play('open');
  }
  function renderShop() {
    if (!run) return;
    syncBindings();
    $('#shop-items').innerHTML = shopState
      .map((item, i) => {
        const afford = run.player.gold >= item.price;
        return (
          '<div class="shop-item ' + (item.sold ? 'sold' : '') + '" style="--accent:' + item.color + '">' +
          '<div class="loot-icon">' + icon(item.icon) + '</div>' +
          '<div class="shop-item-info"><em>' + item.tag + '</em><b>' + item.name + '</b><span>' + item.desc + '</span></div>' +
          '<div class="shop-price">' + icon('coin') + item.price + '</div>' +
          (item.sold
            ? '<span class="btn btn-small btn-ghost" style="opacity:.5">已售�?/span>'
            : '<button class="btn btn-small ' + (afford ? 'btn-primary' : '') + '" data-buy="' + i + '" ' + (afford ? '' : 'disabled') + '>�?��</button>') +
          '</div>'
        );
      })
      .join('');
  }
  function buyShopItem(i) {
    if (!run || i < 0 || i >= shopState.length) return;
    const item = shopState[i];
    if (item.sold) return;
    if (run.player.gold < item.price) {
      toast('金币不足�?);
      Audio.play('back');
      return;
    }
    run.player.gold -= item.price;
    if (item.kind === 'spell') {
      C.learnSpell(run.player, item.ref);
      addCodex(item.ref);
    } else if (item.kind === 'relic') {
      C.addRelic(run.player, item.ref);
      recordItem('relic', item.ref);
    } else if (item.kind === 'heal') {
      run.player.hp = Math.min(run.player.maxHp, run.player.hp + Math.ceil(run.player.maxHp * 0.5));
    }
    item.sold = true;
    persist();
    Audio.play(item.kind === 'heal' ? 'heal' : 'coin');
    toast('获得�? + item.name);
    renderShop();
    syncBindings();
    if (item.kind === 'spell') showLearn(item.ref);
  }

  /* -------------------------------------------------------------- rest */
  function enterRest() {
    restResolved = false;
    $('#rest-options').classList.remove('hidden');
    $('#rest-result').classList.add('hidden');
    showScreen('rest');
    syncBindings();
    Audio.play('open');
  }
  function chooseRest(kind) {
    if (!run || restResolved) return;
    restResolved = true;
    const p = run.player;
    let msg = '';
    if (kind === 'sleep') {
      const hp = Math.round(p.maxHp * 0.4);
      const mp = Math.round(p.maxMp * 0.5);
      p.hp = Math.min(p.maxHp, p.hp + hp);
      p.mp = Math.min(p.maxMp, p.mp + mp);
      msg = '你靠�?石�?合上眼�?�恢�?' + hp + ' 点生命与 ' + mp + ' 点魔力�??;
      Audio.play('heal');
    } else {
      p.atk += 2;
      msg = '你磨�?��刃口。本�?攻击�?+2�?;
      Audio.play('level');
    }
    $('#rest-options').classList.add('hidden');
    $('#rest-result').classList.remove('hidden');
    $('#rest-result p').textContent = msg;
    syncBindings();
  }

  /* -------------------------------------------------------------- chest */
  function enterChest() {
    chestOpened = false;
    $('#chest-art').classList.remove('open');
    $('#loot-list').innerHTML = '';
    $('#loot-list').classList.add('hidden');
    $('#open-chest-btn').classList.remove('hidden');
    $('#leave-chest-btn').classList.add('hidden');
    $('#chest-lede').textContent = '锁扣�?碰就碎�?�里�?��乎还有东西�??;
    showScreen('chest');
    syncBindings();
    Audio.play('open');
  }
  function openChest() {
    if (!run || chestOpened) return;
    chestOpened = true;
    const p = run.player;
    const gold = 24 + run.floor * 2 + rand(13);
    p.gold += gold;
    const lines = ['<div class="loot-line">' + icon('coin') + '<b>金币</b><span>+' + gold + '</span></div>'];
    if (rng.chance(0.7)) {
      const pool = C.RELIC_LIST.filter((r) => !C.hasRelic(p, r.id));
      if (pool.length) {
        const relic = rng.pick(pool);
        C.addRelic(p, relic.id);
        recordItem('relic', relic.id);
        lines.push('<div class="loot-line">' + icon(relic.icon) + '<b>' + relic.name + '</b><span>遗物</span></div>');
        Audio.play('level');
      }
    }
    $('#loot-list').innerHTML = lines.join('');
    $('#loot-list').classList.remove('hidden');
    $('#chest-art').classList.add('open');
    $('#open-chest-btn').classList.add('hidden');
    $('#leave-chest-btn').classList.remove('hidden');
    $('#chest-lede').textContent = '箱底�?��灰尘，但你的行囊重了�?些�??;
    Audio.play('coin');
    syncBindings();
    persist();
  }

  /* -------------------------------------------------------------- end */
  function showEnd(win) {
    if (!run || screenName === 'end') return;
    if (win) {
      run.shards += C.shardsForNode('boss', 8) + 25;
      save.stats.wins = (save.stats.wins || 0) + 1;
      save.stats.bestFloor = 8;
    } else {
      save.stats.bestFloor = Math.max(save.stats.bestFloor || 0, Math.min(17, run.floor + 1));
    }
    save.shards += run.shards;
    persist();
    const end = $('#screen-end');
    end.classList.toggle('win', !!win);
    $('#end-mark').innerHTML = icon(win ? 'trophy' : 'skull');
    $('#end-kicker').textContent = win ? 'ECHO RESTORED' : 'RUN ENDED';
    $('#end-title').textContent = win ? '回响平息' : '回响�??';
    $('#end-copy').textContent = win
      ? '你走完了这�?�??�王座上的回响终于停下�?��?�但地牢深�?，还有更轻的声音在等待�??
      : '你的名字没有留在地牢里，�?��刃上的缺口�?得你来过。下�?次，你会走得更深�?;
    const p = run.player;
    $('#end-stats').innerHTML =
      '<div class="end-stat"><b>' + (win ? 17 : Math.min(17, run.floor + 1)) + '</b><span>层数</span></div>' +
      '<div class="end-stat"><b>' + run.kills + '</b><span>击杀</span></div>' +
      '<div class="end-stat"><b>' + p.gold + '</b><span>金币</span></div>' +
      '<div class="end-stat"><b>' + p.spells.length + '</b><span>魔法</span></div>';
    $('#end-shards').textContent = run.shards;
    $('#end-mark').classList.toggle('win', !!win);
    showScreen('end');
    battle = null;
    busy = false;
    returnStack = [];
    Audio.play(win ? 'victory' : 'defeat');
  }

  /* -------------------------------------------------------------- magic */
  function ensureSpellViews() {
    if (!run) return;
    if (!run.spellViews) run.spellViews = {};
  }
  function viewState(sp) {
    ensureSpellViews();
    if (battle && battle.test) return { allowed: true, remaining: Infinity, free: true, test: true };
    if (sp.tier === 'ultimate') return { allowed: false, remaining: 0, free: false, reason: 'ultimate' };
    if (sp.tier !== 'advanced') return { allowed: true, remaining: Infinity, free: true };
    const used = (run.spellViews && run.spellViews[sp.id]) || 0;
    const remaining = Math.max(0, C.ADVANCED_VIEW_LIMIT - used);
    return { allowed: remaining > 0, remaining, free: false };
  }
  function openMagic() {
    if (!canAct() || !$('#spell-overlay').classList.contains('hidden')) return;
    closeAttackMenu();
    ensureSpellViews();
    const known = battle.player.spells;
    let first = known.find((id) => battle.player.mp >= C.SPELLS[id].mp) || known[0];
    magicState = { spellId: first, strokes: [], current: [], drawing: false, reference: false };
    $('#spell-overlay').classList.remove('hidden');
    buildSpellList();
    renderSpellInfo();
    clearSpellPath();
    Audio.play('open');
  }
  function closeMagic() {
    if (!magicState) return;
    magicState = null;
    $('#spell-overlay').classList.add('hidden');
    Audio.play('back');
  }
  function buildSpellList() {
    if (!battle) return;
    const p = battle.player;
    $('#spell-list').innerHTML = p.spells
      .map((id) => {
        const sp = C.SPELLS[id];
        const afford = p.mp >= sp.mp;
        const tier = C.MAGIC_TIERS[sp.tier] || C.MAGIC_TIERS.basic;
        return (
          '<button class="spell-tab ' + (magicState.spellId === id ? 'on' : '') + ' ' + (afford ? '' : 'unaffordable') + ' tier-' + sp.tier + '" data-spell="' + id + '" style="--accent:' + sp.color + '">' +
          icon(sp.icon) + '<b>' + sp.name + '</b><i class="tab-tier">' + tier.label + '</i><span>' + sp.mp + ' MP</span></button>'
        );
      })
      .join('');
  }
  function selectSpell(id) {
    if (!magicState || !C.SPELLS[id]) return;
    magicState.spellId = id;
    magicState.strokes = [];
    magicState.current = [];
    magicState.reference = false;
    buildSpellList();
    renderSpellInfo();
    drawBoard();
    $('#board-result').className = 'board-result';
    $('#board-result').textContent = '';
    Audio.play('ui');
  }
  function allStrokes() {
    if (!magicState) return [];
    const out = magicState.strokes.map((s) => s.slice());
    if (magicState.current && magicState.current.length) out.push(magicState.current.slice());
    return out;
  }
  function pointCount() {
    return allStrokes().reduce((n, s) => n + s.length, 0);
  }
  function refreshSpellButtons() {
    if (!magicState || !battle) return;
    const sp = C.SPELLS[magicState.spellId];
    const p = battle.player;
    const v = viewState(sp);
    let refText = '查看符阵';
    if (v.test) refText = magicState.reference ? '隐藏符阵' : '查看符阵（测试不限�?数）';
    else if (sp.tier === 'advanced') refText = magicState.reference ? '隐藏符阵' : '查看符阵（剩�?' + v.remaining + ' 次）';
    else if (sp.tier === 'ultimate') refText = '战斗�?��法查看�?�?;
    $('#reference-btn').textContent = refText;
    $('#reference-btn').disabled = !v.allowed && !magicState.reference;
    $('#confirm-stroke-btn').disabled = magicState.current.length < 2;
    $('#undo-btn').disabled = magicState.current.length === 0 && magicState.strokes.length === 0;
    $('#cast-btn').disabled = pointCount() < 2 || p.mp < sp.mp;
    $('#cast-btn').textContent = p.mp < sp.mp ? '魔力不足' : '施放';
    $('#stroke-indicator').textContent = '已定�?' + magicState.strokes.length + (magicState.current.length ? ' · 当前 1 �? : '');
  }
  function renderSpellInfo() {
    if (!magicState || !battle) return;
    const sp = C.SPELLS[magicState.spellId];
    const p = battle.player;
    const tier = C.MAGIC_TIERS[sp.tier] || C.MAGIC_TIERS.basic;
    const categoryLabel = { attack: '攻击魔法', status: '状�?�魔�?, defense: '防御魔法' }[sp.category] || '魔法';
    const v = viewState(sp);
    $('#spell-mp').textContent = sp.mp;
    $('#spell-info').style.setProperty('--accent', sp.color);
    let refNote = '基�?魔法：可随时查看符阵�?;
    if (v.test) refNote = '测试关卡：所有�?阵均�?��看，不限次数�?;
    else if (sp.tier === 'advanced') refNote = '高级魔法：本�?战斗�?���?���?' + v.remaining + ' 次�??;
    else if (sp.tier === 'ultimate') refNote = '终极魔法：战斗中不可查看符阵�?;
    $('#spell-info').innerHTML =
      '<div class="spell-tier-line"><b style="color:' + sp.color + '">' + sp.name + '</b>' +
      '<span class="spell-tier ' + sp.tier + '">' + tier.label + '</span>' +
      '<span class="spell-tier">' + categoryLabel + '</span></div>' +
      '<p>' + sp.desc + '</p>' +
      (sp.flavor ? '<em>�? + sp.flavor + '�?/em>' : '') +
      '<p style="color:' + (p.mp >= sp.mp ? '#8fd8ff' : '#ff8a8a') + '">当前魔力 ' + p.mp + ' / ' + p.maxMp + '</p>' +
      '<span class="ref-note">' + refNote + '</span>';
    refreshSpellButtons();
  }
  function clearSpellPath() {
    if (!magicState) return;
    magicState.strokes = [];
    magicState.current = [];
    magicState.reference = false;
    $('#board-result').className = 'board-result';
    $('#board-result').textContent = '';
    drawBoard();
    renderSpellInfo();
  }
  function commitCurrentStroke() {
    if (!magicState) return;
    if (magicState.current.length < 2) return;
    magicState.strokes.push(magicState.current.slice());
    magicState.current = [];
    magicState.reference = false;
    drawBoard();
    renderSpellInfo();
    Audio.play('ui');
  }
  function undoStroke() {
    if (!magicState) return;
    if (magicState.current.length) {
      magicState.current = [];
    } else if (magicState.strokes.length) {
      magicState.strokes.pop();
    }
    magicState.reference = false;
    drawBoard();
    renderSpellInfo();
    Audio.play('back');
  }
  function boardMetrics() {
    const size = 640;
    const pad = 82;
    const step = (size - pad * 2) / 3;
    return { size, pad, step };
  }
  function boardPointOf(e) {
    const cv = $('#spell-board');
    const r = cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 640;
    const y = ((e.clientY - r.top) / r.height) * 640;
    return [x, y];
  }
  function dotAt(x, y, maxDist) {
    const m = boardMetrics();
    let best = null;
    let bestD = maxDist == null ? 36 : maxDist;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const dx = x - (m.pad + i * m.step);
        const dy = y - (m.pad + j * m.step);
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < bestD) {
          bestD = d;
          best = [i, j];
        }
      }
    }
    return best;
  }
  function drawBoard() {
    if (!magicState) return;
    const cv = $('#spell-board');
    const ctx = cv.getContext('2d');
    const m = boardMetrics();
    const sp = C.SPELLS[magicState.spellId];
    ctx.clearRect(0, 0, 640, 640);
    // grid
    ctx.strokeStyle = 'rgba(130,105,170,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(m.pad + i * m.step, m.pad);
      ctx.lineTo(m.pad + i * m.step, 640 - m.pad);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(m.pad, m.pad + i * m.step);
      ctx.lineTo(640 - m.pad, m.pad + i * m.step);
      ctx.stroke();
    }
    // reference ghost
    if (magicState.reference) {
      ctx.save();
      ctx.strokeStyle = sp.color;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      C.spellStrokes(sp).forEach((stroke) => {
        ctx.beginPath();
        stroke.forEach((p, i) => {
          const x = m.pad + p[0] * m.step;
          const y = m.pad + p[1] * m.step;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      });
      ctx.restore();
    }
    // committed strokes
    const paintStroke = (path, width, alpha, glow) => {
      if (!path || path.length < 2) return;
      ctx.save();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = sp.color;
      ctx.shadowBlur = glow;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      path.forEach((p, i) => {
        const x = m.pad + p[0] * m.step;
        const y = m.pad + p[1] * m.step;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    };
    magicState.strokes.forEach((stroke) => paintStroke(stroke, 6, 0.72, 12));
    paintStroke(magicState.current, 8, 0.95, 20);
    // dots
    const inPath = {};
    allStrokes().forEach((stroke) => stroke.forEach((p) => (inPath[p[0] + ',' + p[1]] = true)));
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        const px = m.pad + x * m.step;
        const py = m.pad + y * m.step;
        const active = inPath[x + ',' + y];
        ctx.beginPath();
        ctx.arc(px, py, active ? 23 : 19, 0, Math.PI * 2);
        ctx.fillStyle = active ? sp.color : 'rgba(16,10,28,0.95)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = active ? '#fff6dc' : 'rgba(150,125,190,0.55)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, active ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#fff6dc' : 'rgba(200,180,230,0.55)';
        ctx.fill();
      }
    }
    const all = allStrokes();
    if (all.length) {
      const lastStroke = all[all.length - 1];
      const last = lastStroke[lastStroke.length - 1];
      const px = m.pad + last[0] * m.step;
      const py = m.pad + last[1] * m.step;
      ctx.beginPath();
      ctx.arc(px, py, 30, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  function extendPath(x, y) {
    if (!magicState || !magicState.drawing) return;
    const dot = dotAt(x, y, 42);
    if (!dot) return;
    const path = magicState.current;
    if (!path.length) {
      path.push(dot);
      drawBoard();
      renderSpellInfo();
      Audio.play('ui');
      return;
    }
    const last = path[path.length - 1];
    const idx = path.findIndex((p) => p[0] === dot[0] && p[1] === dot[1]);
    if (dot[0] === last[0] && dot[1] === last[1]) return;
    if (Math.max(Math.abs(dot[0] - last[0]), Math.abs(dot[1] - last[1])) !== 1) return;
    if (idx !== -1) {
      // allow backtracking by trimming to the revisited dot
      path.splice(idx + 1);
      drawBoard();
      renderSpellInfo();
      return;
    }
    path.push(dot);
    drawBoard();
    renderSpellInfo();
    Audio.play('ui');
  }
  function castFromBoard() {
    if (!magicState || !battle) return;
    if (magicState.current.length >= 2) commitCurrentStroke();
    const strokes = magicState.strokes;
    if (strokes.reduce((n, s) => n + s.length, 0) < 2) {
      toast('先滑过至少两�?��点�??);
      return;
    }
    const sp = C.SPELLS[magicState.spellId];
    if (battle.player.mp < sp.mp) {
      toast('魔力不足�?);
      return;
    }
    const match = C.matchSpellStrokes(strokes, C.spellStrokes(sp));
    const result = $('#board-result');
    result.className = 'board-result show ' + (match.ok ? '' : 'fail');
    result.textContent = match.ok ? '符阵成立' : '符阵崩解';
    Audio.play(match.ok ? 'magic' : 'fail');
    $('#cast-btn').disabled = true;
    const spellId = magicState.spellId;
    setTimeout(() => {
      if (!magicState) return;
      closeMagic();
      if (match.ok) resolveMagic(spellId);
      else resolveMagicFail(spellId);
    }, 850);
  }
  async function resolveMagic(spellId) {
    if (!battle) return;
    busy = true;
    const sp = C.SPELLS[spellId];
    const res = C.castSpell(battle, spellId, {});
    if (!res.ok) {
      busy = false;
      toast(res.reason === 'once' ? '这场战斗已经使用过�?? : res.reason === 'hp' ? '生命不足，无法支付代价�?? : '魔力不足�?);
      renderBattle();
      return;
    }
    Audio.play('magic');
    Scene.cast(sp.color, getEnemyEl());
    await sleep(360);
    const dmgEvents = res.events.filter((ev) => ev.type === 'damage' && ev.target === 'enemy');
    const heals = res.events.filter((ev) => ev.type === 'heal' && ev.target === 'player');
    const shields = res.events.filter((ev) => ev.type === 'shield' && ev.target === 'player');
    if (dmgEvents.length) {
      recordBattleWeaknesses();
      Scene.freeze(60);
      await sleep(60);
      const spr = getEnemyEl();
      spr.classList.remove('hit-normal', 'hit-weak');
      void spr.offsetWidth;
      spr.classList.add(dmgEvents.some((d) => d.weak) ? 'hit-weak' : 'hit-normal');
      dmgEvents.forEach((d) => {
        if (window.PBE_DAMAGE_FX && d.amount > 0) window.PBE_DAMAGE_FX.spawn(spr, d.amount, { weak: d.weak });
      });
      setTimeout(() => spr.classList.remove('hit-normal', 'hit-weak'), 460);
      Audio.play(dmgEvents.some((d) => d.weak) ? 'crit' : 'hit');
    }
    heals.forEach((heal) => showFloat('+' + heal.amount, 'player', 'heal'));
    if (heals.length) Audio.play('heal');
    shields.forEach((shield) => showFloat('+' + shield.amount + ' �?, 'player', 'shield'));
    if (shields.length) Audio.play('shield');
    const chill = res.events.find((ev) => ev.type === 'chill');
    if (chill) {
      showFloat('攻击 -' + Math.round(chill.pct * 100) + '%', 'enemy', 'shield');
      Audio.play('shield');
    }
    const hpCost = res.events.find((ev) => ev.type === 'hpCost');
    if (hpCost) showFloat('-' + hpCost.amount, 'player', 'player');
    const mpGain = res.events.find((ev) => ev.type === 'mpGain');
    if (mpGain) showFloat('+' + mpGain.amount + ' MP', 'player', 'shield');
    const counterEv = res.events.find((ev) => ev.type === 'counter');
    if (counterEv) showFloat('反击 ' + counterEv.amount, 'player', 'shield');
    const tempDef = res.events.find((ev) => ev.type === 'tempDef');
    if (tempDef) showFloat('防御 +' + tempDef.amount, 'player', 'shield');
    const regenEv = res.events.find((ev) => ev.type === 'regen');
    if (regenEv) showFloat('圣愈 ' + regenEv.turns + ' 回合', 'player', 'heal');
    const eternalEv = res.events.find((ev) => ev.type === 'eternalShield');
    if (eternalEv) showFloat('永恒之盾 ×' + eternalEv.stacks, 'player', 'shield');
    const extraEv = res.events.find((ev) => ev.type === 'extraActions');
    if (extraEv) showFloat('额�?行动 ' + extraEv.amount, 'player', 'shield');
    const permMp = res.events.find((ev) => ev.type === 'permMp');
    if (permMp) {
      save.permMp = (save.permMp || 0) + permMp.amount;
      battle.player.maxMp += permMp.amount;
      persist();
      showFloat('�?大魔�?+' + permMp.amount, 'player', 'shield');
    }
    renderBattle();
    setTicker(res.logs.length ? res.logs[res.logs.length - 1] : '');
    await sleep(720);
    if (!battle) return;
    await afterPlayerAction(res);
  }
  async function resolveMagicFail(spellId) {
    if (!battle) return;
    busy = true;
    const res = C.failSpell(battle, spellId);
    showBanner('符阵崩解', '魔力消散 · 这个回合�?��费了', 'enemy', 1300);
    Audio.play('fail');
    setTicker(res.logs.length ? res.logs[0] : '符阵崩解�?, 'bad');
    renderBattle();
    await sleep(900);
    if (!battle) return;
    await afterPlayerAction(res);
  }

  /* -------------------------------------------------------------- actions */
  function handleAction(action, el) {
    if (!action) return;
    switch (action) {
      case 'start-run':
        if (screenName === 'battle' && battle && !battle.over) return;
        startRun();
        break;
      case 'shrine':
        openSheet('shrine');
        break;
      case 'codex':
        if (busy) return;
        if (screenName === 'battle') {
          toast('战斗�?��法查看图鉴�??);
          return;
        }
        openSheet('codex');
        break;
      case 'test-stage':
        if (busy) return;
        startTestBattle();
        break;
      case 'settings':
        if (busy) return;
        openSheet('settings');
        break;
      case 'back':
        goBack();
        break;
      case 'toggle-shake':
        save.settings.shake = !save.settings.shake;
        persist();
        renderSettings();
        Audio.play('ui');
        break;
      case 'reset-save':
        confirmModal('擦除回响�?, '�?有�?片�?�铭刻与图鉴都会消失。这�?��作无法撤�?�?, '�??擦除', () => {
          save = C.defaultSave();
          save.seenIntro = true;
          ensureCodex();
          persist();
          applySettings();
          renderTitle();
          closeModal();
          goTitle();
          toast('回响已�?擦除�?);
        });
        break;
      case 'battle-menu':
      case 'abandon-run':
        if (busy) return;
        if (!run) {
          goTitle();
          break;
        }
        confirmModal(
          '离开这局�?,
          '已获得的 ' + run.shards + ' 枚回响�?片会保留。放弃后�?要从�?��层重新开始�??,
          '放弃�?��',
          () => {
            closeModal();
            leaveRun();
          }
        );
        break;
      case 'attack':
        toggleAttackMenu();
        break;
      case 'defend':
        doDefend();
        break;
      case 'magic':
        openMagic();
        break;
      case 'close-magic':
        closeMagic();
        break;
      case 'clear-spell':
        clearSpellPath();
        Audio.play('ui');
        break;
      case 'confirm-stroke':
        commitCurrentStroke();
        break;
      case 'undo-stroke':
        undoStroke();
        break;
      case 'cast-spell':
        castFromBoard();
        break;
      case 'toggle-reference': {
        if (!magicState) break;
        const sp = C.SPELLS[magicState.spellId];
        if (magicState.reference) {
          magicState.reference = false;
          renderSpellInfo();
          drawBoard();
          Audio.play('ui');
          break;
        }
        const v = viewState(sp);
        if (sp.tier === 'ultimate' && !v.test) {
          toast('终极魔法的�?阵无法在战斗�?��看�??);
          return;
        }
        if (!v.allowed) {
          toast('这道高级符阵的�?忆已经�?�尽了�??);
          return;
        }
        if (sp.tier === 'advanced' && !v.test) {
          run.spellViews[sp.id] = (run.spellViews[sp.id] || 0) + 1;
        }
        magicState.reference = true;
        renderSpellInfo();
        drawBoard();
        Audio.play('ui');
        break;
      }
      case 'levelup-spells':
        openLevelSpells();
        break;
      case 'take-reward':
        takeReward();
        break;
      case 'skip-reward':
        skipReward();
        break;
      case 'leave-shop':
        if (busy) break;
        Audio.play('ui');
        advanceNode();
        break;
      case 'leave-rest':
        if (busy) break;
        Audio.play('ui');
        advanceNode();
        break;
      case 'open-chest':
        openChest();
        break;
      case 'leave-chest':
        Audio.play('ui');
        advanceNode();
        break;
      case 'close-learn':
        closeLearn();
        break;
      case 'go-title':
        goTitle();
        break;
      case 'close-modal':
        closeModal();
        break;
      default:
        break;
    }
  }

  /* -------------------------------------------------------------- bindings */
  function bind() {
    document.addEventListener('click', (e) => {
      if (attackOpen && !e.target.closest('#attack-menu') && !e.target.closest('[data-action="attack"]')) {
        closeAttackMenu();
      }
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        handleAction(actionEl.dataset.action, actionEl);
        return;
      }
      const atk = e.target.closest('[data-attack]');
      if (atk) {
        doAttack(atk.dataset.attack);
        return;
      }
      const node = e.target.closest('[data-map-layer]');
      if (node) {
        enterMapNode(Number(node.dataset.mapLayer), Number(node.dataset.mapLane));
        return;
      }
      const levelAttr = e.target.closest('[data-levelup]');
      if (levelAttr) {
        chooseLevelAttr(levelAttr.dataset.levelup);
        return;
      }
      const levelSpell = e.target.closest('[data-levelup-spell]');
      if (levelSpell) {
        learnLevelSpell(levelSpell.dataset.levelupSpell);
        return;
      }
      const card = e.target.closest('[data-card-index]');
      if (card) {
        selectReward(Number(card.dataset.cardIndex));
        return;
      }
      const up = e.target.closest('[data-upgrade]');
      if (up) {
        buyUpgrade(up.dataset.upgrade);
        return;
      }
      const codexTabEl = e.target.closest('[data-codex-tab]');
      if (codexTabEl) {
        codexTab = codexTabEl.dataset.codexTab;
        renderCodex();
        Audio.play('ui');
        return;
      }
      const rest = e.target.closest('[data-rest]');
      if (rest) {
        chooseRest(rest.dataset.rest);
        return;
      }
      const buy = e.target.closest('[data-buy]');
      if (buy) {
        buyShopItem(Number(buy.dataset.buy));
        return;
      }
      const spell = e.target.closest('[data-spell]');
      if (spell) {
        selectSpell(spell.dataset.spell);
        return;
      }
      const modal = e.target.closest('[data-modal]');
      if (modal) {
        if (modal.dataset.modal === 'ok' && modalOnOk) {
          const fn = modalOnOk;
          closeModal();
          fn();
        } else closeModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      const overlayOpen = !$('#spell-overlay').classList.contains('hidden');
      const learnOpen = !$('#learn-overlay').classList.contains('hidden');
      const modalOpen = !$('#modal').classList.contains('hidden');
      if (e.key === 'Escape') {
        if (modalOpen) {
          closeModal();
          return;
        }
        if (learnOpen) {
          closeLearn();
          return;
        }
        if (overlayOpen) {
          closeMagic();
          return;
        }
        if (screenName === 'battle' && attackOpen) {
          closeAttackMenu();
          return;
        }
        return;
      }
      if (modalOpen || overlayOpen || learnOpen) return;
      if (screenName !== 'battle' || !battle) return;
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        toggleAttackMenu();
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        doDefend();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        openMagic();
      } else if (/^[1-5]$/.test(e.key)) {
        e.preventDefault();
        if (canAct()) doAttack(C.ATTACKS[Number(e.key) - 1].id);
      }
    });

    const board = $('#spell-board');
    board.addEventListener('pointerdown', (e) => {
      if (!magicState || e.button === 2) return;
      e.preventDefault();
      const [x, y] = boardPointOf(e);
      const dot = dotAt(x, y, 46);
      if (!dot) return;
      if (magicState.current.length >= 2) commitCurrentStroke();
      magicState.current = [dot];
      magicState.drawing = true;
      magicState.reference = false;
      board.setPointerCapture(e.pointerId);
      drawBoard();
      renderSpellInfo();
      Audio.play('ui');
    });
    board.addEventListener('pointermove', (e) => {
      if (!magicState || !magicState.drawing) return;
      e.preventDefault();
      const [x, y] = boardPointOf(e);
      extendPath(x, y);
    });
    const endDraw = (e) => {
      if (!magicState) return;
      magicState.drawing = false;
    };
    board.addEventListener('pointerup', endDraw);
    board.addEventListener('pointercancel', endDraw);
    board.addEventListener('pointerleave', (e) => {
      if (magicState && magicState.drawing && e.buttons === 0) magicState.drawing = false;
    });
    board.addEventListener('contextmenu', (e) => e.preventDefault());

    $('#volume').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      save.settings.volume = v;
      Audio.setVolume(v);
      $('#volume-val').textContent = e.target.value;
      persist();
    });

    document.addEventListener('pointerdown', () => {
      Audio.init();
      Audio.setVolume(save.settings.volume == null ? 0.7 : save.settings.volume);
      Audio.startAmbient();
    }, { once: true });
    document.addEventListener('keydown', () => {
      Audio.init();
      Audio.startAmbient();
    }, { once: true });
  }

  /* -------------------------------------------------------------- demo */
  function maybeDemo() {
    const params = new URLSearchParams(location.search);
    const demo = params.get('demo');
    if (!demo) return;
    DEMO = true;
    save = C.normalizeSave({
      shards: 180,
      upgrades: { hp: 1, mp: 1, atk: 1, shield: 1 },
      codex: Object.keys(C.SPELLS),
      bestiary: {
        rust_knight: { seen: true, weaknesses: { thrust: true }, intents: { cleave: true, guard: true, mend: true } },
        cave_slime: { seen: true, weaknesses: { sweep: true }, intents: { spit: true, harden: true } },
      },
      items: { relics: { iron_talisman: true, echo_eye: true }, essences: { ess_hp: true } },
      settings: { shake: true, volume: 0.7 },
      stats: { runs: 4, wins: 0, bestFloor: 5, kills: 12 },
      seenIntro: true,
    });
    const p = C.newPlayer(save);
    p.hp = Math.round(p.maxHp * 0.68);
    p.mp = Math.round(p.maxMp * 0.8);
    p.gold = 57;
    p.spells = ['heal', 'fireball', 'frost', 'inferno', 'meteor'];
    C.addRelic(p, 'iron_talisman');
    C.addRelic(p, 'echo_eye');
    run = { player: p, map: C.genMap(rng), floor: 2, shards: 26, kills: 3, cleared: ['battle', 'rest', 'elite'], spellViews: {}, node: null };
    if (demo === 'battle' || demo === 'spell' || demo === 'boss') {
      if (demo === 'boss') {
        run.floor = 7;
        run.node = { type: 'boss' };
        startBattle('boss');
      } else {
        run.floor = 2;
        run.node = { type: 'battle' };
        startBattle('battle');
      }
      if (demo === 'spell') {
        setTimeout(() => {
          if (battle) {
            openMagic();
            selectSpell('fireball');
          }
        }, 200);
      }
    } else if (demo === 'test') {
      startTestBattle();
    } else if (demo === 'map') {
      showScreen('map');
      renderMap();
    } else if (demo === 'reward') {
      showScreen('map');
      renderMap();
      setTimeout(() => {
        rewardCards = C.genRewards(p, 4, rng, { elite: true });
        selectedReward = 0;
        renderReward();
        showScreen('reward');
      }, 80);
    } else if (demo === 'codex') {
      const tab = params.get('tab');
      if (tab === 'monster' || tab === 'item' || tab === 'spell') codexTab = tab;
      openSheet('codex');
    } else if (demo === 'shrine') {
      openSheet('shrine');
    } else if (demo === 'shop') {
      run.floor = 4;
      run.node = { type: 'shop' };
      shopState = C.genShop(p, 5, rng);
      renderShop();
      showScreen('shop');
    } else if (demo === 'rest') {
      run.floor = 4;
      run.node = { type: 'rest' };
      enterRest();
    } else if (demo === 'chest') {
      run.floor = 4;
      run.node = { type: 'chest' };
      enterChest();
    } else if (demo === 'settings') {
      openSheet('settings');
    } else if (demo === 'end') {
      run.floor = 4;
      run.kills = 6;
      showEnd(false);
    } else if (demo === 'endwin') {
      run.floor = 7;
      run.kills = 12;
      showEnd(true);
    }
  }

  /* -------------------------------------------------------------- boot */
  function init() {
    save = loadSave();
    ensureCodex();
    applySettings();
    bind();
    Scene.init();
    showScreen('title');
    renderTitle();
    maybeDemo();
    window.__PBE = {
      get save() { return save; },
      get run() { return run; },
      get battle() { return battle; },
      get magicState() { return magicState; },
      showScreen,
      startRun,
      startBattle,
      openMagic,
      showLearn,
      closeLearn,
      doAttack,
      doDefend,
      renderBattle,
      enterShop,
      enterRest,
      enterChest,
      advanceNode,
      get busy() { return busy; },
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();


