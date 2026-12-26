export const art = { deck: 'pilot_raptor' };
export const tactics = { range: 14, rush: 0.82, sub: 106, ex: 45, campaignRush: 0.63, campaignGap: 17 };
export const handling = { muzzleReach: 4.4, retreatSpeed: 135 };
export const pose = { eye: 5.87, armOffset: 1.61, barrel: 2.16, recoil: 0.071, readyWeight: 1, stance: 0.624 };
export const unit = {
  name: '夜隼',
  stability: 190,
  breakTime: 0.45,
  strainDecay: 122,
  en: 'INTERCEPTOR',
  code: 'C',
  role: '近距突袭',
  desc: '双持霰弹枪贴身爆发。沿弧线绕后，抓住转身空隙背击。',
  hp: 3900,
  speed: 33,
  dash: 113,
  drive: 43,
  dashTime: 0.167,
  cancel: 0.087,
  dashCD: 0.355,
  turn: 4.65,
  accel: 22,
  boost: 125,
  range: 55,
  rate: 0.37,
  mag: 8,
  reload: 1.65,
  shot: 32,
  vel: 143,
  melee: [92, 104, 113, 176],
  reach: 19,
  cost: 10,
  subCD: 5.3,
  exCD: 6.8,
  glow: 0xffb526,
  ui: '#ffc360',
  moves: ['双持霰弹枪', '交错双刃', '追踪蜂群', '弧线绕后', '极限超频'],
  tips: [
    '左右交替发射七枚弹丸，距离越近命中越多。',
    '19 米内突进。按住循环四连斩，背后命中伤害提升 35%。',
    '八枚导弹分批追踪，冲刺可摆脱近处导弹。',
    '48 米内向侧后方高速机动。左右控制方向，受地形阻挡。',
    '持续五秒，立即装填，霰弹不耗弹，射速加快，冲刺冷却减半。'
  ],
  stats: [8, 10, 7, 10]
};
