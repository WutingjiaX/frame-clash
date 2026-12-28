export const art = { model: 'hi-nu', field: true, aliases: ['axiom', 'hinu'] };
export const tactics = { range: 54, rush: 0.22, sub: 148, ex: 135, campaignRush: 0.19, campaignGap: 59 };
export const handling = { muzzleReach: 6.16, retreatSpeed: 132 };
export const pose = { eye: 6.32, armOffset: 1.167, barrel: 3.814, recoil: 0.098, readyWeight: 0.51, stance: 0.196 };
export const unit = {
  name: '海牛高达',
  stability: 280,
  breakTime: 0.48,
  strainDecay: 104,
  en: 'Hi-ν',
  code: 'D',
  role: '全域攻防',
  desc: '点按 U 双炮夹击，长按六炮围猎。; + U 召回结盾，回架充能。',
  hp: 4060,
  speed: 29,
  dash: 103,
  drive: 39,
  dashTime: 0.18,
  cancel: 0.093,
  dashCD: 0.39,
  turn: 3.98,
  accel: 19,
  boost: 117,
  range: 165,
  rate: 0.29,
  mag: 9,
  reload: 2.05,
  shot: 88,
  vel: 182,
  melee: [108, 146, 203],
  reach: 22,
  cost: 12,
  subCD: 1,
  exCD: 5.4,
  glow: 0x208dff,
  ui: '#78bdff',
  moves: ['蓄能光束枪', '脉冲光剑', '星环浮游炮', '重型火箭筒', '超绝米加粒子炮'],
  tips: [
    '点射，按住 0.7 秒追加蓄能束。. + J 右臂机枪，M 头炮，; + J 盾炮。',
    '22 米内突进。按住循环三连斩，挥空也能接。后拉上挑，精准防御后可突击反斩。',
    '点按派两枚，按住派六枚，连续六轮围攻。; + U 召回结盾，挡远程消耗电量。U 可提前解除。',
    '翻至右肩，0.2 秒后发射高爆弹。; + I 直接发射四枚盾载导弹，独立冷却。',
    '光子骨架逐层打印，成形弹开敌机。架炮蓄力时无敌，锁定后穿透掩体必中，终击击飞。正面格挡可减伤，大招无敌帧可抵消命中。'
  ],
  stats: [9, 9, 6, 10]
};
