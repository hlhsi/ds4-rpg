const assert = require('assert');
const C = require('../js/core.js');

function freshPlayer(save) {
  const p = C.newPlayer(save || C.defaultSave());
  p.atk = 10;
  return p;
}

// --- data sanity ---------------------------------------------------------
C.SPELL_LIST.forEach((sp) => {
  const strokes = C.spellStrokes(sp);
  assert(strokes.length > 0, sp.id + ' has no pattern');
  strokes.forEach((stroke) => {
    const p = C.dedupePath(stroke);
    assert.deepStrictEqual(p, stroke, sp.id + ' pattern has duplicate consecutive dots');
    for (let i = 0; i < p.length; i++) {
      assert(p[i][0] >= 0 && p[i][0] <= 3 && p[i][1] >= 0 && p[i][1] <= 3, sp.id + ' point out of board');
      if (i) assert(C.isValidMove(p[i - 1], p[i]), sp.id + ' has a non-adjacent segment at ' + i);
    }
  });
  assert(sp.mp >= 0, sp.id + ' has negative mp cost');
});

Object.values(C.ENEMIES).forEach((e) => {
  assert(e.hp > 0 && e.atk > 0, e.id + ' bad stats');
  e.weakness.forEach((w) => assert(w.type === 'magic' || C.ATTACK_MAP[w.type], e.id + ' unknown weakness ' + w.type));
  assert(e.intents.length >= 1, e.id + ' needs intents');
});
assert.strictEqual(C.SPELL_LIST.length, 21, 'nine basic + seven advanced + five ultimate');
assert.strictEqual(C.SPELL_LIST.filter((s) => s.tier === 'basic').length, 9);
assert.strictEqual(C.SPELL_LIST.filter((s) => s.tier === 'advanced').length, 7);
assert.strictEqual(C.SPELL_LIST.filter((s) => s.tier === 'ultimate').length, 5);
assert.strictEqual(C.SPELLS.inferno.mp, 25, 'inferno costs 25 MP');
assert.strictEqual(C.SPELLS.sanctuary.mp, 16, 'sanctuary costs 16 MP');
assert.strictEqual(C.ENEMIES.test_knight.hp, 500);
assert.strictEqual(C.ENEMIES.test_knight.atk, 1);
assert.strictEqual(C.ENEMIES.test_knight.weakness.length, 2);
const seqPlayer = freshPlayer();
const seqBattle = C.createBattle(seqPlayer, 'test_knight', C.makeRng(9));
const testSeq = [];
for (let i = 0; i < 6; i++) {
  testSeq.push(seqBattle.enemy.intent.id);
  C.enemyTurn(seqBattle);
}
assert.deepStrictEqual(testSeq, ['tap', 'tap', 'guard', 'tap', 'tap', 'guard'], 'test knight cycles 2 attacks then guard');

// --- spell matching (exact, multi-stroke, order independent) -------------
const heal = C.SPELLS.heal.pattern;
assert.deepStrictEqual(C.matchPattern(heal, heal, 0), { ok: true, perfect: true, distance: 0 });
assert.strictEqual(C.matchPattern(heal.slice().reverse(), heal, 0).perfect, true, 'reverse draw should be perfect');
assert.strictEqual(C.matchPattern([[1, 1], [2, 2], [1, 2], [2, 1]], heal, 0).ok, false, 'missing return stroke should fail');
assert.strictEqual(C.matchPattern([[0, 0], [1, 0], [2, 0]], C.SPELLS.fireball.pattern, 2).ok, false, 'wrong shape should fail');
assert.strictEqual(C.matchSpellStrokes([heal], heal).ok, true, 'single exact stroke matches');
assert.strictEqual(C.matchSpellStrokes([heal], heal.slice().reverse()).ok, true, 'reverse stroke matches');
const split = [
  [[1, 1], [2, 2], [1, 2], [2, 1]],
  [[2, 1], [1, 1]],
];
assert.strictEqual(C.matchSpellStrokes(split, heal).ok, true, 'two separate strokes can form the same rune');
assert.strictEqual(C.matchSpellStrokes([[[1, 1], [2, 2]]], heal).ok, false, 'missing segments fail');
assert.strictEqual(C.matchSpellStrokes([heal, [[0, 0], [0, 1]]], heal).ok, false, 'extra segments fail');
assert.strictEqual(C.spellUnlockedAt(C.SPELLS.inferno, 2), false, 'advanced spells appear from floor 3');
assert.strictEqual(C.spellUnlockedAt(C.SPELLS.inferno, 3), true);
assert.strictEqual(C.spellUnlockedAt(C.SPELLS.meteor, 5), false, 'ultimate spells appear from floor 6');
assert.strictEqual(C.spellUnlockedAt(C.SPELLS.meteor, 6), true);
assert.strictEqual(C.getDefense(freshPlayer()), 5, 'base defense equals defend shield');

