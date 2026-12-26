export const art = { deck: 'freedom', aliases: ['freedom'] };
export const tactics = { range: 48, rush: 0.31, sub: 161, ex: 136, campaignRush: 0.27, campaignGap: 48 };
export const handling = { muzzleReach: 5.86, retreatSpeed: 139 };
export const pose = { eye: 6, armOffset: 1.237, barrel: 3.456, recoil: 0.068, readyWeight: 0.69, stance: 0.261 };
export const unit = {
  name: '强袭自由高达',
  en: 'STRIKE FREEDOM',
  code: 'H',
  sf: true,
  role: '全域机动射击',
  hp: 3750,
  stability: 214,
  breakTime: 0.48,
  strainDecay: 105,
  desc: '双枪连射，龙骑兵交叉夹击。长按 U 或 O 多重锁定，L 展开双腰炮。',
  speed: 33,
  dash: 112,
  drive: 40,
  dashTime: 0.177,
  cancel: 0.092,
  dashCD: 0.39,
  turn: 4.31,
  accel: 21,
  boost: 118,
  range: 166,
  rate: 0.266,
  mag: 12,
  reload: 1.96,
  shot: 83,
  vel: 216,
  melee: [92, 108, 134, 207],
  reach: 21,
  cost: 13,
  subCD: 14,
  exCD: 7.8,
  railCD: 4.6,
  glow: 0x55ffd4,
  ui: '#8af4ff',
  moves: [
    'MA-M21KF 高能光束步枪',
    'MA-M02G 超级蝎虎座光束军刀',
    'EQFU-3X 超级龙骑兵',
    'MGX-2235 复相光束炮',
    '高机动全弹齐射',
    'MMI-M15E 旗鱼3电磁炮'
  ],
  tips: [
    '双枪交替点射。按住 0.72 秒连接长枪，消耗三发狙击。格挡时可单枪还击，M 头炮。',
    '21 米突进，左右双刀四段连斩，末击倒地。',
    '八枚离架夹击 10 秒。长按分配目标，再按集火回收。',
    '腹部炮蓄能后持续照射，命中末段可接射击。',
    '展开光翼、双枪、腰炮和腹炮，八枚龙骑兵同步开火。长按 O 分摊给多个目标。',
    '独立键 L。左右腰炮滑出后接连发射，命中可接主射。'
  ],
  stats: [10, 8, 6, 10]
};
