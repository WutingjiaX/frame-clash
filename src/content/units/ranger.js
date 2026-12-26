export const art = { deck: 'pilot_ranger' };
export const tactics = { range: 43, rush: 0.34, sub: 127, ex: 31, campaignRush: 0.27, campaignGap: 48 };
export const handling = { muzzleReach: 5.62, retreatSpeed: 123 };
export const pose = { eye: 5.93, armOffset: 1.68, barrel: 3.44, recoil: 0.095, readyWeight: 0.78, stance: 0.356 };
export const unit = {
  name: '游骑兵',
  stability: 250,
  breakTime: 0.5,
  strainDecay: 94,
  en: 'RANGER',
  code: 'A',
  role: '中距牵制',
  desc: '步枪点射，浮游炮夹击。看准失衡，用突进刺接三段剑。',
  hp: 4300,
  speed: 26,
  dash: 94,
  drive: 34,
  dashTime: 0.185,
  cancel: 0.103,
  dashCD: 0.415,
  turn: 3.65,
  accel: 16,
  boost: 110,
  range: 158,
  rate: 0.31,
  mag: 10,
  reload: 1.9,
  shot: 85,
  vel: 153,
  melee: [125, 155, 235],
  reach: 21,
  cost: 13,
  subCD: 6.4,
  exCD: 7.6,
  glow: 0x26eaff,
  ui: '#69eeff',
  moves: ['光束步枪', '三式光剑', '浮游炮阵', '突进刺', '聚能照射'],
  tips: [
    '按住连续点射，适合中距离压制。',
    '21 米内突进。点按挥一剑，按住循环三连斩，后拉起手上挑。',
    '放出六枚浮游炮，绕到目标两侧开火。',
    '向前突刺，最大追击距离 34 米，可接剑击。',
    '短暂蓄力后持续照射，转向慢，注意侧翼。'
  ],
  stats: [8, 8, 7, 8]
};
