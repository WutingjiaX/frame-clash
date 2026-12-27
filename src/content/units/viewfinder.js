import { unit as ranger } from './ranger.js';
export const art = { model: 'viewfinder', aliases: ['x'] };
export const tactics = { range: 43, rush: 0.34, sub: 127, ex: 31, campaignRush: 0.27, campaignGap: 48 };
export const handling = { muzzleReach: 5.62, retreatSpeed: 123 };
export const pose = { eye: 6, armOffset: 1.43, barrel: 0.34, recoil: 0.07, readyWeight: 0.43, stance: 0.18 };
export const unit = {
  ...ranger,
  name: 'X 机甲',
  en: 'X / VIEWFINDER',
  code: 'X',
  role: '影像干扰',
  desc: '按下快门让敌机像素化。卸掉装甲，再让它自己的必杀在取景框里循环回放。',
  hp: 3900,
  glow: 0x73e8de,
  ui: '#8ff1de',
  rate: 0.38,
  mag: 8,
  subCD: 7,
  exCD: 7.6,
  moves: ['UI 还原', '取景光刃', 'localenv', '快切突刺', 'e2eloop'],
  tips: [
    '快门弹命中后，目标机体变成马赛克 1.5 秒；重复命中刷新。',
    '近身三段光刃。',
    '锁定敌机后解除防御，沉默并卸甲 2 秒。仍可移动，受到伤害增加 20%。',
    '向前快速突刺，可接近战。',
    '目标旋转 8 秒，每秒将自身必杀回放到自己身上。不会伤及旁人。'
  ],
  stats: [7, 8, 8, 10]
};
