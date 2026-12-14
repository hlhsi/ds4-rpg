/* ============================================================
   像素魔刃：回响 — game controller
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
  let shopRefreshCount = 0;
  let starterState = null;
  let schoolState = null;
  let lastRewardGold = 0;
  let rewardMode = 'normal';
  let pendingEchoReward = false;
  let pendingBossEnd = false;
  let restResolved = false;
  let chestOpened = false;
  let magicState = null;
  let codexTab = 'spell';
  let codexFilter = 'all';
  let itemFilter = 'all';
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
    renderXp();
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
  function openPauseMenu() {
    $('#modal-title').textContent = '暂停';
    $('#modal-text').textContent = '当前进度会自动保存，也可以暂时回到主页面。';
    $('#modal-actions').innerHTML =
      '<button class="btn btn-ghost" data-modal="cancel">继续战斗</button>' +
      '<button class="btn" data-action="pause-run">回到主页面</button>' +
      '<button class="btn btn-primary" data-action="abandon-run">放弃本局</button>';
    modalOnOk = null;
    $('#modal').classList.remove('hidden');
  }

  /* -------------------------------------------------------------- title */
  function renderTitle() {
    ensureCodex();
    syncBindings();
    const st = save.stats || {};
    const totals = codexTotals();
    const known = totals.spell.known + totals.monster.known + totals.item.known + totals.term.known;
    const total = totals.spell.total + totals.monster.total + totals.item.total + totals.term.total;
    $('#title-stats').innerHTML =
      '<span>最深抵达 <b>第 ' + (st.bestFloor || 0) + ' 层</b></span>' +
      '<span>通关 <b>' + (st.wins || 0) + '</b> 次</span>' +
      '<span>图鉴 <b>' + known + ' / ' + total + '</b></span>';
    const hasSave = !!loadRunSnapshot();
    const continueBtn = $('#continue-run');
    if (continueBtn) continueBtn.classList.toggle('hidden', !hasSave);
  }

  const UPDATE_NOTES = [
    {
      date: '12.13',
      title: '道具、词条与流派',
      items: [
        '旧遗物/精华全部替换为 75 件新道具，分为普通、回响、特殊级别。',
        '道具图鉴新增三级筛选；图鉴新增 9 条词条说明。',
        '精英与 Boss 奖励改为回响道具三选一；普通战斗改为 90% 普通道具 / 10% 魔法，且最多出现一道魔法。',
        '回响圣坛改为 5 项单次铭刻：刃/血/魔/守/流派。',
        '购买流派后，开局先选一个特殊道具，再选择基础魔法。',
        '基础攻击力改为 6，基础每回合回魔改为 0。',
        '营火攻击 +1，并新增维修铠甲防御 +1；魔法学习节点不再恢复生命/魔力。',
        '营火间距超过 2 个节点，且营火后只能沿同一条路线前进。',
        '未知事件概率调整为篝火 8%、商人 8%、战斗 10%、魔法 5%、其他 69%。',
        '竞技场胜利额外获得一次回响道具三选一。',
      ],
    },
    {
      date: '12.10',
      title: '敌方与我方的属性查看，与新机制属性',
      items: [
        '新增 11 种第一幕怪物，替换原有正式怪物；测试关卡的受击与攻击特效沿用到全部怪物。',
        '怪物使用技能时显示深红光，使用回血时显示淡绿色光。',
        '新增敌人「查看」按钮：只显示怪物分类、名称、介绍与机制。',
        '新增我方「查看」按钮：查看道具、魔法与身上效果。',
        '新增每层自动临时存档、回主页暂停与继续游戏。',
        '开局从五道基础魔法中选择两道；战斗奖励改为 80% 道具 / 20% 魔法，并显示获得金币。',
        '黑市新增刷新按钮，费用依次为 20 / 50 / 100。',
        '普通怪物改为全普通池随机出现，不再按楼层固定刷同一种。',
        '均衡怪物改为攻击/防御/技能/回血随机轮换；满血时不会使用回血。',
        '修复敌人名字旁「查看」按钮无法点击，以及黑市「离开」无效果。',
      ],
    },
    {
      date: '12.09',
      title: '地图与随机事件',
      items: [
        '第一幕改为 17 层三路线地图，固定第 7 / 8 / 16 / 17 层。',
        '加入 14 个未知事件与事件池分类。',
        '黑市固定 3 个道具 + 3 道魔法，并更新价格。',
      ],
    },
    {
      date: '12.08',
      title: '新魔法与局内等级',
      items: [
        '新增 12 道魔法，调整炎爆、陨星、治疗、护盾术与圣域的数值。',
        '加入 LV1 起始的局内升级、属性三选一与等级魔法学习。',
      ],
    },
  ];

  function openNotes() {
    $('#notes-body').innerHTML = UPDATE_NOTES.map((note) =>
      '<div class="note-block"><h3>' + note.date + ' · ' + esc(note.title) + '</h3><ul>' +
      note.items.map((line) => '<li>' + esc(line) + '</li>').join('') + '</ul></div>'
    ).join('');
    $('#notes-overlay').classList.remove('hidden');
    Audio.play('open');
  }

  function detailRow(label, value) {
    return '<div class="detail-row"><span>' + label + '</span><b>' + value + '</b></div>';
  }

  function openPlayerInfo() {
    if (!run) return;
    const p = run.player;
    const st = p.statuses || {};
    const status = [];
    if (st.weak > 0) status.push('虚弱 ' + st.weak + ' 回合（攻击 -' + Math.round((st.weakPct || 0.1) * 100) + '%）');
    if (st.frost > 0) status.push('极寒 ' + st.frost + ' 回合（攻击 -10%，MP -' + (st.frostStacks || 1) + '）');
    if (p.magicLocked) status.push('绝对禁魔：本回合无法使用魔法');
    if (p.counter > 0) status.push('反击 ' + p.counter);
    if (p.playerThorns > 0) status.push('反伤 ' + p.playerThorns);
    if (p.regenTurns > 0) status.push('圣愈 ' + p.regenTurns + ' 回合');
    if (p.eternalShieldStacks > 0) status.push('永恒之盾 ×' + p.eternalShieldStacks);
    if (p.statuses.eternal > 0) status.push('永固');
    if (p.statuses.shatter > 0) status.push('碎甲 ' + p.statuses.shatter);
    if (p.statuses.confusion > 0) status.push('混乱 ' + p.statuses.confusion);
    if (p.nextAtkBonus > 0) status.push('下次攻击 +' + p.nextAtkBonus);
    if (p.allCounterTurns > 0) status.push('全属性克制 ' + p.allCounterTurns + ' 回合');
    if (p.tempDef > 0) status.push('临时防御 +' + p.tempDef);
    if (p.shield > 0) status.push('护盾 ' + p.shield);
    const relics = p.relics.length
      ? p.relics.map((id) => '<span class="detail-chip">' + icon(C.RELICS[id].icon) + esc(C.RELICS[id].name) + '</span>').join('')
      : '<span style="color:var(--dim)">无</span>';
    const relicDesc = p.relics.length
      ? p.relics.map((id) => '<div class="detail-row"><span>' + esc(C.RELICS[id].name) + '</span><b>' + esc(C.RELICS[id].desc) + '</b></div>').join('')
      : '';
    const spells = p.spells.map((id) => '<span class="detail-chip">' + icon(C.SPELLS[id].icon) + esc(C.SPELLS[id].name) + '</span>').join('');
    $('#detail-kicker').textContent = 'PLAYER STATUS';
    $('#detail-title').textContent = '道具与身上效果';
    $('#detail-body').innerHTML =
      detailRow('生命', p.hp + ' / ' + p.maxHp) +
      detailRow('魔力', p.mp + ' / ' + p.maxMp) +
      detailRow('攻击 / 防御', p.atk + ' / ' + C.getDefense(p)) +
      detailRow('金币 / 层数', p.gold + ' / 第 ' + (run.floor + 1) + ' 层') +
      '<h3>身上效果</h3><div>' + (status.length ? status.map((s) => '<span class="detail-chip">' + esc(s) + '</span>').join('') : '<span style="color:var(--dim)">无</span>') + '</div>' +
      '<h3>道具</h3><div>' + relics + '</div>' + relicDesc +
      '<h3>已学魔法</h3><div>' + spells + '</div>';
    $('#detail-overlay').classList.remove('hidden');
    Audio.play('open');
  }

  function openEnemyInfo() {
    if (!battle) return;
    const e = battle.enemy;
    const def = e.def;
    const category = def.tier === 'boss' ? 'Boss' : def.tier === 'elite' ? '精英怪物' : def.tier === 'test' ? '测试怪物' : '普通怪物';
    const mechanics = battle.player.blindActive
      ? '<div>盲目：本场战斗无法查看敌人机制。</div>'
      : (def.mechanicText || [])
          .filter((m) => !/^弱点[：:]/.test(m))
          .map((m) => '<div>· ' + esc(m) + '</div>')
          .join('') || '<div>无</div>';
    $('#detail-kicker').textContent = 'MONSTER';
    $('#detail-title').textContent = '怪物档案';
    $('#detail-body').innerHTML =
      detailRow('怪物分类', category) +
      detailRow('怪物名称', esc(e.name)) +
      '<h3>怪物介绍</h3><div>' + esc(def.intro || '暂无介绍。') + '</div>' +
      '<h3>怪物机制</h3><div>' + mechanics + '</div>';
    $('#detail-overlay').classList.remove('hidden');
    Audio.play('open');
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
        ? '<span class="maxed">已铭刻</span>'
        : '<span class="upgrade-cost">' + icon('shard') + cost + '</span>' +
          '<button class="btn btn-small ' + (afford ? 'btn-primary' : '') + '" data-upgrade="' + u.id + '" ' + (afford ? '' : 'disabled') + '>铭刻</button>';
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
      toast(res.reason === 'poor' ? '回响碎片不足。' : '已经铭刻到极限。');
      Audio.play('back');
      return;
    }
    persist();
    Audio.play('level');
    renderShrine();
    syncBindings();
    toast('铭刻完成：' + (C.UPGRADES.find((u) => u.id === id) || {}).name);
  }

  /* -------------------------------------------------------------- codex */
  function codexEnemies() {
    return Object.values(C.ENEMIES).filter((e) => e.tier !== 'test');
  }
  const TERMS = [
    { name: '虚弱', icon: 'magic', desc: '一层虚弱使攻击力 -10%。' },
    { name: '反伤', icon: 'shield', desc: '玩家每次使用物理攻击命中它时，玩家自身会受到反伤点数的伤害。' },
    { name: '混乱', icon: 'spark', desc: '只能使用攻击和防御；点击攻击时无法选择，自动触发一种物理攻击。' },
    { name: '带刺护盾', icon: 'shield', desc: '护盾存在时受到物理攻击会反伤，最多反弹带刺护盾值的伤害。' },
    { name: '禁魔', icon: 'magic', desc: '无法使用魔法。' },
    { name: '永固', icon: 'shield', desc: '护盾在回合结束后不再消失，可以一直保留，直到被敌人的攻击打破。' },
    { name: '极寒', icon: 'frost', desc: '一层极寒使攻击力 -10%，MP -1。' },
    { name: '碎甲', icon: 'shield', desc: '获得的护盾值减少碎甲值点数。' },
    { name: '盲目', icon: 'eye', desc: '下一场战斗无法查看敌人机制。' },
  ];
  function codexTotals() {
    return {
      spell: { known: save.codex.length, total: C.SPELL_LIST.length },
      monster: { known: codexEnemies().filter((e) => save.bestiary[e.id] && save.bestiary[e.id].seen).length, total: codexEnemies().length },
      item: {
        known: C.RELIC_LIST.filter((r) => save.items.relics[r.id]).length,
        total: C.RELIC_LIST.length,
      },
      term: { known: TERMS.length, total: TERMS.length },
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
    else return;
    persist();
  }

  function renderCodex() {
    syncBindings();
    const tabs = $$('#codex-tabs button');
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.codexTab === codexTab));
    const ledes = {
      spell: '符阵、怪物与道具。你见过的，才会留在这里。',
      monster: '怪物的弱点只有在战斗中命中后才会被记录；技能则在敌人使用后归档。',
      item: '拾取过的普通、回响与特殊道具会被记入这里。未见之物仍是一团模糊的回响。',
      term: '战斗中会遇到的词条与状态说明。',
    };
    $('#codex-lede').textContent = ledes[codexTab] || ledes.spell;
    $('#codex-progress').textContent = codexProgressText();
    const filterRows =
      codexTab === 'spell'
        ? [['all', '全部'], ['attack', '攻击魔法'], ['defense', '防御魔法'], ['status', '状态魔法']]
        : codexTab === 'item'
        ? [['all', '全部'], ['normal', '普通级别'], ['echo', '回响级别'], ['special', '特殊级别']]
        : [];
    $('#codex-filters').innerHTML = filterRows
      .map(([id, label]) => {
        const active = codexTab === 'item' ? itemFilter === id : codexFilter === id;
        return '<button class="' + (active ? 'on' : '') + '" data-' + (codexTab === 'item' ? 'item' : 'codex') + '-filter="' + id + '">' + label + '</button>';
      })
      .join('');
    const tips = {
      spell: '<div class="tip"><b>多笔</b><span>抬起手后可以继续下一笔；已定的笔画不会因为交叉而消失。</span></div><div class="tip"><b>精确</b><span>符阵必须与预设完全一致，不存在容错偏移。</span></div><div class="tip"><b>记忆</b><span>高级魔法每局只能在战斗中查看 3 次；终极魔法战斗中不可查看。</span></div>',
      monster: '<div class="tip"><b>弱点</b><span>用对应斩击命中弱点后，图鉴会永久记录该弱点。</span></div><div class="tip"><b>技能</b><span>敌人每使用一个技能，图鉴就会归档一个技能条目。</span></div><div class="tip"><b>直面</b><span>战斗中无法打开图鉴——记忆也是战斗的一部分。</span></div>',
      item: '<div class="tip"><b>普通</b><span>普通道具来自普通战斗、商店与普通事件。</span></div><div class="tip"><b>回响</b><span>回响道具只来自精英与 Boss 的三选一奖励。</span></div><div class="tip"><b>特殊</b><span>特殊道具只能通过流派选择获得。</span></div>',
      term: '<div class="tip"><b>词条</b><span>词条说明会同时出现在战斗状态、敌人机制与道具描述中。</span></div><div class="tip"><b>叠加</b><span>虚弱、极寒等词条按层数生效，持续时间结束或触发后消失。</span></div><div class="tip"><b>反伤</b><span>反伤与带刺护盾是两种不同的物理反制。</span></div>',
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
              '<div class="spell-card-head"><div class="ico">' + icon('lock') + '</div><b>未记录的怪物</b></div>' +
              '<div class="monster-thumb"></div>' +
              '<p>遭遇之后，它的弱点与技能才会被回响记录。</p>' +
              '<div class="locked-label">' + icon('lock') + '尚未遭遇</div>' +
              '</div>'
            );
          }
          const weaknessHtml = e.weakness
            .map((w) => {
              const known = rec.weaknesses[w.type];
              const atk = w.type === 'magic' ? { name: '攻击魔法' } : C.ATTACK_MAP[w.type] || { name: '?' };
              const iconName = w.type === 'magic' ? 'magic' : 'atk-' + w.type;
              return '<span class="entry-line' + (known ? '' : ' dim') + '">' + (known ? icon(iconName) + atk.name + '（' + w.need + ' 次击破）' : '???') + '</span>';
            })
            .join('');
          const skillHtml = e.intents
            .map((it) => '<span class="entry-line' + (rec.intents[it.id] ? '' : ' dim') + '">' + (rec.intents[it.id] ? '· ' + esc(it.name) : '· ???') + '</span>')
            .join('');
          return (
            '<div class="spell-card monster-card" style="--accent:' + (e.tier === 'boss' ? '#e0a1ff' : e.tier === 'elite' ? '#ff6a8a' : '#ffb28a') + '">' +
            '<div class="spell-card-head"><div class="ico">' + icon('skull') + '</div><b>' + esc(e.name) + '</b><span class="spell-tier">' + (e.tier === 'boss' ? 'BOSS' : e.tier === 'elite' ? '精英' : '怪物') + '</span></div>' +
            '<div class="monster-thumb"><img src="' + (SPRITES[e.sprite] || '') + '" alt="' + esc(e.name) + '"></div>' +
            '<div class="monster-stats"><span class="monster-stat">HP <b>' + (e.hp + (e.tier === 'test' ? 0 : 5)) + '</b></span><span class="monster-stat">攻击 <b>' + e.atk + '</b></span><span class="monster-stat">护甲 <b>' + (e.armor || 0) + '</b></span></div>' +
            '<div class="entry-label">弱点</div><div class="entry-line">' + weaknessHtml + '</div>' +
            '<div class="entry-label">技能</div><div class="entry-line">' + skillHtml + '</div>' +
            '</div>'
          );
        })
        .join('');
      return;
    }

    if (codexTab === 'item') {
      const rows = C.RELIC_LIST.filter((r) => itemFilter === 'all' || r.level === itemFilter);
      $('#codex-grid').innerHTML = rows
        .map((d) => {
          const found = !!save.items.relics[d.id];
          const level = C.ITEM_LEVELS[d.level];
          return (
            '<div class="spell-card item-card ' + (found ? '' : 'locked') + '" style="--accent:' + d.color + '">' +
            '<div class="spell-card-head"><div class="ico">' + icon(found ? d.icon : 'lock') + '</div><b>' + (found ? esc(d.name) : '未发现的' + level.label) + '</b><span class="spell-tier">' + level.label + '</span></div>' +
            '<div class="item-icon">' + icon(found ? d.icon : 'lock') + '</div>' +
            '<p>' + (found ? esc(d.desc) : '这件物品还没有留下回响。') + '</p>' +
            (found && d.repeatable ? '<div class="entry-line">可重复获得</div>' : '') +
            (found ? '' : '<div class="locked-label">' + icon('lock') + '尚未获得</div>') +
            '</div>'
          );
        })
        .join('');
      return;
    }

    if (codexTab === 'term') {
      $('#codex-grid').innerHTML = TERMS.map((term) =>
        '<div class="spell-card item-card" style="--accent:#c7a4ff">' +
        '<div class="spell-card-head"><div class="ico">' + icon(term.icon) + '</div><b>' + esc(term.name) + '</b><span class="spell-tier">词条</span></div>' +
        '<div class="item-icon">' + icon(term.icon) + '</div>' +
        '<p>' + esc(term.desc) + '</p>' +
        '</div>'
      ).join('');
      return;
    }

    const known = save.codex;
    $('#codex-grid').innerHTML = C.SPELL_LIST.filter((sp) => codexFilter === 'all' || sp.category === codexFilter).map((sp) => {
      const has = known.indexOf(sp.id) !== -1;
      const tier = C.MAGIC_TIERS[sp.tier] || C.MAGIC_TIERS.basic;
      const cat = { attack: '攻击', status: '状态', defense: '防御' }[sp.category] || '';
      return (
        '<div class="spell-card ' + (has ? '' : 'locked') + '" style="--accent:' + sp.color + '">' +
        '<div class="spell-card-head"><div class="ico">' + icon(has ? sp.icon : 'lock') + '</div><b>' + (has ? sp.name : '未名符阵') + '</b><span class="spell-tier ' + sp.tier + '">' + tier.label + (cat ? ' · ' + cat : '') + '</span><span class="spell-cost">' + (has ? sp.mp + ' MP' : '???') + '</span></div>' +
        '<canvas width="320" height="200" data-pattern="' + (has ? sp.id : '') + '"></canvas>' +
        '<p>' + (has ? sp.desc : '尚未记起的符阵。在战斗中获得它，或让回响替你记住。') + '</p>' +
        '<p class="flavor">' + (has ? (sp.flavor ? '「' + sp.flavor + '」' : '') : '「……空白。连光都绕开了这里。」') + '</p>' +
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
  function showSchoolSelection(done) {
    schoolState = { done, chosen: null, items: C.RELIC_LIST.filter((it) => it.level === 'special') };
    renderSchoolSelection();
    $('#school-overlay').classList.remove('hidden');
  }
  function renderSchoolSelection() {
    if (!schoolState) return;
    $('#school-grid').innerHTML = schoolState.items
      .map((it) => {
        const on = schoolState.chosen === it.id;
        return (
          '<button class="starter-card ' + (on ? 'on' : '') + '" data-school="' + it.id + '" style="--accent:' + it.color + '">' +
          icon(it.icon) + '<b>' + it.name + '</b><small>特殊道具</small><small class="school-desc">' + esc(it.desc) + '</small></button>'
        );
      })
      .join('');
    $('#school-confirm').disabled = !schoolState.chosen;
    const item = schoolState.chosen ? C.RELICS[schoolState.chosen] : null;
    $('#school-confirm').textContent = item ? '选择「' + item.name + '」' : '确认流派';
  }
  function chooseSchool(id) {
    if (!schoolState) return;
    schoolState.chosen = id;
    Audio.play('ui');
    renderSchoolSelection();
  }
  function confirmSchool() {
    if (!schoolState || !schoolState.chosen) return;
    const id = schoolState.chosen;
    const done = schoolState.done;
    schoolState = null;
    C.addRelic(run.player, id);
    run.player.school = id;
    if (id === 'challenger') {
      run.map.layers.forEach((layer) => layer.nodes.forEach((node) => {
        if (node.type === 'unknown') node.type = 'elite';
      }));
    }
    recordItem('relic', id);
    $('#school-overlay').classList.add('hidden');
    toast('流派：' + C.RELICS[id].name);
    if (done) done();
  }

  function showStarterSpells(done) {
    const collector = C.hasRelic(run.player, 'magic_collector');
    const need = collector ? 3 : 2;
    const pool = rng.shuffle(C.SPELL_LIST.filter((sp) => sp.tier === 'basic')).slice(0, collector ? 6 : 5);
    starterState = { pool, chosen: [], done, need };
    $('#starter-overlay h2').textContent = collector ? '选择三道初始魔法' : '选择两道初始魔法';
    renderStarterSpells();
    $('#starter-overlay').classList.remove('hidden');
  }
  function renderStarterSpells() {
    if (!starterState) return;
    $('#starter-grid').innerHTML = starterState.pool
      .map((sp) => {
        const on = starterState.chosen.indexOf(sp.id) !== -1;
        return (
          '<button class="starter-card ' + (on ? 'on' : '') + '" data-starter="' + sp.id + '" style="--accent:' + sp.color + '">' +
          icon(sp.icon) + '<b>' + sp.name + '</b><small>' + sp.mp + ' MP</small></button>'
        );
      })
      .join('');
    $('#starter-confirm').disabled = starterState.chosen.length !== starterState.need;
    $('#starter-confirm').textContent = '确认（' + starterState.chosen.length + ' / ' + starterState.need + '）';
  }
  function toggleStarterSpell(id) {
    if (!starterState) return;
    const i = starterState.chosen.indexOf(id);
    if (i !== -1) starterState.chosen.splice(i, 1);
    else if (starterState.chosen.length < starterState.need) starterState.chosen.push(id);
    Audio.play('ui');
    renderStarterSpells();
  }
  function confirmStarterSpells() {
    if (!starterState || starterState.chosen.length !== starterState.need) return;
    const chosen = starterState.chosen.slice();
    const done = starterState.done;
    const collector = C.hasRelic(run.player, 'magic_collector');
    starterState = null;
    run.player.spells = [];
    chosen.forEach((id) => {
      C.learnSpell(run.player, id);
      addCodex(id);
    });
    if (collector) {
      const advanced = rng.pick(C.SPELL_LIST.filter((sp) => sp.tier === 'advanced' && run.player.spells.indexOf(sp.id) === -1));
      if (advanced) {
        C.learnSpell(run.player, advanced.id);
        addCodex(advanced.id);
        toast('魔法收集者额外获得：' + advanced.name);
      }
    }
    $('#starter-overlay').classList.add('hidden');
    Audio.play('level');
    toast('初始魔法：' + run.player.spells.map((id) => C.SPELLS[id].name).join('、'));
    if (done) done();
  }

  function startRun() {
    Audio.init();
    Audio.startAmbient();
    Audio.play('open');
    returnStack = [];
    clearRunSnapshot();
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
    run.player.spells = [];
    battle = null;
    busy = false;
    const afterStarter = () => {
      saveRunSnapshot();
      goMap();
      maybeIntro();
    };
    if (save.upgrades.school) showSchoolSelection(() => showStarterSpells(afterStarter));
    else showStarterSpells(afterStarter);
  }

  function maybeIntro() {
    if (save.seenIntro) return;
    save.seenIntro = true;
    persist();
    setTimeout(() => {
      confirmModal(
        '踏入回响',
        '观察敌人头顶的意图；用五种斩击试探隐藏弱点；三击破防，让敌人失衡。魔力不只用来治疗——画符，是你真正的武器。',
        '踏入地牢',
        closeModal
      );
    }, 350);
  }

  const RUN_SAVE_KEY = 'pbe_run_save_v1';

  function battleSnapshot() {
    if (!battle || battle.over) return null;
    const e = battle.enemy;
    return {
      kind: battle.kind,
      turn: battle.turn,
      phase: battle.phase,
      log: (battle.log || []).slice(-40),
      extraActions: battle.extraActions || 0,
      enemy: JSON.parse(JSON.stringify({
        id: e.id, hp: e.hp, maxHp: e.maxHp, atk: e.atk, atkMin: e.atkMin, atkMax: e.atkMax,
        defense: e.defense, armor: e.armor, shield: e.shield, weaknesses: e.weaknesses, tried: e.tried,
        stunned: e.stunned, atkDownTurns: e.atkDownTurns, atkDownPct: e.atkDownPct, keepShield: e.keepShield,
        intent: e.intent, intentUsed: e.intentUsed, lastUsed: e.lastUsed, sequenceIndex: e.sequenceIndex,
        phase2: e.phase2, petrified: e.petrified, petrifiedMax: e.petrifiedMax, etherealPhase: e.etherealPhase,
        thornShield: e.thornShield, charging: e.charging, hideWeakTurns: e.hideWeakTurns,
        refreshTimer: e.refreshTimer, refreshCount: e.refreshCount, usedClaw: e.usedClaw,
      })),
    };
  }

  function saveRunSnapshot() {
    if (!run || run.test) return;
    try {
      const data = { version: 1, at: Date.now(), run: JSON.parse(JSON.stringify(run)), battle: battleSnapshot() };
      localStorage.setItem(RUN_SAVE_KEY, JSON.stringify(data));
    } catch (err) {
      // Storage may be unavailable in private mode; gameplay continues.
    }
  }

  function clearRunSnapshot() {
    try { localStorage.removeItem(RUN_SAVE_KEY); } catch (err) {}
    const btn = $('#continue-run');
    if (btn) btn.classList.add('hidden');
  }

  function loadRunSnapshot() {
    try {
      const raw = localStorage.getItem(RUN_SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return data && data.run ? data : null;
    } catch (err) {
      return null;
    }
  }

  function restoreBattle(snap) {
    if (!snap || !snap.enemy) return null;
    const def = C.ENEMIES[snap.enemy.id];
    if (!def) return null;
    const e = snap.enemy;
    const enemy = Object.assign({}, e, { def, name: def.name, behavior: def.behavior || 'balanced', actionBag: [] });
    return {
      player: run.player,
      enemy,
      turn: snap.turn || 1,
      phase: 'player',
      over: false,
      victory: false,
      extraActions: 0,
      log: snap.log || [],
      rng: C.makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0),
      intro: def.intro,
      deathLine: def.death,
      kind: snap.kind || 'battle',
    };
  }

  function continueRun() {
    const snap = loadRunSnapshot();
    if (!snap || !snap.run) {
      toast('没有可继续的临时存档。');
      return;
    }
    Audio.init();
    Audio.startAmbient();
    run = snap.run;
    battle = null;
    busy = false;
    attackOpen = false;
    currentEnemyId = null;
    if (snap.battle) {
      battle = restoreBattle(snap.battle);
      if (battle) {
        showScreen('battle');
        Scene.setMode('battle');
        renderBattle();
        setTicker(battle.log.length ? battle.log[battle.log.length - 1] : battle.intro);
        Audio.play('open');
        return;
      }
    }
    goMap();
  }

  function pauseRun() {
    if (!run) { goTitle(); return; }
    saveRunSnapshot();
    closeModal();
    run = null;
    battle = null;
    busy = false;
    attackOpen = false;
    returnStack = [];
    showScreen('title');
    renderTitle();
    toast('进度已保存。可以从「继续游戏」回到这里。');
    Audio.play('back');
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
    if (!run || busy) return;
    if (layer !== run.floor || !(run.reachable || [0, 1, 2]).includes(lane)) return;
    const node = run.map.layers[layer].nodes[lane];
    run.lane = lane;
    run.path[layer] = lane;
    run.node = node;
    const p = run.player;
    if (C.hasRelic(p, 'hungry_stomach') && p.hp > 1 && p.mp < p.maxMp) {
      p.hp -= 1;
      p.mp = Math.min(p.maxMp, p.mp + 2);
      syncBindings();
      toast('饥饿的胃袋：-1 HP，+2 MP');
    }
    busy = true;
    Audio.play('ui');
    if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') return startBattle(node.type);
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
      const rowY = ((li + 0.5) / layerCount) * 100;
      nodes.push('<span class="map-row-label" style="top:' + rowY + '%">' + (li + 1) + '</span>');
      layer.nodes.forEach((node) => {
        const x = 16.666 + node.lane * 33.333;
        const y = ((li + 0.5) / layerCount) * 100;
        const isPast = li < run.floor;
        const isPath = isPast && run.path[li] === node.lane;
        const isLayerCurrent = li === run.floor;
        const reachable = isLayerCurrent && (run.reachable || [0, 1, 2]).includes(node.lane);
        const cls = [
          'map-node',
          node.type,
          isPath ? 'done' : '',
          isLayerCurrent && reachable ? 'reachable' : 'locked',
          isLayerCurrent && reachable ? 'current' : '',
        ].join(' ');
        nodes.push(
          '<button class="' + cls + '" style="left:' + x + '%;top:' + y + '%" title="第 ' + (li + 1) + ' 层 · ' + C.NODE_TYPES[node.type].name + '"' +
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
      ['battle', '战斗'], ['unknown', '未知事件'], ['rest', '营火'], ['shop', '商店'], ['elite', '精英'], ['magic', '魔法学习'], ['boss', 'Boss'],
    ].map(([type, label]) => '<span>' + icon(C.NODE_TYPES[type].icon) + label + '</span>').join('');
    $('#map-graph-wrap').insertAdjacentElement('afterend', legend);
    const current = document.querySelector('.map-node.current');
    if (current) setTimeout(() => current.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);

    const p = run.player;
    const hpRatio = p.hp / p.maxHp;
    $('#map-sub').textContent = '第一幕 · 17 层 · 三条路线。' +
      (run.floor >= 15 ? '王座就在前方。' : hpRatio < 0.35 ? '伤口还在渗血，下一步要更小心。' : '选择一条可走的路线。');
    const relicIcons = p.relics.length
      ? p.relics.map((id) => '<span title="' + esc(C.RELICS[id].name + '：' + C.RELICS[id].desc) + '">' + icon(C.RELICS[id].icon) + '</span>').join('')
      : '<span class="strip-empty">无</span>';
    $('#run-strip').innerHTML =
      '<span class="strip-item">' + icon('heart') + '<b>' + p.hp + '</b>/' + p.maxHp + '</span>' +
      '<span class="strip-item">' + icon('drop') + '<b>' + p.mp + '</b>/' + p.maxMp + '</span>' +
      '<span class="strip-item">' + icon('coin') + '<b>' + p.gold + '</b></span>' +
      '<span class="strip-item">' + icon('shard') + '<b>' + run.shards + '</b></span>' +
      '<span class="strip-item">道具 <span class="strip-relics">' + relicIcons + '</span></span>';

    const spellChips = p.spells
      .map((id) => {
        const sp = C.SPELLS[id];
        return '<span class="build-chip" style="--accent:' + sp.color + '">' + icon(sp.icon) + '<b>' + sp.name + '</b><small>' + sp.mp + ' MP</small></span>';
      })
      .join('');
    const relicChips = p.relics.length
      ? p.relics.map((id) => '<span class="build-chip">' + icon(C.RELICS[id].icon) + '<b>' + C.RELICS[id].name + '</b></span>').join('')
      : '<span class="build-empty">尚未拾得道具。</span>';
    const quotes = [
      '回响不会说谎，但它会重复。',
      '刀会钝，符会散，只有选择留了下来。',
      '地牢不记得死者，只记得死法。',
      '你听见的每一声回响，都曾是某人的最后一句话。',
    ];
    const quote = quotes[(run.floor + run.kills) % quotes.length];
    $('#map-build').innerHTML =
      '<div class="build-block">' +
      '<div class="build-head"><span class="kicker">YOUR ECHO</span><span class="build-label">当前构筑</span></div>' +
      '<div class="build-row">' + spellChips + '</div>' +
      '<div class="build-row">' + relicChips + '</div>' +
      '</div>' +
      '<div class="build-quote">「' + quote + '」</div>';
  }

  function advanceNode() {
    if (!run || !run.node) return;
    const node = run.node;
    run.path[run.floor] = run.lane;
    run.cleared[run.floor] = node.type;
    run.shards += C.shardsForNode(node.type, run.floor + 1);
    run.floor += 1;
    const nextLanes = node.next && node.next.length ? node.next.slice() : [0, 1, 2];
    run.node = null;
    battle = null;
    busy = false;
    if (run.floor >= 17) {
      clearRunSnapshot();
      showEnd(true);
      return;
    }
    run.reachable = nextLanes;
    saveRunSnapshot();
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
    clearRunSnapshot();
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
    toast('你带着 ' + gained + ' 枚回响碎片回到了地面。');
    Audio.play('back');
  }

  /* -------------------------------------------------------------- battle */
  function startBattle(kind) {
    const floor = Math.min(17, run.floor + 1);
    const enemyId = C.pickEnemy(floor, kind, rng);
    const opts = C.encounterOpts(floor, kind);
    battle = C.createBattle(run.player, enemyId, C.makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0), opts);
    battle.kind = kind;
    if (run.weakHint) {
      battle.enemy.weaknesses.forEach((w) => (w.revealed = true));
      run.weakHint = 0;
      toast('剑痕的提示：敌方弱点已显露。');
    }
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
      kind === 'boss' ? '王座 · 最终回响' : kind === 'elite' ? '精英 · 守层者' : '第 ' + floor + ' 层 · 遭遇',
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
    battle.enemy.atkMin = 20;
    battle.enemy.atkMax = 20;
    currentEnemyId = null;
    busy = false;
    attackOpen = false;
    showScreen('battle');
    Scene.setMode('battle');
    renderBattle();
    setTicker(battle.intro);
    showBanner('特效测试', '500 HP · 攻击 20 · 防御 20 · 弱点：刺 / 横斩', '', 2200);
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
      { id: 'hp', name: '生命上限 +5', desc: '最大生命提高 5 点，并回复 5 点生命。', icon: 'heart' },
      { id: 'atk', name: '攻击力 +1', desc: '物理攻击与攻击魔法的基础攻击力提高 1 点。', icon: 'blade' },
      { id: 'mp', name: '魔力上限 +' + (run.player.upgradeMpValue || 3), desc: '最大魔力提高 ' + (run.player.upgradeMpValue || 3) + ' 点，并回复等量魔力。', icon: 'drop' },
    ];
    return attrs
      .map(
        (a) =>
          '<button class="loot-card" data-levelup="' + a.id + '">' +
          '<span class="loot-tag">属性</span><div class="loot-icon">' + icon(a.icon) + '</div>' +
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
        ? '放弃属性奖励，从下列魔法中选择一道学习。'
        : runLevel % 4 === 0
        ? '选择一项属性；也可以放弃属性奖励，改为学习魔法。'
        : '选择一项属性强化。';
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
      const gain = p.upgradeMpValue || 3;
      p.maxMp += gain;
      p.mp += gain;
    }
    Audio.play('level');
    toast('等级提升：' + ({ hp: '生命上限 +5', atk: '攻击力 +1', mp: '魔力上限 +' + (p.upgradeMpValue || 3) }[id] || '属性提升'));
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
    toast('学会了「' + sp.name + '」');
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
    const hdSprite = def.sprite === 'test_knight' || def.tier !== 'test';
    img.style.height = hdSprite ? '84%' : def.scale >= 1.3 ? '100%' : def.scale < 0.9 ? '72%' : '94%';
    img.classList.toggle('sprite-hd', hdSprite);
    img.alt = e.name;
    const floorPill = $('#battle-floor-pill');
    if (floorPill) floorPill.innerHTML = battle.test ? '测试关卡' : '第 <b>' + Math.min(17, (run ? run.floor : 0) + 1) + '</b> 层';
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
      shieldChip.classList.toggle('thorns', e.thornShield > 0);
      shieldChip.querySelector('span').textContent = e.shield + (e.thornShield > 0 ? ' 带刺' : '');
      shieldChip.title = e.thornShield > 0 ? '带刺护盾：物理攻击会被反弹' : '护盾';
    } else shieldChip.classList.add('hidden');

    const bubble = $('#intent-bubble');
    const info = intentInfo();
    bubble.className = 'intent-bubble ' + info.cls;
    bubble.innerHTML = icon(info.icon) + '<b>' + esc(info.name) + '</b><span class="val">' + esc(info.val) + '</span><span class="intent-tag">' + info.tag + '</span>';

    let weakHtml = '';
    if (e.hideWeakTurns > 0) {
      weakHtml = '<div class="weak-icon hidden-w" title="弱点被暂时隐藏"><div class="wx">?</div><span class="wlabel">弱点隐藏 ' + e.hideWeakTurns + ' 回合</span></div>';
    } else {
      e.weaknesses.forEach((w) => {
        const atk = w.type === 'magic' ? { name: '攻击魔法' } : C.ATTACK_MAP[w.type] || { name: '?' };
        const iconName = w.type === 'magic' ? 'magic' : 'atk-' + w.type;
        if (w.broken) {
          weakHtml +=
            '<div class="weak-icon broken" title="' + esc(atk.name) + ' · 已击破"><div class="wx">' + icon(iconName) + '</div><div class="pips"></div></div>';
        } else if (w.revealed) {
          const pips = Array.from({ length: w.need }, (_, i) => '<i class="' + (i < w.hits ? 'on' : '') + '"></i>').join('');
          weakHtml +=
            '<div class="weak-icon revealed" title="弱点：' + esc(atk.name) + '"><div class="wx">' + icon(iconName) + '</div><div class="pips">' + pips + '</div></div>';
        } else {
          weakHtml += '<div class="weak-icon hidden-w" title="用不同的攻击试探"><div class="wx">?</div><span class="wlabel">弱点未探明</span></div>';
        }
      });
    }
    if (e.petrified > 0) weakHtml += '<span class="chip" style="align-self:center;color:#c9c2b0;border-color:rgba(200,190,170,.35)">' + icon('shield') + '石化 · ' + e.petrified + '</span>';
    if (e.etherealPhase) weakHtml += '<span class="chip" style="align-self:center;color:#9fd8ff;border-color:rgba(159,216,255,.35)">' + icon('skull') + (e.etherealPhase === 'spirit' ? '灵体' : '实体') + '</span>';
    if (e.charging) weakHtml += '<span class="chip" style="align-self:center;color:#ff8a8a;border-color:rgba(255,120,120,.4)">' + icon('bolt') + '蓄力中</span>';
    if (e.atkDownTurns > 0) {
      const downTurns = e.atkDownTurns >= 99 ? '本场' : e.atkDownTurns;
      weakHtml += '<span class="chip" style="align-self:center;color:#8fd8ff;border-color:rgba(143,216,255,.35)" title="敌人攻击力降低 ' + Math.round(e.atkDownPct * 100) + '%">' + icon('frost') + '攻击 -' + Math.round(e.atkDownPct * 100) + '% · ' + downTurns + '</span>';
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
    psh.innerHTML = icon('shield') + '盾 <b>' + p.shield + (p.shieldThorns ? ' 带刺' : '') + '</b>';
    psh.classList.toggle('hidden', p.shield <= 0);
    psh.classList.toggle('thorns', !!p.shieldThorns);
    const st = $('#player-status-chip');
    const statusBits = [];
    if (p.statuses.weak > 0) statusBits.push('衰弱 ' + p.statuses.weak);
    if (p.statuses.frost > 0) statusBits.push('极寒 ' + p.statuses.frost);
    if (p.magicLocked) statusBits.push('禁魔');
    if (p.statuses.confusion > 0) statusBits.push('混乱 ' + p.statuses.confusion);
    if (p.statuses.eternal > 0) statusBits.push('永固');
    if (p.statuses.shatter > 0) statusBits.push('碎甲 ' + p.statuses.shatter);
    st.classList.toggle('hidden', !statusBits.length);
    if (statusBits.length) st.innerHTML = esc(statusBits.join(' · '));

    $('#relic-row').innerHTML = p.relics
      .map((id) => {
        const r = C.RELICS[id];
        return '<span title="' + esc(r.name + '：' + r.desc) + '">' + icon(r.icon) + '</span>';
      })
      .join('');

    const canAct = !busy && b.phase === 'player' && !b.over;
    $('#btn-attack').disabled = !canAct;
    $('#btn-defend').disabled = !canAct;
    $('#btn-magic').disabled = !canAct || !!p.magicLocked || !!p.statuses.confusion;
    if (attackOpen) renderAttackMenu();
  }

  function intentInfo() {
    const e = battle.enemy;
    if (e.stunned) return { cls: 'stun', icon: 'spark', name: '失衡', val: '跳过行动', tag: 'BREAK' };
    const it = e.intent;
    if (!it) return { cls: '', icon: 'spark', name: '观察', val: '……', tag: 'INTENT' };
    const bonus = Math.max(0, e.atk - e.def.atk);
    const down = e.atkDownTurns > 0 ? e.atkDownPct : 0;
    if (it.kind === 'none') return { cls: 'stun', icon: 'shield', name: it.name || '石化', val: '无', tag: '石化' };
    if (it.kind === 'attack') {
      let val;
      if (it.dmgMin != null && !it.fixed) {
        const lo = Math.max(1, Math.round((it.dmgMin + bonus) * (1 - down)));
        const hi = Math.max(1, Math.round((it.dmgMax + bonus) * (1 - down)));
        val = lo === hi ? String(lo) : lo + '-' + hi;
      } else {
        const d = Math.max(1, Math.round(((it.dmg || 0) + (it.fixed ? 0 : bonus)) * (1 - down)));
        val = it.hits > 1 ? d + ' × ' + it.hits : String(d);
      }
      return {
        cls: 'attack',
        icon: 'swords',
        name: it.name,
        val: val + (it.pierceShield ? ' · 破盾' : ''),
        tag: it.id === 'overload' ? '蓄力攻击' : '攻击',
      };
    }
    if (it.kind === 'defend') {
      const val = it.shieldMin != null ? it.shieldMin + '-' + it.shieldMax : it.shield;
      return { cls: 'defend', icon: 'shield', name: it.name, val: '+' + val, tag: '防御' };
    }
    if (it.kind === 'heal') {
      const val = it.healMin != null ? it.healMin + '-' + it.healMax : it.heal;
      return { cls: 'heal', icon: 'heal', name: it.name, val: '+' + val, tag: '回复' };
    }
    if (it.kind === 'buff') return { cls: 'skill', icon: 'spark', name: it.name, val: '攻击 ↑', tag: '强化' };
    if (it.kind === 'curse') return { cls: 'skill', icon: 'magic', name: it.name, val: '衰弱', tag: '诅咒' };
    if (it.kind === 'silence') return { cls: 'skill', icon: 'magic', name: it.name, val: '禁魔', tag: '技能' };
    if (it.kind === 'charge') return { cls: 'attack', icon: 'bolt', name: it.name, val: '蓄力', tag: '危险' };
    if (it.kind === 'thornShield') return { cls: 'defend', icon: 'shield', name: it.name, val: '+' + it.shield + ' 带刺', tag: '技能' };
    if (it.kind === 'curl') return { cls: 'defend', icon: 'shield', name: it.name, val: '+' + it.shield, tag: '技能' };
    if (it.kind === 'defendCurse') return { cls: 'defend', icon: 'shield', name: it.name, val: '+' + it.shield, tag: '技能' };
    if (it.kind === 'offering') return { cls: 'skill', icon: 'spark', name: it.name, val: it.dmg + ' · 献祭', tag: '技能' };
    if (it.kind === 'drain') return { cls: 'skill', icon: 'drain', name: it.name, val: (it.dmg || 0) + ' · 吸血', tag: '技能' };
    return { cls: '', icon: 'spark', name: it.name || '？', val: '', tag: '意图' };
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
    if (battle.player.statuses.confusion > 0) {
      const attack = rng.pick(C.ATTACKS);
      toast('混乱：自动使出「' + attack.name + '」。');
      doAttack(attack.id);
      return;
    }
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
    const miss = res.events.some((ev) => ev.type === 'miss');
    if (miss) {
      sprite.classList.remove('dodge');
      void sprite.offsetWidth;
      sprite.classList.add('dodge');
      showFloat('MISS', 'enemy', 'miss');
      Audio.play('dodge');
      setTimeout(() => sprite.classList.remove('dodge'), 460);
    }
    const dmg = res.events.find((ev) => ev.type === 'damage' && ev.target === 'enemy');
    if (dmg) {
      sprite.classList.remove('hit-normal', 'hit-weak');
      void sprite.offsetWidth;
      sprite.classList.add(dmg.weak ? 'hit-weak' : 'hit-normal');
      if (window.PBE_DAMAGE_FX && dmg.amount > 0) window.PBE_DAMAGE_FX.spawn(sprite, dmg.amount, { weak: dmg.weak });
      if (dmg.blocked) setTimeout(() => showFloat('盾 -' + dmg.blocked, 'enemy', 'shield'), 90);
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
        showBanner('第二阶段', phaseEv.text, 'enemy', 1700);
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
    showFloat('+' + ev.amount + ' 盾', 'player', 'shield');
    setTicker(res.logs.length ? res.logs[res.logs.length - 1] : '你举起了盾牌。');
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
      toast('时之沙：额外行动 ' + (battle.extraActions + 1) + ' 次');
      setTicker('时间被拉长——你还能行动 ' + (battle.extraActions + 1) + ' 次。');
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

  function showEnemyAura(kind) {
    const el = $('#enemy-aura');
    if (!el) return;
    el.className = 'enemy-aura' + (kind === 'heal' ? ' heal' : '');
    void el.offsetWidth;
    el.classList.add('on');
    setTimeout(() => el.classList.remove('on'), 900);
  }

  async function playEnemyResult(res) {
    const sprite = getEnemyEl();
    const act = res.events.find((ev) => ev.type === 'enemyAction');
    if (act) {
      if (act.intent.kind === 'heal') showEnemyAura('heal');
      else if (['defend', 'thornShield', 'curl', 'defendCurse', 'silence', 'curse', 'buff', 'charge', 'offering', 'none', 'drain'].indexOf(act.intent.kind) !== -1) showEnemyAura('skill');
    }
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
      setTicker(lastLog || '敌人无法行动。', 'gold');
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
        if (dmg.blocked) showFloat('盾 -' + dmg.blocked, 'player', 'shield');
        if (res.events.some((ev) => ev.type === 'dodge')) {
          showFloat('闪避', 'player', 'miss');
          Audio.play('dodge');
          setTicker('你侧身闪过——攻击落空。', 'good');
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
        showBanner('守誓', '致命伤被挡下 · 生命剩余 1', '', 1200);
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
      if (shieldEv) showFloat('+' + shieldEv.amount + ' 盾', 'enemy', 'shield');
      Audio.play('shield');
      setTicker(lastLog || '敌人举起了盾。');
      renderBattle();
      await sleep(600);
      sprite.classList.remove('guard');
    } else if (act.intent.kind === 'heal') {
      sprite.classList.remove('heal');
      void sprite.offsetWidth;
      sprite.classList.add('heal');
      if (healEv) showFloat('+' + healEv.amount, 'enemy', 'heal');
      Audio.play('heal');
      setTicker(lastLog || '敌人回复了生命。');
      renderBattle();
      await sleep(640);
      sprite.classList.remove('heal');
    } else if (act.intent.kind === 'buff') {
      Scene.cast('#ffd27a', sprite);
      showBanner('攻击提升', '敌人的下一击会更重', 'enemy', 1200);
      Audio.play('level');
      setTicker(lastLog || '敌人强化了自己。', 'bad');
      await sleep(720);
    } else if (act.intent.kind === 'curse') {
      Scene.cast('#d79bff', sprite);
      if (curse) showFloat('衰弱 ' + curse.turns, 'player', 'shield');
      Audio.play('curse');
      setTicker(lastLog || '你被诅咒了。', 'bad');
      await sleep(700);
    } else if (act.intent.kind === 'thornShield' || act.intent.kind === 'curl' || act.intent.kind === 'defendCurse') {
      if (shieldEv) showFloat('+' + shieldEv.amount + ' 盾', 'enemy', 'shield');
      if (curse) showFloat('衰弱 ' + curse.turns, 'player', 'shield');
      Audio.play('shield');
      setTicker(lastLog || '敌人张开了防护。');
      renderBattle();
      await sleep(680);
    } else if (act.intent.kind === 'silence') {
      Scene.cast('#b06bff', sprite);
      showFloat('禁魔', 'player', 'miss');
      if (curse) showFloat('衰弱 ' + curse.turns, 'player', 'shield');
      Audio.play('curse');
      setTicker(lastLog || '魔法被封锁了。', 'bad');
      await sleep(720);
    } else if (act.intent.kind === 'charge') {
      Scene.cast('#ff6a6a', sprite);
      showBanner('蓄力', '下一击将造成毁灭性伤害', 'enemy', 1300);
      Audio.play('level');
      setTicker(lastLog || '敌人正在蓄力。', 'bad');
      await sleep(760);
    } else if (act.intent.kind === 'offering') {
      showFloat('献祭', 'enemy', 'miss');
      for (const dmg of dmgEvents) {
        if (dmg.amount > 0) {
          showFloat('-' + dmg.amount, 'player', 'player');
          shake(true);
          Audio.play('hurt');
        }
      }
      setTicker(lastLog || '敌人献祭生命发动攻击。', 'bad');
      await sleep(720);
    } else if (act.intent.kind === 'none') {
      setTicker(lastLog || '敌人仍是一尊石像。');
      await sleep(520);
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
      setTicker(battle.deathLine || '敌人倒下了。', 'gold');
      await sleep(900);
      if (!run) return;
      if (battle.test) {
        toast('特效测试结束。');
        await sleep(500);
        goTitle();
        return;
      }
      const kind = battle.kind;
      const floor = Math.min(17, run.floor + 1);
      const xpGain = kind === 'boss' ? 5 : kind === 'elite' ? 3 : 1;
      await grantXp(xpGain);
      let gold = 10 + rand(11);
      if (kind === 'elite') gold = 25 + rand(11);
      if (kind === 'boss') gold = 95 + rand(11);
      run.player.gold += gold;
      lastRewardGold = gold;
      if (run.player.school === 'challenger' && kind === 'elite') {
        const p = run.player;
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.05));
        p.mp = Math.min(p.maxMp, p.mp + Math.round(p.maxMp * 0.05));
        const choices = [
          { id: 'hp', apply: () => { p.maxHp += 8; p.hp += 8; } },
          { id: 'mp', apply: () => { p.maxMp += 6; p.mp += 6; } },
          { id: 'atk', apply: () => { p.atk += 1; } },
          { id: 'def', apply: () => { p.baseShield += 1; } },
          { id: 'gold', apply: () => { p.gold += 150; } },
        ].filter((x) => !p.challengerTaken[x.id]);
        if (choices.length) {
          const pick = rng.pick(choices);
          p.challengerTaken[pick.id] = true;
          pick.apply();
          toast('挑战者奖励：' + ({ hp: '最大生命 +8', mp: '最大魔力 +6', atk: '攻击 +1', def: '防御 +1', gold: '金币 +150' })[pick.id]);
        }
      }
      run.kills += 1;
      if (C.hasRelic(run.player, 'blood_devourer')) {
        run.player.maxHp += 1;
        run.player.hp += 1;
        if (run.player.maxHp >= 100 && !run.player.bloodAtkBonus) {
          run.player.bloodAtkBonus = true;
          run.player.atk += 1;
          toast('血嗜者：最大生命达到 100，攻击力 +1。');
        }
        if (run.player.maxHp >= 100) run.player.bloodAtkBonus = true;
      }
      if (C.hasRelic(run.player, 'magic_body')) {
        run.player.maxMp += 1;
        run.player.mp += 1;
      }
      if (C.hasRelic(run.player, 'magic_body') && run.player.maxMp >= 60 && !run.player.magicBodyAtk) {
        run.player.magicBodyAtk = true;
        run.player.atk += 1;
        toast('亲魔体质：最大魔力达到 60，攻击力 +1。');
      }
      save.stats.kills = (save.stats.kills || 0) + 1;
      persist();
      Audio.play('coin');
      if (kind === 'boss') {
        pendingBossEnd = true;
        openReward('boss', 'echo');
        return;
      }
      if (kind === 'elite' && run.extraEchoReward) {
        run.extraEchoReward = false;
        pendingEchoReward = true;
      }
      openReward(kind, kind === 'elite' ? 'echo' : 'normal');
    } else {
      Audio.play('defeat');
      await sleep(900);
      if (battle && battle.test) {
        goTitle();
        toast('测试结束。');
        return;
      }
      showEnd(false);
    }
  }

  /* -------------------------------------------------------------- rewards */
  function openReward(kind, mode) {
    busy = false;
    rewardMode = mode || 'normal';
    rewardCards = C.genRewards(run.player, Math.min(17, run.floor + 1), rng, {
      elite: kind === 'elite',
      echo: rewardMode === 'echo' || kind === 'boss',
      level: run.level || 1,
    });
    selectedReward = -1;
    renderReward();
    $('#reward-gold').textContent = '+' + lastRewardGold + ' 金币';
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
    const spellsBefore = run.player.spells.slice();
    const res = C.applyCard(run.player, card);
    run.player.spells.forEach((id) => { if (spellsBefore.indexOf(id) === -1) addCodex(id); });
    if (!res.ok) {
      busy = false;
      toast('这件东西已经无法再被带走。');
      return;
    }
    if (card.kind === 'relic') recordItem('relic', card.ref);
    if (card.kind === 'essence') recordItem('essence', card.ref);
    if (card.kind === 'spell') {
      addCodex(card.ref);
      Audio.play('magic');
      toast('获得：' + card.name);
      persist();
      showLearn(card.ref, () => {
        busy = false;
        afterReward();
      });
      return;
    }
    Audio.play(card.kind === 'relic' ? 'level' : 'heal');
    toast('获得：' + card.name);
    persist();
    setTimeout(() => {
      busy = false;
      afterReward();
    }, 260);
  }
  function afterReward() {
    if (pendingEchoReward) {
      pendingEchoReward = false;
      openReward('elite', 'echo');
      toast('竞技场额外奖励：再选一件回响道具。');
      return;
    }
    if (pendingBossEnd) {
      pendingBossEnd = false;
      showEnd(true);
      return;
    }
    advanceNode();
  }
  function skipReward() {
    if (busy) return;
    busy = true;
    run.shards += 15;
    toast('你放弃了战利品，拾起 15 枚回响碎片。');
    Audio.play('coin');
    setTimeout(() => {
      busy = false;
      afterReward();
    }, 200);
  }

  /* -------------------------------------------------------------- shop */
  const SHOP_REFRESH_COSTS = [20, 50, 100];

  function enterShop() {
    shopRefreshCount = 0;
    shopState = C.genShop(run.player, run.level || 1, rng);
    busy = false;
    renderShop();
    showScreen('shop');
    Audio.play('open');
  }

  function refreshShop() {
    if (!run) return;
    const cost = SHOP_REFRESH_COSTS[shopRefreshCount];
    if (cost == null) {
      toast('黑市已经不愿再翻找新的货物了。');
      return;
    }
    if (run.player.gold < cost) {
      toast('金币不足，刷新需要 ' + cost + ' 金币。');
      Audio.play('back');
      return;
    }
    run.player.gold -= cost;
    shopRefreshCount += 1;
    shopState = C.genShop(run.player, run.level || 1, rng);
    Audio.play('coin');
    renderShop();
    syncBindings();
    toast('商品已刷新，花费 ' + cost + ' 金币。');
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
            ? '<span class="btn btn-small btn-ghost" style="opacity:.5">已售出</span>'
            : '<button class="btn btn-small ' + (afford ? 'btn-primary' : '') + '" data-buy="' + i + '" ' + (afford ? '' : 'disabled') + '>购买</button>') +
          '</div>'
        );
      })
      .join('');
    const cost = SHOP_REFRESH_COSTS[shopRefreshCount];
    const btn = $('#refresh-shop');
    if (btn) {
      btn.textContent = cost == null ? '已无新货' : '刷新商品（' + cost + ' 金币）';
      btn.disabled = cost == null || run.player.gold < cost;
    }
  }
  function buyShopItem(i) {
    if (!run || i < 0 || i >= shopState.length) return;
    const item = shopState[i];
    if (item.sold) return;
    if (run.player.gold < item.price) {
      toast('金币不足。');
      Audio.play('back');
      return;
    }
    run.player.gold -= item.price;
    if (item.kind === 'spell') {
      C.learnSpell(run.player, item.ref);
      addCodex(item.ref);
    } else if (item.kind === 'relic') {
      const before = run.player.spells.slice();
      C.addRelic(run.player, item.ref);
      run.player.spells.forEach((id) => { if (before.indexOf(id) === -1) addCodex(id); });
      recordItem('relic', item.ref);
    } else if (item.kind === 'heal') {
      run.player.hp = Math.min(run.player.maxHp, run.player.hp + Math.ceil(run.player.maxHp * 0.5));
    }
    item.sold = true;
    persist();
    Audio.play(item.kind === 'heal' ? 'heal' : 'coin');
    toast('获得：' + item.name);
    renderShop();
    syncBindings();
    if (item.kind === 'spell') showLearn(item.ref);
  }

  /* -------------------------------------------------------------- rest */
  function enterRest() {
    busy = false;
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
      msg = '你靠着石壁合上眼。恢复 ' + hp + ' 点生命与 ' + mp + ' 点魔力。';
      Audio.play('heal');
    } else if (kind === 'repair') {
      p.bonusDef = (p.bonusDef || 0) + 1;
      msg = '你修补了铠甲。本局防御力 +1。';
      Audio.play('level');
    } else {
      p.atk += 1;
      msg = '你磨快了刃口。本局攻击力 +1。';
      Audio.play('level');
    }
    $('#rest-options').classList.add('hidden');
    $('#rest-result').classList.remove('hidden');
    $('#rest-result p').textContent = msg;
    syncBindings();
  }

  /* -------------------------------------------------------------- magic / unknown */
  function enterMagicNode() {
    if (!run) return;
    busy = true;
    const p = run.player;
    const spell = C.pickLevelSpells(p, run.level || 1, 1, rng)[0];
    if (!spell) {
      toast('这里的符阵已经无法再教会你什么。');
      setTimeout(() => advanceNode(), 350);
      return;
    }
    C.learnSpell(p, spell.id);
    addCodex(spell.id);
    Audio.play('magic');
    toast('学会「' + spell.name + '」');
    showLearn(spell.id, () => {
      busy = false;
      advanceNode();
    });
  }

  let eventState = null;

  function eventDamage(amount) {
    const p = run.player;
    p.hp = Math.max(1, p.hp - Math.max(0, Math.round(amount)));
  }

  function eventHeal(hp, mp) {
    const p = run.player;
    if (hp) p.hp = Math.min(p.maxHp, p.hp + hp);
    if (mp) p.mp = Math.min(p.maxMp, p.mp + mp);
  }

  function gainRandomItem() {
    const p = run.player;
    const relics = C.RELIC_LIST.filter((r) => r.level === 'normal' && (r.repeatable || !C.hasRelic(p, r.id)));
    if (relics.length) {
      const rl = rng.pick(relics);
      const before = p.spells.slice();
      C.addRelic(p, rl.id);
      p.spells.forEach((id) => { if (before.indexOf(id) === -1) addCodex(id); });
      recordItem('relic', rl.id);
      return rl.name;
    }
    p.gold += 50;
    return '50 金币';
  }

  function enterUnknown() {
    if (!run) return;
    busy = true;
    const roll = rng.next() * 100;
    if (roll < 8) return showEvent('未知事件 · 篝火', '残烬还温着，似乎有人刚离开。要在这里休息吗？', 'rest');
    if (roll < 16) return showEvent('未知事件 · 商人', '一个背着货箱的影子从墙后探出头。要看看货吗？', 'merchant');
    if (roll < 26) return showEvent('未知事件 · 战斗', '阴影里传来甲片摩擦的声音。要迎战吗？', 'battle');
    if (roll < 31) return showEvent('未知事件 · 符阵', '墙上残留着一道未散的符阵。要尝试接受它吗？', 'magic');
    const event = rng.pick(EVENTS);
    return showEvent('未知事件', event.text, 'event', event);
  }

  function showEvent(title, desc, kind, event) {
    eventState = { title, desc, kind, event, result: null };
    $('#event-title').textContent = title;
    $('#event-desc').textContent = desc;
    $('#event-result').classList.add('hidden');
    $('#event-result').textContent = '';
    $('#event-join').classList.remove('hidden');
    $('#event-skip').classList.remove('hidden');
    $('#event-continue').classList.add('hidden');
    if (event && event.requiresGold && run.player.gold < event.requiresGold) {
      $('#event-join').disabled = true;
      $('#event-join').textContent = '金币不足';
    } else {
      $('#event-join').disabled = false;
      $('#event-join').textContent = '参与';
    }
    $('#event-overlay').classList.remove('hidden');
    Audio.play('open');
  }

  function showEventResult(text, after) {
    eventState.result = text;
    eventState.after = after || null;
    $('#event-result').textContent = text;
    $('#event-result').classList.remove('hidden');
    $('#event-join').classList.add('hidden');
    $('#event-skip').classList.add('hidden');
    $('#event-continue').classList.remove('hidden');
    syncBindings();
  }

  function eventJoin() {
    if (!eventState) return;
    const state = eventState;
    if (state.kind === 'rest') {
      closeEvent();
      enterRest();
      return;
    }
    if (state.kind === 'merchant') {
      closeEvent();
      enterShop();
      return;
    }
    if (state.kind === 'battle') {
      closeEvent();
      startBattle('battle');
      return;
    }
    if (state.kind === 'magic') {
      closeEvent();
      const spell = C.pickLevelSpells(run.player, run.level || 1, 1, rng)[0];
      if (!spell) {
        toast('符阵已经散尽。');
        advanceNode();
        return;
      }
      run.player.spells.push(spell.id);
      addCodex(spell.id);
      showLearn(spell.id, () => {
        busy = false;
        advanceNode();
      });
      return;
    }
    const text = state.event.apply();
    if (battle || !eventState) return;
    showEventResult(text, state.event.after);
  }

  function eventSkip() {
    if (!eventState) return;
    closeEvent();
    toast('你离开了这里。');
    advanceNode();
  }

  async function eventContinue() {
    const state = eventState;
    if (!state) return;
    const after = state.after;
    closeEvent();
    if (after) await after();
    if (battle) return;
    advanceNode();
  }

  function closeEvent() {
    $('#event-overlay').classList.add('hidden');
    eventState = null;
  }

  const EVENTS = [
    {
      text: '眼前出现了一口泉水，腐烂却没有臭味，传闻这是传说中的精灵之泉，你是否要饮下？',
      apply: () => {
        const gain = run.level || 1;
        run.xp = (run.xp || 0) + gain;
        return '你饮下了泉水，甘甜美味。获得 ' + gain + ' 点经验。';
      },
      after: () => grantXp(0),
    },
    {
      text: '一个被半埋在碎石中的铁皮宝箱，锁孔周围布满了暗红色的锈迹，似乎很久没人动过了。',
      apply: () => '这是真正的宝箱，获得随机道具：' + gainRandomItem() + '。',
    },
    {
      text: '一个被半埋在碎石中的铁皮宝箱，锁孔周围布满了暗红色的锈迹，似乎很久没人动过了。',
      apply: () => {
        const damage = Math.round(run.player.maxHp * 0.05);
        eventDamage(damage);
        return '触发毒箭陷阱，HP 扣除 ' + damage + ' 点。';
      },
    },
    {
      text: '眼前出现了一口泉水，干净透明却有些诡异，传闻这是传说中的精灵之泉，你是否要饮下？',
      apply: () => {
        const damage = Math.round(run.player.maxHp * 0.05);
        eventDamage(damage);
        return '你饮下了泉水，却越来越干渴，HP 扣除 ' + damage + ' 点。';
      },
    },
    {
      text: '一口泉眼里涌出猩红色的液体，散发着微甜的铁锈味，旁边刻着“以血换力”的字样。',
      apply: () => {
        const p = run.player;
        const loss = Math.round(p.maxHp * 0.1);
        p.maxHp = Math.max(1, p.maxHp - loss);
        p.hp = Math.max(1, Math.min(p.hp, p.maxHp));
        p.atk += 2;
        return '当前血量和最大血量减少 ' + loss + '，攻击力永久 +2。';
      },
    },
    {
      text: '一尊断裂的重装骑士雕像，它的胸口护甲似乎能拆下来。',
      apply: () => {
        run.player.bonusDef = (run.player.bonusDef || 0) + 1;
        eventDamage(5);
        return '防御力 +1，但触发机关，HP 扣除 5 点。';
      },
    },
    {
      text: '地面裂开一道深不见底的缝隙，底下闪烁着微弱的金光，似乎在诱惑你跳下去。',
      apply: () => {
        if (rng.chance(0.7)) {
          eventHeal(10, 10);
          return '成功拿到宝物，获得 10 点 MP 回复，HP 恢复 10 点。';
        }
        eventDamage(15);
        return '摔伤，HP 扣除 15 点。';
      },
    },
    {
      text: '一块悬浮在半空的石板，上面画着复杂的魔法阵轨迹，散发着幽蓝色的光芒。',
      apply: () => {
        const spell = C.pickLevelSpells(run.player, run.level || 1, 1, rng)[0];
        if (!spell) return '石板上的轨迹已经模糊，什么也没有留下。';
        run.player.spells.push(spell.id);
        addCodex(spell.id);
        run.player.maxMp = Math.max(1, run.player.maxMp - 3);
        run.player.mp = Math.min(run.player.mp, run.player.maxMp);
        return '解锁新魔法「' + spell.name + '」，但 MP 上限 -3。';
      },
    },
    {
      text: '一个瑟瑟发抖的学徒躲在角落，他手里紧紧攥着一张法术卷轴，祈求你带他离开这里。',
      apply: () => {
        eventHeal(10, 10);
        return '你救下了他，MP 恢复 10 点，并恢复 10 点 HP。';
      },
    },
    {
      text: '桌上摆满五颜六色的药剂，但你分不清哪些是毒药，哪些是补品。',
      apply: () => {
        const roll = rng.next();
        const p = run.player;
        if (roll < 0.25) {
          p.atk += 1;
          return '你喝下红色药剂：攻击力 +1。';
        }
        if (roll < 0.5) {
          p.maxMp += 5;
          p.mp += 5;
          return '你喝下蓝色药剂：MP 上限 +5。';
        }
        if (roll < 0.75) {
          p.maxHp += 8;
          p.hp += 8;
          return '你喝下绿色药剂：HP 上限 +8。';
        }
        p.bonusDef = (p.bonusDef || 0) + 1;
        return '你喝下黄色药剂：防御力 +1。';
      },
    },
    {
      text: '墙壁上有着无数道劈砍的痕迹，隐约能感受到前人的战意。',
      apply: () => {
        const p = run.player;
        if (p.atk >= 15) {
          run.weakHint = 1;
          return '你观察剑痕，获得物理弱点提示：下一场战斗开场显示敌方弱点。';
        }
        const damage = Math.round(p.hp * 0.1);
        eventDamage(damage);
        return '你盲目模仿，HP 扣除当前 10%（' + damage + ' 点）。';
      },
    },
    {
      text: '地上有一摊金币。',
      apply: () => {
        run.player.gold += 50;
        return '你获得了 50 金币。';
      },
    },
    {
      text: '一座竞技场，里面全是强大的怪物。',
      apply: () => {
        run.extraEchoReward = true;
        closeEvent();
        startBattle('elite');
        return '';
      },
    },
    {
      text: '你遇到了流浪的美食家，他愿意为你制作可口的美食，但是需要你花钱。（需要 30 金币）',
      requiresGold: 30,
      apply: () => {
        run.player.gold -= 30;
        run.player.maxHp += 5;
        run.player.hp += 5;
        run.player.maxMp += 3;
        run.player.mp += 3;
        return '你吃下美食：最大血量 +5，最大 MP +3。';
      },
    },
  ];

  /* -------------------------------------------------------------- chest */
  function enterChest() {
    busy = false;
    chestOpened = false;
    $('#chest-art').classList.remove('open');
    $('#loot-list').innerHTML = '';
    $('#loot-list').classList.add('hidden');
    $('#open-chest-btn').classList.remove('hidden');
    $('#leave-chest-btn').classList.add('hidden');
    $('#chest-lede').textContent = '锁扣一碰就碎。里面似乎还有东西。';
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
      const pool = C.RELIC_LIST.filter((r) => r.level === 'normal' && (r.repeatable || !C.hasRelic(p, r.id)));
      if (pool.length) {
        const relic = rng.pick(pool);
        C.addRelic(p, relic.id);
        recordItem('relic', relic.id);
        lines.push('<div class="loot-line">' + icon(relic.icon) + '<b>' + relic.name + '</b><span>普通道具</span></div>');
        Audio.play('level');
      }
    }
    $('#loot-list').innerHTML = lines.join('');
    $('#loot-list').classList.remove('hidden');
    $('#chest-art').classList.add('open');
    $('#open-chest-btn').classList.add('hidden');
    $('#leave-chest-btn').classList.remove('hidden');
    $('#chest-lede').textContent = '箱底只剩灰尘，但你的行囊重了一些。';
    Audio.play('coin');
    syncBindings();
    persist();
  }

  /* -------------------------------------------------------------- end */
  function showEnd(win) {
    if (!run || screenName === 'end') return;
    clearRunSnapshot();
    if (win) {
      run.shards += C.shardsForNode('boss', 17) + 25;
      save.stats.wins = (save.stats.wins || 0) + 1;
      save.stats.bestFloor = 17;
    } else {
      save.stats.bestFloor = Math.max(save.stats.bestFloor || 0, Math.min(17, run.floor + 1));
    }
    save.shards += run.shards;
    persist();
    const end = $('#screen-end');
    end.classList.toggle('win', !!win);
    $('#end-mark').innerHTML = icon(win ? 'trophy' : 'skull');
    $('#end-kicker').textContent = win ? 'ECHO RESTORED' : 'RUN ENDED';
    $('#end-title').textContent = win ? '回响平息' : '回响断裂';
    $('#end-copy').textContent = win
      ? '你走完了这段路。王座上的回响终于停下——但地牢深处，还有更轻的声音在等待。'
      : '你的名字没有留在地牢里，只有刃上的缺口记得你来过。下一次，你会走得更深。';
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
    const specialViews = battle.player.visibleViews || 0;
    if (sp.tier === 'ultimate') {
      if (specialViews > 0) return { allowed: true, remaining: specialViews, free: false, special: true };
      return { allowed: false, remaining: 0, free: false, reason: 'ultimate' };
    }
    if (sp.tier !== 'advanced') return { allowed: true, remaining: Infinity, free: true };
    const used = (run.spellViews && run.spellViews[sp.id]) || 0;
    const remaining = Math.max(0, C.ADVANCED_VIEW_LIMIT - used);
    if (remaining <= 0 && specialViews > 0) return { allowed: true, remaining: specialViews, free: false, special: true };
    return { allowed: remaining > 0, remaining, free: false };
  }
  function openMagic() {
    if (!canAct() || !$('#spell-overlay').classList.contains('hidden')) return;
    if (battle.player.statuses.confusion > 0) {
      toast('混乱：无法使用魔法。');
      Audio.play('back');
      return;
    }
    if (battle.player.magicLocked) {
      toast('绝对禁魔：这个回合无法使用魔法。');
      Audio.play('back');
      return;
    }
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
  function placeSpellInfo() {
    const info = $('#spell-info');
    const list = $('#spell-list');
    if (!info || !list) return;
    if (info.parentElement) info.parentElement.removeChild(info);
    const active = list.querySelector('.spell-tab.on');
    if (active) active.insertAdjacentElement('afterend', info);
    else list.appendChild(info);
  }
  function buildSpellList() {
    if (!battle) return;
    const p = battle.player;
    const info = $('#spell-info');
    const refBtn = $('#reference-btn');
    if (info) info.remove();
    if (refBtn) refBtn.remove();
    const known = C.SPELL_LIST.filter((sp) => p.spells.indexOf(sp.id) !== -1);
    $('#spell-list').innerHTML = known
      .map((sp) => {
        const id = sp.id;
        const afford = p.mp >= sp.mp;
        const tier = C.MAGIC_TIERS[sp.tier] || C.MAGIC_TIERS.basic;
        return (
          '<button class="spell-tab ' + (magicState.spellId === id ? 'on' : '') + ' ' + (afford ? '' : 'unaffordable') + ' tier-' + sp.tier + '" data-spell="' + id + '" style="--accent:' + sp.color + '">' +
          icon(sp.icon) + '<b>' + sp.name + '</b><i class="tab-tier">' + tier.label + '</i><span>' + sp.mp + ' MP</span></button>'
        );
      })
      .join('');
    if (info) {
      const active = $('#spell-list').querySelector('.spell-tab.on');
      if (active) active.insertAdjacentElement('afterend', info);
      else $('#spell-list').appendChild(info);
      if (refBtn) info.insertAdjacentElement('afterend', refBtn);
    } else if (refBtn) {
      $('#spell-list').appendChild(refBtn);
    }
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
    if (v.test) refText = magicState.reference ? '隐藏符阵' : '查看符阵（测试不限次数）';
    else if (v.special) refText = magicState.reference ? '隐藏符阵' : '特殊查看（剩余 ' + v.remaining + ' 次）';
    else if (sp.tier === 'advanced') refText = magicState.reference ? '隐藏符阵' : '查看符阵（剩余 ' + v.remaining + ' 次）';
    else if (sp.tier === 'ultimate') refText = '战斗中无法查看符阵';
    $('#reference-btn').textContent = refText;
    $('#reference-btn').disabled = !v.allowed && !magicState.reference;
    $('#confirm-stroke-btn').disabled = magicState.current.length < 2;
    $('#undo-btn').disabled = magicState.current.length === 0 && magicState.strokes.length === 0;
    $('#cast-btn').disabled = pointCount() < 2 || p.mp < sp.mp;
    $('#cast-btn').textContent = p.mp < sp.mp ? '魔力不足' : '施放';
    $('#stroke-indicator').textContent = '已定笔 ' + magicState.strokes.length + (magicState.current.length ? ' · 当前 1 笔' : '');
  }
  function renderSpellInfo() {
    if (!magicState || !battle) return;
    const sp = C.SPELLS[magicState.spellId];
    const p = battle.player;
    const tier = C.MAGIC_TIERS[sp.tier] || C.MAGIC_TIERS.basic;
    const categoryLabel = { attack: '攻击魔法', status: '状态魔法', defense: '防御魔法' }[sp.category] || '魔法';
    const v = viewState(sp);
    $('#spell-mp').textContent = sp.mp;
    $('#spell-info').style.setProperty('--accent', sp.color);
    let refNote = '基础魔法：可随时查看符阵。';
    if (v.test) refNote = '测试关卡：所有符阵均可查看，不限次数。';
    else if (v.special) refNote = '可视之眼：还可进行 ' + v.remaining + ' 次特殊查看。';
    else if (sp.tier === 'advanced') refNote = '高级魔法：本局战斗中还可查看 ' + v.remaining + ' 次。';
    else if (sp.tier === 'ultimate') refNote = '终极魔法：战斗中不可查看符阵。';
    $('#spell-info').innerHTML =
      '<div class="spell-tier-line"><b style="color:' + sp.color + '">' + sp.name + '</b>' +
      '<span class="spell-tier ' + sp.tier + '">' + tier.label + '</span>' +
      '<span class="spell-tier">' + categoryLabel + '</span></div>' +
      '<p>' + sp.desc + '</p>' +
      (sp.flavor ? '<em>「' + sp.flavor + '」</em>' : '') +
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
      toast('先滑过至少两个光点。');
      return;
    }
    const sp = C.SPELLS[magicState.spellId];
    if (battle.player.mp < sp.mp) {
      toast('魔力不足。');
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
      toast(res.reason === 'once' ? '这场战斗已经使用过。' : res.reason === 'hp' ? '生命不足，无法支付代价。' : res.reason === 'silence' ? '绝对禁魔：这个回合无法使用魔法。' : '魔力不足。');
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
    shields.forEach((shield) => showFloat('+' + shield.amount + ' 盾', 'player', 'shield'));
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
    if (extraEv) showFloat('额外行动 ' + extraEv.amount, 'player', 'shield');
    const permMp = res.events.find((ev) => ev.type === 'permMp');
    if (permMp) {
      save.permMp = (save.permMp || 0) + permMp.amount;
      battle.player.maxMp += permMp.amount;
      persist();
      showFloat('最大魔力 +' + permMp.amount, 'player', 'shield');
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
    showBanner('符阵崩解', '魔力消散 · 这个回合被浪费了', 'enemy', 1300);
    Audio.play('fail');
    setTicker(res.logs.length ? res.logs[0] : '符阵崩解。', 'bad');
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
          toast('战斗中无法查看图鉴。');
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
        confirmModal('擦除回响？', '所有碎片、铭刻与图鉴都会消失。这个动作无法撤销。', '确认擦除', () => {
          save = C.defaultSave();
          save.seenIntro = true;
          ensureCodex();
          persist();
          applySettings();
          renderTitle();
          closeModal();
          goTitle();
          toast('回响已被擦除。');
        });
        break;
      case 'battle-menu':
        if (busy) return;
        if (!run) {
          goTitle();
          break;
        }
        openPauseMenu();
        break;
      case 'pause-run':
        pauseRun();
        break;
      case 'abandon-run':
        if (busy) return;
        if (!run) {
          goTitle();
          break;
        }
        confirmModal(
          '离开这局？',
          '已获得的 ' + run.shards + ' 枚回响碎片会保留。放弃后需要从第一层重新开始。',
          '放弃本局',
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
        if (sp.tier === 'ultimate' && !v.test && !v.allowed) {
          toast('终极魔法的符阵无法在战斗中查看。');
          return;
        }
        if (!v.allowed) {
          toast('这道高级符阵的记忆已经耗尽了。');
          return;
        }
        if (v.special && !v.test) {
          battle.player.visibleViews = Math.max(0, battle.player.visibleViews - 1);
        } else if (sp.tier === 'advanced' && !v.test) {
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
      case 'starter-confirm':
        confirmStarterSpells();
        break;
      case 'school-confirm':
        confirmSchool();
        break;
      case 'continue-run':
        continueRun();
        break;
      case 'enemy-info':
        openEnemyInfo();
        break;
      case 'player-info':
        openPlayerInfo();
        break;
      case 'close-detail':
        $('#detail-overlay').classList.add('hidden');
        break;
      case 'update-notes':
        openNotes();
        break;
      case 'close-notes':
        $('#notes-overlay').classList.add('hidden');
        break;
      case 'refresh-shop':
        refreshShop();
        break;
      case 'event-join':
        eventJoin();
        break;
      case 'event-skip':
        eventSkip();
        break;
      case 'event-continue':
        eventContinue();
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
      const school = e.target.closest('[data-school]');
      if (school) {
        chooseSchool(school.dataset.school);
        return;
      }
      const starter = e.target.closest('[data-starter]');
      if (starter) {
        toggleStarterSpell(starter.dataset.starter);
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
      const itemFilterEl = e.target.closest('[data-item-filter]');
      if (itemFilterEl) {
        itemFilter = itemFilterEl.dataset.itemFilter;
        renderCodex();
        Audio.play('ui');
        return;
      }
      const codexFilterEl = e.target.closest('[data-codex-filter]');
      if (codexFilterEl) {
        codexFilter = codexFilterEl.dataset.codexFilter;
        renderCodex();
        Audio.play('ui');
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
      upgrades: { hp: 1, mp: 1, atk: 1, shield: 1, school: 0 },
      codex: Object.keys(C.SPELLS),
      bestiary: {
        skeleton_swordsman: { seen: true, weaknesses: { sweep: true }, intents: { slash: true, guard: true, mend: true } },
        corrupted_slime: { seen: true, weaknesses: { magic: true }, intents: { corrode: true, weaken: true, ooze: true } },
      },
      items: { relics: { giant_shield: true, sharp_will: true }, essences: {} },
      settings: { shake: true, volume: 0.7 },
      stats: { runs: 4, wins: 0, bestFloor: 5, kills: 12 },
      seenIntro: true,
    });
    const p = C.newPlayer(save);
    p.hp = Math.round(p.maxHp * 0.68);
    p.mp = Math.round(p.maxMp * 0.8);
    p.gold = 57;
    p.spells = ['heal', 'fireball', 'frost', 'inferno', 'meteor'];
    C.addRelic(p, 'giant_shield');
    C.addRelic(p, 'sharp_will');
    run = { player: p, map: C.genMap(rng), floor: 2, level: 2, xp: 0, lane: 1, path: [0, 1], reachable: [0, 1, 2], shards: 26, kills: 3, cleared: ['battle', 'rest', 'elite'], spellViews: {}, node: null };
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
        rewardCards = C.genRewards(p, 4, rng, { elite: true, level: 4 });
        lastRewardGold = 30;
        selectedReward = 0;
        renderReward();
        $('#reward-gold').textContent = '+30 金币';
        showScreen('reward');
      }, 80);
    } else if (demo === 'codex') {
      const tab = params.get('tab');
      if (tab === 'monster' || tab === 'item' || tab === 'spell' || tab === 'term') codexTab = tab;
      openSheet('codex');
    } else if (demo === 'shrine') {
      openSheet('shrine');
    } else if (demo === 'shop') {
      run.floor = 4;
      run.node = { type: 'shop' };
      p.gold = 300;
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
      enterUnknown,
      enterMagicNode,
      enterMapNode,
      renderMap,
      renderCodex,
      EVENTS,
      advanceNode,
      pauseRun,
      continueRun,
      saveRunSnapshot,
      loadRunSnapshot,
      get busy() { return busy; },
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