// --- weakness / break ----------------------------------------------------
let player = freshPlayer();
let b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(7));
assert.strictEqual(b.enemy.weaknesses[0].revealed, false);
let r = C.playerAttack(b, 'sweep');
assert.strictEqual(r.ok, true);
assert.strictEqual(b.enemy.weaknesses[0].hits, 1);
assert.strictEqual(b.enemy.weaknesses[0].revealed, true);
assert(b.enemy.hp < b.enemy.maxHp);
C.enemyTurn(b);
C.startPlayerTurn(b);
C.playerAttack(b, 'sweep');
C.enemyTurn(b);
C.startPlayerTurn(b);
r = C.playerAttack(b, 'sweep');
assert.strictEqual(b.enemy.weaknesses[0].broken, true, 'third weakness hit breaks');
assert.strictEqual(b.enemy.stunned, true);
assert(b.enemy.shield === 0, 'break shatters shield');
const hpBefore = b.player.hp;
r = C.enemyTurn(b);
assert.strictEqual(b.player.hp, hpBefore, 'stunned enemy skips its action');
assert.strictEqual(b.enemy.stunned, false);

// --- defend shield -------------------------------------------------------
player = freshPlayer();
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
b.enemy.intent = { id: 'test', kind: 'attack', name: 'test', dmg: 4, hits: 1 };
r = C.playerDefend(b);
assert.strictEqual(b.player.shield, 5);
C.enemyTurn(b);
assert.strictEqual(b.player.shield, 1, 'shield absorbs 4 of 5');
assert.strictEqual(b.player.hp, 50);

// item: giant shield should add +1 defense
player = freshPlayer();
C.addRelic(player, 'giant_shield');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(5));
assert.strictEqual(C.getDefense(player), 6, 'giant shield grants +1 defense');
C.playerDefend(b);
assert.strictEqual(b.player.shield, 6, 'giant shield adds to defend shield');
assert.strictEqual('tolerance' in C.defaultSave().settings, false, 'tolerance setting removed');

// --- magic formulas ------------------------------------------------------
player = freshPlayer();
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
b.player.hp = 20;
r = C.castSpell(b, 'heal');
assert.strictEqual(r.ok, true);
assert.strictEqual(b.player.hp, 28, 'heal = max HP 10% + 3'); // 50*0.1+3 = 8
assert.strictEqual(b.player.mp, 18);

player = freshPlayer();
player.spells.push('fireball');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
b.enemy.shield = 0;
r = C.castSpell(b, 'fireball');
assert.strictEqual(r.ok, true);
assert.strictEqual(b.enemy.hp, 37, 'fireball = attack 200%'); // 57 - 20
assert.strictEqual(b.player.mp, 15);

player = freshPlayer();
player.spells.push('ward');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
r = C.castSpell(b, 'ward');
assert.strictEqual(b.player.shield, 10, 'ward = defense 200%');

player = freshPlayer();
player.spells.push('frost');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
r = C.castSpell(b, 'frost');
assert.strictEqual(b.enemy.atkDownPct, 0.1);
assert.strictEqual(b.enemy.atkDownTurns, 2);
assert.strictEqual(r.ok, true);

player = freshPlayer();
player.spells.push('thunder');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
b.enemy.shield = 5;
r = C.castSpell(b, 'thunder');
assert.strictEqual(b.enemy.hp, 42, 'thunder = attack 150%');
assert.strictEqual(b.enemy.shield, 5, 'thunder ignores shields');

