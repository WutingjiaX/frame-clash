export const art = { model: 'clerk', aliases: ['byte'] };
export const tactics = { range: 36, rush: 0.26, sub: 93, ex: 106, campaignRush: 0.39, campaignGap: 33 };
export const handling = { muzzleReach: 2.3, retreatSpeed: 129 };
export const pose = { eye: 5.18, armOffset: 0, barrel: 0, recoil: 0, readyWeight: 0, stance: 0 };
export const unit = {
  name: '字节人',
  stability: 200,
  breakTime: 0.49,
  strainDecay: 100,
  en: 'BYTEDANCER',
  code: 'F',
  office: true,
  role: '工位突击',
  desc: '左手美式，右手键盘。先拿数据，再拍板。集齐三种命中，全队涨血。',
  hp: 3820,
  speed: 30,
  dash: 106,
  drive: 38,
  dashTime: 0.18,
  cancel: 0.091,
  dashCD: 0.39,
  turn: 4.1,
  accel: 21,
  boost: 114,
  range: 157,
  rate: 0.245,
  mag: 10,
  reload: 1.58,
  shot: 66,
  vel: 145,
  melee: [126, 157, 206],
  reach: 20,
  cost: 12,
  subCD: 6.2,
  exCD: 5.1,
  glow: 0x35f1d7,
  ui: '#6fffea',
  moves: ['始终创业', '坦诚清晰', '多元兼容', '求真务实', '敢为极致', '共同成长'],
  tips: [
    '扔出纸飞机。每次命中，后续飞机基础伤害增加 12%，最多迭代四次。换弹重新创业。',
    '20 米内突进。按住循环键盘三连拍。打中就把问题摆上桌，目标接下来 4 秒受到的伤害提高 15%。',
    '三位同事递来不同方案。黄签重击，粉签命中回 100 耐久，蓝签命中回 20 推进。',
    '拿一手数据说话。对同一目标每次命中留 1 份样本，最多 5 份。发射数据光束，每份增加 70 基础伤害，打中才清空。',
    '押上必杀槽，巨型公章跟随目标 0.65 秒，再过 0.45 秒盖下。中心伤害最高，盖空自己返工僵直 0.8 秒。',
    '每用三种不同招式打出伤害，全队增加 120 耐久上限并回复 120，每局最多三次。'
  ],
  stats: [7, 9, 9, 7]
};
