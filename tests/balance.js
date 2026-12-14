/* Balance harness: heuristic player across each encounter with expected builds. */
const C = require('../js/core.js');

const BUILDS = {
  start: { save: C.defaultSave(), spells: [], relics: [], hpBonus: 0, atkBonus: 0 },
  early: {
    save: (() => { const s = C.defaultSave(); s.upgrades = { hp: 1, mp: 1, atk: 1, shield: 1 }; return s; })(),
    spells: ['fireball'], relics: ['iron_talisman'], hpBonus: 0, atkBonus: 0,
  },
  mid: {
    save: (() => { const s = C.defaultSave(); s.upgrades = { hp: 2, mp: 2, atk: 2, shield: 1 }; return s; })(),
    spells: ['fireball', 'frost', 'ward'], relics: ['echo_eye', 'whetstone', 'bead'], hpBonus: 8, atkBonus: 0,
  },
  boss: {
    save: (() => { const s = C.defaultSave(); s.upgrades = { hp: 3, mp: 2, atk: 3, shield: 2 }; return s; })(),
    spells: ['fireball', 'ward', 'frost'], relics: ['echo_eye', 'iron_talisman', 'bead', 'whetstone'], hpBonus: 16, atkBonus: 0,
  },
};

function makePlayer(b) {
  const p = C.newPlayer(b.save);
  b.spells.forEach((id) => p.spells.push(id));
  b.relics.forEach((id) => C.addRelic(p, id));
  p.maxHp += b.hpBonus;
  p.hp = p.maxHp;
  p.atk += b.atkBonus;
  return p;
}

function incomingInfo(b) {
  const it = b.enemy.intent;
  if (!it || it.kind !== 'attack') return { dmg: 0, pierce: false };
  const bonus = Math.max(0, b.enemy.atk - b.enemy.def.atk);
  const raw = Math.max(1, Math.round(((it.dmg || 0) + bonus) * (1 - (b.enemy.atkDownTurns > 0 ? b.enemy.atkDownPct : 0)))) * (it.hits || 1);
  return { dmg: raw, pierce: !!it.pierceShield };
}

function chooseAction(b, rng) {
  const p = b.player;
  const e = b.enemy;
  const inc = incomingInfo(b);
  const effectiveHp = p.hp + (inc.pierce ? 0 : p.shield);
  const can = (id) => p.spells.indexOf(id) !== -1 && p.mp >= C.SPELLS[id].mp;
  const perfect = () => rng.chance(0.65);

  // survive the next hit
  if (inc.dmg >= effectiveHp) {
    if (can('ward') && !inc.pierce) return { type: 'spell', id: 'ward', perfect: perfect() };
    if (can('heal') && p.hp < p.maxHp) return { type: 'spell', id: 'heal', perfect: perfect() };
    return { type: 'defend' };
  }
  // heal when low
  if (p.hp < p.maxHp * 0.3 && can('heal') && (inc.dmg < p.hp || p.hp < 18)) {
    return { type: 'spell', id: 'heal', perfect: perfect() };
  }
  // ward against heavy telegraphed hits, unless the attack pierces shields
  if (!inc.pierce && inc.dmg >= 14 && can('ward') && p.shield < inc.dmg && p.hp < p.maxHp * 0.55) {
    return { type: 'spell', id: 'ward', perfect: perfect() };
  }
  // frost to blunt heavy hitters early
  if (inc.dmg >= 12 && e.atkDownTurns === 0 && can('frost') && e.hp > 25) {
    return { type: 'spell', id: 'frost', perfect: perfect() };
  }
  // break an open weakness
  const revealed = e.weaknesses.find((w) => !w.broken && w.revealed);
  if (revealed) return { type: 'attack', id: revealed.type };
  // discover untried attacks
  const untried = C.ATTACKS.filter((a) => !e.tried[a.id]);
  if (untried.length) return { type: 'attack', id: untried[0].id };
  // spend surplus mana on damage
  if (can('fireball') && p.mp >= 20 && e.hp > 18) return { type: 'spell', id: 'fireball', perfect: perfect() };
  // otherwise attack whatever weakness remains, or random pattern
  const open = e.weaknesses.find((w) => !w.broken);
  if (open) return { type: 'attack', id: open.type };
  return { type: 'attack', id: C.ATTACKS[rng.int(C.ATTACKS.length)].id };
}

function simulate(enemyId, build, seed, opts) {
  const rng = C.makeRng(seed);
  const p = makePlayer(build);
  const b = C.createBattle(p, enemyId, rng, opts || {});
  let turns = 0;
  while (!b.over && turns < 120) {
    const action = chooseAction(b, rng);
    if (action.type === 'attack') C.playerAttack(b, action.id);
    else if (action.type === 'defend') C.playerDefend(b);
    else C.castSpell(b, action.id, { perfect: action.perfect });
    if (!b.over) {
      C.enemyTurn(b);
      if (!b.over) C.startPlayerTurn(b);
    }
    turns++;
  }
  return { win: b.victory, turns: b.turn, hp: b.player.hp, enemyHp: b.enemy.hp, over: b.over };
}

function report(label, enemyId, build, n, opts) {
  const results = [];
  for (let i = 0; i < n; i++) results.push(simulate(enemyId, build, 5000 + i * 7919, opts));
  const wins = results.filter((r) => r.win).length;
  const avgTurns = results.reduce((a, r) => a + r.turns, 0) / n;
  const avgHp = results.filter((r) => r.win).reduce((a, r) => a + r.hp, 0) / Math.max(1, wins);
  console.log(
    label.padEnd(26),
    'win', String(Math.round((wins / n) * 100)).padStart(3) + '%',
    ' turns', avgTurns.toFixed(1),
    ' hpLeft', avgHp.toFixed(1)
  );
  return { wins, n, avgTurns };
}

report('rust_knight / start', 'rust_knight', BUILDS.start, 300);
report('cave_slime / early', 'cave_slime', BUILDS.early, 300);
report('bone_duelist / early', 'bone_duelist', BUILDS.early, 300);
report('wraith / mid', 'wraith', BUILDS.mid, 300);
report('stone_guardian / mid', 'stone_guardian', BUILDS.mid, 300, { hpScale: 1.2, atkBonus: 1 });
report('knight_king / boss', 'knight_king', BUILDS.boss, 500);

// realistic lower-investment runs
report('knight_king / average', 'knight_king', {
  save: (() => { const s = C.defaultSave(); s.upgrades = { hp: 1, mp: 1, atk: 1, shield: 1 }; return s; })(),
  spells: ['heal', 'fireball', 'ward'], relics: ['iron_talisman', 'bead'], hpBonus: 8, atkBonus: 0,
}, 400);
report('knight_king / good', 'knight_king', {
  save: (() => { const s = C.defaultSave(); s.upgrades = { hp: 2, mp: 1, atk: 2, shield: 1 }; return s; })(),
  spells: ['heal', 'fireball', 'ward', 'frost'], relics: ['echo_eye', 'iron_talisman', 'whetstone'], hpBonus: 12, atkBonus: 0,
}, 400);

// no-meta baseline for the boss, to see how much the meta matters
report('knight_king / minimal', 'knight_king', {
  save: C.defaultSave(), spells: ['heal', 'fireball', 'ward'], relics: ['iron_talisman'], hpBonus: 8, atkBonus: 0,
}, 300);