player = freshPlayer();
player.spells.push('drain');
player.hp = 30;
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
r = C.castSpell(b, 'drain');
assert.strictEqual(b.enemy.hp, 47, 'drain = attack 100%');
assert.strictEqual(b.player.hp, 35, 'drain heals attack 50%');

player = freshPlayer();
player.spells.push('inferno');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'inferno');
assert.strictEqual(b.enemy.hp, 22, 'inferno = attack 350%');
player = freshPlayer();
player.spells.push('sanctuary');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'sanctuary');
assert.strictEqual(b.player.shield, 18, 'sanctuary = defense 350%');
player = freshPlayer();
player.spells.push('meteor');
player.mp = 100;
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
b.enemy.shield = 10;
C.castSpell(b, 'meteor');
assert.strictEqual(b.enemy.hp, 0, 'meteor = attack 600%');
assert.strictEqual(b.enemy.shield, 10, 'meteor ignores shields');

player = freshPlayer();
player.spells.push('blood');
player.maxMp = 40;
player.mp = 30;
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'blood');
assert.strictEqual(b.player.hp, 45, 'blood costs 10% max HP');
assert.strictEqual(b.player.mp, 34, 'blood gives 10% max MP');

player = freshPlayer();
player.spells.push('timesand');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'timesand');
assert.strictEqual(b.extraActions, 2, 'time sand grants 2 extra actions');

player = freshPlayer();
player.spells.push('counter');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'counter');
assert.strictEqual(b.player.counter, 4, 'counter = 10% attack + 3');
b.enemy.intent = { id: 'x', kind: 'attack', name: 'x', dmg: 5, hits: 1 };
const beforeCounter = b.enemy.hp;
C.enemyTurn(b);
assert.strictEqual(b.enemy.hp, beforeCounter - 4, 'counter damages attacker');

player = freshPlayer();
player.spells.push('triple');
b = C.createBattle(player, 'test_knight', C.makeRng(3));
C.castSpell(b, 'triple');
assert.strictEqual(b.enemy.hp, 455, 'triple thrust hits 3x with weakness');
assert.strictEqual(b.enemy.weaknesses[0].broken, true, 'triple can break thrust weakness');

player = freshPlayer();
player.spells.push('guardian');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'guardian');
assert.strictEqual(b.player.shield, 5, 'guardian shield = 10% max HP');
assert.strictEqual(C.getDefense(b.player), 7, 'guardian temp defense');

player = freshPlayer();
player.spells.push('freeze');
player.mp = 100;
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'freeze');
assert.strictEqual(b.enemy.atkDownPct, 0.25, 'freeze reduces attack 25%');

player = freshPlayer();
player.spells.push('shengyu');
player.hp = 20;
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'shengyu');
assert.strictEqual(b.player.regenTurns, 3);
C.startPlayerTurn(b);
assert.strictEqual(b.player.hp, 28, 'shengyu heals 15% max HP per turn');

player = freshPlayer();
player.spells.push('eternal');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
C.castSpell(b, 'eternal');
C.startPlayerTurn(b);
assert.strictEqual(b.player.shield, 5, 'eternal shield grants defense each turn');

player = freshPlayer();
player.spells.push('lifedrain');
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(3));
b.enemy.hp = 5;
const lifedrainRes = C.castSpell(b, 'lifedrain');
assert.strictEqual(b.over, true, 'lifedrain can kill');
assert(lifedrainRes.events.some((ev) => ev.type === 'permMp'), 'lifedrain kill grants permanent MP event');

const lvlSpells = C.pickLevelSpells(freshPlayer(), 4, 3, C.makeRng(11));
assert.strictEqual(lvlSpells.length, 3, 'level spell choices = 3');
assert.strictEqual(new Set(lvlSpells.map((s) => s.id)).size, 3, 'level spell choices are distinct');

b = C.createBattle(freshPlayer(), 'skeleton_swordsman', C.makeRng(3));
r = C.failSpell(b, 'heal');
assert.strictEqual(b.player.mp, 18);
assert.strictEqual(b.phase, 'enemy');

