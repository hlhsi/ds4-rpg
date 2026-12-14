import io

normal = [
    ('giant_shield', '巨盾', '防御力 +1。', False, 'shield', '#9fb7ff'),
    ('whetstone', '磨刀石', '攻击力 +1。', False, 'blade', '#d9c7a0'),
    ('attack_essence', '攻击精华', '物理攻击伤害 +2。', False, 'blade', '#ffb28a'),
    ('vamp_fang', '吸血之牙', '命中弱点时，回复最大生命 1% + 1 点生命。', False, 'fang', '#ff8a9a'),
    ('mana_fang', '吸魔之刃', '命中弱点时，回复最大魔力 1% + 2 点魔力。', False, 'drain', '#8fd8ff'),
    ('life_essence', '生命精华', '每回合回复 1 点生命。', False, 'heart', '#ff8a9a'),
    ('mana_essence', '魔力精华', '每回合回复 1 点魔力。', False, 'drop', '#8fd8ff'),
    ('expand_mp', '扩容魔力', '最大魔力 +5，并回复 5 点魔力。', True, 'drop', '#8fd8ff'),
    ('expand_hp', '扩容生命', '最大生命 +7，并回复 7 点生命。', True, 'heart', '#ff8a9a'),
    ('coin_pile', '一小堆金币', '获得 100 金币。', True, 'coin', '#f5d27a'),
    ('steady', '稳固', '每场战斗开始，获得 2 × 防御力点护盾。', False, 'shield', '#9fb7ff'),
    ('blank_scroll', '空白卷轴', '随机获得一个基础魔法。', False, 'book', '#c7a4ff'),
    ('seer_eye', '可视之眼', '获得 2 次特殊查看次数，用于查看高级/终极魔法阵图。', True, 'eye', '#f0c96a'),
    ('pandora_phys', '潘多拉魔盒-物', '50% 获得 2 个普通道具；50% 失去 1 点攻击与 1 点防御。', False, 'chest', '#c7a4ff'),
    ('pandora_magic', '潘多拉魔盒-法', '50% 失去 10% 最大生命与魔力；50% 获得 2 个随机魔法。', False, 'chest', '#8fd8ff'),
    ('rusty_greatsword', '破旧的重剑', '物理攻击力 +3；每次物理攻击命中后，自身受到 1 点反伤。', False, 'blade', '#d9a06a'),
    ('tactical_goggles', '战术目镜', '每三场战斗开始时，直接显示敌人的一个弱点。', False, 'eye', '#8fd8ff'),
    ('frenzy_blade', '狂乱之刃', '攻击力 +1；受到的伤害永久 +1。', False, 'blade', '#ff8a8a'),
    ('executioner_axe', '处决者之斧', '对生命低于 20% 的敌人，所有物理伤害 +30%。', False, 'blade', '#ff6a6a'),
    ('mana_siphon_crystal', '魔力虹吸水晶', '画符失败时，回复最大魔力 3% + 4 点魔力。', False, 'crystal', '#8fd8ff'),
    ('forbidden_scroll', '禁忌的知识卷轴', '最大生命 -10%，最大魔力 +10%。', False, 'book', '#c77dff'),
    ('vampire_teeth', '吸血鬼的假牙', '每次物理攻击命中敌人，回复 1 点生命。', False, 'fang', '#ff8a9a'),
    ('ice_crystal', '冰冻魔晶', '每场战斗开始，敌人攻击力 -1，持续 3 回合。', False, 'frost', '#8fd8ff'),
    ('quintet_amulet', '五重奏护符', '战斗中成功用遍五种物理攻击后，获得 3 回合全属性克制（物理 1.5 倍），每场一次。', False, 'oath', '#e0a1ff'),
    ('horizontal_blade', '横刀', '「横斩」造成伤害时额外造成 20% 攻击力伤害。', False, 'blade', '#d9c7a0'),
    ('chop_horse', '斩马', '你的「砍」等同于「右砍」；若敌人同时弱砍与右砍，会依次触发。', False, 'blade', '#d9c7a0'),
    ('shield_refine', '护盾魔法精练', '使用防御魔法获得护盾时，额外获得 1 × 防御力点护盾。', False, 'shield', '#8fd8ff'),
    ('attack_refine', '攻击魔法精练', '使用攻击魔法时，额外造成 30% 攻击力伤害。', False, 'magic', '#ff9a5c'),
    ('hell_contract', '地狱契约', '每回合结束，你和敌人都受到 1% 最大生命伤害，无视护盾。', False, 'skull', '#ff6a6a'),
    ('creation_shard', '造物碎片', '每回合结束，对敌人造成 1 点伤害。', True, 'crystal', '#c7a4ff'),
    ('dead_contract', '亡者契约', '每场战斗开始，生命 -10、攻击 +3；生命 ≤10 时不触发。', False, 'skull', '#e0a1ff'),
    ('berserker_amulet', '狂战士的护符', '生命低于 30% 时，所有物理攻击伤害 +20%。', False, 'fang', '#ff6a6a'),
    ('drunk', '醉酒', '战斗开始获得 3 回合混乱，物理攻击力 +3。', False, 'ember', '#ffb86a'),
    ('small_counter', '小反击术', '获得 1 点反伤。', False, 'shield', '#ff8a8a'),
    ('overflow_energy', '溢出的能量', '回合结束时若护盾未被打破，剩余护盾转化为物理伤害；永固会被消耗。', False, 'crystal', '#8fd8ff'),
    ('defense_master', '防御魔法大成', '使用防御魔法获得护盾时，获得 1 回合永固。', False, 'shield', '#9fb7ff'),
    ('magic_allergy', '魔力过敏', '攻击力 +2；使用魔法额外消耗 1% 最大魔力 +1 点魔力。', False, 'magic', '#ff9a5c'),
    ('flesh_magic', '魔法造肉', '每次使用高级或终极魔法，最大生命提高 1% + 2 点。', False, 'heart', '#ff8a9a'),
    ('element_gift', '元素的馈赠', '成功绘制魔法后随机获得：回复 2 HP / 回复 2 MP / 下回合物理攻击 +2 / 下回合获得 2 护盾。', False, 'magic', '#e0a1ff'),
    ('spilt_ink', '溢出的墨水', '画符失败时，对敌人造成 4 点伤害。', False, 'drop', '#c77dff'),
    ('hungry_stomach', '饥饿的胃袋', '进入新房间节点时，自动 -1 HP 并获得 2 MP（HP≤1 或 MP 满时失效）。', False, 'fang', '#ff8a9a'),
    ('faded_badge', '褪色的勇士徽章', '每场战斗第一回合，若选择物理攻击，伤害 +50%。', False, 'oath', '#d9c7a0'),
]

