export const impulseReach = { thrust: 60, knife: 20, spin: 18 };
export const art = { deck: 'impulse', aliases: ['impulse'] };
export const tactics = {
  range: 13,
  rush: 0.84,
  sub: 97,
  ex: impulseReach.thrust,
  campaignRush: 0.27,
  campaignGap: 48
};
export const handling = { muzzleReach: 5.62, retreatSpeed: 123 };
export const pose = { eye: 6, armOffset: 1.237, barrel: 3.456, recoil: 0.068, readyWeight: 0.69, stance: 0.261 };
export const unit = {
  name: '剑装脉冲高达',
  en: 'SWORD IMPULSE',
  code: 'I',
  sword: true,
  role: '重装近战',
  hp: 4800,
  stability: 330,
  breakTime: 0.43,
  strainDecay: 98,
  desc: '回旋镖封路，突刺接双剑五连斩。觉醒时双刀对接，可接回旋横扫再纵劈。冲刺和追斩突进时受到的远程伤害降低 12%。',
  speed: 29,
  dash: 107,
  drive: 38,
  dashTime: 0.188,
  cancel: 0.088,
  dashCD: 0.4,
  turn: 4.19,
  accel: 20,
  boost: 120,
  range: 139,
  rate: 0.392,
  mag: 6,
  reload: 2.27,
  shot: 87,
  vel: 187,
  melee: [104, 112, 121, 144, 252],
  reach: 26,
  cost: 11,
  subCD: 5.7,
  exCD: 5.2,
  railCD: 4.1,
  glow: 0xff244c,
  ui: '#ff7184',
  moves: [
    'MA-BAR72 高能光束步枪',
    'MMI-710 石中剑激光对舰刀',
    'RQM60 闪光刃光束回旋镖',
    '高速对舰刀突刺',
    '对舰刀全力突贯',
    '对舰刀连结形态'
  ],
  tips: [
    '六发点射，掩护接近。格挡时展开 MMI-RG59V 机动防盾。',
    '长按五连斩。觉醒后双刀对接，前后刃交替，追斩增至 35 米。',
    '双镖左右交叉飞出，折返时再切一次。可同时突进。',
    impulseReach.thrust + ' 米内朝锁定目标直冲并上挑。可接 . + J 短刀四连、K 追斩或 O 终结。',
    '锁定后自动追击，贴近再出刀。目标倒地或被遮挡时不消耗必杀槽。普通双刀起手，觉醒全程合刀，斜斩、反刃上挑后回旋纵劈。末击击破可斩裂敌机。',
    '正前方 ' + impulseReach.spin + ' 米内可踏步接近。前后双刃横扫，每个目标只命中一次。普通击倒，觉醒后可接 K 或 O。'
  ],
  stats: [6, 10, 10, 9]
};
