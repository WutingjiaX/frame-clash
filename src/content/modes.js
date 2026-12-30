// Persistent IDs in saves, tickets and recorded input. Never recycle a retired slot.
export const VERSUS = 0,
  SQUAD = 1,
  TRAINING = 3,
  ARMADA = 6,
  RAID = 7, RELAY = 8;
export const fleetRespawn = 15;
export const modes = [
  { name: '自由对战', tag: '1v1', en: 'VERSUS', desc: '击破敌机，超时比较剩余耐久比例。', seconds: 150 },
  {
    name: '自由对战',
    tag: '小队战',
    en: 'VERSUS',
    desc: '每队两次增援，超时比较各队剩余耐久占初始总量的比例。',
    seconds: 240
  },
  { retired: true, seconds: 0 },
  {
    name: '自由训练',
    tag: 'TRAINING',
    en: 'PRACTICE',
    desc: '目标反复重生，武装快速冷却。按 T 切换靶机行动方式。',
    seconds: Infinity
  },
  // Keep legacy tape IDs stable. New matches cannot select either slot.
  { retired: true, seconds: Infinity },
  { retired: true, seconds: Infinity },
  {
    name: '舰队决战',
    tag: 'ARMADA',
    en: 'ARMADA',
    desc: `先击落掩护战舰的主力机，利用 ${fleetRespawn} 秒复活间隔攻舰。击沉 7 艘护航舰解除旗舰无敌，破盾后可登舰。超时比较旗舰剩余耐久。`,
    seconds: 300
  },
  {
    name: '讨伐战',
    tag: 'RAID',
    en: 'RAID',
    desc: '1–8 机协同作战。Z 切换部位，击破部位可打断攻击并使核心露出。限时 4 分钟。',
    seconds: 240
  },
  {
    name: '肉鸽模式', tag: '肉鸽', en: 'ROGUELIKE',
    desc: '单机连战 7 波。每波开战前从 5 项能力中选 2 项，重复选择可升级。击破最后 3 机即通关。',
    seconds: Infinity
  }
];
export const difficulties = ['新手', '标准', '精锐'],
  dummies = ['静止', '移动', '反击', '近战连段', '镜像'];

// Shared UI labels and mapping from spectator selection to simulation rules.
export const sorties = [
  [VERSUS, 'cross'],
  [TRAINING, 'target'],
  [ARMADA, 'arena'],
  [RAID, 'target'],
  [RELAY, 'reactor']
];
const formats = { free: VERSUS, ffa: VERSUS, training: TRAINING, fleet: ARMADA, raid: RAID, campaign: VERSUS, relay: RELAY };
export const watchFormats = {
  free: modes[VERSUS].name,
  ffa: '自由混战',
  training: modes[TRAINING].name,
  fleet: modes[ARMADA].name,
  raid: modes[RAID].name,
  campaign: '战役任务',
  relay: modes[RELAY].name
};
export function watchMode({ watch, blue, red }) {
  if (watch === '2v2' || (watch === 'free' && (blue > 1 || red > 1))) return SQUAD;
  return Object.hasOwn(formats, watch) ? formats[watch] : VERSUS;
}
