// Offsets and lengths are seconds in the decoded mono MP3. Each cue includes its radio squelch.
export const cues = {
  danger: { bank: 'comms', at: 0.24, length: 1.854, pilot: false, text: '后方来袭，快躲开！' }, // 後ろだ！　かわせ！
  hull: { bank: 'comms', at: 2.246, length: 2.354, pilot: false, text: '损伤严重，先撤开！' }, // 損傷がひどい、一度下がれ！
  armor: { bank: 'comms', at: 4.752, length: 2.614, pilot: false, text: '装甲撑不住了，别硬拼！' }, // 装甲が限界だ！　無理するな！
  launch: { bank: 'dispatch', at: 0.24, length: 1.684, pilot: false, text: '允许出击。' }, // 出撃を許可する。
  contact: { bank: 'comms', at: 7.518, length: 3.054, pilot: false, text: '发现敌机，允许交战！' }, // 敵機をほそく。こうせんを きょかする！
  group: { bank: 'comms', at: 10.724, length: 3.034, pilot: false, text: '全机互相掩护，注意死角！' }, // 全機、おたがいのしかくをカバーしろ！
  missile: { bank: 'comms', at: 13.91, length: 2.204, pilot: false, text: '导弹接近，规避！' }, // ミサイルせっきん、かいひ！
  power: { bank: 'comms', at: 16.266, length: 2.154, pilot: false, text: '敌机出力剧增！' }, // 敵のしゅつりょくが急上昇！
  enemyUlt: { bank: 'comms', at: 18.572, length: 2.694, pilot: false, text: '高能反应，要来了！' }, // 高エネルギーはんのう！　来るぞ！
  down: { bank: 'comms', at: 21.418, length: 1.944, pilot: false, text: '确认击落敌机。' }, // てっきのげきついをかくにん。
  duel: { bank: 'comms', at: 23.514, length: 1.304, pilot: false, text: '只剩最后一架！' }, // あと一機だ！
  copy: { bank: 'dispatch', at: 2.076, length: 2.004, pilot: true, text: '收到，出击！' }, // 了解、出るぞ！
  copyTwo: { bank: 'comms', at: 24.97, length: 2.494, pilot: true, text: '收到，进入战斗！' }, // 了解！　これより戦闘に入る！
  cover: { bank: 'comms', at: 27.616, length: 1.864, pilot: true, text: '背后交给我！' }, // 背中は任せろ！
  breakout: { bank: 'comms', at: 29.632, length: 1.014, pilot: true, text: '收到！' }, // 了解！
  clash: { bank: 'comms', at: 30.798, length: 2.154, pilot: true, text: '啧，给我顶回去！' }, // くっ、押し切ってやる！
  clashTwo: { bank: 'comms', at: 33.104, length: 1.824, pilot: true, text: '可恶，休想压过我！' }, // このっ、負けるか！
  burst: { bank: 'comms', at: 35.08, length: 2.254, pilot: true, text: '好，该动真格了！' }, // よし、こっちも本気で行くぞ！
  ultimate: { bank: 'comms', at: 37.486, length: 2.094, pilot: true, text: '就是现在，一击决胜！' }, // 今だ！　これで決める！
  guard: { bank: 'comms', at: 39.732, length: 2.054, pilot: true, text: '好险，多亏你了！' }, // 危なかった…助かったよ！
  broken: { bank: 'comms', at: 41.938, length: 2.164, pilot: true, text: '被打中了，还能战斗！' }, // 直撃か！　まだやれる！
  gotOne: { bank: 'comms', at: 44.254, length: 1.614, pilot: true, text: '干掉一架！' }, // 一機、仕留めた！
  again: { bank: 'comms', at: 46.02, length: 2.194, pilot: true, text: '久等了，我回来了！' }, // 待たせたな、戦線に戻る！
  signOn: { bank: 'comms', at: 48.366, length: 2.314, pilot: true, text: '这里是猎鹰，信号清晰。' }, // こちらファルコン、感度良好。
  support: { bank: 'escort', at: 0.24, length: 2.224, pilot: true, text: '收到，我来掩护！' }, // 了解、援護にまわる！
  assist: { bank: 'comms', at: 50.832, length: 1.014, pilot: true, text: '谢了！' }, // 助かった！
  parry: { bank: 'comms', at: 51.998, length: 1.054, pilot: true, text: '看穿你了！' }, // 見切ったぞ！
  evade: { bank: 'comms', at: 53.204, length: 2.754, pilot: true, text: '好险，总算躲开了。' }, // 危ないっ！　なんとか、かわした。
  clear: { bank: 'comms', at: 56.11, length: 1.684, pilot: true, text: '好，冲出来了！' }, // よし、抜けた！
  practice: { bank: 'comms', at: 57.946, length: 2.674, pilot: false, text: '现在开始战斗训练。' }, // これより、戦闘くんれんを開始する。
  help: { bank: 'comms', at: 60.772, length: 2.494, pilot: false, text: '友机被击落，注意！' }, // 味方がやられた。気をつけろ！
  board: { bank: 'ops', at: 0.24, length: 2.394, pilot: true, text: '登舰成功，从内部破坏！' }, // 取りついた！　中からたたく！
  resupply: { bank: 'ops', at: 2.786, length: 2.064, pilot: true, text: '补给完毕，出发！' }, // 補給完了、行くぞ！
  big: { bank: 'raid', at: 0.24, length: 2.564, pilot: true, text: '真大啊，先让它动不了！' }, // でかいな…足を止めるぞ！
  raidFire: { bank: 'ops', at: 5.002, length: 2.674, pilot: true, text: '好，就是那里！一口气拿下！' }, // よし、そこだ！　一気に行くぞ！
  raid: { bank: 'raid', at: 2.956, length: 1.554, pilot: false, text: '先摧毁它的武器！' }, // まずは武器をつぶせ！
  raidStrike: { bank: 'ops', at: 7.828, length: 2.444, pilot: false, text: '要来了！脱离射线！' }, // 来るぞ！　射線から離れろ！
  raidPart: { bank: 'ops', at: 10.424, length: 2.724, pilot: false, text: '敌机停了，趁现在进攻！' }, // 動きが止まった。今だ、たたけ！
  armada: { bank: 'escort', at: 2.616, length: 3.994, pilot: false, text: '这里是舰队司令部，优先攻击护航舰！' }, // こちら艦隊しれいぶ。敵の護衛艦をねらえ！
  enemySunk: { bank: 'ops', at: 13.3, length: 2.444, pilot: false, text: '敌护航舰沉没！' }, // 敵の護衛艦、しずみます！
  lostShip: { bank: 'ops', at: 15.896, length: 1.824, pilot: false, text: '我方舰艇被击沉！' }, // 味方の艦がやられた！
  exposed: { bank: 'ops', at: 17.872, length: 2.354, pilot: false, text: '好，击沉敌方旗舰！' }, // よし、敵のきかんを落とせ！
  shieldFlag: { bank: 'ops', at: 20.378, length: 2.634, pilot: false, text: '护航舰全灭，保卫旗舰！' }, // 護衛がいない！　きかんを守れ！
  joint: { bank: 'mission', at: 0.24, length: 1.484, pilot: false, text: '破坏连接部！' }, // ジョイントを壊せ！
  exit: { bank: 'mission', at: 1.876, length: 2.754, pilot: false, text: '航道已打开，保护母舰！' }, // 道はひらいた！　ぼかんを守れ！
  pursuit: { bank: 'mission', at: 4.782, length: 2.394, pilot: false, text: '引开后面的敌机！' }, // うしろの敵をひきつけろ！
  entry: { bank: 'mission', at: 7.328, length: 1.544, pilot: false, text: '即将进入大气层！' }, // 大気圏に入るぞ！
  cool: { bank: 'mission', at: 9.024, length: 2.884, pilot: false, text: '关闭推进器，冷却机体！' }, // ブーストを切れ！　機体を冷やせ！
  over: { bank: 'mission', at: 12.06, length: 2.834, pilot: false, text: '热峰已过，安全了。' }, // ピークは過ぎた。もう大丈夫だ。
  recover: { bank: 'mission', at: 15.046, length: 2.374, pilot: false, text: '降低高度，向我靠拢！' }, // 高度を下げて、こちらへ！
  tank: { bank: 'mission', at: 17.572, length: 2.404, pilot: false, text: '拦住山谷里的战车！' }, // 谷の戦車を止めてくれ！
  blockade: { bank: 'mission', at: 20.128, length: 1.094, pilot: false, text: '突破封锁！' }, // 突破しろ！
  rescue: { bank: 'mission', at: 21.374, length: 2.704, pilot: false, text: '运输机有危险，快支援！' }, // 輸送機が危ない、助けてくれ！
  land: { bank: 'mission', at: 24.23, length: 2.324, pilot: false, text: '快要着陆了！' }, // 着陸まで、もうすこしだ！
  formation: { bank: 'mission', at: 26.706, length: 2.864, pilot: false, text: '敌机列队，注意动向！' }, // 敵がならんだ。動きに注意しろ！
  focus: { bank: 'mission', at: 29.722, length: 1.204, pilot: false, text: '机会来了！' }, // 今がチャンスだ！
  track: { bank: 'mission', at: 31.078, length: 2.344, pilot: false, text: '追上目标，别跟丢了！' }, // 目標を追え。見失うな！
  rocket: { bank: 'mission', at: 33.574, length: 1.374, pilot: false, text: '截住导弹！' }, // ミサイルを止めろ！
  target: { bank: 'mission', at: 35.1, length: 1.544, pilot: false, text: '瞄准标记！' }, // マークをねらえ！
  reinforce: { bank: 'mission', at: 36.796, length: 1.814, pilot: false, text: '敌方增援来了！' }, // 新たな敵が来るぞ！
  sonar: { bank: 'mission', at: 38.762, length: 1.354, pilot: false, text: '用声呐搜索。' }, // ソナーで探せ。
  now: { bank: 'mission', at: 40.268, length: 0.774, pilot: false, text: '就是现在！' }, // 今だ！
  hurry: { bank: 'mission', at: 41.194, length: 0.744, pilot: false, text: '抓紧时间！' }, // 急げ！
  protect: { bank: 'mission', at: 42.09, length: 1.974, pilot: false, text: '别让敌人靠近！' }, // 敵を近づけるな！
  guns: { bank: 'mission', at: 44.216, length: 2.244, pilot: false, text: '先压制炮台！' }, // まず、ほうだいをつぶせ！
  close: { bank: 'mission', at: 46.612, length: 1.304, pilot: false, text: '突入屏障内侧！' }, // バリアの中だ！
  core: { bank: 'mission', at: 48.068, length: 1.634, pilot: false, text: '瞄准核心！' }, // コアをねらえ！
  escape: { bank: 'mission', at: 49.854, length: 2.454, pilot: false, text: '全速脱离！' }, // 全速でここを離れろ！
};
