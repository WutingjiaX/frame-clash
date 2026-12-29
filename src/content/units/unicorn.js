export const art = { model: 'unicorn', field: true, aliases: ['unicorn', 'rx0', 'rx-0'] };
export const tactics = { range: 39, rush: 0.58, sub: 116, ex: 42, campaignRush: 0.27, campaignGap: 48 };
export const handling = { muzzleReach: 6.1, retreatSpeed: 124 };
export const pose = {
  eye: 6.3,
  armOffset: 1.301,
  barrel: 3.46,
  recoil: 0.25,
  readyWeight: 0.68,
  stance: 0.26
};
export const unit = {
  name: '独角兽高达',
  en: 'UNICORN GUNDAM',
  code: 'K',
  unicorn: true,
  role: '变身强袭',
  desc: '马格南重射，盾牌突击接光束军刀。NT-D 展开后以双臂旋棍七连击突防，劫持敌方浮游兵器。',
  hp: 4210,
  stability: 272,
  breakTime: 0.49,
  strainDecay: 94,
  speed: 28,
  dash: 100,
  drive: 36,
  dashTime: 0.185,
  cancel: 0.09,
  dashCD: 0.42,
  turn: 4.08,
  accel: 19,
  boost: 115,
  range: 188,
  rate: 0.89,
  mag: 5,
  reload: 2.65,
  shot: 238,
  vel: 322,
  melee: [129, 153, 242],
  tonfa: [77, 82, 88, 94, 98, 105, 191],
  reach: 23,
  cost: 12,
  subCD: 6.2,
  exCD: 5.4,
  railCD: 5.8,
  glow: 0xff4a94,
  ui: '#ff749d',
  stats: [9, 9, 8, 8],
  moves: [
    '光束马格南',
    '光束军刀',
    '双联装光束加特林',
    'I-Field 盾牌突击',
    'NT-D 强制启动·连续攻击',
    '超级火箭筒'
  ],
  ascended: [
    '光束马格南·高速射击',
    '双臂光束旋棍',
    '精神感应劫持',
    '光束旋棍贯穿',
    '可能性之兽',
    '双光束军刀高速突进'
  ],
  tips: [
    '五发一组，射前短暂聚能。直击重创，擦过也会造成部分伤害。NT-D 射速提升。',
    '长按三连斩。NT-D 展开双臂光束旋棍，左右交替七连击。',
    '盾内双枪交替压制。NT-D 可劫持附近已出击的浮游炮与龙骑兵反击，无目标时短暂干扰锁定。',
    '举盾突进，防御正面光束后撞开敌人。NT-D 改用旋棍贯穿，可接 K。',
    '短暂强制展开并近战追击。NT-D 中改为绿色觉醒，三盾夹射、旋棍连打，以马格南终结。',
    '背部取出实弹火箭筒，爆炸波及周围。NT-D 改为双刀高速突进。'
  ]
};
