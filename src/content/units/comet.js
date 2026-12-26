export const art = { deck: 'pilot_comet', aliases: ['mark42', 'comet'] };
export const tactics = { range: 32, rush: 0.51, sub: 94, ex: 32, campaignRush: 0.24, campaignGap: 43 };
export const handling = { muzzleReach: 2.55, retreatSpeed: 130 };
export const pose = { eye: 5.85, armOffset: 1.022, barrel: 0, recoil: 0.065, readyWeight: 0.45, stance: 0.075 };
export const unit = {
  name: '流星 42',
  stability: 225,
  breakTime: 0.46,
  strainDecay: 110,
  en: 'COMET · 42',
  code: 'E',
  role: '机动围攻',
  desc: '交替举掌压制，锁住对手后用胸炮破阵。呼叫钢铁军团，从五个方向合围。',
  hp: 4090,
  speed: 30,
  dash: 105,
  drive: 39,
  dashTime: 0.174,
  cancel: 0.095,
  dashCD: 0.405,
  turn: 4.1,
  accel: 19,
  boost: 118,
  range: 146,
  rate: 0.28,
  mag: 12,
  reload: 1.85,
  shot: 78,
  vel: 172,
  melee: [115, 168, 205],
  reach: 19,
  cost: 14,
  subCD: 6.2,
  exCD: 6.8,
  glow: 0x83e6ff,
  ui: '#f3cc88',
  moves: ['掌心炮', '推进拳', '胸炮', '喷射冲拳', '钢铁军团'],
  tips: [
    '按住交替用左右掌发射脉冲。',
    '19 米内突进。按住循环三段装甲拳击。',
    '反应堆亮起后沿锁定方向连续照射。掩体可以挡住光束。',
    '向目标喷射突进并出拳，34 米内可追击。',
    '能量满时呼叫五架战衣。军团环绕锁定目标交叉射击，再依次俯冲撞击。'
  ],
  stats: [8, 9, 7, 9]
};