echo = [
    ('meditation_bead', '冥想念珠', '每回合回复最大魔力 3% + 1 点魔力。', False, 'bead', '#9b8cff'),
    ('life_orb', '生命宝珠', '每回合回复最大生命 3% + 2 点生命。', False, 'heart', '#ff8a9a'),
    ('life_jade', '生命之玉', '最大生命 +20，并回复 20 点生命。', False, 'heart', '#ff8a9a'),
    ('mana_jade', '魔力之玉', '最大魔力 +12，并回复 12 点魔力。', False, 'drop', '#8fd8ff'),
    ('sharp_will', '锋锐之意', '攻击力 +2。', False, 'blade', '#f5d27a'),
    ('unbreakable_shield', '不破之盾', '每回合获得 20% 防御力 +1 点护盾。', False, 'shield', '#9fb7ff'),
    ('legacy_secret', '传世之秘', '随机获得一个终极魔法；若仍有未获得的终极魔法，可重复出现。', True, 'book', '#e0a1ff'),
    ('magic_eye', '魔眼', '攻击敌人弱点时额外造成 25% 攻击力伤害。', False, 'eye', '#c7a4ff'),
    ('light_feather', '轻身之羽', '5% 概率闪避敌方攻击。', False, 'feather', '#bdf0d2'),
    ('undying_fire', '不死之火', '游戏中第一次死亡时，回复 10% 生命。', False, 'ember', '#ff9a5c'),
    ('world_shield', '护世大盾', '防御力 +2。', False, 'shield', '#9fb7ff'),
    ('mana_shield', '魔力盾', '防御力 +3，攻击力 -1。', False, 'shield', '#8fd8ff'),
    ('thorn_blade', '荆棘之刃', '攻击力 +3，防御力 -1。', False, 'blade', '#ff6a6a'),
    ('legacy_treasure', '传世财宝', '获得 400 金币。', True, 'coin', '#f5d27a'),
    ('weaken_stone', '虚弱魔石', '每场战斗开始，给予敌人 5 回合虚弱。', False, 'crystal', '#c7a4ff'),
    ('shield_breaker_magic', '破盾魔术', '敌人有护盾时，攻击与攻击魔法额外造成 20% 攻击力伤害。', False, 'magic', '#8fd8ff'),
    ('counter_art', '反击术', '获得 3 点反伤。', False, 'shield', '#ff8a8a'),
    ('shard_armor', '碎片护甲', '防御获得的护盾减半，但变为带刺护盾。', False, 'shield', '#ff8a8a'),
    ('undying_glimmer', '不灭的微光盾', '获得永固；所有来源护盾量减少 50%。', False, 'shield', '#9fb7ff'),
    ('armor_piercer', '破甲刺剑', '基础攻击力 +1；「刺」与「左劈」额外造成 20% 攻击力伤害。', False, 'blade', '#d9c7a0'),
    ('weak_hunter_badge', '弱点猎手徽章', '连续两次用同一种物理攻击命中，第三次该类型必定暴击（1.5 倍）。', False, 'eye', '#ff8a9a'),
    ('time_watch', '时间怀表', '每场战斗第一回合，怪物意图开局无效。', False, 'bead', '#f5d27a'),
    ('mana_resonance', '魔力共鸣', '使用魔法消耗的魔力，按 20% + 3 点转化为生命回复。', False, 'drain', '#8fd8ff'),
]

