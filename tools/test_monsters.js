const C = require('../js/core.js');

const ids = Object.keys(C.ENEMIES).filter((id) => id !== 'test_knight');
console.log('monsters', ids.length, ids);
for (const id of ids) {
  const p = C.newPlayer(C.defaultSave());
  p.spells = ['heal', 'fireball', 'frost', 'ward'];
  const b = C.createBattle(p, id, C.makeRng(123));
  try {
    for (let i = 0; i < 8 && !b.over; i++) {
      C.playerAttack(b, 'left');
      if (b.over) break;
      C.enemyTurn(b);
      if (b.over) break;
      C.startPlayerTurn(b);
    }
    console.log(id, 'ok', b.enemy.hp, b.player.hp, b.enemy.intent && b.enemy.intent.id);
  } catch (e) {
    console.log(id, 'ERROR', e.stack);
  }
}

function battle(id, seed) {
  const p = C.newPlayer(C.defaultSave());
  p.spells = ['heal', 'fireball', 'frost', 'ward', 'thunderstorm', 'triple'];
  return C.createBattle(p, id, C.makeRng(seed || 1));
}

let b = battle('corrupted_slime');
const hp0 = b.enemy.hp;
C.castSpell(b, 'fireball');
console.log('slime magic weakness', hp0 - b.enemy.hp, b.enemy.weaknesses[0]);

b = battle('skeleton_swordsman');
const h0 = b.enemy.hp;
C.playerAttack(b, 'thrust');
console.log('skeleton thrust resist', h0 - b.enemy.hp);

b = battle('mad_sorcerer');
const mh0 = b.enemy.hp;
C.castSpell(b, 'fireball');
console.log('mad magic half', mh0 - b.enemy.hp);
b.player.mp = 20;
C.failSpell(b, 'fireball');
console.log('mad fail mp', b.player.mp);

b = battle('magma_golem');
b.player.hp = 50;
const php = b.player.hp;
C.playerAttack(b, 'left');
console.log('magma thorns', php - b.player.hp, 'shield', b.enemy.shield);

b = battle('ghoul');
b.player.hp = 50;
b.enemy.hp = 20;
b.enemy.intent = { id: 'bite', kind: 'attack', name: 'x', dmg: 5, hits: 1 };
C.enemyTurn(b);
console.log('ghoul lifesteal', b.enemy.hp, 'player', b.player.hp);

b = battle('wailing_wraith');
let wh = b.enemy.hp;
C.playerAttack(b, 'left');
console.log('wraith spirit physical', wh - b.enemy.hp);
wh = b.enemy.hp;
C.startPlayerTurn(b);
C.castSpell(b, 'fireball');
console.log('wraith solid magic', wh - b.enemy.hp);

b = battle('gargoyle');
console.log('gargoyle start', b.enemy.petrified, b.enemy.intent.id);
C.enemyTurn(b);
C.startPlayerTurn(b);
C.enemyTurn(b);
C.startPlayerTurn(b);
console.log('gargoyle wake', b.enemy.petrified, b.enemy.atk, b.enemy.intent.id);

b = battle('skeleton_king');
b.enemy.hp = 50;
b.enemy.intent = { id: 'x', kind: 'defend', name: 'x', shield: 0 };
C.enemyTurn(b);
console.log('king regen', b.enemy.hp);

b = battle('frost_wisp');
b.enemy.intent = { id: 'freeze', kind: 'attack', name: 'x', dmg: 3, hits: 1 };
C.enemyTurn(b);
console.log('frost status', b.player.statuses, 'mp', b.player.mp);
C.startPlayerTurn(b);
console.log('frost turn', b.player.statuses, 'mp', b.player.mp);

b = battle('dungeon_warden');
b.enemy.intent = { id: 'charge', kind: 'charge', name: 'x' };
C.enemyTurn(b);
console.log('warden charged', b.enemy.charging, b.enemy.intent.id, b.enemy.shield);