// --- boss phase / piercing attack ---------------------------------------
player = freshPlayer();
b = C.createBattle(player, 'skeleton_king', C.makeRng(11));
b.player.shield = 10;
b.enemy.intent = { id: 'execute', kind: 'attack', name: '处刑', dmg: 15, hits: 1, pierceShield: true };
const hpBeforePierce = b.player.hp;
C.enemyTurn(b);
assert.strictEqual(b.player.hp, hpBeforePierce - 15, 'execute pierces shields');
assert.strictEqual(b.player.shield, 10, 'piercing attack does not consume shield');

player = freshPlayer();
b = C.createBattle(player, 'skeleton_king', C.makeRng(12));
b.enemy.hp = 45;
C.playerAttack(b, 'left');
assert.strictEqual(b.enemy.phase2, true, 'boss enters phase 2 below half health');
assert.strictEqual(b.enemy.atk, 9, 'skeleton king gains +3 attack in phase 2');
C.enemyTurn(b);
assert(b.enemy.hp <= 45, 'phase 2 persists');

// statuses do not leak across battles
player = freshPlayer();
player.statuses.weak = 2;
b = C.createBattle(player, 'skeleton_swordsman', C.makeRng(13));
assert.strictEqual(player.statuses.weak, 0, 'weakness clears at the start of a new battle');

// --- rewards / map -------------------------------------------------------
const save = C.defaultSave();
player = C.newPlayer(save);
const rng = C.makeRng(42);
const map = C.genMap(rng);
assert.strictEqual(map.layers.length, 17);
assert.strictEqual(map.layers[0].nodes[0].type, 'battle');
assert.strictEqual(map.layers[6].nodes[0].type, 'elite');
assert.strictEqual(map.layers[7].nodes[0].type, 'magic');
assert.strictEqual(map.layers[15].nodes[0].type, 'rest');
assert.strictEqual(map.layers[16].nodes[0].type, 'boss');
for (let i = 0; i < 17; i++) assert.strictEqual(map.layers[i].nodes.length, 3);
const rare = { rest: 1, elite: 1, shop: 1 };
for (let i = 0; i < 5; i++) {
  map.layers[i].nodes.forEach((n) => assert(n.type !== 'elite' && n.type !== 'rest', 'first 5 layers avoid elite/rest'));
}
assert(map.layers[14].nodes.every((n) => n.type !== 'rest'), 'layer 15 avoids rest');
map.layers.forEach((layer) => layer.nodes.forEach((n) => {
  if (layer.layer < 16) assert.strictEqual(n.next.length, n.type === 'rest' ? 1 : 2, 'rest keeps one route, others branch');
  if (rare[n.type] && layer.layer < 16) {
    n.next.forEach((lane) => assert(!rare[map.layers[layer.layer + 1].nodes[lane].type], 'no consecutive rare nodes'));
  }
}));
const cards = C.genRewards(player, 1, rng);
assert.strictEqual(cards.length, 3);
assert.strictEqual(new Set(cards.map((c) => c.kind + c.ref)).size, 3, 'reward cards unique');

const shop = C.genShop(player, 2, rng);
assert.strictEqual(shop.length, 6, 'shop has 3 items + 3 spells');
assert(shop.every((it) => it.price > 0));