special = [
    ('self_challenge', '自我挑战', '无效果。', 'spark', '#c7a4ff'),
    ('balanced_school', '均衡流派', '最大生命 +10，最大魔力 +6，获得 150 金币。', 'oath', '#f5d27a'),
    ('sword_master', '剑术大师', '最大生命 +10，攻击 +1，最大魔力 -15；攻击额外 +10% 攻击力；升级魔力选项变为 +1。', 'blade', '#f5d27a'),
    ('magic_body', '亲魔体质', '最大生命 -10，最大魔力 +10，攻击 -1；每战胜利 MP 上限 +1；每回合 MP +3；升级魔力选项变为 +5；MP 首次到 60 时攻击 +1。', 'drop', '#8fd8ff'),
    ('arcane_envoy', '奥术使者', '防御魔法额外 +50% 防御护盾；攻击魔法额外 +20% 攻击力；免疫混乱；成功施法回复 2 HP / 2 MP / 2 护盾。', 'magic', '#e0a1ff'),
    ('dragon_shield', '龙血大盾', '防御 +1；使用防御时对敌人造成 1×防御伤害；每回合开始获得 20% 防御护盾。', 'shield', '#ff9a5c'),
    ('challenger', '挑战者', '第一幕随机事件节点全部替换为精英战斗；击败后回复 5% HP/MP 并获得一次性额外奖励。', 'skull', '#ff6a6a'),
    ('blood_devourer', '血嗜者', '每击败敌人最大生命 +1；每回合开始回复 2% 最大生命；最大生命首次到 100 时攻击 +1。', 'fang', '#ff6a6a'),
    ('metamorphosis', '变态发育', '最大生命、魔力、攻击、防御各自随机 +20% 或 -20%。', 'spark', '#c7a4ff'),
    ('magic_collector', '魔法收集者', '开局基础魔法 6 选 3，并随机获得 1 个高级魔法；每获得魔法 MP 上限 +5；7 个魔法后每回合回复 2 MP。', 'book', '#8fd8ff'),
]

levels = {'normal': ('普通级别', 0), 'echo': ('回响级别', 1), 'special': ('特殊级别', 2)}
lines = ['  const ITEM_LEVELS = {', "    normal: { id: 'normal', label: '普通级别', order: 0 },", "    echo: { id: 'echo', label: '回响级别', order: 1 },", "    special: { id: 'special', label: '特殊级别', order: 2 },", '  };', '  const RELICS = {']
for group, level in ((normal, 'normal'), (echo, 'echo')):
    for item in group:
        iid, name, desc, repeatable, icon, color = item
        lines.append("    %s: { id: '%s', name: '%s', level: '%s', desc: '%s', repeatable: %s, icon: '%s', color: '%s' }," % (iid, iid, name, level, desc, 'true' if repeatable else 'false', icon, color))
for item in special:
    iid, name, desc, icon, color = item
    lines.append("    %s: { id: '%s', name: '%s', level: 'special', desc: '%s', repeatable: false, icon: '%s', color: '%s' }," % (iid, iid, name, desc, icon, color))
lines += ['  };', '  const RELIC_LIST = Object.values(RELICS).sort((a, b) => {', '    const ao = ITEM_LEVELS[a.level].order;', '    const bo = ITEM_LEVELS[b.level].order;', '    return ao - bo;', '  });', '  const ESSENCES = [];']
io.open(r'G:\ds4-rpg\tools\items_block.txt', 'w', encoding='utf-8').write('\n'.join(lines) + '\n')

up_lines = ['  const UPGRADES = [',
    "    { id: 'atk', name: '刃之铭刻', desc: '攻击力 +1', max: 1, costs: [200], icon: 'blade' },",
    "    { id: 'hp', name: '血之铭刻', desc: '最大生命 +5', max: 1, costs: [150], icon: 'heart' },",
    "    { id: 'mp', name: '魔之铭刻', desc: '最大魔力 +5', max: 1, costs: [150], icon: 'drop' },",
    "    { id: 'shield', name: '守之铭刻', desc: '防御力 +1', max: 1, costs: [200], icon: 'shield' },",
    "    { id: 'school', name: '流派', desc: '开局可以选择一个特殊道具流派', max: 1, costs: [100], icon: 'oath' },",
    '  ];']
io.open(r'G:\ds4-rpg\tools\upgrades_block.txt', 'w', encoding='utf-8').write('\n'.join(up_lines) + '\n')
print('normal', len(normal), 'echo', len(echo), 'special', len(special))
