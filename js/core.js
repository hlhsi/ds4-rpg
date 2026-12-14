/*
 * Pixel Blade: Echo — core rules.
 * Pure(ish) game logic, usable from the browser (window.PBE_CORE) and Node (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PBE_CORE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.0.0';

  /* ------------------------------------------------------------------ rng */
  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const rng = {
      next,
      int: (n) => Math.floor(next() * n),
      range: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      chance: (p) => next() < p,
      shuffle(arr) {
        const out = arr.slice();
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          const t = out[i];
          out[i] = out[j];
          out[j] = t;
        }
        return out;
      },
    };
    return rng;
  }

  /* ----------------------------------------------------------------- data */
  const ATTACKS = [
    { id: 'left', name: '左劈', short: '左劈', key: '1', desc: '自左上斜斩而下', angle: -1 },
    { id: 'right', name: '右砍', short: '右砍', key: '2', desc: '自右上反手斜斩', angle: 1 },
    { id: 'thrust', name: '刺', short: '刺', key: '3', desc: '正面突刺，专破甲隙', angle: 0 },
    { id: 'chop', name: '砍', short: '砍', key: '4', desc: '自上而下垂直劈落', angle: 0 },
    { id: 'sweep', name: '横斩', short: '横斩', key: '5', desc: '自左向右横扫', angle: 0 },
  ];
  const ATTACK_MAP = {};
  ATTACKS.forEach((a) => (ATTACK_MAP[a.id] = a));

  const SPELLS = {
    heal: {
      id: 'heal',
      name: '治疗',
      tier: 'basic',
      category: 'status',
      mp: 12,
      kind: 'heal',
      healPct: 0.1,
      healFlat: 3,
      color: '#7df0b4',
      icon: 'heal',
      pattern: [[1, 1], [2, 2], [1, 2], [2, 1], [1, 1]],
      desc: '恢复最大生命 10% + 3 点生命。',
      flavor: '伤口在微光中闭合，留下淡淡的回响。',
    },
    fireball: {
      id: 'fireball',
      name: '火球',
      tier: 'basic',
      category: 'attack',
      mp: 15,
      kind: 'damage',
      power: 2.0,
      color: '#ff9a5c',
      icon: 'fire',
      pattern: [[0, 3], [1, 3], [1, 2], [2, 2], [2, 1], [3, 1]],
      desc: '造成攻击力 ×200% 的伤害。',
      flavor: '一点火星，沿着指尖的轨迹长成烈日。',
    },
    frost: {
      id: 'frost',
      name: '冰锥',
      tier: 'basic',
      category: 'attack',
      mp: 10,
      kind: 'damage',
      power: 0.7,
      debuffPct: 0.1,
      debuffTurns: 2,
      color: '#8fd8ff',
      icon: 'frost',
      pattern: [[3, 0], [2, 0], [1, 0], [0, 0], [0, 1], [0, 2], [0, 3]],
      desc: '造成攻击力 ×70% 的伤害，并使敌人攻击降低 10%，持续 2 回合。',
      flavor: '寒气顺着轨迹凝结，像一句未说完的话。',
    },
    thunder: {
      id: 'thunder',
      name: '雷击',
      tier: 'basic',
      category: 'attack',
      mp: 15,
      kind: 'damage',
      power: 1.5,
      pierce: true,
      color: '#ffe479',
      icon: 'bolt',
      pattern: [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]],
      desc: '造成攻击力 ×150% 的伤害，无视敌方护盾。',
      flavor: '雷声比光更晚抵达，但从不缺席。',
    },
    ward: {
      id: 'ward',
      name: '护盾术',
      tier: 'basic',
      category: 'defense',
      mp: 8,
      kind: 'shield',
      defPower: 2.0,
      color: '#9fb7ff',
      icon: 'shield',
      pattern: [[0, 1], [1, 0], [2, 1], [1, 2], [0, 1]],
      desc: '获得防御力 ×200% 的护盾，持续到下一次敌方行动结束。',
      flavor: '无形的墙，由四个字组成：不退。',
    },
    drain: {
      id: 'drain',
      name: '汲取',
      tier: 'basic',
      category: 'attack',
      mp: 12,
      kind: 'drain',
      power: 1.0,
      drainPct: 0.5,
      color: '#d79bff',
      icon: 'drain',
      pattern: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]],
      desc: '造成攻击力 ×100% 的伤害，并恢复攻击力 ×50% 的生命。',
      flavor: '借来的生命，终究要还——但不是现在。',
    },
    inferno: {
      id: 'inferno',
      name: '炎爆',
      tier: 'advanced',
      category: 'attack',
      mp: 25,
      kind: 'damage',
      power: 3.5,
      color: '#ff6b4a',
      icon: 'fire',
      pattern: [[0, 3], [0, 2], [1, 2], [1, 1], [2, 1], [2, 0], [3, 0], [3, 1]],
      desc: '造成攻击力 ×350% 的伤害。',
      flavor: '火不是烧起来的，是被想起来的。',
    },
    sanctuary: {
      id: 'sanctuary',
      name: '圣域',
      tier: 'advanced',
      category: 'defense',
      mp: 16,
      kind: 'shield',
      defPower: 3.5,
      color: '#ffd98a',
      icon: 'shield',
      pattern: [[1, 0], [2, 0], [3, 1], [2, 2], [1, 2], [0, 1], [1, 0]],
      desc: '获得防御力 ×350% 的护盾，持续到下一次敌方行动结束。',
      flavor: '把脚下的方寸，画成一座城。',
    },
    meteor: {
      id: 'meteor',
      name: '陨星',
      tier: 'ultimate',
      category: 'attack',
      mp: 35,
      kind: 'damage',
      power: 6.0,
      pierce: true,
      color: '#ff5b7f',
      icon: 'fire',
      pattern: [[0, 3], [1, 2], [2, 1], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3]],
      desc: '造成攻击力 ×600% 的伤害，无视敌方护盾。',
      flavor: '抬头的时候，天已经黑了。',
    },
    shengyu: {
      id: 'shengyu',
      name: '圣愈',
      tier: 'advanced',
      category: 'status',
      mp: 30,
      kind: 'regen',
      healPct: 0.15,
      turns: 3,
      once: true,
      color: '#8dffb0',
      icon: 'heal',
      strokes: [
        [[0, 0], [0, 1], [1, 2], [1, 3]],
        [[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]],
        [[3, 0], [3, 1], [2, 2], [2, 3]],
      ],
      desc: '每回合恢复 15% 最大生命，持续 3 回合；每场战斗只能使用一次。',
      flavor: '',
    },
    timesand: {
      id: 'timesand',
      name: '时之沙',
      tier: 'ultimate',
      category: 'status',
      mp: 30,
      kind: 'extraActions',
      extra: 2,
      color: '#ffd27a',
      icon: 'spark',
      strokes: [
        [[0, 0], [0, 1], [0, 2], [0, 3]],
        [[3, 0], [3, 1], [3, 2], [3, 3]],
        [[1, 0], [1, 1], [1, 2], [1, 3]],
        [[2, 0], [2, 1], [2, 2], [2, 3]],
        [[1, 0], [2, 0]],
        [[1, 1], [2, 1]],
        [[1, 3], [2, 3]],
        [[1, 1], [2, 2]],
        [[2, 1], [1, 2]],
      ],
      desc: '本回合额外获得 2 次行动。',
      flavor: '',
    },
    blood: {
      id: 'blood',
      name: '血液转化',
      tier: 'basic',
      category: 'status',
      mp: 0,
      kind: 'bloodMp',
      hpPct: 0.1,
      mpPct: 0.1,
      color: '#ff6b7f',
      icon: 'drop',
      pattern: [[0, 2], [1, 1], [2, 2], [3, 1]],
      desc: '消耗 10% 最大生命，获得 10% 最大魔力。',
      flavor: '',
    },
    triple: {
      id: 'triple',
      name: '三连刺',
      tier: 'advanced',
      category: 'attack',
      mp: 28,
      kind: 'damage',
      power: 1.0,
      hits: 3,
      attackType: 'thrust',
      color: '#e0a1ff',
      icon: 'blade',
      strokes: [
        [[0, 1], [1, 0], [2, 1]],
        [[0, 1], [1, 1], [2, 1]],
        [[0, 1], [0, 2], [0, 3]],
        [[1, 1], [1, 2], [1, 3]],
        [[2, 1], [2, 2], [2, 3]],
      ],
      desc: '造成三次刺攻击；若敌人弱点为刺，每次命中都可触发，最多 3 次。',
      flavor: '',
    },
    counter: {
      id: 'counter',
      name: '反击',
      tier: 'advanced',
      category: 'status',
      mp: 18,
      kind: 'counter',
      counterPct: 0.1,
      counterFlat: 3,
      color: '#ffb36b',
      icon: 'shield',
      strokes: [
        [[0, 2], [1, 2], [2, 2], [3, 2]],
        [[0, 2], [1, 1], [2, 2]],
        [[3, 2], [2, 1], [1, 2]],
      ],
      desc: '获得攻击力 10% + 3 点反击；敌人攻击你时受到等量伤害。',
      flavor: '',
    },
    cleave: {
      id: 'cleave',
      name: '横劈',
      tier: 'basic',
      category: 'attack',
      mp: 12,
      kind: 'damage',
      power: 1.5,
      attackType: 'sweep',
      color: '#ffd166',
      icon: 'blade',
      strokes: [
        [[0, 2], [1, 2], [2, 2], [3, 2]],
        [[1, 1], [0, 2]],
        [[0, 2], [1, 3]],
      ],
      desc: '造成攻击力 150% 的伤害；按横斩判定，可触发横斩弱点。',
      flavor: '',
    },
    thunderstorm: {
      id: 'thunderstorm',
      name: '雷霆万钧',
      tier: 'advanced',
      category: 'attack',
      mp: 22,
      kind: 'damage',
      power: 2.5,
      pierce: true,
      color: '#ffe479',
      icon: 'bolt',
      strokes: [
        [[1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3]],
        [[3, 0], [2, 1], [3, 1], [2, 2], [3, 2], [2, 3]],
      ],
      desc: '造成攻击力 ×250% 的伤害，无视敌方护盾。',
      flavor: '',
    },
    judgment: {
      id: 'judgment',
      name: '裁决',
      tier: 'ultimate',
      category: 'attack',
      mp: 35,
      kind: 'damage',
      power: 5.0,
      attackType: 'chop',
      color: '#ffe6a8',
      icon: 'crown',
      strokes: [
        [[0, 0], [0, 1], [0, 2], [0, 3]],
        [[1, 0], [1, 1], [1, 2], [1, 3]],
        [[2, 0], [2, 1], [2, 2], [2, 3]],
        [[3, 0], [3, 1], [3, 2], [3, 3]],
      ],
      desc: '造成攻击力 500% 的伤害；按砍判定，可触发砍弱点。',
      flavor: '',
    },
    guardian: {
      id: 'guardian',
      name: '守御之术',
      tier: 'advanced',
      category: 'defense',
      mp: 20,
      kind: 'defenseBuff',
      shieldPct: 0.1,
      tempDefPct: 0.1,
      tempDefFlat: 1,
      color: '#9fb7ff',
      icon: 'shield',
      strokes: [
        [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0]],
        [[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]],
      ],
      desc: '获得 10% 最大生命护盾，并在本场战斗获得 10% 防御力 +1 的临时防御。',
      flavor: '',
    },
    eternal: {
      id: 'eternal',
      name: '永恒之盾',
      tier: 'ultimate',
      category: 'status',
      mp: 30,
      kind: 'eternalShield',
      color: '#8fe4ff',
      icon: 'shield',
      strokes: [
        [[1, 0], [0, 1], [1, 2], [2, 3], [3, 2], [2, 1], [1, 0]],
        [[2, 0], [3, 1], [2, 2], [1, 3], [0, 2], [1, 1], [2, 0]],
        [[1, 1], [2, 2]],
        [[2, 1], [1, 2]],
      ],
      desc: '每回合获得防御力 ×100% 的护盾，多次使用可以叠加。',
      flavor: '',
    },
    freeze: {
      id: 'freeze',
      name: '急冻',
      tier: 'ultimate',
      category: 'status',
      mp: 35,
      kind: 'freeze',
      atkDownPct: 0.25,
      once: true,
      color: '#9fe8ff',
      icon: 'frost',
      strokes: [
        [[0, 0], [1, 0], [2, 0]],
        [[0, 0], [0, 1], [0, 2]],
        [[3, 1], [3, 2], [3, 3]],
        [[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]],
        [[1, 3], [2, 3], [3, 3]],
      ],
      desc: '本场战斗敌人攻击力永久降低 25%；每场战斗只能使用一次。',
      flavor: '',
    },
    lifedrain: {
      id: 'lifedrain',
      name: '嗜魔',
      tier: 'basic',
      category: 'attack',
      mp: 15,
      kind: 'damage',
      power: 1.0,
      killMp: true,
      color: '#d79bff',
      icon: 'drain',
      strokes: [
        [[0, 2], [1, 1], [2, 0]],
        [[1, 3], [2, 2], [3, 1]],
      ],
      desc: '造成攻击力 100% 的伤害；若用此魔法击杀敌人，永久 +1 最大魔力。',
      flavor: '',
    },
  };
  const SPELL_LIST = Object.values(SPELLS).sort((a, b) => {
    const order = { basic: 0, advanced: 1, ultimate: 2 };
    return (order[a.tier] ?? 9) - (order[b.tier] ?? 9);
  });
  const MAGIC_TIERS = {
    basic: { id: 'basic', label: '基础', order: 0 },
    advanced: { id: 'advanced', label: '高级', order: 1 },
    ultimate: { id: 'ultimate', label: '终极', order: 2 },
  };
  const ADVANCED_VIEW_LIMIT = 3;

  const ITEM_LEVELS = {
    normal: { id: 'normal', label: '普通级别', order: 0 },
    echo: { id: 'echo', label: '回响级别', order: 1 },
    special: { id: 'special', label: '特殊级别', order: 2 },
  };
  const RELICS = {
    giant_shield: { id: 'giant_shield', name: '巨盾', level: 'normal', desc: '防御力 +1。', repeatable: false, icon: 'shield', color: '#9fb7ff' },
    whetstone: { id: 'whetstone', name: '磨刀石', level: 'normal', desc: '攻击力 +1。', repeatable: false, icon: 'blade', color: '#d9c7a0' },
    attack_essence: { id: 'attack_essence', name: '攻击精华', level: 'normal', desc: '物理攻击伤害 +2。', repeatable: false, icon: 'blade', color: '#ffb28a' },
    vamp_fang: { id: 'vamp_fang', name: '吸血之牙', level: 'normal', desc: '命中弱点时，回复最大生命 1% + 1 点生命。', repeatable: false, icon: 'fang', color: '#ff8a9a' },
    mana_fang: { id: 'mana_fang', name: '吸魔之刃', level: 'normal', desc: '命中弱点时，回复最大魔力 1% + 2 点魔力。', repeatable: false, icon: 'drain', color: '#8fd8ff' },
    life_essence: { id: 'life_essence', name: '生命精华', level: 'normal', desc: '每回合回复 1 点生命。', repeatable: false, icon: 'heart', color: '#ff8a9a' },
    mana_essence: { id: 'mana_essence', name: '魔力精华', level: 'normal', desc: '每回合回复 1 点魔力。', repeatable: false, icon: 'drop', color: '#8fd8ff' },
    expand_mp: { id: 'expand_mp', name: '扩容魔力', level: 'normal', desc: '最大魔力 +5，并回复 5 点魔力。', repeatable: true, icon: 'drop', color: '#8fd8ff' },
    expand_hp: { id: 'expand_hp', name: '扩容生命', level: 'normal', desc: '最大生命 +7，并回复 7 点生命。', repeatable: true, icon: 'heart', color: '#ff8a9a' },
    coin_pile: { id: 'coin_pile', name: '一小堆金币', level: 'normal', desc: '获得 100 金币。', repeatable: true, icon: 'coin', color: '#f5d27a' },
    steady: { id: 'steady', name: '稳固', level: 'normal', desc: '每场战斗开始，获得 2 × 防御力点护盾。', repeatable: false, icon: 'shield', color: '#9fb7ff' },
    blank_scroll: { id: 'blank_scroll', name: '空白卷轴', level: 'normal', desc: '随机获得一个基础魔法。', repeatable: false, icon: 'book', color: '#c7a4ff' },
    seer_eye: { id: 'seer_eye', name: '可视之眼', level: 'normal', desc: '获得 2 次特殊查看次数，用于查看高级/终极魔法阵图。', repeatable: true, icon: 'eye', color: '#f0c96a' },
    pandora_phys: { id: 'pandora_phys', name: '潘多拉魔盒-物', level: 'normal', desc: '50% 获得 2 个普通道具；50% 失去 1 点攻击与 1 点防御。', repeatable: false, icon: 'chest', color: '#c7a4ff' },
    pandora_magic: { id: 'pandora_magic', name: '潘多拉魔盒-法', level: 'normal', desc: '50% 失去 10% 最大生命与魔力；50% 获得 2 个随机魔法。', repeatable: false, icon: 'chest', color: '#8fd8ff' },
    rusty_greatsword: { id: 'rusty_greatsword', name: '破旧的重剑', level: 'normal', desc: '物理攻击力 +3；每次物理攻击命中后，自身受到 1 点反伤。', repeatable: false, icon: 'blade', color: '#d9a06a' },
    tactical_goggles: { id: 'tactical_goggles', name: '战术目镜', level: 'normal', desc: '每三场战斗开始时，直接显示敌人的一个弱点。', repeatable: false, icon: 'eye', color: '#8fd8ff' },
    frenzy_blade: { id: 'frenzy_blade', name: '狂乱之刃', level: 'normal', desc: '攻击力 +1；受到的伤害永久 +1。', repeatable: false, icon: 'blade', color: '#ff8a8a' },
    executioner_axe: { id: 'executioner_axe', name: '处决者之斧', level: 'normal', desc: '对生命低于 20% 的敌人，所有物理伤害 +30%。', repeatable: false, icon: 'blade', color: '#ff6a6a' },
    mana_siphon_crystal: { id: 'mana_siphon_crystal', name: '魔力虹吸水晶', level: 'normal', desc: '画符失败时，回复最大魔力 3% + 4 点魔力。', repeatable: false, icon: 'crystal', color: '#8fd8ff' },
    forbidden_scroll: { id: 'forbidden_scroll', name: '禁忌的知识卷轴', level: 'normal', desc: '最大生命 -10%，最大魔力 +10%。', repeatable: false, icon: 'book', color: '#c77dff' },
    vampire_teeth: { id: 'vampire_teeth', name: '吸血鬼的假牙', level: 'normal', desc: '每次物理攻击命中敌人，回复 1 点生命。', repeatable: false, icon: 'fang', color: '#ff8a9a' },
    ice_crystal: { id: 'ice_crystal', name: '冰冻魔晶', level: 'normal', desc: '每场战斗开始，敌人攻击力 -1，持续 3 回合。', repeatable: false, icon: 'frost', color: '#8fd8ff' },
    quintet_amulet: { id: 'quintet_amulet', name: '五重奏护符', level: 'normal', desc: '战斗中成功用遍五种物理攻击后，获得 3 回合全属性克制（物理 1.5 倍），每场一次。', repeatable: false, icon: 'oath', color: '#e0a1ff' },
    horizontal_blade: { id: 'horizontal_blade', name: '横刀', level: 'normal', desc: '「横斩」造成伤害时额外造成 20% 攻击力伤害。', repeatable: false, icon: 'blade', color: '#d9c7a0' },
    chop_horse: { id: 'chop_horse', name: '斩马', level: 'normal', desc: '你的「砍」等同于「右砍」；若敌人同时弱砍与右砍，会依次触发。', repeatable: false, icon: 'blade', color: '#d9c7a0' },
    shield_refine: { id: 'shield_refine', name: '护盾魔法精练', level: 'normal', desc: '使用防御魔法获得护盾时，额外获得 1 × 防御力点护盾。', repeatable: false, icon: 'shield', color: '#8fd8ff' },
    attack_refine: { id: 'attack_refine', name: '攻击魔法精练', level: 'normal', desc: '使用攻击魔法时，额外造成 30% 攻击力伤害。', repeatable: false, icon: 'magic', color: '#ff9a5c' },
    hell_contract: { id: 'hell_contract', name: '地狱契约', level: 'normal', desc: '每回合结束，你和敌人都受到 1% 最大生命伤害，无视护盾。', repeatable: false, icon: 'skull', color: '#ff6a6a' },
    creation_shard: { id: 'creation_shard', name: '造物碎片', level: 'normal', desc: '每回合结束，对敌人造成 1 点伤害。', repeatable: true, icon: 'crystal', color: '#c7a4ff' },
    dead_contract: { id: 'dead_contract', name: '亡者契约', level: 'normal', desc: '每场战斗开始，生命 -10、攻击 +3；生命 ≤10 时不触发。', repeatable: false, icon: 'skull', color: '#e0a1ff' },
    berserker_amulet: { id: 'berserker_amulet', name: '狂战士的护符', level: 'normal', desc: '生命低于 30% 时，所有物理攻击伤害 +20%。', repeatable: false, icon: 'fang', color: '#ff6a6a' },
    drunk: { id: 'drunk', name: '醉酒', level: 'normal', desc: '战斗开始获得 3 回合混乱，物理攻击力 +3。', repeatable: false, icon: 'ember', color: '#ffb86a' },
    small_counter: { id: 'small_counter', name: '小反击术', level: 'normal', desc: '获得 1 点反伤。', repeatable: false, icon: 'shield', color: '#ff8a8a' },
    overflow_energy: { id: 'overflow_energy', name: '溢出的能量', level: 'normal', desc: '回合结束时若护盾未被打破，剩余护盾转化为物理伤害；永固会被消耗。', repeatable: false, icon: 'crystal', color: '#8fd8ff' },
    defense_master: { id: 'defense_master', name: '防御魔法大成', level: 'normal', desc: '使用防御魔法获得护盾时，获得 1 回合永固。', repeatable: false, icon: 'shield', color: '#9fb7ff' },
    magic_allergy: { id: 'magic_allergy', name: '魔力过敏', level: 'normal', desc: '攻击力 +2；使用魔法额外消耗 1% 最大魔力 +1 点魔力。', repeatable: false, icon: 'magic', color: '#ff9a5c' },
    flesh_magic: { id: 'flesh_magic', name: '魔法造肉', level: 'normal', desc: '每次使用高级或终极魔法，最大生命提高 1% + 2 点。', repeatable: false, icon: 'heart', color: '#ff8a9a' },
    element_gift: { id: 'element_gift', name: '元素的馈赠', level: 'normal', desc: '成功绘制魔法后随机获得：回复 2 HP / 回复 2 MP / 下回合物理攻击 +2 / 下回合获得 2 护盾。', repeatable: false, icon: 'magic', color: '#e0a1ff' },
    spilt_ink: { id: 'spilt_ink', name: '溢出的墨水', level: 'normal', desc: '画符失败时，对敌人造成 4 点伤害。', repeatable: false, icon: 'drop', color: '#c77dff' },
    hungry_stomach: { id: 'hungry_stomach', name: '饥饿的胃袋', level: 'normal', desc: '进入新房间节点时，自动 -1 HP 并获得 2 MP（HP≤1 或 MP 满时失效）。', repeatable: false, icon: 'fang', color: '#ff8a9a' },
    faded_badge: { id: 'faded_badge', name: '褪色的勇士徽章', level: 'normal', desc: '每场战斗第一回合，若选择物理攻击，伤害 +50%。', repeatable: false, icon: 'oath', color: '#d9c7a0' },
    meditation_bead: { id: 'meditation_bead', name: '冥想念珠', level: 'echo', desc: '每回合回复最大魔力 3% + 1 点魔力。', repeatable: false, icon: 'bead', color: '#9b8cff' },
    life_orb: { id: 'life_orb', name: '生命宝珠', level: 'echo', desc: '每回合回复最大生命 3% + 2 点生命。', repeatable: false, icon: 'heart', color: '#ff8a9a' },
    life_jade: { id: 'life_jade', name: '生命之玉', level: 'echo', desc: '最大生命 +20，并回复 20 点生命。', repeatable: false, icon: 'heart', color: '#ff8a9a' },
    mana_jade: { id: 'mana_jade', name: '魔力之玉', level: 'echo', desc: '最大魔力 +12，并回复 12 点魔力。', repeatable: false, icon: 'drop', color: '#8fd8ff' },
    sharp_will: { id: 'sharp_will', name: '锋锐之意', level: 'echo', desc: '攻击力 +2。', repeatable: false, icon: 'blade', color: '#f5d27a' },
    unbreakable_shield: { id: 'unbreakable_shield', name: '不破之盾', level: 'echo', desc: '每回合获得 20% 防御力 +1 点护盾。', repeatable: false, icon: 'shield', color: '#9fb7ff' },
    legacy_secret: { id: 'legacy_secret', name: '传世之秘', level: 'echo', desc: '随机获得一个终极魔法；若仍有未获得的终极魔法，可重复出现。', repeatable: true, icon: 'book', color: '#e0a1ff' },
    magic_eye: { id: 'magic_eye', name: '魔眼', level: 'echo', desc: '攻击敌人弱点时额外造成 25% 攻击力伤害。', repeatable: false, icon: 'eye', color: '#c7a4ff' },
    light_feather: { id: 'light_feather', name: '轻身之羽', level: 'echo', desc: '5% 概率闪避敌方攻击。', repeatable: false, icon: 'feather', color: '#bdf0d2' },
    undying_fire: { id: 'undying_fire', name: '不死之火', level: 'echo', desc: '游戏中第一次死亡时，回复 10% 生命。', repeatable: false, icon: 'ember', color: '#ff9a5c' },
    world_shield: { id: 'world_shield', name: '护世大盾', level: 'echo', desc: '防御力 +2。', repeatable: false, icon: 'shield', color: '#9fb7ff' },
    mana_shield: { id: 'mana_shield', name: '魔力盾', level: 'echo', desc: '防御力 +3，攻击力 -1。', repeatable: false, icon: 'shield', color: '#8fd8ff' },
    thorn_blade: { id: 'thorn_blade', name: '荆棘之刃', level: 'echo', desc: '攻击力 +3，防御力 -1。', repeatable: false, icon: 'blade', color: '#ff6a6a' },
    legacy_treasure: { id: 'legacy_treasure', name: '传世财宝', level: 'echo', desc: '获得 400 金币。', repeatable: true, icon: 'coin', color: '#f5d27a' },
    weaken_stone: { id: 'weaken_stone', name: '虚弱魔石', level: 'echo', desc: '每场战斗开始，给予敌人 5 回合虚弱。', repeatable: false, icon: 'crystal', color: '#c7a4ff' },
    shield_breaker_magic: { id: 'shield_breaker_magic', name: '破盾魔术', level: 'echo', desc: '敌人有护盾时，攻击与攻击魔法额外造成 20% 攻击力伤害。', repeatable: false, icon: 'magic', color: '#8fd8ff' },
    counter_art: { id: 'counter_art', name: '反击术', level: 'echo', desc: '获得 3 点反伤。', repeatable: false, icon: 'shield', color: '#ff8a8a' },
    shard_armor: { id: 'shard_armor', name: '碎片护甲', level: 'echo', desc: '防御获得的护盾减半，但变为带刺护盾。', repeatable: false, icon: 'shield', color: '#ff8a8a' },
    undying_glimmer: { id: 'undying_glimmer', name: '不灭的微光盾', level: 'echo', desc: '获得永固；所有来源护盾量减少 50%。', repeatable: false, icon: 'shield', color: '#9fb7ff' },
    armor_piercer: { id: 'armor_piercer', name: '破甲刺剑', level: 'echo', desc: '基础攻击力 +1；「刺」与「左劈」额外造成 20% 攻击力伤害。', repeatable: false, icon: 'blade', color: '#d9c7a0' },
    weak_hunter_badge: { id: 'weak_hunter_badge', name: '弱点猎手徽章', level: 'echo', desc: '连续两次用同一种物理攻击命中，第三次该类型必定暴击（1.5 倍）。', repeatable: false, icon: 'eye', color: '#ff8a9a' },
    time_watch: { id: 'time_watch', name: '时间怀表', level: 'echo', desc: '每场战斗第一回合，怪物意图开局无效。', repeatable: false, icon: 'bead', color: '#f5d27a' },
    mana_resonance: { id: 'mana_resonance', name: '魔力共鸣', level: 'echo', desc: '使用魔法消耗的魔力，按 20% + 3 点转化为生命回复。', repeatable: false, icon: 'drain', color: '#8fd8ff' },
    self_challenge: { id: 'self_challenge', name: '自我挑战', level: 'special', desc: '无效果。', repeatable: false, icon: 'spark', color: '#c7a4ff' },
    balanced_school: { id: 'balanced_school', name: '均衡流派', level: 'special', desc: '最大生命 +10，最大魔力 +6，获得 150 金币。', repeatable: false, icon: 'oath', color: '#f5d27a' },
    sword_master: { id: 'sword_master', name: '剑术大师', level: 'special', desc: '最大生命 +10，攻击 +1，最大魔力 -15；攻击额外 +10% 攻击力；升级魔力选项变为 +1。', repeatable: false, icon: 'blade', color: '#f5d27a' },
    magic_body: { id: 'magic_body', name: '亲魔体质', level: 'special', desc: '最大生命 -10，最大魔力 +10，攻击 -1；每战胜利 MP 上限 +1；每回合 MP +3；升级魔力选项变为 +5；MP 首次到 60 时攻击 +1。', repeatable: false, icon: 'drop', color: '#8fd8ff' },
    arcane_envoy: { id: 'arcane_envoy', name: '奥术使者', level: 'special', desc: '防御魔法额外 +50% 防御护盾；攻击魔法额外 +20% 攻击力；免疫混乱；成功施法回复 2 HP / 2 MP / 2 护盾。', repeatable: false, icon: 'magic', color: '#e0a1ff' },
    dragon_shield: { id: 'dragon_shield', name: '龙血大盾', level: 'special', desc: '防御 +1；使用防御时对敌人造成 1×防御伤害；每回合开始获得 20% 防御护盾。', repeatable: false, icon: 'shield', color: '#ff9a5c' },
    challenger: { id: 'challenger', name: '挑战者', level: 'special', desc: '第一幕随机事件节点全部替换为精英战斗；击败后回复 5% HP/MP 并获得一次性额外奖励。', repeatable: false, icon: 'skull', color: '#ff6a6a' },
    blood_devourer: { id: 'blood_devourer', name: '血嗜者', level: 'special', desc: '每击败敌人最大生命 +1；每回合开始回复 2% 最大生命；最大生命首次到 100 时攻击 +1。', repeatable: false, icon: 'fang', color: '#ff6a6a' },
    metamorphosis: { id: 'metamorphosis', name: '变态发育', level: 'special', desc: '最大生命、魔力、攻击、防御各自随机 +20% 或 -20%。', repeatable: false, icon: 'spark', color: '#c7a4ff' },
    magic_collector: { id: 'magic_collector', name: '魔法收集者', level: 'special', desc: '开局基础魔法 6 选 3，并随机获得 1 个高级魔法；每获得魔法 MP 上限 +5；7 个魔法后每回合回复 2 MP。', repeatable: false, icon: 'book', color: '#8fd8ff' },
  };
  const RELIC_LIST = Object.values(RELICS).sort((a, b) => {
    const ao = ITEM_LEVELS[a.level].order;
    const bo = ITEM_LEVELS[b.level].order;
    return ao - bo;
  });
  const ESSENCES = [];

  const ENEMIES = {
    corrupted_slime: {
      id: 'corrupted_slime',
      name: '腐化史莱姆',
      en: 'CORRUPTED SLIME',
      hp: 32,
      atk: 4,
      atkMin: 4,
      atkMax: 6,
      defense: 5,
      armor: 0,
      sprite: 'corrupted_slime',
      scale: 0.72,
      tier: 'normal',
      weakness: [{ type: 'magic', need: 3 }],
      physFlat: 2,
      intro: '这片大陆上最弱小的怪物。',
      death: '黏稠的身体塌成一滩，只剩一枚未消化的骨片。',
      mechanicText: ['对物理攻击有莫名抗性：受到普通攻击伤害 -2。', '弱点：攻击魔法。'],
      intents: [
        { id: 'corrode', kind: 'attack', name: '腐蚀撞击', icon: 'attack', dmgMin: 4, dmgMax: 6, weight: 40 },
        { id: 'weaken', kind: 'curse', name: '虚弱魔法', icon: 'skill', curse: 1, curseTurns: 2, cursePct: 0.1, weight: 28 },
        { id: 'ooze', kind: 'heal', name: '黏液修复', icon: 'heal', healMin: 4, healMax: 6, weight: 22 },
        { id: 'guard', kind: 'defend', name: '黏液硬化', icon: 'shield', shield: 5, weight: 10 },
      ],
    },
    skeleton_swordsman: {
      id: 'skeleton_swordsman',
      name: '骷髅剑士',
      en: 'SKELETON SWORDSMAN',
      hp: 52,
      atk: 4,
      atkMin: 4,
      atkMax: 6,
      defense: 6,
      armor: 0,
      sprite: 'skeleton_swordsman',
      scale: 0.9,
      tier: 'normal',
      behavior: 'attack',
      weakness: [{ type: 'sweep', need: 3 }, { type: 'chop', need: 3 }],
      physResist: { thrust: 0.5 },
      intro: '脆弱的骨头魔物。',
      death: '骨架散落，剑尖仍指向你离开的方向。',
      mechanicText: ['作为没有血肉的亡灵，它对某类攻击具有较强抗性。', '弱点：横斩、砍。'],
      intents: [
        { id: 'slash', kind: 'attack', name: '骨斩', icon: 'attack', dmgMin: 4, dmgMax: 6, weight: 52 },
        { id: 'guard', kind: 'defend', name: '骨盾', icon: 'shield', shieldMin: 5, shieldMax: 7, weight: 22 },
        { id: 'mend', kind: 'heal', name: '聚骨', icon: 'heal', healMin: 5, healMax: 6, weight: 26 },
      ],
    },
    skeleton_assassin: {
      id: 'skeleton_assassin',
      name: '骷髅刺客',
      en: 'SKELETON ASSASSIN',
      hp: 48,
      atk: 5,
      atkMin: 5,
      atkMax: 6,
      defense: 5,
      armor: 0,
      sprite: 'skeleton_assassin',
      scale: 0.9,
      tier: 'normal',
      behavior: 'attack',
      weakness: [{ type: 'thrust', need: 3 }, { type: 'left', need: 3 }],
      missChance: 0.4,
      intro: '隐没在火把照不到的阴影里，只在破绽出现时给出致命一击。',
      death: '斗篷落地，里面的骨头早已散成灰。',
      mechanicText: ['残影：没有命中弱点时，有 40% 概率触发 MISS，伤害无效。', '弱点：刺、左劈。'],
      intents: [
        { id: 'stab', kind: 'attack', name: '影刺', icon: 'attack', dmgMin: 5, dmgMax: 6, weight: 46 },
        { id: 'backstab', kind: 'attack', name: '致命背刺', icon: 'attack', dmg: 8, fixed: true, pierceShield: true, weight: 24, cooldown: 2 },
        { id: 'mend', kind: 'heal', name: '阴影缝合', icon: 'heal', healMin: 4, healMax: 5, weight: 20 },
        { id: 'guard', kind: 'defend', name: '融入阴影', icon: 'shield', shieldMin: 5, shieldMax: 6, weight: 10 },
      ],
    },
    ghoul: {
      id: 'ghoul',
      name: '食尸鬼',
      en: 'GHOUL',
      hp: 33,
      atk: 2,
      atkMin: 2,
      atkMax: 5,
      defense: 7,
      armor: 0,
      sprite: 'ghoul',
      scale: 0.9,
      tier: 'normal',
      weakness: [{ type: 'thrust', need: 3 }, { type: 'magic', need: 3 }],
      healOnDamage: 0.5,
      intro: '游荡在乱葬岗的贪婪亡灵，对鲜血有着近乎疯狂的渴望。',
      death: '它终于安静下来，嘴角还挂着腐败的唾液。',
      mechanicText: ['嗜血：每次对玩家造成伤害时，恢复伤害 50% 的生命。', '蜷缩：获得护盾并暂时隐藏弱点 1 回合。', '弱点：刺、攻击魔法。'],
      intents: [
        { id: 'bite', kind: 'attack', name: '腐咬', icon: 'attack', dmgMin: 2, dmgMax: 5, weight: 48 },
        { id: 'curl', kind: 'curl', name: '蜷缩', icon: 'shield', shield: 9, hideWeak: 1, weight: 26 },
        { id: 'feast', kind: 'heal', name: '吞食残骸', icon: 'heal', healMin: 4, healMax: 10, weight: 26 },
      ],
    },
    wailing_wraith: {
      id: 'wailing_wraith',
      name: '悲鸣幽魂',
      en: 'WAILING WRAITH',
      hp: 60,
      atk: 4,
      atkMin: 4,
      atkMax: 8,
      defense: 9,
      armor: 0,
      sprite: 'wailing_wraith',
      scale: 0.95,
      tier: 'normal',
      weakness: [],
      ethereal: true,
      intro: '死于极度恐惧中的灵魂，只能通过尖叫撕扯生者的精神。',
      death: '尖叫声戛然而止，半透明的身躯散成冷雾。',
      mechanicText: ['灵体：初始半透明，物理伤害 ×50%，魔法伤害 ×200%。', '下一轮实体化：物理伤害 ×200%，魔法伤害 ×50%，交替。', '弱点：无。'],
      intents: [
        { id: 'wail', kind: 'attack', name: '悲鸣', icon: 'attack', dmgMin: 4, dmgMax: 8, weight: 80 },
        { id: 'veil', kind: 'defend', name: '虚化', icon: 'shield', shieldMin: 8, shieldMax: 10, weight: 20 },
      ],
    },
    frost_wisp: {
      id: 'frost_wisp',
      name: '极寒冰灵',
      en: 'FROST WISP',
      hp: 33,
      atk: 4,
      atkMin: 4,
      atkMax: 8,
      defense: 6,
      armor: 0,
      sprite: 'frost_wisp',
      scale: 0.85,
      tier: 'normal',
      weakness: [{ type: 'magic', need: 3 }, { type: 'chop', need: 3 }],
      frostOnHit: true,
      intro: '游荡在地牢冷冻库中的纯粹冰元素生命。',
      death: '冰晶碎裂，冷气消散在火把的热浪里。',
      mechanicText: ['极寒：攻击命中时叠加 1 层 1 回合「极寒」，攻击力 -10%，MP -1。', '冰晶护盾：获得 8 点带刺护盾。', '弱点：攻击魔法、砍。'],
      intents: [
        { id: 'freeze', kind: 'attack', name: '霜触', icon: 'attack', dmgMin: 4, dmgMax: 8, weight: 65 },
        { id: 'iceShield', kind: 'thornShield', name: '冰晶护盾', icon: 'shield', shield: 8, weight: 35 },
      ],
    },
    mad_sorcerer: {
      id: 'mad_sorcerer',
      name: '疯狂咒术师',
      en: 'MAD SORCERER',
      hp: 80,
      atk: 6,
      atkMin: 6,
      atkMax: 8,
      defense: 9,
      armor: 0,
      sprite: 'mad_sorcerer',
      scale: 0.95,
      tier: 'elite',
      weakness: [{ type: 'left', need: 3 }, { type: 'thrust', need: 3 }],
      magicResist: 0.5,
      failMpPenalty: 4,
      intro: '曾经的大法师，因探寻禁忌知识而彻底疯狂。',
      death: '紫色的咒光熄灭，他最后一句咒语没能念完。',
      mechanicText: ['魔法护盾：攻击魔法造成的伤害减半。', '禁术反噬：玩家画符失败时，额外扣除 4 点 MP。', '弱点：左劈、刺。'],
      intents: [
        { id: 'drain', kind: 'drain', name: '生命汲取', icon: 'skill', dmg: 3, heal: 6, weight: 34 },
        { id: 'silence', kind: 'silence', name: '绝对禁魔', icon: 'skill', silence: 1, curse: 2, weight: 24, cooldown: 3 },
        { id: 'bolt', kind: 'attack', name: '狂乱咒弹', icon: 'attack', dmgMin: 6, dmgMax: 8, weight: 30 },
        { id: 'mend', kind: 'heal', name: '汲取残响', icon: 'heal', healMin: 2, healMax: 10, weight: 12 },
      ],
    },
    gargoyle: {
      id: 'gargoyle',
      name: '石像鬼',
      en: 'GARGOYLE',
      hp: 92,
      atk: 6,
      atkMin: 6,
      atkMax: 8,
      defense: 7,
      armor: 0,
      sprite: 'gargoyle',
      scale: 1.0,
      tier: 'elite',
      weakness: [{ type: 'left', need: 4 }],
      petrified: 2,
      petrifyAtk: 3,
      intro: '伪装成天花板雕像的狡猾恶魔。',
      death: '石壳崩裂，里面的恶魔也一起碎成了砾石。',
      mechanicText: ['石化伪装：最初 2 回合无法行动，物理伤害减免 50%，头顶意图显示为「无」。', '2 回合后苏醒，攻击力永久 +3。', '岩石利爪：苏醒后第一次 12 点固定伤害，之后 8 点。', '弱点：左劈（4 次）。'],
      intents: [
        { id: 'claw', kind: 'attack', name: '岩石利爪', icon: 'attack', dmg: (b) => (b.enemy.usedClaw ? 8 : 12), fixed: true, weight: 62 },
        { id: 'guard', kind: 'defend', name: '岩壳', icon: 'shield', shieldMin: 5, shieldMax: 8, weight: 18 },
        { id: 'mend', kind: 'heal', name: '石肤修复', icon: 'heal', healMin: 5, healMax: 7, weight: 20 },
      ],
    },
    dungeon_warden: {
      id: 'dungeon_warden',
      name: '地牢看守者',
      en: 'DUNGEON WARDEN',
      hp: 80,
      atk: 5,
      atkMin: 5,
      atkMax: 9,
      defense: 5,
      armor: 0,
      sprite: 'dungeon_warden',
      scale: 0.95,
      tier: 'elite',
      weakness: [{ type: 'magic', need: 3 }, { type: 'right', need: 3 }],
      shieldRegen: 2,
      intro: '守卫地牢最深处的半机械改造人，右手是一门沉重的火炮。',
      death: '齿轮停转，黄铜面甲下最后一点红光熄灭。',
      mechanicText: ['自动修复：每回合结束恢复 2 点护盾。', '过载轰炸：蓄力一回合，下回合造成攻击力 ×2 的伤害。', '机械维修：回复 1-11 点生命。', '弱点：攻击魔法、右砍。'],
      intents: [
        { id: 'shot', kind: 'attack', name: '火炮轰击', icon: 'attack', dmgMin: 5, dmgMax: 9, weight: 44 },
        { id: 'charge', kind: 'charge', name: '过载蓄力', icon: 'skill', weight: 22, cooldown: 3 },
        { id: 'repair', kind: 'heal', name: '机械维修', icon: 'heal', healMin: 1, healMax: 11, weight: 22 },
        { id: 'guard', kind: 'defend', name: '装甲展开', icon: 'shield', shieldMin: 4, shieldMax: 6, weight: 12 },
      ],
    },
    magma_golem: {
      id: 'magma_golem',
      name: '熔岩巨像',
      en: 'MAGMA GOLEM',
      hp: 100,
      atk: 7,
      atkMin: 7,
      atkMax: 12,
      defense: 10,
      armor: 0,
      sprite: 'magma_golem',
      scale: 1.08,
      tier: 'boss',
      behavior: 'defense',
      weakness: [{ type: 'thrust', need: 3, refresh: 2 }],
      thorns: 2,
      intro: '由黑曜石与滚烫熔岩组成的远古守卫。',
      death: '熔岩冷却，巨像坍成一堆仍在冒烟的黑色岩块。',
      mechanicText: ['烈火反伤：玩家每次使用物理攻击命中，自身受到 2 点反伤。', '熔岩铠甲：获得 12 点带刺护盾；护盾存在时物理攻击反伤，最多反弹护盾值。', '弱点：刺（3 次）；被击破后第二回合重新刷新，可重复 2 次。'],
      intents: [
        { id: 'punch', kind: 'attack', name: '巨力挥拳', icon: 'attack', dmg: 12, weight: 42 },
        { id: 'armor', kind: 'thornShield', name: '熔岩铠甲', icon: 'shield', shield: 12, weight: 32 },
        { id: 'smash', kind: 'attack', name: '熔岩重击', icon: 'attack', dmgMin: 7, dmgMax: 12, weight: 26 },
      ],
    },
    skeleton_king: {
      id: 'skeleton_king',
      name: '骷髅王',
      en: 'SKELETON KING',
      hp: 100,
      atk: 6,
      atkMin: 6,
      atkMax: 9,
      defense: 9,
      armor: 0,
      sprite: 'skeleton_king',
      scale: 1.1,
      tier: 'boss',
      weakness: [{ type: 'magic', need: 3 }, { type: 'chop', need: 3 }],
      regenPct: 0.05,
      phase2: { at: 0.5, atk: 3, line: '王冠下的魂火暴涨——骷髅王被激怒了。' },
      intro: '地牢的统治者，骷髅之王。',
      death: '王冠滚落，骷髅王的魂火终于熄灭。',
      mechanicText: ['复生权柄：每回合恢复 5% 最大生命。', '王之愤怒：生命第一次低于 50% 时，攻击力永久 +3。', '骷髅权柄：获得 10 点护盾，并使玩家获得 1 层 1 回合虚弱。', '骨祭：消耗 10% 最大生命，造成 8 点伤害，攻击力永久 +1；生命低于 15% 时不再使用。', '弱点：攻击魔法、砍。'],
      intents: [
        { id: 'edict', kind: 'defendCurse', name: '骷髅权柄', icon: 'shield', shield: 10, curse: 1, curseTurns: 1, cursePct: 0.1, weight: 30 },
        { id: 'offering', kind: 'offering', name: '骨祭', icon: 'skill', hpCostPct: 0.1, dmg: 8, fixed: true, buff: 1, weight: (b) => (b.enemy.hp > b.enemy.maxHp * 0.15 ? 24 : 0), cooldown: 1 },
        { id: 'slash', kind: 'attack', name: '王者骨斩', icon: 'attack', dmgMin: 6, dmgMax: 9, weight: 46 },
      ],
    },
    test_knight: {
      id: 'test_knight',
      name: '重装骑士（测试）',
      en: 'TEST SENTINEL',
      hp: 500,
      atk: 1,
      atkMin: 1,
      atkMax: 1,
      defense: 8,
      armor: 0,
      sprite: 'test_knight',
      scale: 1,
      tier: 'test',
      weakness: [{ type: 'thrust', need: 3 }, { type: 'sweep', need: 3 }],
      intro: '训练场的木桩不会还手。这位会。',
      death: '测试结束。甲胄的每一道划痕都被记录在案。',
      mechanicText: ['测试用重装骑士。'],
      intents: [
        { id: 'tap', kind: 'attack', name: '轻击', icon: 'attack', dmg: 1, weight: 52 },
        { id: 'guard', kind: 'defend', name: '举盾', icon: 'shield', shield: 8, weight: 26 },
      ],
      sequence: ['tap', 'tap', 'guard'],
    },
  };

  const NODE_TYPES = {
    battle: { id: 'battle', name: '战斗', icon: 'swords', color: '#ff8a7a', desc: '刀锋相向，回声未息。' },
    elite: { id: 'elite', name: '精英', icon: 'skull', color: '#ff6a8a', desc: '更强的守关者，更好的战利品。' },
    rest: { id: 'rest', name: '营火', icon: 'campfire', color: '#ffb86a', desc: '在残焰旁喘息，恢复生命与魔力。' },
    shop: { id: 'shop', name: '黑市', icon: 'shop', color: '#8fd8ff', desc: '用金币换一线生机。' },
    chest: { id: 'chest', name: '宝箱', icon: 'chest', color: '#f5d27a', desc: '尘封的箱柜，或许还留着什么。' },
    unknown: { id: 'unknown', name: '未知事件', icon: 'spark', color: '#c7a4ff', desc: '看不清里面有什么，参与或跳过。' },
    magic: { id: 'magic', name: '魔法学习', icon: 'book', color: '#8fd8ff', desc: '学习一道魔法，并恢复生命与魔力。' },
    boss: { id: 'boss', name: '王座', icon: 'crown', color: '#e0a1ff', desc: '回响的源头。' },
  };

  const UPGRADES = [
    { id: 'atk', name: '刃之铭刻', desc: '攻击力 +1', max: 1, costs: [200], icon: 'blade' },
    { id: 'hp', name: '血之铭刻', desc: '最大生命 +5', max: 1, costs: [150], icon: 'heart' },
    { id: 'mp', name: '魔之铭刻', desc: '最大魔力 +5', max: 1, costs: [150], icon: 'drop' },
    { id: 'shield', name: '守之铭刻', desc: '防御力 +1', max: 1, costs: [200], icon: 'shield' },
    { id: 'school', name: '流派', desc: '开局可以选择一个特殊道具流派', max: 1, costs: [100], icon: 'oath' },
  ];


  const NORMAL_ENCOUNTERS = ['corrupted_slime', 'skeleton_swordsman', 'skeleton_assassin', 'ghoul', 'wailing_wraith', 'frost_wisp'];
  const ELITE_ENCOUNTERS = ['mad_sorcerer', 'gargoyle', 'dungeon_warden'];
  const BOSS_ENCOUNTERS = ['magma_golem', 'skeleton_king'];
  const ENCOUNTERS = {
    1: ['corrupted_slime'],
    2: ['corrupted_slime', 'skeleton_swordsman'],
    3: ['skeleton_swordsman', 'skeleton_assassin'],
    4: ['ghoul', 'corrupted_slime'],
    5: ['frost_wisp', 'wailing_wraith'],
    6: ['ghoul', 'skeleton_assassin'],
    7: ['skeleton_swordsman', 'frost_wisp', 'wailing_wraith'],
    8: ['skeleton_assassin', 'ghoul', 'frost_wisp'],
    9: ['wailing_wraith', 'ghoul', 'skeleton_swordsman'],
    10: ['frost_wisp', 'wailing_wraith', 'skeleton_assassin'],
    11: ['ghoul', 'skeleton_swordsman', 'corrupted_slime'],
    12: ['wailing_wraith', 'frost_wisp', 'skeleton_assassin'],
    13: ['ghoul', 'frost_wisp', 'skeleton_swordsman'],
    14: ['wailing_wraith', 'skeleton_assassin', 'corrupted_slime'],
    15: ['frost_wisp', 'ghoul', 'skeleton_swordsman', 'wailing_wraith'],
    16: ['skeleton_assassin', 'ghoul', 'frost_wisp'],
    17: ['skeleton_king'],
  };

  /* --------------------------------------------------------------- helpers */
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function hasRelic(p, id) {
    return !!(p && p.relics && p.relics.indexOf(id) !== -1);
  }
  function itemCount(p, id) {
    return p && p.relics ? p.relics.filter((x) => x === id).length : 0;
  }
  function addItem(p, id, rng) {
    const item = RELICS[id];
    if (!item) return false;
    if (!item.repeatable && hasRelic(p, id)) return false;
    p.relics.push(id);
    applyItem(p, id, rng || makeRng((Date.now() ^ (p.relics.length * 2654435761)) >>> 0));
    return true;
  }
  function applyItem(p, id, rng) {
    const r = rng || makeRng((Date.now() ^ 0x51ed) >>> 0);
    switch (id) {
      case 'giant_shield': p.baseShield += 1; break;
      case 'whetstone': p.atk += 1; break;
      case 'attack_essence': p.physBonus += 2; break;
      case 'life_essence': p.hpRegenFlat += 1; break;
      case 'mana_essence': p.mpRegenFlat += 1; break;
      case 'expand_mp': p.maxMp += 5; p.mp += 5; break;
      case 'expand_hp': p.maxHp += 7; p.hp += 7; break;
      case 'coin_pile': p.gold += 100; break;
      case 'seer_eye': p.visibleViews += 2; break;
      case 'rusty_greatsword': p.atk += 3; break;
      case 'frenzy_blade': p.atk += 1; p.damageTakenBonus += 1; break;
      case 'forbidden_scroll': {
        const hpLoss = Math.round(p.maxHp * 0.1);
        const mpGain = Math.round(p.maxMp * 0.1);
        p.maxHp = Math.max(1, p.maxHp - hpLoss);
        p.hp = Math.min(p.hp, p.maxHp);
        p.maxMp += mpGain;
        p.mp += mpGain;
        break;
      }
      case 'small_counter': p.playerThorns += 1; break;
      case 'counter_art': p.playerThorns += 3; break;
      case 'chop_horse': p.hybridChop = true; break;
      case 'magic_allergy': p.atk += 2; break;
      case 'sharp_will': p.atk += 2; break;
      case 'life_jade': p.maxHp += 20; p.hp += 20; break;
      case 'mana_jade': p.maxMp += 12; p.mp += 12; break;
      case 'world_shield': p.baseShield += 2; break;
      case 'mana_shield': p.baseShield += 3; p.atk = Math.max(1, p.atk - 1); break;
      case 'thorn_blade': p.atk += 3; p.baseShield = Math.max(0, p.baseShield - 1); break;
      case 'legacy_treasure': p.gold += 400; break;
      case 'armor_piercer': p.atk += 1; break;
      case 'balanced_school': p.maxHp += 10; p.hp += 10; p.maxMp += 6; p.mp += 6; p.gold += 150; break;
      case 'sword_master': p.maxHp += 10; p.hp += 10; p.atk += 1; p.maxMp = Math.max(1, p.maxMp - 15); p.mp = Math.min(p.mp, p.maxMp); p.upgradeMpValue = 1; break;
      case 'magic_body': p.maxHp = Math.max(1, p.maxHp - 10); p.hp = Math.min(p.hp, p.maxHp); p.maxMp += 10; p.mp += 10; p.atk = Math.max(1, p.atk - 1); p.upgradeMpValue = 5; break;
      case 'dragon_shield': p.baseShield += 1; break;
      case 'metamorphosis': {
        const stats = ['maxHp', 'maxMp', 'atk', 'baseShield'];
        stats.forEach((key) => {
          const factor = r.chance(0.5) ? 1.2 : 0.8;
          p[key] = Math.max(1, Math.round(p[key] * factor));
        });
        p.hp = Math.min(p.hp, p.maxHp);
        p.mp = Math.min(p.mp, p.maxMp);
        break;
      }
      case 'blank_scroll': {
        const basics = SPELL_LIST.filter((sp) => sp.tier === 'basic' && p.spells.indexOf(sp.id) === -1);
        if (basics.length) learnSpell(p, r.pick(basics).id);
        break;
      }
      case 'legacy_secret': {
        const ultimates = SPELL_LIST.filter((sp) => sp.tier === 'ultimate' && p.spells.indexOf(sp.id) === -1);
        if (ultimates.length) learnSpell(p, r.pick(ultimates).id);
        break;
      }
      case 'pandora_phys':
        if (r.chance(0.5)) {
          for (let i = 0; i < 2; i++) {
            const pool = RELIC_LIST.filter((it) => it.level === 'normal' && (it.repeatable || !hasRelic(p, it.id)));
            if (pool.length) addItem(p, r.pick(pool).id, r);
          }
        } else {
          p.atk = Math.max(1, p.atk - 1);
          p.baseShield = Math.max(0, p.baseShield - 1);
        }
        break;
      case 'pandora_magic':
        if (r.chance(0.5)) {
          for (let i = 0; i < 2; i++) {
            const sp = pickLevelSpells(p, 1, 1, r)[0];
            if (sp) learnSpell(p, sp.id);
          }
        } else {
          p.maxHp = Math.max(1, Math.round(p.maxHp * 0.9));
          p.maxMp = Math.max(1, Math.round(p.maxMp * 0.9));
          p.hp = Math.min(p.hp, p.maxHp);
          p.mp = Math.min(p.mp, p.maxMp);
        }
        break;
      default: break;
    }
  }
  function defaultSave() {
    return {
      shards: 0,
      upgrades: { hp: 0, mp: 0, atk: 0, shield: 0, school: 0 },
      codex: [],
      permMp: 0,
      bestiary: {},
      items: { relics: {}, essences: {} },
      settings: { shake: true, volume: 0.7 },
      stats: { runs: 0, wins: 0, bestFloor: 0, kills: 0 },
      seenIntro: false,
    };
  }
  function normalizeSave(save) {
    const base = defaultSave();
    if (!save || typeof save !== 'object') return base;
    const out = Object.assign(base, save);
    out.upgrades = Object.assign({ hp: 0, mp: 0, atk: 0, shield: 0, school: 0 }, save.upgrades || {});
    out.settings = Object.assign({}, base.settings, save.settings || {});
    delete out.settings.tolerance;
    out.stats = Object.assign({}, base.stats, save.stats || {});
    out.codex = Array.isArray(save.codex) ? save.codex.slice() : [];
    out.bestiary = save.bestiary && typeof save.bestiary === 'object' ? save.bestiary : {};
    const items = save.items && typeof save.items === 'object' ? save.items : {};
    out.items = {
      relics: items.relics && typeof items.relics === 'object' ? items.relics : {},
      essences: items.essences && typeof items.essences === 'object' ? items.essences : {},
    };
    return out;
  }
  function newPlayer(save) {
    const s = normalizeSave(save);
    const u = s.upgrades;
    return {
      maxHp: 50 + 5 * (u.hp || 0),
      hp: 50 + 5 * (u.hp || 0),
      maxMp: 30 + 5 * (u.mp || 0) + (s.permMp || 0),
      mp: 30 + 5 * (u.mp || 0) + (s.permMp || 0),
      atk: 6 + (u.atk || 0),
      baseShield: 5 + (u.shield || 0),
      gold: 0,
      spells: ['heal'],
      relics: [],
      school: null,
      shield: 0,
      statuses: { weak: 0, weakPct: 0, frost: 0, frostStacks: 0, magicLock: 0, confusion: 0, eternal: 0, shatter: 0 },
      oathUsed: false,
      undyingUsed: false,
      spellUsed: {},
      counter: 0,
      playerThorns: 0,
      tempDef: 0,
      regenTurns: 0,
      regenPct: 0,
      eternalShieldStacks: 0,
      visibleViews: 0,
      physBonus: 0,
      damageTakenBonus: 0,
      hpRegenFlat: 0,
      mpRegenFlat: 0,
      blindNext: false,
      allCounterTurns: 0,
      nextAtkBonus: 0,
      hybridChop: false,
      comboAttack: null,
      comboTimes: 0,
      battleCount: 0,
      itemFlags: {},
      challengerTaken: {},
    };
  }
  function getDefense(p) {
    return Math.max(0, (p.baseShield || 0) + (p.tempDef || 0) + (p.bonusDef || 0));
  }
  function gainShield(p, amount) {
    let value = Math.max(0, Math.round(amount * (p.shieldMul || 1)));
    if (p.statuses && p.statuses.shatter > 0) value = Math.max(0, value - p.statuses.shatter);
    p.shield += value;
    return value;
  }
  function upgradeCost(up, level) {
    return up.costs[level] != null ? up.costs[level] : null;
  }
  function buyUpgrade(save, id) {
    const up = UPGRADES.find((u) => u.id === id);
    if (!up) return { ok: false, reason: 'unknown' };
    const lvl = save.upgrades[id] || 0;
    if (lvl >= up.max) return { ok: false, reason: 'max' };
    const cost = up.costs[lvl];
    if (save.shards < cost) return { ok: false, reason: 'poor' };
    save.shards -= cost;
    save.upgrades[id] = lvl + 1;
    return { ok: true, cost, level: lvl + 1 };
  }
  function addRelic(p, id, rng) {
    return addItem(p, id, rng);
  }
  function learnSpell(p, id) {
    if (!SPELLS[id] || p.spells.indexOf(id) !== -1) return false;
    p.spells.push(id);
    if (hasRelic(p, 'magic_collector')) {
      p.maxMp += 5;
      p.mp += 5;
    }
    return true;
  }

  /* -------------------------------------------------------------- battle */
  function createBattle(player, enemyId, rng, opts) {
    opts = opts || {};
    const def = ENEMIES[enemyId];
    if (!def) throw new Error('unknown enemy: ' + enemyId);
    const hpScale = opts.hpScale || 1;
    const baseHp = def.hp + (def.tier === 'test' ? 0 : 5);
    const enemy = {
      def,
      id: def.id,
      name: def.name,
      hp: Math.round(baseHp * hpScale),
      maxHp: Math.round(baseHp * hpScale),
      atk: def.atk + (opts.atkBonus || 0),
      atkMin: def.atkMin != null ? def.atkMin + (opts.atkBonus || 0) : def.atk + (opts.atkBonus || 0),
      atkMax: def.atkMax != null ? def.atkMax + (opts.atkBonus || 0) : def.atk + (opts.atkBonus || 0),
      defense: def.defense || 0,
      armor: def.armor || 0,
      shield: 0,
      weaknesses: def.weakness.map((w) => ({ type: w.type, need: w.need, hits: 0, broken: false, revealed: false, refresh: w.refresh || 0 })),
      tried: {},
      stunned: false,
      atkDownTurns: 0,
      atkDownPct: 0,
      keepShield: false,
      intent: null,
      intentUsed: {},
      lastUsed: {},
      sequenceIndex: 0,
      phase2: false,
      petrified: def.petrified || 0,
      petrifiedMax: def.petrified || 0,
      etherealPhase: def.ethereal ? 'spirit' : null,
      thornShield: 0,
      charging: false,
      hideWeakTurns: 0,
      refreshTimer: 0,
      refreshCount: 0,
      usedClaw: false,
      behavior: def.behavior || 'balanced',
      actionBag: [],
      lastActionCategory: null,
    };
    player.shield = 0;
    player.shieldThorns = false;
    player.statuses = { weak: 0, weakPct: 0, frost: 0, frostStacks: 0, magicLock: 0, confusion: 0, eternal: 0, shatter: 0 };
    player.magicLocked = false;
    player.spellUsed = {};
    player.counter = 0;
    player.tempDef = 0;
    player.regenTurns = 0;
    player.regenPct = 0;
    player.eternalShieldStacks = 0;
    player.allCounterTurns = 0;
    player.physicalUsed = {};
    player.weakHitStreak = {};
    player.battleHitStreak = {};
    player.comboAttack = null;
    player.comboTimes = 0;
    player.nextAtkBonus = 0;
    player.damageTakenBonus = player.damageTakenBonus || 0;
    player.blindActive = !!player.blindNext;
    player.blindNext = false;
    const battle = {
      player,
      enemy,
      turn: 1,
      phase: 'player',
      over: false,
      victory: false,
      extraActions: 0,
      log: [],
      rng: rng || makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0),
      intro: def.intro,
      deathLine: def.death,
    };
    applyBattleStartItems(battle);
    chooseIntent(battle);
    return battle;
  }

  function applyBattleStartItems(b) {
    const p = b.player;
    const e = b.enemy;
    p.battleCount = (p.battleCount || 0) + 1;
    p.physicalUsed = {};
    p.battleHitStreak = {};
    p.battleAtkBonus = 0;
    p.shieldMul = hasRelic(p, 'undying_glimmer') ? 0.5 : 1;
    p.blindActive = !!p.blindNext;
    p.blindNext = false;
    if (hasRelic(p, 'dead_contract') && p.hp > 10) {
      p.hp -= 10;
      p.battleAtkBonus += 3;
      pushLog(b, '亡者契约生效：生命 -10，攻击力 +3。');
    }
    if (hasRelic(p, 'steady')) gainShield(p, 2 * getDefense(p));
    if (hasRelic(p, 'dragon_shield')) gainShield(p, getDefense(p) * 0.2);
    if (hasRelic(p, 'ice_crystal')) {
      e.atkDownTurns = Math.max(e.atkDownTurns, 3);
      e.atkDownPct = Math.max(e.atkDownPct, 0.1);
    }
    if (hasRelic(p, 'weaken_stone')) {
      e.atkDownTurns = Math.max(e.atkDownTurns, 5);
      e.atkDownPct = Math.max(e.atkDownPct, 0.1);
    }
    if (hasRelic(p, 'drunk')) {
      p.battleAtkBonus += 3;
      if (!hasRelic(p, 'arcane_envoy')) p.statuses.confusion = 3;
    }
    if (hasRelic(p, 'tactical_goggles') && p.battleCount % 3 === 0 && e.weaknesses.length) {
      e.weaknesses[0].revealed = true;
    }
    if (hasRelic(p, 'time_watch')) e.skipIntent = true;
    if (hasRelic(p, 'undying_glimmer')) p.statuses.eternal = 999;
    if (hasRelic(p, 'magic_body')) p.mp = Math.min(p.maxMp, p.mp + 3);
    if (hasRelic(p, 'blood_devourer')) {
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.02));
    }
    if (hasRelic(p, 'magic_collector')) p.mp = Math.min(p.maxMp, p.mp + 0);
  }

  function pushLog(b, text) {
    b.log.push(text);
    if (b.log.length > 40) b.log.shift();
  }

  function resolveNum(v, b) {
    return typeof v === 'function' ? v(b) : v;
  }
  function rollRange(rng, min, max) {
    if (min == null) return max || 0;
    const hi = max == null ? min : max;
    return min + Math.floor(rng.next() * (hi - min + 1));
  }
  function attackFactor(p) {
    const st = p.statuses || {};
    const weak = st.weak > 0 ? (st.weakPct != null ? st.weakPct : 0.1) : 0;
    const frost = st.frost > 0 ? 0.1 * (st.frostStacks || 1) : 0;
    return Math.max(0.2, 1 - weak - frost);
  }
  function addWeak(p, turns, pct) {
    p.statuses.weak = Math.max(p.statuses.weak || 0, turns || 1);
    p.statuses.weakPct = Math.max(p.statuses.weakPct || 0, pct || 0.1);
  }
  function endPlayerStatus(p) {
    if (p.statuses.weak > 0) p.statuses.weak = Math.max(0, p.statuses.weak - 1);
    if (p.statuses.frost > 0) {
      p.statuses.frost = 0;
      p.statuses.frostStacks = 0;
    }
  }
  function physicalMult(e, attackId) {
    let mult = 1;
    if (e.def.physResist && e.def.physResist[attackId]) mult *= e.def.physResist[attackId];
    if (e.petrified > 0) mult *= 0.5;
    if (e.etherealPhase === 'spirit') mult *= 0.5;
    if (e.etherealPhase === 'solid') mult *= 2;
    return mult;
  }
  function magicMult(e) {
    let mult = 1;
    if (e.def.magicResist) mult *= e.def.magicResist;
    if (e.etherealPhase === 'spirit') mult *= 2;
    if (e.etherealPhase === 'solid') mult *= 0.5;
    return mult;
  }

  function intentCategory(it) {
    if (!it) return 'skill';
    if (it.kind === 'heal') return 'heal';
    if (['defend', 'thornShield', 'curl', 'defendCurse'].indexOf(it.kind) !== -1) return 'defend';
    if (['buff', 'curse', 'silence', 'charge'].indexOf(it.kind) !== -1) return 'skill';
    return 'attack';
  }

  function eligibleEnemyIntents(b, category) {
    const e = b.enemy;
    const def = e.def;
    return def.intents.filter((it) => {
      if (category && intentCategory(it) !== category) return false;
      if (it.once && e.intentUsed[it.id]) return false;
      const last = e.lastUsed[it.id];
      if (it.cooldown && last != null && b.turn - last <= it.cooldown) return false;
      if (it.kind === 'heal' && e.hp >= e.maxHp) return false;
      return resolveNum(it.weight, b) > 0;
    });
  }

  function weightedIntent(b, list) {
    const e = b.enemy;
    let pool = list.slice();
    if (pool.length > 1 && e.intent) {
      const filtered = pool.filter((it) => it.id !== e.intent.id);
      if (filtered.length) pool = filtered;
    }
    const total = pool.reduce((sum, it) => sum + Math.max(1, resolveNum(it.weight, b)), 0);
    let roll = b.rng.next() * total;
    for (const it of pool) {
      roll -= Math.max(1, resolveNum(it.weight, b));
      if (roll <= 0) return it;
    }
    return pool[pool.length - 1] || list[0];
  }

  function chooseIntent(b) {
    const e = b.enemy;
    if (b.over) return;
    const def = e.def;
    if (e.skipIntent) {
      e.intent = { id: 'timewatch', kind: 'skip', name: '时间停滞', icon: 'bead', dmg: 0 };
      return;
    }
    if (e.petrified > 0) {
      e.intent = { id: 'petrify', kind: 'none', name: '石化', icon: 'shield', dmg: 0 };
      return;
    }
    if (e.charging) {
      e.intent = { id: 'overload', kind: 'attack', name: '过载轰炸', icon: 'attack', dmg: e.atk * 2, fixed: true };
      return;
    }
    if (def.sequence && def.sequence.length) {
      const id = def.sequence[e.sequenceIndex % def.sequence.length];
      e.sequenceIndex++;
      const chosen = def.intents.find((it) => it.id === id) || def.intents[0];
      e.intent = Object.assign({}, chosen, {
        dmg: chosen.dmg != null ? resolveNum(chosen.dmg, b) : undefined,
        shield: chosen.shield != null ? resolveNum(chosen.shield, b) : undefined,
        heal: chosen.heal != null ? resolveNum(chosen.heal, b) : undefined,
      });
      return;
    }
    const categories = ['attack', 'defend', 'skill', 'heal'];
    let chosen = null;
    let pickedCategory = null;
    if (e.behavior === 'balanced') {
      for (let tries = 0; tries < 6 && !chosen; tries++) {
        if (!e.actionBag || !e.actionBag.length) {
          const available = categories.filter((cat) => eligibleEnemyIntents(b, cat).length > 0);
          for (let i = available.length - 1; i > 0; i--) {
            const j = Math.floor(b.rng.next() * (i + 1));
            [available[i], available[j]] = [available[j], available[i]];
          }
          if (e.lastActionCategory && available.length > 1 && available[0] === e.lastActionCategory) {
            const swap = 1 + Math.floor(b.rng.next() * (available.length - 1));
            [available[0], available[swap]] = [available[swap], available[0]];
          }
          e.actionBag = available;
        }
        const cat = e.actionBag.shift();
        if (!cat) break;
        const list = eligibleEnemyIntents(b, cat);
        if (list.length) {
          chosen = weightedIntent(b, list);
          pickedCategory = cat;
        }
      }
      if (!chosen) chosen = weightedIntent(b, eligibleEnemyIntents(b, null));
    } else {
      const behaviorWeights = e.behavior === 'attack'
        ? { attack: 68, skill: 18, defend: 10, heal: 8 }
        : { defend: 44, skill: 26, attack: 22, heal: 8 };
      const available = categories.filter((cat) => eligibleEnemyIntents(b, cat).length > 0);
      const total = available.reduce((sum, cat) => sum + behaviorWeights[cat], 0);
      let roll = b.rng.next() * total;
      let cat = available[available.length - 1];
      for (const c of available) {
        roll -= behaviorWeights[c];
        if (roll <= 0) { cat = c; break; }
      }
      chosen = cat ? weightedIntent(b, eligibleEnemyIntents(b, cat)) : null;
      if (chosen) pickedCategory = cat;
      if (!chosen) chosen = weightedIntent(b, eligibleEnemyIntents(b, null));
    }
    if (!chosen) chosen = def.intents.find((it) => it.kind === 'attack') || def.intents[0];
    if (chosen) e.lastActionCategory = pickedCategory || intentCategory(chosen);
    const intent = Object.assign({}, chosen, {
      dmg: chosen.dmg != null ? resolveNum(chosen.dmg, b) : chosen.dmgMin != null ? Math.round((chosen.dmgMin + chosen.dmgMax) / 2) : undefined,
      dmgMin: chosen.dmgMin,
      dmgMax: chosen.dmgMax,
      shield: chosen.shield != null ? resolveNum(chosen.shield, b) : chosen.shieldMin != null ? Math.round((chosen.shieldMin + chosen.shieldMax) / 2) : undefined,
      shieldMin: chosen.shieldMin,
      shieldMax: chosen.shieldMax,
      heal: chosen.heal != null ? resolveNum(chosen.heal, b) : chosen.healMin != null ? Math.round((chosen.healMin + chosen.healMax) / 2) : undefined,
      healMin: chosen.healMin,
      healMax: chosen.healMax,
    });
    e.intent = intent;
  }

  function introspectWeakness(b) {
    return b.enemy.weaknesses.map((w) => ({
      type: w.type,
      broken: w.broken,
      revealed: w.revealed,
      hits: w.hits,
      need: w.need,
    }));
  }

  function damageEnemy(b, raw, opts) {
    opts = opts || {};
    const e = b.enemy;
    const ev = [];
    let amount = Math.max(1, Math.round(raw));
    let blocked = 0;
    if (!opts.pierce && e.shield > 0) {
      blocked = Math.min(e.shield, amount);
      e.shield -= blocked;
      amount -= blocked;
    }
    if (amount > 0) e.hp = Math.max(0, e.hp - amount);
    ev.push({ type: 'damage', target: 'enemy', amount, blocked, weak: !!opts.weak, spell: !!opts.spell, counter: !!opts.counter });
    if (blocked > 0) pushLog(b, `护盾抵消了 ${blocked} 点伤害。`);
    if (e.hp <= 0) {
      b.over = true;
      b.victory = true;
      b.phase = 'over';
      ev.push({ type: 'victory' });
      pushLog(b, `${e.name}倒下了。`);
    } else if (e.def.phase2 && !e.phase2 && e.hp <= e.maxHp * e.def.phase2.at) {
      e.phase2 = true;
      e.atk += e.def.phase2.atk;
      if (e.def.phase2.shield) {
        e.shield += e.def.phase2.shield;
        e.keepShield = true;
      }
      chooseIntent(b);
      ev.push({ type: 'phase', text: e.def.phase2.line, shield: e.def.phase2.shield || 0 });
      pushLog(b, e.def.phase2.line);
    }
    return ev;
  }

  function playerAttack(b, attackId) {
    if (b.over || b.phase !== 'player') return { ok: false, events: [], logs: [] };
    const attack = ATTACK_MAP[attackId];
    if (!attack) return { ok: false, events: [], logs: [] };
    const p = b.player;
    const e = b.enemy;
    const startLog = b.log.length;
    const events = [];
    b.phase = 'enemy';
    p.shield = p.shield || 0;
    e.tried[attackId] = true;

    let atk = p.atk + (p.physBonus || 0) + (p.nextAtkBonus || 0) + (p.battleAtkBonus || 0);
    p.nextAtkBonus = 0;
    if (hasRelic(p, 'sword_master')) atk = Math.round(atk * 1.1);
    let base = Math.max(1, Math.round(atk * attackFactor(p)));
    if (b.turn === 1 && hasRelic(p, 'faded_badge')) base = Math.round(base * 1.5);
    if (p.allCounterTurns > 0) base = Math.round(base * 1.5);
    if (hasRelic(p, 'berserker_amulet') && p.hp < p.maxHp * 0.3) base = Math.round(base * 1.2);
    if (hasRelic(p, 'executioner_axe') && e.hp < e.maxHp * 0.2) base = Math.round(base * 1.3);
    if (hasRelic(p, 'horizontal_blade') && attackId === 'sweep') base += Math.round(p.atk * 0.2);
    if (hasRelic(p, 'armor_piercer') && (attackId === 'thrust' || attackId === 'left')) base += Math.round(p.atk * 0.2);
    if (hasRelic(p, 'shield_breaker_magic') && e.shield > 0) base += Math.round(p.atk * 0.2);
    let weakness = null;
    for (const w of e.weaknesses) {
      if (!w.broken && w.type === attackId) {
        weakness = w;
        break;
      }
    }
    if (!weakness && p.hybridChop && attackId === 'chop') {
      weakness = e.weaknesses.find((w) => !w.broken && w.type === 'right') || null;
    }
    if (!weakness && e.def.missChance && b.rng.chance(e.def.missChance)) {
      events.push({ type: 'attack', attackId, weak: false, miss: true });
      events.push({ type: 'miss', attackId });
      pushLog(b, `「${attack.name}」被残影闪开——MISS。`);
      endPlayerStatus(p);
      return { ok: true, events, over: false, victory: false, logs: b.log.slice(startLog) };
    }
    let raw = base;
    if (weakness) {
      raw = Math.round(base * 1.5);
      if (hasRelic(p, 'magic_eye')) raw += Math.round(p.atk * 0.25);
      weakness.revealed = true;
    } else if (e.armor > 0) {
      raw = Math.max(1, raw - e.armor);
    }
    if (e.def.physFlat) raw = Math.max(1, raw - e.def.physFlat);
    raw = Math.max(1, Math.round(raw * physicalMult(e, attackId)));
    const comboKey = attackId;
    if (p.comboAttack === comboKey) p.comboTimes = (p.comboTimes || 0) + 1;
    else { p.comboAttack = comboKey; p.comboTimes = 1; }
    const comboCrit = hasRelic(p, 'weak_hunter_badge') && p.comboTimes >= 3;
    if (comboCrit) {
      raw = Math.round(raw * 1.5);
      p.comboTimes = 0;
      p.comboAttack = null;
    }
    events.push({ type: 'attack', attackId, weak: !!weakness, crit: comboCrit });

    const dmgEv = damageEnemy(b, raw, { weak: !!weakness });
    events.push.apply(events, dmgEv);

    if (!b.over) {
      const dealt = dmgEv.find((x) => x.type === 'damage');
      const actual = dealt ? dealt.amount : 0;
      if (actual > 0) {
        if (hasRelic(p, 'vampire_teeth') && p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          events.push({ type: 'heal', target: 'player', amount: 1, item: 'vampire_teeth' });
        }
        if (hasRelic(p, 'rusty_greatsword')) {
          const ev = hurtPlayer(b, 1, { pierce: true });
          events.push.apply(events, ev);
          events.push({ type: 'thorns', amount: 1, item: 'rusty_greatsword' });
        }
        p.physicalUsed = p.physicalUsed || {};
        p.physicalUsed[attackId] = true;
        if (hasRelic(p, 'quintet_amulet') && ['left', 'right', 'thrust', 'chop', 'sweep'].every((k) => p.physicalUsed[k]) && p.allCounterTurns <= 0) {
          p.allCounterTurns = 3;
          events.push({ type: 'allCounter', turns: 3 });
          pushLog(b, '五重奏护符共鸣：获得 3 回合全属性克制。');
        }
      }
      let thorn = 0;
      if (e.def.thorns) thorn += e.def.thorns;
      if (e.thornShield > 0 && actual > 0) {
        const reflect = Math.min(e.thornShield, actual);
        e.thornShield -= reflect;
        thorn += reflect;
      }
      if (thorn > 0) {
        const ev = hurtPlayer(b, thorn, { pierce: true });
        events.push.apply(events, ev);
        events.push({ type: 'thorns', amount: thorn });
        pushLog(b, `反伤：你受到 ${thorn} 点伤害。`);
      }
    }

    if (weakness && !b.over) {
      const step = 1;
      weakness.hits += step;
      if (weakness.hits >= weakness.need) {
        weakness.broken = true;
        weakness.hits = weakness.need;
        e.stunned = true;
        e.shield = 0;
        if (weakness.refresh) e.refreshTimer = weakness.refresh;
        events.push({ type: 'break', weaknessType: weakness.type });
        pushLog(b, `弱点被击破！${e.name}失衡，下回合无法行动。`);
      } else {
        events.push({ type: 'weakness', type: weakness.type, hits: weakness.hits, need: weakness.need });
        pushLog(b, `「${attack.name}」命中弱点！击破进度 ${weakness.hits}/${weakness.need}。`);
      }
      if (hasRelic(p, 'vamp_fang') && p.hp < p.maxHp) {
        const healed = Math.min(Math.round(p.maxHp * 0.01) + 1, p.maxHp - p.hp);
        p.hp += healed;
        events.push({ type: 'heal', target: 'player', amount: healed, item: 'vamp_fang' });
      }
      if (hasRelic(p, 'mana_fang') && p.mp < p.maxMp) {
        const gained = Math.min(Math.round(p.maxMp * 0.01) + 2, p.maxMp - p.mp);
        p.mp += gained;
        events.push({ type: 'mpGain', amount: gained, item: 'mana_fang' });
      }
      if (p.hybridChop && attackId === 'chop') {
        const off = e.weaknesses.find((w) => !w.broken && w.type === 'right' && w !== weakness);
        if (off) {
          off.hits += 1;
          off.revealed = true;
          if (off.hits >= off.need) {
            off.broken = true;
            off.hits = off.need;
          }
          events.push({ type: 'weakness', type: 'right', hits: off.hits, need: off.need });
        }
      }
    }

    if (!b.over) {
      const text = weakness
        ? `你使出「${attack.name}」，造成 ${raw} 点弱点伤害。`
        : `你使出「${attack.name}」，造成 ${raw} 点伤害。`;
      pushLog(b, text);
    }
    endPlayerStatus(p);

    return { ok: true, events, over: b.over, victory: b.victory, logs: b.log.slice(startLog) };
  }

  function playerDefend(b) {
    if (b.over || b.phase !== 'player') return { ok: false, events: [], logs: [] };
    const p = b.player;
    const startLog = b.log.length;
    b.phase = 'enemy';
    const rawShield = hasRelic(p, 'shard_armor') ? Math.round(getDefense(p) * 0.5) : getDefense(p);
    const gain = gainShield(p, rawShield);
    if (hasRelic(p, 'shard_armor')) p.shieldThorns = true;
    pushLog(b, `你举起盾牌，获得 ${gain} 点护盾。`);
    if (hasRelic(p, 'dragon_shield')) {
      const dmg = damageEnemy(b, getDefense(p), {});
      endPlayerStatus(p);
      return { ok: true, events: [{ type: 'shield', target: 'player', amount: gain, total: p.shield }].concat(dmg), over: b.over, logs: b.log.slice(startLog) };
    }
    endPlayerStatus(p);
    return {
      ok: true,
      events: [{ type: 'shield', target: 'player', amount: gain, total: p.shield }],
      over: false,
      logs: b.log.slice(startLog),
    };
  }

  function castSpell(b, spellId, opts) {
    if (b.over || b.phase !== 'player') return { ok: false, events: [], logs: [] };
    const spell = SPELLS[spellId];
    const p = b.player;
    if (!spell || p.spells.indexOf(spellId) === -1) return { ok: false, events: [], logs: [] };
    if (p.magicLocked) return { ok: false, reason: 'silence', events: [], logs: ['绝对禁魔：这个回合无法使用魔法。'] };
    if (spell.once && p.spellUsed[spellId]) return { ok: false, reason: 'once', events: [], logs: ['这场战斗已经使用过。'] };
    let mpCost = spell.mp;
    if (hasRelic(p, 'magic_allergy')) mpCost += Math.round(p.maxMp * 0.01) + 1;
    if (p.mp < mpCost) return { ok: false, reason: 'mp', events: [], logs: ['魔力不足。'] };
    const hpCost = spell.kind === 'bloodMp' ? Math.max(1, Math.round(p.maxHp * spell.hpPct)) : 0;
    if (hpCost && p.hp <= hpCost) return { ok: false, reason: 'hp', events: [], logs: ['生命不足，无法支付代价。'] };
    const startLog = b.log.length;
    const events = [];
    const magicScale = 1;
    const finalize = (value) => Math.round(value * magicScale);
    p.mp -= mpCost;
    b.phase = 'enemy';
    if (hasRelic(p, 'mana_resonance')) {
      const healed = Math.min(Math.round(mpCost * 0.2) + 3, p.maxHp - p.hp);
      if (healed > 0) {
        p.hp += healed;
        events.push({ type: 'heal', target: 'player', amount: healed, item: 'mana_resonance' });
      }
    }
    if (spell.once) p.spellUsed[spellId] = true;
    events.push({ type: 'spell', spellId, tier: spell.tier });

    if (spell.kind === 'heal') {
      const amount = finalize(p.maxHp * spell.healPct + spell.healFlat);
      const healed = Math.min(amount, p.maxHp - p.hp);
      p.hp += healed;
      events.push({ type: 'heal', target: 'player', amount: healed });
      pushLog(b, `你画出了「${spell.name}」，回复 ${healed} 点生命。`);
    } else if (spell.kind === 'shield') {
      let amount = finalize(getDefense(p) * spell.defPower);
      if (hasRelic(p, 'shield_refine')) amount += Math.round(getDefense(p));
      if (hasRelic(p, 'arcane_envoy')) amount += Math.round(getDefense(p) * 0.5);
      const gained = gainShield(p, amount);
      if (hasRelic(p, 'defense_master')) p.statuses.eternal = Math.max(p.statuses.eternal || 0, 1);
      if (hasRelic(p, 'shard_armor')) p.shieldThorns = true;
      events.push({ type: 'shield', target: 'player', amount: gained, total: p.shield });
      pushLog(b, `你画出了「${spell.name}」，获得 ${gained} 点护盾。`);
    } else if (spell.kind === 'regen') {
      p.regenTurns = Math.max(p.regenTurns, spell.turns);
      p.regenPct = Math.max(p.regenPct, spell.healPct);
      events.push({ type: 'regen', pct: spell.healPct, turns: spell.turns });
      pushLog(b, `你画出了「${spell.name}」，接下来 ${spell.turns} 回合持续回复生命。`);
    } else if (spell.kind === 'extraActions') {
      b.extraActions = (b.extraActions || 0) + spell.extra;
      events.push({ type: 'extraActions', amount: spell.extra });
      pushLog(b, `你画出了「${spell.name}」，本回合获得 ${spell.extra} 次额外行动。`);
    } else if (spell.kind === 'bloodMp') {
      p.hp = Math.max(1, p.hp - hpCost);
      const gain = Math.round(p.maxMp * spell.mpPct);
      const actual = Math.min(gain, p.maxMp - p.mp);
      p.mp += actual;
      events.push({ type: 'hpCost', amount: hpCost });
      events.push({ type: 'mpGain', amount: actual });
      pushLog(b, `你画出了「${spell.name}」，支付 ${hpCost} 点生命，获得 ${actual} 点魔力。`);
    } else if (spell.kind === 'counter') {
      const amount = finalize(p.atk * spell.counterPct + spell.counterFlat);
      p.counter = (p.counter || 0) + amount;
      events.push({ type: 'counter', amount: p.counter });
      pushLog(b, `你画出了「${spell.name}」，获得 ${amount} 点反击。`);
    } else if (spell.kind === 'defenseBuff') {
      let shieldAmount = finalize(p.maxHp * spell.shieldPct);
      if (hasRelic(p, 'shield_refine')) shieldAmount += Math.round(getDefense(p));
      const tempDef = Math.round(getDefense(p) * spell.tempDefPct) + spell.tempDefFlat;
      const gained = gainShield(p, shieldAmount);
      p.tempDef = (p.tempDef || 0) + tempDef;
      if (hasRelic(p, 'defense_master')) p.statuses.eternal = Math.max(p.statuses.eternal || 0, 1);
      events.push({ type: 'shield', target: 'player', amount: gained, total: p.shield });
      events.push({ type: 'tempDef', amount: tempDef, total: p.tempDef });
      pushLog(b, `你画出了「${spell.name}」，获得 ${shieldAmount} 点护盾与 ${tempDef} 点临时防御。`);
    } else if (spell.kind === 'eternalShield') {
      p.eternalShieldStacks = (p.eternalShieldStacks || 0) + 1;
      events.push({ type: 'eternalShield', stacks: p.eternalShieldStacks });
      pushLog(b, `你画出了「${spell.name}」，此后每回合获得护盾（可叠加）。`);
    } else if (spell.kind === 'freeze') {
      b.enemy.atkDownPct = Math.max(b.enemy.atkDownPct, spell.atkDownPct);
      b.enemy.atkDownTurns = 999;
      events.push({ type: 'chill', pct: spell.atkDownPct, turns: 999, permanent: true });
      pushLog(b, `你画出了「${spell.name}」，敌人本场战斗攻击永久降低 25%。`);
    } else if (spell.kind === 'damage') {
      const hits = spell.hits || 1;
      let total = 0;
      let weakHit = false;
      for (let i = 0; i < hits && !b.over; i++) {
        let weakness = null;
        if (spell.attackType) {
          weakness = b.enemy.weaknesses.find((w) => !w.broken && w.type === spell.attackType) || null;
        }
        if (!weakness && spell.category === 'attack') {
          weakness = b.enemy.weaknesses.find((w) => !w.broken && w.type === 'magic') || null;
        }
        let spellAtk = p.atk + (p.battleAtkBonus || 0);
        if (hasRelic(p, 'attack_refine')) spellAtk += p.atk * 0.3;
        if (hasRelic(p, 'arcane_envoy')) spellAtk += p.atk * 0.2;
        if (hasRelic(p, 'shield_breaker_magic') && b.enemy.shield > 0) spellAtk += p.atk * 0.2;
        let amount = finalize(spellAtk * spell.power * attackFactor(p));
        amount = Math.round(amount * magicMult(b.enemy));
        if (weakness) {
          amount = Math.round(amount * 1.5);
          if (hasRelic(p, 'magic_eye')) amount += Math.round(p.atk * 0.25);
          weakness.revealed = true;
          weakHit = true;
        }
        const dmgEv = damageEnemy(b, amount, { spell: true, pierce: !!spell.pierce, weak: !!weakness });
        events.push.apply(events, dmgEv);
        total += amount;
        if (weakness && !b.over) {
          const step = 1;
          weakness.hits += step;
          if (weakness.hits >= weakness.need) {
            weakness.broken = true;
            weakness.hits = weakness.need;
            b.enemy.stunned = true;
            b.enemy.shield = 0;
            if (weakness.refresh) b.enemy.refreshTimer = weakness.refresh;
            events.push({ type: 'break', weaknessType: weakness.type });
            pushLog(b, `「${spell.name}」击破弱点！${b.enemy.name}失衡。`);
          } else {
            events.push({ type: 'weakness', type: weakness.type, hits: weakness.hits, need: weakness.need });
            pushLog(b, `「${spell.name}」命中弱点！击破进度 ${weakness.hits}/${weakness.need}。`);
          }
        }
      }
      if (spell.killMp && b.over && b.victory) events.push({ type: 'permMp', amount: 1 });
      if (spell.debuffPct) {
        b.enemy.atkDownTurns = Math.max(b.enemy.atkDownTurns, spell.debuffTurns || 2);
        b.enemy.atkDownPct = Math.max(b.enemy.atkDownPct, spell.debuffPct);
        events.push({ type: 'chill', pct: spell.debuffPct, turns: spell.debuffTurns || 2 });
      }
      pushLog(b, `你画出了「${spell.name}」，造成 ${total} 点${weakHit ? '弱点' : ''}伤害。`);
    } else if (spell.kind === 'drain') {
      const amount = Math.round(finalize(p.atk * spell.power * attackFactor(p)) * magicMult(b.enemy));
      events.push.apply(events, damageEnemy(b, amount, { spell: true }));
      const healed = Math.min(finalize(p.atk * spell.drainPct), p.maxHp - p.hp);
      if (healed > 0) {
        p.hp += healed;
        events.push({ type: 'heal', target: 'player', amount: healed });
      }
      pushLog(b, `你画出了「${spell.name}」，造成 ${amount} 点伤害并回复 ${healed} 点生命。`);
    }
    if (!b.over) {
      if (hasRelic(p, 'flesh_magic') && (spell.tier === 'advanced' || spell.tier === 'ultimate')) {
        const gain = Math.round(p.maxHp * 0.01) + 2;
        p.maxHp += gain;
        p.hp += gain;
        events.push({ type: 'maxHp', amount: gain, item: 'flesh_magic' });
      }
      if (hasRelic(p, 'element_gift')) {
        const roll = b.rng.next();
        if (roll < 0.25) {
          const healed = Math.min(2, p.maxHp - p.hp);
          p.hp += healed;
          events.push({ type: 'heal', target: 'player', amount: healed, item: 'element_gift' });
        } else if (roll < 0.5) {
          const gained = Math.min(2, p.maxMp - p.mp);
          p.mp += gained;
          events.push({ type: 'mpGain', amount: gained, item: 'element_gift' });
        } else if (roll < 0.75) {
          p.nextAtkBonus = (p.nextAtkBonus || 0) + 2;
          events.push({ type: 'nextAtk', amount: 2 });
        } else {
          gainShield(p, 2);
          events.push({ type: 'shield', target: 'player', amount: 2, total: p.shield, item: 'element_gift' });
        }
      }
      if (hasRelic(p, 'arcane_envoy')) {
        const healed = Math.min(2, p.maxHp - p.hp);
        p.hp += healed;
        const gained = Math.min(2, p.maxMp - p.mp);
        p.mp += gained;
        gainShield(p, 2);
        events.push({ type: 'heal', target: 'player', amount: healed, item: 'arcane_envoy' });
      }
      endPlayerStatus(p);
    }
    return { ok: true, events, over: b.over, victory: b.victory, logs: b.log.slice(startLog) };
  }

  function failSpell(b, spellId) {
    if (b.over || b.phase !== 'player') return { ok: false, events: [], logs: [] };
    const spell = SPELLS[spellId];
    const p = b.player;
    if (!spell) return { ok: false, events: [], logs: [] };
    const startLog = b.log.length;
    p.mp = Math.max(0, p.mp - spell.mp);
    if (b.enemy.def.failMpPenalty) {
      p.mp = Math.max(0, p.mp - b.enemy.def.failMpPenalty);
      pushLog(b, `禁术反噬：额外失去 ${b.enemy.def.failMpPenalty} 点魔力。`);
    }
    if (hasRelic(p, 'mana_siphon_crystal')) {
      const gained = Math.min(Math.round(p.maxMp * 0.03) + 4, p.maxMp - p.mp);
      p.mp += gained;
      pushLog(b, `魔力虹吸水晶回复 ${gained} 点魔力。`);
    }
    if (hasRelic(p, 'spilt_ink')) {
      const ev = damageEnemy(b, 4, { pierce: true });
      pushLog(b, '溢出的墨水对敌人造成 4 点伤害。');
      if (b.over) return { ok: true, events: ev, over: true, victory: true, logs: b.log.slice(startLog) };
    }
    b.phase = 'enemy';
    pushLog(b, `符阵崩解——「${spell.name}」施放失败，你浪费了这个回合。`);
    endPlayerStatus(p);
    return { ok: true, events: [{ type: 'fail', spellId }], over: false, logs: b.log.slice(startLog) };
  }

  function hurtPlayer(b, raw, opts) {
    opts = opts || {};
    const p = b.player;
    const ev = [];
    if (hasRelic(p, 'light_feather') && b.rng.chance(0.05)) {
      ev.push({ type: 'dodge' });
      pushLog(b, '你侧身闪过——攻击落空。');
      return ev;
    }
    let dmg = Math.max(0, Math.round(raw + (p.damageTakenBonus || 0)));
    let blocked = 0;
    if (p.shield > 0 && !opts.pierce) {
      blocked = Math.min(p.shield, dmg);
      p.shield -= blocked;
      dmg -= blocked;
    }
    if (dmg > 0) p.hp = Math.max(0, p.hp - dmg);
    ev.push({ type: 'damage', target: 'player', amount: dmg, blocked, pierce: !!opts.pierce });
    if (p.hp <= 0 && hasRelic(p, 'undying_fire') && !p.undyingUsed) {
      p.undyingUsed = true;
      p.hp = Math.max(1, Math.round(p.maxHp * 0.1));
      ev.push({ type: 'undying' });
      pushLog(b, '不死之火燃起——你从死亡边缘回来了。');
    }
    if (p.hp <= 0) {
      b.over = true;
      b.victory = false;
      b.phase = 'over';
      ev.push({ type: 'defeat' });
      pushLog(b, '你的回响，在这里断了。');
    }
    return ev;
  }

  function enemyTurn(b) {
    if (b.over) return { events: [], over: true, victory: false, logs: [] };
    const e = b.enemy;
    const p = b.player;
    const startLog = b.log.length;
    const events = [];
    b.phase = 'enemy';
    // Guard shields expire when the enemy acts; a phase-transition shield is
    // granted during the player's turn and must survive into the next one.
    if (e.keepShield) e.keepShield = false;
    else {
      e.shield = 0;
      e.thornShield = 0;
    }

    if (e.stunned) {
      e.stunned = false;
      events.push({ type: 'stunned' });
      pushLog(b, `${e.name}仍在失衡中，无法行动。`);
      tickEnemyDebuff(e);
      chooseIntent(b);
      return { events, over: false, logs: b.log.slice(startLog) };
    }

    const it = e.intent;
    if (!it) {
      chooseIntent(b);
      return { events, over: false, logs: b.log.slice(startLog) };
    }
    e.lastUsed[it.id] = b.turn;
    if (it.once) e.intentUsed[it.id] = true;
    events.push({ type: 'enemyAction', intent: it });

    if (it.kind === 'skip') {
      e.skipIntent = false;
      events.push({ type: 'skip', reason: 'timewatch' });
      pushLog(b, `${e.name}的时间被怀表拨停了，这一手没有发生。`);
      chooseIntent(b);
      return { events, over: false, logs: b.log.slice(startLog) };
    }
    if (it.kind === 'none') {
      e.petrified = Math.max(0, e.petrified - 1);
      events.push({ type: 'petrify', turns: e.petrified });
      pushLog(b, `${e.name}仍是一尊石像，纹丝不动。`);
      if (e.petrified === 0) {
        e.atk += e.def.petrifyAtk || 0;
        events.push({ type: 'buff', target: 'enemy', amount: e.def.petrifyAtk || 0 });
        pushLog(b, `${e.name}苏醒了，攻击力永久提升。`);
      }
      chooseIntent(b);
      return { events, over: false, logs: b.log.slice(startLog) };
    }
    if (it.kind === 'charge') {
      e.charging = true;
      events.push({ type: 'charge' });
      pushLog(b, `${e.name}开始蓄力，下一击将造成毁灭性伤害。`);
      if (e.def.shieldRegen) {
        e.shield += e.def.shieldRegen;
        events.push({ type: 'shield', target: 'enemy', amount: e.def.shieldRegen, total: e.shield, regen: true });
      }
      chooseIntent(b);
      return { events, over: false, logs: b.log.slice(startLog) };
    }

    if (it.kind === 'attack') {
      const hits = it.hits || 1;
      let total = 0;
      const atkBonus = it.fixed ? 0 : Math.max(0, e.atk - e.def.atk);
      for (let i = 0; i < hits; i++) {
        if (b.over) break;
        const down = e.atkDownTurns > 0 ? e.atkDownPct : 0;
        let dmgBase = it.dmgMin != null && !it.fixed ? rollRange(b.rng, it.dmgMin, it.dmgMax) : it.dmg || 0;
        let dmg = (dmgBase + atkBonus) * (1 - down);
        dmg = Math.max(1, Math.round(dmg));
        const ev = hurtPlayer(b, dmg, { pierce: !!it.pierceShield, enemyAttack: true });
        events.push.apply(events, ev);
        const dmgEv = ev.find((x) => x.type === 'damage');
        const dealt = dmgEv ? dmgEv.amount : 0;
        total += dealt;
        if (!b.over && p.playerThorns > 0) {
          const tev = damageEnemy(b, p.playerThorns, { counter: true });
          events.push.apply(events, tev);
        }
        if (!b.over && p.shieldThorns && dmgEv && dmgEv.blocked > 0) {
          const tev = damageEnemy(b, dmgEv.blocked, { counter: true });
          events.push.apply(events, tev);
        }
        if (dealt > 0 && e.def.frostOnHit) {
          p.statuses.frost = 1;
          p.statuses.frostStacks = (p.statuses.frostStacks || 0) + 1;
          events.push({ type: 'frost', stacks: p.statuses.frostStacks });
        }
        if (p.counter > 0 && !b.over) {
          const counterEv = damageEnemy(b, p.counter, { counter: true });
          events.push.apply(events, counterEv);
          pushLog(b, `反击造成 ${p.counter} 点伤害。`);
        }
        if (b.over) break;
      }
      e.usedClaw = true;
      if (!b.over) {
        if (total > 0) pushLog(b, `${e.name}使出「${it.name}」，造成 ${total} 点伤害${it.pierceShield ? '（穿透护盾）' : ''}。`);
        else pushLog(b, `${e.name}使出「${it.name}」，攻击落空了。`);
      }
      if (it.id === 'overload') e.charging = false;
      if (!b.over && e.def.healOnDamage && total > 0) {
        const healed = Math.min(Math.round(total * e.def.healOnDamage), e.maxHp - e.hp);
        if (healed > 0) {
          e.hp += healed;
          events.push({ type: 'heal', target: 'enemy', amount: healed, lifesteal: true });
          pushLog(b, `${e.name}汲取鲜血，回复 ${healed} 点生命。`);
        }
      }
    } else if (it.kind === 'defend') {
      const gain = it.shieldMin != null ? rollRange(b.rng, it.shieldMin, it.shieldMax) : it.shield || 0;
      e.shield += gain;
      events.push({ type: 'shield', target: 'enemy', amount: gain, total: e.shield });
      pushLog(b, `${e.name}使出「${it.name}」，获得 ${gain} 点护盾。`);
    } else if (it.kind === 'heal') {
      const rawHeal = it.healMin != null ? rollRange(b.rng, it.healMin, it.healMax) : it.heal || 0;
      const amount = Math.min(rawHeal, e.maxHp - e.hp);
      e.hp += amount;
      events.push({ type: 'heal', target: 'enemy', amount });
      pushLog(b, `${e.name}使出「${it.name}」，回复 ${amount} 点生命。`);
    } else if (it.kind === 'buff') {
      e.atk += it.buff || 0;
      events.push({ type: 'buff', target: 'enemy', amount: it.buff || 0 });
      pushLog(b, `${e.name}使出「${it.name}」，攻击力提升了。`);
    } else if (it.kind === 'curse') {
      addWeak(p, it.curseTurns || it.curse || 2, it.cursePct || 0.1);
      events.push({ type: 'curse', turns: it.curseTurns || it.curse || 2 });
      pushLog(b, `${e.name}念出「${it.name}」——你的攻击力下降了 ${it.curseTurns || it.curse || 2} 回合。`);
    } else if (it.kind === 'silence') {
      p.statuses.magicLock = 1;
      addWeak(p, it.curse || 2, 0.1);
      events.push({ type: 'silence', turns: 1 });
      pushLog(b, `${e.name}降下「${it.name}」——下回合无法使用魔法，并陷入虚弱。`);
    } else if (it.kind === 'drain') {
      const ev = hurtPlayer(b, it.dmg || 0, { pierce: !!it.pierceShield });
      events.push.apply(events, ev);
      if (!b.over) {
        const healed = Math.min(it.heal || 0, e.maxHp - e.hp);
        e.hp += healed;
        events.push({ type: 'heal', target: 'enemy', amount: healed });
      }
      if (!b.over) pushLog(b, `${e.name}使出「${it.name}」，吸取了你的生命。`);
    } else if (it.kind === 'thornShield') {
      const gain = it.shield || 0;
      e.shield += gain;
      e.thornShield = Math.max(e.thornShield, gain);
      events.push({ type: 'shield', target: 'enemy', amount: gain, total: e.shield, thorns: gain });
      pushLog(b, `${e.name}使出「${it.name}」，获得 ${gain} 点带刺护盾。`);
    } else if (it.kind === 'curl') {
      const gain = it.shield || 0;
      e.shield += gain;
      e.hideWeakTurns = (it.hideWeak || 1) + 1;
      events.push({ type: 'shield', target: 'enemy', amount: gain, total: e.shield, hideWeak: true });
      pushLog(b, `${e.name}蜷缩起来，获得 ${gain} 点护盾并暂时隐藏弱点。`);
    } else if (it.kind === 'defendCurse') {
      const gain = it.shield || 0;
      e.shield += gain;
      addWeak(p, it.curseTurns || 1, it.cursePct || 0.1);
      events.push({ type: 'shield', target: 'enemy', amount: gain, total: e.shield });
      events.push({ type: 'curse', turns: it.curseTurns || 1 });
      pushLog(b, `${e.name}使出「${it.name}」，获得 ${gain} 点护盾并削弱了你。`);
    } else if (it.kind === 'offering') {
      const cost = Math.round(e.maxHp * (it.hpCostPct || 0.1));
      e.hp = Math.max(1, e.hp - cost);
      e.atk += it.buff || 1;
      events.push({ type: 'enemyHpCost', amount: cost });
      events.push({ type: 'buff', target: 'enemy', amount: it.buff || 1 });
      const ev = hurtPlayer(b, it.dmg || 8);
      events.push.apply(events, ev);
      pushLog(b, `${e.name}以 ${cost} 点生命献祭，攻击力永久提升。`);
    }

    if (!b.over && e.def.shieldRegen) {
      e.shield += e.def.shieldRegen;
      events.push({ type: 'shield', target: 'enemy', amount: e.def.shieldRegen, total: e.shield, regen: true });
      pushLog(b, `${e.name}自动修复，恢复 ${e.def.shieldRegen} 点护盾。`);
    }
    if (!b.over && e.def.regenPct) {
      const healed = Math.min(Math.round(e.maxHp * e.def.regenPct), e.maxHp - e.hp);
      if (healed > 0) {
        e.hp += healed;
        events.push({ type: 'heal', target: 'enemy', amount: healed, regen: true });
        pushLog(b, `${e.name}恢复 ${healed} 点生命。`);
      }
    }
    if (!b.over) applyEndTurnItems(b);
    if (!b.over) tickEnemyDebuff(e);
    if (!b.over) chooseIntent(b);
    return { events, over: b.over, victory: b.victory, logs: b.log.slice(startLog) };
  }

  function tickEnemyDebuff(e) {
    if (e.atkDownTurns > 0) {
      e.atkDownTurns -= 1;
      if (e.atkDownTurns <= 0) e.atkDownPct = 0;
    }
  }

  function applyEndTurnItems(b) {
    if (b.over) return;
    const p = b.player;
    const e = b.enemy;
    if (hasRelic(p, 'hell_contract')) {
      const self = Math.max(1, Math.round(p.maxHp * 0.01));
      const foe = Math.max(1, Math.round(e.maxHp * 0.01));
      p.hp = Math.max(0, p.hp - self);
      if (p.hp <= 0) {
        b.over = true;
        b.victory = false;
        b.phase = 'over';
        pushLog(b, '地狱契约反噬，你倒下了。');
        return;
      }
      const ev = damageEnemy(b, foe, { pierce: true });
      if (ev.length) pushLog(b, '地狱契约灼烧了双方。');
      if (b.over) return;
    }
    const shards = itemCount(p, 'creation_shard');
    if (shards > 0) {
      damageEnemy(b, shards, { pierce: true });
      if (b.over) return;
    }
    if (hasRelic(p, 'overflow_energy') && p.shield > 0) {
      const overflow = p.shield;
      p.shield = 0;
      damageEnemy(b, overflow, {});
    }
  }

  function startPlayerTurn(b) {
    if (b.over) return;
    b.turn += 1;
    b.phase = 'player';
    const p = b.player;
    const st = p.statuses;
    if (!(st.eternal > 0)) p.shield = 0;
    if (st.eternal > 0) st.eternal = Math.max(0, st.eternal - 1);
    if (st.confusion > 0) st.confusion = Math.max(0, st.confusion - 1);
    if (b.enemy.etherealPhase) b.enemy.etherealPhase = b.enemy.etherealPhase === 'spirit' ? 'solid' : 'spirit';
    if (b.enemy.hideWeakTurns > 0) b.enemy.hideWeakTurns -= 1;
    if (b.enemy.refreshTimer > 0) {
      b.enemy.refreshTimer -= 1;
      if (b.enemy.refreshTimer <= 0) {
        b.enemy.weaknesses.forEach((w) => {
          if (b.enemy.refreshCount < 2) {
            w.broken = false;
            w.hits = 0;
            w.revealed = true;
          }
        });
        b.enemy.refreshCount += 1;
        pushLog(b, `${b.enemy.name}的弱点重新浮现。`);
      }
    }
    if (st.frost > 0) b.player.mp = Math.max(0, b.player.mp - (st.frostStacks || 1));
    if (st.magicLock > 0) {
      b.player.magicLocked = true;
      st.magicLock -= 1;
    } else {
      b.player.magicLocked = false;
    }
    let mpRegen = 0;
    mpRegen += p.mpRegenFlat || 0;
    if (hasRelic(p, 'meditation_bead')) mpRegen += Math.round(p.maxMp * 0.03) + 1;
    if (hasRelic(p, 'magic_body')) {
      mpRegen += 3;
      if (p.maxMp >= 60 && !p.magicBodyAtk) {
        p.magicBodyAtk = true;
        p.atk += 1;
      }
    }
    if (hasRelic(p, 'magic_collector') && p.spells.length >= 7) mpRegen += 2;
    if (hasRelic(p, 'blood_devourer') && p.maxHp >= 100 && !p.bloodAtkBonus) {
      p.bloodAtkBonus = true;
      p.atk += 1;
    }
    p.mp = Math.min(p.maxMp, p.mp + mpRegen);
    if (hasRelic(p, 'life_essence')) p.hp = Math.min(p.maxHp, p.hp + 1);
    if (hasRelic(p, 'life_orb')) p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.03) + 2);
    if (hasRelic(p, 'blood_devourer')) p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.02));
    if (hasRelic(p, 'unbreakable_shield')) gainShield(p, Math.round(getDefense(p) * 0.2) + 1);
    if (hasRelic(p, 'dragon_shield')) gainShield(p, Math.round(getDefense(p) * 0.2));
    if (p.eternalShieldStacks > 0) gainShield(p, Math.round(getDefense(p) * p.eternalShieldStacks));
    if (p.regenTurns > 0) {
      const amount = Math.min(Math.round(p.maxHp * (p.regenPct || 0)), p.maxHp - p.hp);
      if (amount > 0) p.hp += amount;
      p.regenTurns -= 1;
    }
    if (p.allCounterTurns > 0) p.allCounterTurns = Math.max(0, p.allCounterTurns - 1);
    b.extraActions = 0;
    if (!b.enemy.intent) chooseIntent(b);
  }

  /* ---------------------------------------------------------- spell match */
  function samePoint(a, b) {
    return a[0] === b[0] && a[1] === b[1];
  }
  function dedupePath(path) {
    const out = [];
    for (const pt of path) {
      if (!out.length || !samePoint(out[out.length - 1], pt)) out.push([pt[0], pt[1]]);
    }
    return out;
  }
  function pathEquals(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!samePoint(a[i], b[i])) return false;
    return true;
  }
  function pathDistance(a, b) {
    const n = a.length;
    const m = b.length;
    const dp = new Array(m + 1);
    for (let j = 0; j <= m; j++) dp[j] = j;
    for (let i = 1; i <= n; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= m; j++) {
        const tmp = dp[j];
        const cost = samePoint(a[i - 1], b[j - 1]) ? 0 : 1;
        dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
        prev = tmp;
      }
    }
    return dp[m];
  }
  function isAdjacent(a, b) {
    return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1;
  }
  function matchPattern(drawn, target, tolerance) {
    const d = dedupePath(drawn || []);
    const t = dedupePath(target || []);
    const rev = t.slice().reverse();
    const tol = tolerance == null ? 1 : tolerance;
    if (pathEquals(d, t) || pathEquals(d, rev)) {
      return { ok: true, perfect: true, distance: 0 };
    }
    const dist = Math.min(pathDistance(d, t), pathDistance(d, rev));
    return { ok: dist <= tol, perfect: false, distance: dist };
  }
  function isValidMove(a, b) {
    return isAdjacent(a, b);
  }
  function segmentKey(a, b) {
    const p1 = a[0] + ',' + a[1];
    const p2 = b[0] + ',' + b[1];
    return p1 < p2 ? p1 + '|' + p2 : p2 + '|' + p1;
  }
  function spellStrokes(spell) {
    if (!spell) return [];
    return spell.strokes && spell.strokes.length ? spell.strokes : [spell.pattern || []];
  }
  function segmentsOfPath(path) {
    const set = new Set();
    for (let i = 1; i < (path || []).length; i++) set.add(segmentKey(path[i - 1], path[i]));
    return set;
  }
  function segmentsOfTarget(target) {
    if (!Array.isArray(target) || !target.length) return new Set();
    const multi = Array.isArray(target[0]) && Array.isArray(target[0][0]);
    const set = new Set();
    (multi ? target : [target]).forEach((path) => {
      segmentsOfPath(path).forEach((key) => set.add(key));
    });
    return set;
  }
  function matchSpellStrokes(strokes, target) {
    const targetSegs = segmentsOfTarget(target);
    const drawnSegs = new Set();
    (strokes || []).forEach((stroke) => {
      for (const key of segmentsOfPath(stroke)) drawnSegs.add(key);
    });
    const missing = [];
    const extra = [];
    targetSegs.forEach((key) => {
      if (!drawnSegs.has(key)) missing.push(key);
    });
    drawnSegs.forEach((key) => {
      if (!targetSegs.has(key)) extra.push(key);
    });
    return { ok: missing.length === 0 && extra.length === 0, missing, extra, drawn: drawnSegs.size, target: targetSegs.size };
  }
  /* ------------------------------------------------------------- run/map */
  function genMap(rng) {
    const r = rng || makeRng((Date.now() ^ 0x9e3779b9) >>> 0);
    const rare = { rest: 1, elite: 1, shop: 1 };
    const weights = { battle: 53, unknown: 22, rest: 12, elite: 8, shop: 5 };
    const fixed = { 0: 'battle', 6: 'elite', 7: 'magic', 15: 'rest', 16: 'boss' };
    const layers = [];
    const choose = (pool) => {
      const total = pool.reduce((sum, t) => sum + weights[t], 0);
      let roll = r.next() * total;
      for (const t of pool) {
        roll -= weights[t];
        if (roll <= 0) return t;
      }
      return pool[pool.length - 1];
    };
    for (let layer = 0; layer < 17; layer++) {
      const nodes = [];
      for (let lane = 0; lane < 3; lane++) {
        let type = fixed[layer] || null;
        if (!type) {
          const prev = layers[layer - 1];
          const prevTypes = prev
            ? [prev.nodes[lane - 1], prev.nodes[lane], prev.nodes[lane + 1]].filter(Boolean).map((n) => n.type)
            : [];
          let pool = Object.keys(weights);
          if (layer < 5) pool = pool.filter((t) => t !== 'elite' && t !== 'rest');
          if (layer >= 13) pool = pool.filter((t) => t !== 'rest');
          if (layer === 5 || layer === 14) pool = pool.filter((t) => !rare[t]);
          if (prevTypes.some((t) => rare[t])) pool = pool.filter((t) => !rare[t]);
          const restNear = [layers[layer - 1], layers[layer - 2]].some((prevLayer) =>
            prevLayer && [prevLayer.nodes[lane - 1], prevLayer.nodes[lane], prevLayer.nodes[lane + 1]].some((n) => n && n.type === 'rest')
          );
          if (restNear) pool = pool.filter((t) => t !== 'rest');
          if (!pool.length) pool = ['battle', 'unknown'];
          type = choose(pool);
        }
        nodes.push({ lane, type, uid: 'm' + (layer + 1) + '_' + lane, next: [] });
      }
      layers.push({ layer, nodes });
    }
    for (let layer = 0; layer < 16; layer++) {
      for (let lane = 0; lane < 3; lane++) {
        const node = layers[layer].nodes[lane];
        const nextLanes = node.type === 'rest' ? [lane] : lane === 0 ? [0, 1] : lane === 1 ? [1, 2] : [1, 2];
        node.next.push(...nextLanes);
      }
    }
    return { layers };
  }
  function pickEnemy(floor, nodeType, rng) {
    if (nodeType === 'boss') return rng.pick(BOSS_ENCOUNTERS);
    if (nodeType === 'elite') return rng.pick(ELITE_ENCOUNTERS);
    return rng.pick(NORMAL_ENCOUNTERS);
  }
  function encounterOpts(floor, nodeType) {
    return {};
  }
  function shardsForNode(nodeType, floor) {
    if (nodeType === 'boss') return 30;
    if (nodeType === 'elite') return 10 + floor;
    if (nodeType === 'battle') return 3 + floor;
    return 0;
  }

  function spellUnlockedAt(sp, floor) {
    if (sp.tier === 'basic') return true;
    if (sp.tier === 'advanced') return floor >= 3;
    if (sp.tier === 'ultimate') return floor >= 6;
    return false;
  }
  function pickTieredSpell(pool, floor, rng, elite) {
    const weighted = [];
    pool.forEach((sp) => {
      if (!spellUnlockedAt(sp, floor)) return;
      let w = 4;
      if (sp.tier === 'advanced') w = 2;
      if (sp.tier === 'ultimate') w = elite ? 1.1 : 0.45;
      weighted.push({ sp, w });
    });
    if (!weighted.length) return null;
    const total = weighted.reduce((s, x) => s + x.w, 0);
    let roll = rng.next() * total;
    for (const x of weighted) {
      roll -= x.w;
      if (roll <= 0) return x.sp;
    }
    return weighted[weighted.length - 1].sp;
  }
  function pickLevelSpells(player, level, count, rng) {
    const r = rng || makeRng((Date.now() ^ 0x51ed) >>> 0);
    const known = player.spells || [];
    let pool = SPELL_LIST.filter((s) => known.indexOf(s.id) === -1);
    const lv = Math.min(28, Math.max(0, level));
    const weights = { basic: Math.max(0, 74 - 1.5 * lv), advanced: 26 + 0.75 * lv, ultimate: 0.75 * lv };
    const out = [];
    while (pool.length && out.length < (count || 3)) {
      const tiers = ['basic', 'advanced', 'ultimate'].filter((t) => weights[t] > 0 && pool.some((s) => s.tier === t));
      if (!tiers.length) break;
      const total = tiers.reduce((s, t) => s + weights[t], 0);
      let roll = r.next() * total;
      let tier = tiers[tiers.length - 1];
      for (const t of tiers) {
        roll -= weights[t];
        if (roll <= 0) {
          tier = t;
          break;
        }
      }
      const cand = pool.filter((s) => s.tier === tier);
      const sp = cand[Math.floor(r.next() * cand.length)] || cand[0];
      if (!sp) break;
      out.push(sp);
      pool = pool.filter((s) => s.id !== sp.id);
    }
    return out;
  }
  function spellPrice(sp) {
    if (sp.tier === 'ultimate') return 210;
    if (sp.tier === 'advanced') return 150;
    return 100;
  }

  function genRewards(player, floor, rng, opts) {
    opts = opts || {};
    const r = rng || makeRng((Date.now() ^ 0x1234) >>> 0);
    const level = opts.level || 1;
    const echo = !!opts.echo;
    const itemLevel = echo ? 'echo' : 'normal';
    const itemPool = RELIC_LIST.filter((x) => x.level === itemLevel && (x.repeatable || !hasRelic(player, x.id)));
    const cards = [];
    const used = {};
    let spellCards = 0;
    let guard = 0;
    while (cards.length < 3 && guard++ < 80) {
      const wantSpell = !echo && spellCards < 1 && r.chance(0.1);
      let card = null;
      if (wantSpell) {
        const sp = pickLevelSpells(player, level, 6, r).find((s) => !used['s' + s.id]);
        if (sp) {
          used['s' + sp.id] = true;
          card = {
            kind: 'spell',
            ref: sp.id,
            name: sp.name,
            icon: sp.icon,
            color: sp.color,
            tag: (MAGIC_TIERS[sp.tier] || MAGIC_TIERS.basic).label + '魔法',
            desc: sp.desc,
            sub: '消耗 ' + sp.mp + ' 魔力',
          };
        }
      } else if (itemPool.length) {
        const rl = r.pick(itemPool);
        if (!used['r' + rl.id]) {
          used['r' + rl.id] = true;
          card = {
            kind: 'relic',
            ref: rl.id,
            name: rl.name,
            icon: rl.icon,
            color: rl.color,
            tag: ITEM_LEVELS[rl.level].label,
            desc: rl.desc,
            sub: rl.level === 'echo' ? '回响道具' : '普通道具',
          };
        }
      }
      if (card) {
        cards.push(card);
        if (card.kind === 'spell') spellCards += 1;
      }
    }
    let safety = 0;
    while (cards.length < 3 && safety++ < 20) {
      const pool = RELIC_LIST.filter((x) => x.level === itemLevel && !used[x.id]);
      if (!pool.length) break;
      const rl = pool[0];
      used[rl.id] = true;
      cards.push({ kind: 'relic', ref: rl.id, name: rl.name, icon: rl.icon, color: rl.color, tag: ITEM_LEVELS[rl.level].label, desc: rl.desc, sub: '永久生效' });
    }
    return cards;
  }

  function applyCard(player, card) {
    if (!card) return { ok: false };
    if (card.kind === 'spell') {
      if (!learnSpell(player, card.ref)) return { ok: false, reason: 'known' };
      return { ok: true, type: 'spell', id: card.ref };
    }
    if (card.kind === 'relic') {
      const item = RELICS[card.ref];
      if (item && !item.repeatable && hasRelic(player, card.ref)) return { ok: false, reason: 'owned' };
      if (!addRelic(player, card.ref)) return { ok: false, reason: 'owned' };
      return { ok: true, type: 'relic', id: card.ref };
    }
    if (card.kind === 'essence') {
      applyEssence(player, card.ref);
      return { ok: true, type: 'essence', id: card.ref };
    }
    return { ok: false };
  }
  function applyEssence(p, id) {
    if (id === 'ess_hp') {
      p.maxHp += 8;
      p.hp = Math.min(p.maxHp, p.hp + 8);
    } else if (id === 'ess_mp') {
      p.maxMp += 8;
      p.mp = Math.min(p.maxMp, p.mp + 8);
    } else if (id === 'ess_atk') {
      p.atk += 1;
    }
  }

  function shopPrice(base, r) {
    return Math.round(base * (0.95 + 0.1 * r.next()));
  }

  function genShop(player, level, rng) {
    const r = rng || makeRng((Date.now() ^ 0xabcd) >>> 0);
    const items = [];
    const relics = RELIC_LIST.filter((x) => x.level === 'normal' && (x.repeatable || !hasRelic(player, x.id)));
    for (const rl of r.shuffle(relics).slice(0, 3)) {
      items.push({
        kind: 'relic',
        ref: rl.id,
        price: shopPrice(65 + Math.floor(r.next() * 26), r),
        name: rl.name,
        icon: rl.icon,
        color: rl.color,
        desc: rl.desc,
        tag: '普通道具',
      });
    }
    const spells = pickLevelSpells(player, level, 6, r).slice(0, 3);
    for (const sp of spells) {
      items.push({
        kind: 'spell',
        ref: sp.id,
        price: shopPrice(spellPrice(sp), r),
        name: sp.name,
        icon: sp.icon,
        color: sp.color,
        desc: sp.desc,
        tag: (MAGIC_TIERS[sp.tier] || MAGIC_TIERS.basic).label + '魔法',
      });
    }
    return items.map((item, i) => Object.assign({}, item, { uid: 'shop_' + i }));
  }

  return {
    VERSION,
    ATTACKS,
    ATTACK_MAP,
    SPELLS,
    SPELL_LIST,
    MAGIC_TIERS,
    ADVANCED_VIEW_LIMIT,
    ITEM_LEVELS,
    RELICS,
    RELIC_LIST,
    ENEMIES,
    NODE_TYPES,
    UPGRADES,
    ESSENCES,
    makeRng,
    clamp,
    hasRelic,
    defaultSave,
    normalizeSave,
    newPlayer,
    getDefense,
    upgradeCost,
    buyUpgrade,
    addRelic,
    learnSpell,
    createBattle,
    chooseIntent,
    introspectWeakness,
    playerAttack,
    playerDefend,
    castSpell,
    failSpell,
    enemyTurn,
    startPlayerTurn,
    matchPattern,
    matchSpellStrokes,
    segmentsOfPath,
    spellStrokes,
    isValidMove,
    dedupePath,
    pathDistance,
    spellUnlockedAt,
    pickTieredSpell,
    pickLevelSpells,
    spellPrice,
    genMap,
    pickEnemy,
    encounterOpts,
    shardsForNode,
    genRewards,
    applyCard,
    applyEssence,
    genShop,
  };
});











