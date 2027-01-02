import { rng, units } from '../common.js';

export const waves = [1, 1, 1, 2, 2, 2, 3];
export const repair = 18;
export const activeKey = 'dummy';
const card = (id, name, type, icon, text, cooldown = 0) => ({ id, name, type, icon, text, cooldown });
export const common = [
  card('sky', '天顶齐射', '主动', 'ultimate', n => '从上空打击每架敌机，基础威力 ' + (220 + 105 * n) + '。', 16),
  card(
    'phase',
    '相位披风',
    '主动',
    'board',
    n => '展开相位防护，获得 ' + (1 + 0.45 * n).toFixed(2) + ' 秒闪避无敌。',
    15
  ),
  card('med', '战地急救', '主动', 'add', n => '立即恢复 ' + (220 + 160 * n) + ' 点耐久。满血时保留。', 23),
  card(
    'reset',
    '强制装填',
    '主动',
    'rotate',
    n => '主武器满弹，副武器、专武和特殊冷却减少 ' + (2 + n) + ' 秒。',
    14
  ),
  card('well', '引力锚', '主动', 'target', n => '将敌群拉向锁定目标，追加 ' + (120 + 90 * n) + ' 基础伤害。', 12),
  card('armor', '复合装甲', '被动', 'board', n => '耐久上限提高 ' + 500 * n + ' 点，并修复新增部分。'),
  card('power', '高压反应堆', '被动', 'reactor', n => '攻击伤害提高 ' + 14 * n + '%，包括能力伤害。'),
  card('edge', '汲能刃', '被动', 'blade', n => '近战伤害的 ' + 11 * n + '% 转化为耐久。'),
  card('flow', '矢量喷口', '被动', 'burst', n => '推进上限增加 ' + 20 * n + '，闪避冷却速度提高 ' + 30 * n + '%。'),
  card('relay', '并联冷却', '被动', 'sliders', n => '副武器、特殊和专武冷却速度提高 ' + 28 * n + '%。'),
  card('orbit', '伴飞炮', '自动', 'drone', n => '每 3 秒侧翼向锁定目标射击，基础威力 ' + 90 * n + '。'),
  card(
    'counter',
    '反击电网',
    '自动',
    'cross',
    n => '精准防御或精准闪避后，向全体敌机放电，基础威力 ' + 170 * n + '。'
  ),
  card(
    'fuse',
    '熔断保险',
    '自动',
    'board',
    n => '每波一次，耐久低于 35% 且存活时修复 ' + (250 + 240 * n) + ' 点。'
  ),
  card(
    'burst',
    '殉爆核心',
    '自动',
    'reactor',
    n => '击破回收 ' + 8 * n + '% 必杀槽，爆炸波及 36 米内敌人，威力 ' + 300 * n + '。'
  ),
  card(
    'tail',
    '尾焰弹仓',
    '自动',
    'burst',
    n => '闪避或冲刺起步时发射 ' + (2 + n) + ' 枚追踪弹，每枚威力 65，间隔 3 秒。'
  )
];
// Keep the trigger tied to a combat damage tag, not to a display name or a key.
const rule = (name, tags, effect, value) => ({ name, tags: tags.split(' '), effect, value });
const signatures = [
  [
    rule('棱镜分光', 'bolt', 'echo', 70),
    rule('蜂巢回路', 'drone', 'gauge', 4),
    rule('突刺回收', 'thrust', 'heal', 150)
  ],
  [
    rule('破片榴弹', 'shell', 'splash', 115),
    rule('迫击校射', 'mortar', 'cool', 1),
    rule('轨道增压', 'rail', 'power', 35)
  ],
  [
    rule('贴脸弹幕', 'pellet', 'power', 22),
    rule('双刃汲取', 'slash', 'heal', 55),
    rule('蜂群引信', 'missile', 'splash', 70)
  ],
  [
    rule('精神感应回流', 'node', 'bank', 4),
    rule('蓄能贯穿', 'charged', 'echo', 145),
    rule('重弹破城', 'shell', 'splash', 180)
  ],
  [
    rule('掌心电弧', 'bolt', 'echo', 65),
    rule('反应炉充能', 'unibeam', 'gauge', 3),
    rule('推进震拳', 'thrust slash', 'splash', 95)
  ],
  [
    rule('样本复用', 'bolt', 'echo', 75),
    rule('会议纪要', 'pink gold blue', 'cool', 1),
    rule('数据变现', 'facts', 'heal', 175)
  ],
  [
    rule('光子余波', 'bolt', 'echo', 65),
    rule('轮刃回旋', 'wheel', 'gauge', 8),
    rule('引力坍缩', 'gravity', 'splash', 85)
  ],
  [
    rule('二次曝光', 'bolt', 'echo', 70),
    rule('取景修复', 'slash', 'heal', 70),
    rule('快切冲击', 'thrust', 'splash', 150)
  ],
  [
    rule('龙骑兵交叉火力', 'dragoon', 'echo', 45),
    rule('旗鱼超导', 'xiphias', 'power', 30),
    rule('复相回流', 'calidus', 'gauge', 4)
  ],
  [
    rule('对舰刀追斩', 'slash', 'echo', 105),
    rule('突刺破阵', 'thrust', 'splash', 180),
    rule('闪光刃引导', 'wheel', 'cool', 2)
  ],
  [
    rule('龙魂共鸣', 'bolt', 'gauge', 7),
    rule('凤凰涅槃', 'fireOrb royalCut', 'heal', 110),
    rule('白虎碎冰', 'ice iceShard thunder royalLift royalSpin', 'power', 30)
  ],
  [
    rule('马格南复射', 'charged', 'echo', 135),
    rule('盾击共振', 'thrust', 'heal', 145),
    rule('精神感应弹链', 'gatling node dragoon', 'gauge', 2)
  ],
  [
    rule('脉冲跟射', 'bolt charged', 'echo', 93),
    rule('突浪补给', 'shell longRifle', 'gauge', 3),
    rule('米加聚焦', 'calidus', 'power', 22)
  ]
];
const effects = {
  power: n => '本次伤害提高 ' + n + '%',
  echo: n => '追加一道威力 ' + n + ' 的追击光束',
  splash: n => '在命中处引爆 24 米冲击波，威力 ' + n,
  bank: n => '恢复 ' + n + '% 浮游炮电量',
  gauge: n => '回复 ' + n + '% 必杀槽',
  cool: n => '副武器、特殊及专武冷却减少 ' + n + ' 秒',
  heal: n => '修复 ' + n + ' 点耐久'
};
const trigger = [
  ['步枪', '浮游炮阵', '突进刺'],
  ['榴弹', '迫击炮', '轨道炮'],
  ['霰弹', '双刃', '追踪蜂群'],
  ['浮游炮', '蓄能射击', '火箭筒'],
  ['掌心炮', '胸炮', '冲拳或近战'],
  ['始终创业', '多元兼容', '求真务实'],
  ['光子步枪', '跃斩轮刃', '双管重力步枪'],
  ['UI 还原', '取景光刃', '快切突刺'],
  ['龙骑兵', '电磁炮', '复相光束炮'],
  ['对舰刀斩击', '高速突刺', '回旋镖'],
  ['光龙拳', '凤凰弹或觉醒副武器', '冰系招式或觉醒拳技'],
  ['光束马格南', '盾牌突击', '加特林或盾炮'],
  ['主射','腕部榴弹或背部光束步枪','超级米加发射器']
];
export function poolFor(slot) {
  return common.concat(
    signatures[slot].map((r, i) => ({
      ...card(
        'unique' + i,
        r.name,
        r.effect === 'power' ? '被动' : '自动',
        String(slot),
        n =>
          trigger[slot][i] +
          '命中，' +
          effects[r.effect](r.value * n) +
          (r.effect === 'power' ? '。' : '。间隔 0.6 秒。')
      ),
      ...r,
      exclusive: true
    }))
  );
}
export function draw(pool, levels, seed, wave) {
  const rand = rng(seed ^ Math.imul(wave, 0x9e3779b1));
  const left = pool.slice(),
    out = [];
  const weight = c => (levels[c.id] ? 1.45 : 1);
  function pick(filter) {
    const options = left.filter(filter);
    let cursor = rand() * options.reduce((total, c) => total + weight(c), 0);
    const c = options.find(c => (cursor -= weight(c)) < 0) ?? options.at(-1);
    left.splice(left.indexOf(c), 1);
    out.push({ ...c, rank: (levels[c.id] || 0) + 1 });
  }
  if (wave === 1) {
    pick(c => c.exclusive);
    pick(c => c.type === '主动');
  }
  while (out.length < 5) pick(() => true);
  return out;
}
export function enemyWaves(seed) {
  const rand = rng(seed ^ 0xc8b6143);
  return waves.map(count => {
    const ids = units.map((_, i) => i);
    return Array.from({ length: count }, () => ids.splice(Math.floor(rand() * ids.length), 1)[0]);
  });
}