// --- new first-act monsters ---------------------------------------------
assert.strictEqual(Object.keys(C.ENEMIES).length, 12, '11 monsters + test knight');
for (const id of Object.keys(C.ENEMIES)) {
  const p = freshPlayer();
  p.spells.push('fireball');
  const battle = C.createBattle(p, id, C.makeRng(21));
  assert(C.introspectWeakness(battle).length === C.ENEMIES[id].weakness.length, id + ' weakness introspection');
}
let mb = C.createBattle(freshPlayer(), 'corrupted_slime', C.makeRng(4));
mb.player.spells.push('fireball');
C.castSpell(mb, 'fireball');
assert(mb.enemy.weaknesses[0].type === 'magic' && mb.enemy.weaknesses[0].hits === 1, 'slime magic weakness');
mb = C.createBattle(freshPlayer(), 'skeleton_swordsman', C.makeRng(4));
const skHp = mb.enemy.hp;
C.playerAttack(mb, 'thrust');
assert.strictEqual(skHp - mb.enemy.hp, 5, 'skeleton halves thrust');
mb = C.createBattle(freshPlayer(), 'mad_sorcerer', C.makeRng(4));
mb.player.spells.push('fireball');
const madHp = mb.enemy.hp;
C.castSpell(mb, 'fireball');
assert.strictEqual(madHp - mb.enemy.hp, 10, 'mad sorcerer halves magic');
mb = C.createBattle(freshPlayer(), 'magma_golem', C.makeRng(4));
const thornsHp = mb.player.hp;
C.playerAttack(mb, 'left');
assert.strictEqual(thornsHp - mb.player.hp, 2, 'magma golem thorns');
mb = C.createBattle(freshPlayer(), 'gargoyle', C.makeRng(4));
assert.strictEqual(mb.enemy.intent.kind, 'none', 'gargoyle starts petrified');
C.enemyTurn(mb);
C.startPlayerTurn(mb);
C.enemyTurn(mb);
C.startPlayerTurn(mb);
assert.strictEqual(mb.enemy.atk, 9, 'gargoyle wakes with +3 attack');
mb = C.createBattle(freshPlayer(), 'dungeon_warden', C.makeRng(4));
mb.enemy.intent = { id: 'charge', kind: 'charge', name: '蓄力' };
C.enemyTurn(mb);
assert.strictEqual(mb.enemy.intent.id, 'overload', 'warden charges into overload');

// --- full battle simulation ---------------------------------------------
function simulate(enemyId, opts, seed) {
  const pl = freshPlayer(opts.save);
  if (opts.setup) opts.setup(pl);
  const rng = C.makeRng(seed);
  const battle = C.createBattle(pl, enemyId, rng, opts.encounter || {});
  let guard = 0;
  while (!battle.over && guard++ < 200) {
    const p = battle.player;
    const e = battle.enemy;
    const incoming = e.intent && e.intent.kind === 'attack' ? (e.intent.dmg || 0) * (e.intent.hits || 1) : 0;
    if (p.hp <= 12 && p.spells.includes('heal') && p.mp >= 10 && p.hp < p.maxHp - 4) {
      C.castSpell(battle, 'heal', { perfect: true });
    } else if (opts.useSpells && p.spells.includes('fireball') && p.mp >= 15 && battle.turn % 2 === 0) {
      C.castSpell(battle, 'fireball', { perfect: false });
    } else if (incoming >= p.hp && p.shield < incoming) {
      C.playerDefend(battle);
    } else {
      const open = e.weaknesses.filter((w) => !w.broken);
      const target = open.find((w) => w.revealed && w.hits > 0) || open[0];
      let attack = target ? target.type : 'left';
      if (target && !target.revealed) {
        const untried = C.ATTACKS.filter((a) => !e.tried[a.id]);
        attack = untried.length ? untried[0].id : target.type;
      }
      C.playerAttack(battle, attack);
    }
    if (!battle.over) {
      C.enemyTurn(battle);
      if (!battle.over) C.startPlayerTurn(battle);
    }
  }
  return { win: battle.victory, turns: battle.turn, hp: Math.max(0, battle.player.hp), over: battle.over, enemyHp: battle.enemy.hp };
}

const sim = simulate('skeleton_swordsman', {}, 1);
assert.strictEqual(sim.win, true, 'default player should beat the tutorial knight');
console.log('skeleton_swordsman sim:', sim);

const sims = [];
for (let i = 0; i < 200; i++) sims.push(simulate('skeleton_king', {
  save: (() => { const s = C.defaultSave(); s.upgrades = { hp: 2, mp: 1, atk: 2, shield: 1 }; return s; })(),
  setup: (p) => { p.spells.push('fireball'); C.addRelic(p, 'giant_shield'); p.maxHp += 16; p.hp = p.maxHp; },
  useSpells: true,
}, i + 100));
const wins = sims.filter((s) => s.win).length;
console.log('boss winrate (upgraded heuristic):', wins + '/' + sims.length, 'avg turns', (sims.reduce((a, s) => a + s.turns, 0) / sims.length).toFixed(1));

console.log('core tests passed');

