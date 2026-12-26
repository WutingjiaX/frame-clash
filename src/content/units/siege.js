export const art = { deck: 'pilot_siege' };
export const tactics = { range: 72, rush: 0.04, sub: 118, ex: 161, campaignRush: 0.018, campaignGap: 76 };
export const handling = { muzzleReach: 6.51, retreatSpeed: 113 };
export const pose = { eye: 5.63, armOffset: 1.842, barrel: 4.37, recoil: 0.182, readyWeight: 0.52, stance: 0.552 };
export const unit = {
  name: '重锤',
  stability: 340,
  breakTime: 0.5,
  strainDecay: 82,
  en: 'SIEGE',
  code: 'B',
  role: '远程封锁',
  desc: '榴弹封路，预判落点呼叫炮击。用打桩机击退近身敌人。',
  hp: 4690,
  speed: 19,
  dash: 70,
  drive: 23,
  dashTime: 0.207,
  cancel: 0.127,
  dashCD: 0.495,
  turn: 2.42,
  accel: 9,
  boost: 102,
  range: 195,
  rate: 0.86,
  mag: 5,
  reload: 2.35,
  shot: 228,
  vel: 117,
  melee: [166, 365],
  reach: 14,
  cost: 19,
  subCD: 7,
  exCD: 8.6,
  glow: 0xbf78ff,
  ui: '#d9afff',
  moves: ['爆破榴弹炮', '液压打桩机', '扇形迫击炮', '电磁轨道炮', '饱和炮击'],
  tips: [
    '炮弹沿抛物线飞行，命中地面或目标发生爆炸。',
    '14 米内短冲前击，再按重型打桩。按住循环两击，击飞后推前跟进。',
    '五发曲射覆盖前方横向区域，适合封路。',
    '瞄准线变亮后锁死方向，单发贯穿敌阵。',
    '在目标附近标记连续轰炸区，可用冲刺撤离。'
  ],
  stats: [10, 5, 10, 5]
};
