export const art = { deck: 'pilot_30th', aliases: ['huckebein', '30th', 'huckebein30th'] };
export const tactics = { range: 42, rush: 0.39, sub: 88, ex: 108, campaignRush: 0.39, campaignGap: 37 };
export const handling = { muzzleReach: 5.62, retreatSpeed: 134 };
export const pose = { eye: 6.19, armOffset: 1.396, barrel: 3.651, recoil: 0.091, readyWeight: 0.48, stance: 0.216 };
export const unit = {
  name: '凶鸟30th',
  en: 'HUCKEBEIN 30th',
  code: 'G',
  pt30: true,
  role: '重力突袭',
  hp: 4010,
  stability: 235,
  breakTime: 0.47,
  strainDecay: 106,
  desc: '双必杀独立蓄能。远程黑洞炮压制，32 米内用零度分子剑突击。',
  speed: 31,
  dash: 109,
  drive: 39,
  dashTime: 0.179,
  cancel: 0.095,
  dashCD: 0.404,
  turn: 4.18,
  accel: 19,
  boost: 118,
  range: 169,
  rate: 0.33,
  mag: 9,
  reload: 1.85,
  shot: 95,
  vel: 201,
  melee: [119, 161, 222],
  reach: 22,
  cost: 14,
  subCD: 6.1,
  exCD: 8.2,
  glow: 0x5cdbff,
  ui: '#87d9ff',
  moves: ['光子步枪', '光束剑', '跃斩轮刃', '双管重力步枪', '全功率黑洞加农炮', '零度分子剑·超限轰击'],
  tips: [
    '粉紫光束瞬发，沿瞄准方向命中，受掩体阻挡。',
    '22 米内推进。点按一刀，按住循环三连斩。',
    '左右各三片组成双环，交叉切割三轮，飞行中仍可自由攻击。',
    '双枪交替射击，双轮侧切，最后双枪并拢齐射。',
    '背包导弹压制，双管重力步枪左右交替射击，双手架起黑洞加农炮与两枪齐射，重力场将附近目标拉向中心，再坍缩爆炸。',
    '第二必杀，独立蓄能。32 米内双管重力步枪开路，轮刃配合双剑，最后巨剑穿斩。超出距离保留能量。'
  ],
  stats: [9, 9, 7, 10]
};
