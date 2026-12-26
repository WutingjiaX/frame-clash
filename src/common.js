import * as T from 'three';
export {T};
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), PI=Math.PI, TAU=PI*2;
export const {clamp,lerp,smoothstep}=T.MathUtils, sat=x=>clamp(x,0,1);
export const damp=(x,y,s,dt)=>lerp(x,y,1-Math.exp(-s*dt)),wrap=r=>Math.atan2(Math.sin(r),Math.cos(r)),angleLerp=(a,b,t)=>a+wrap(b-a)*t;
export const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
export const rand=(a,b)=>a+Math.random()*(b-a);
export const sides=[-1,1], UP=V(0,1,0), FWD=V(0,0,1), XAXIS=V(1,0,0);
export const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);if(parent)parent.add(g);return g};
export const toHex=n=>'#'+n.toString(16).padStart(6,'0');
export const MARK42=4,PT30=6,XFRAME=7;
export const cutRange=32;
// Both finishers earn the same combat rewards. Spending one never resets the other.
export function gainBurst(a,amount,kind){
   if(a.st?.pt30&&(kind==='salvo30'||kind==='slash'&&a.act?.over))return;
   a.gauge=Math.min(100,a.gauge+amount);
   if(a.st?.pt30)a.cutGauge=Math.min(100,a.cutGauge+amount)
}
export const units=[
 {name:'游骑兵',stability:250,breakTime:.50,strainDecay:94,en:'RANGER',code:'A',role:'中距牵制',desc:'步枪点射，浮游炮夹击。看准失衡，用突进刺接三段剑。',hp:4300,speed:26,dash:94,drive:34,dashTime:.185,cancel:.103,dashCD:.415,turn:3.65,accel:16,boost:110,range:158,rate:.31,mag:10,reload:1.9,shot:85,vel:153,melee:[125,155,235],reach:21,cost:13,subCD:6.4,exCD:7.6,glow:0x26eaff,ui:'#69eeff',
  moves:['光束步枪','三式光剑','浮游炮阵','突进刺','聚能照射'],
  tips:['按住连续点射，适合中距离压制。','21 米内突进。点按挥一剑，按住循环三连斩，后拉起手上挑。','放出六枚浮游炮，绕到目标两侧开火。','向前突刺，最大追击距离 34 米，可接剑击。','短暂蓄力后持续照射，转向慢，注意侧翼。'],stats:[8,8,7,8]},
 {name:'重锤',stability:340,breakTime:.50,strainDecay:82,en:'SIEGE',code:'B',role:'远程封锁',desc:'榴弹封路，预判落点呼叫炮击。用打桩机击退近身敌人。',hp:4690,speed:19,dash:70,drive:23,dashTime:.207,cancel:.127,dashCD:.495,turn:2.42,accel:9,boost:102,range:195,rate:.86,mag:5,reload:2.35,shot:228,vel:117,melee:[166,365],reach:14,cost:19,subCD:7,exCD:8.6,glow:0xbf78ff,ui:'#d9afff',
  moves:['爆破榴弹炮','液压打桩机','扇形迫击炮','电磁轨道炮','饱和炮击'],
  tips:['炮弹沿抛物线飞行，命中地面或目标发生爆炸。','14 米内短冲前击，再按重型打桩。按住循环两击，击飞后推前跟进。','五发曲射覆盖前方横向区域，适合封路。','瞄准线变亮后锁死方向，单发贯穿敌阵。','在目标附近标记连续轰炸区，可用冲刺撤离。'],stats:[10,5,10,5]},
 {name:'夜隼',stability:190,breakTime:.45,strainDecay:122,en:'INTERCEPTOR',code:'C',role:'近距突袭',desc:'双持霰弹枪贴身爆发。沿弧线绕后，抓住转身空隙背击。',hp:3900,speed:33,dash:113,drive:43,dashTime:.167,cancel:.087,dashCD:.355,turn:4.65,accel:22,boost:125,range:55,rate:.37,mag:8,reload:1.65,shot:32,vel:143,melee:[92,104,113,176],reach:19,cost:10,subCD:5.3,exCD:6.8,glow:0xffb526,ui:'#ffc360',
  moves:['双持霰弹枪','交错双刃','追踪蜂群','弧线绕后','极限超频'],
  tips:['左右交替发射七枚弹丸，距离越近命中越多。','19 米内突进。按住循环四连斩，背后命中伤害提升 35%。','八枚导弹分批追踪，冲刺可摆脱近处导弹。','48 米内向侧后方高速机动。左右控制方向，受地形阻挡。','持续五秒，立即装填，霰弹不耗弹，射速加快，冲刺冷却减半。'],stats:[8,10,7,10]},
 {name:'海牛高达',stability:280,breakTime:.48,strainDecay:104,en:'Hi-ν',code:'D',role:'全域攻防',desc:'点按 U 双炮夹击，长按六炮围猎。; + U 召回结盾，回架充能。',hp:4060,speed:29,dash:103,drive:39,dashTime:.18,cancel:.093,dashCD:.39,turn:3.98,accel:19,boost:117,range:165,rate:.29,mag:9,reload:2.05,shot:88,vel:182,melee:[108,146,203],reach:22,cost:12,subCD:1,exCD:5.4,glow:0x208dff,ui:'#78bdff',
 moves:['蓄能光束枪','脉冲光剑','星环浮游炮','重型火箭筒','超绝米加粒子炮'],
 tips:['点射，按住 0.7 秒追加蓄能束。. + J 右臂机枪，M 头炮，; + J 盾炮。','22 米内突进。按住循环三连斩，挥空也能接。后拉上挑，精准防御后可突击反斩。','点按派两枚，按住派六枚，连续六轮围攻。; + U 召回结盾，挡远程消耗电量。U 可提前解除。','翻至右肩，0.2 秒后发射高爆弹。; + I 直接发射四枚盾载导弹，独立冷却。','光子骨架逐层打印，成形弹开敌机。架炮蓄力时无敌，锁定后穿透掩体必中，终击击飞。'],stats:[9,9,6,10]},
 {name:'流星 42',stability:225,breakTime:.46,strainDecay:110,en:'COMET · 42',code:'E',role:'机动围攻',desc:'交替举掌压制，锁住对手后用胸炮破阵。呼叫钢铁军团，从五个方向合围。',hp:4090,speed:30,dash:105,drive:39,dashTime:.174,cancel:.095,dashCD:.405,turn:4.1,accel:19,boost:118,range:146,rate:.28,mag:12,reload:1.85,shot:78,vel:172,melee:[115,168,205],reach:19,cost:14,subCD:6.2,exCD:6.8,glow:0x83e6ff,ui:'#f3cc88',
 moves:['掌心炮','推进拳','胸炮','喷射冲拳','钢铁军团'],tips:['按住交替用左右掌发射脉冲。','19 米内突进。按住循环三段装甲拳击。','反应堆亮起后沿锁定方向连续照射。掩体可以挡住光束。','向目标喷射突进并出拳，34 米内可追击。','能量满时呼叫五架战衣。军团环绕锁定目标交叉射击，再依次俯冲撞击。'],stats:[8,9,7,9]}
];
units.push({
 name:'字节人',stability:200,breakTime:.49,strainDecay:100,en:'BYTEDANCER',code:'F',office:true,role:'工位突击',desc:'左手美式，右手键盘。先拿数据，再拍板。集齐三种命中，全队涨血。',hp:3820,speed:30,dash:106,drive:38,dashTime:.18,cancel:.091,dashCD:.39,turn:4.1,accel:21,boost:114,range:157,rate:.245,mag:10,reload:1.58,shot:66,vel:145,melee:[126,157,206],reach:20,cost:12,subCD:6.2,exCD:5.1,glow:0x35f1d7,ui:'#6fffea',
 moves:['始终创业','坦诚清晰','多元兼容','求真务实','敢为极致','共同成长'],
 tips:['扔出纸飞机。每次命中，后续飞机基础伤害增加 12%，最多迭代四次。换弹重新创业。',
 '20 米内突进。按住循环键盘三连拍。打中就把问题摆上桌，目标接下来 4 秒受到的伤害提高 15%。',
 '三位同事递来不同方案。黄签重击，粉签命中回 100 耐久，蓝签命中回 20 推进。',
 '拿一手数据说话。对同一目标每次命中留 1 份样本，最多 5 份。发射数据光束，每份增加 70 基础伤害，打中才清空。',
 '押上必杀槽，巨型公章跟随目标 0.65 秒，再过 0.45 秒盖下。中心伤害最高，盖空自己返工僵直 0.8 秒。',
 '每用三种不同招式打出伤害，全队增加 120 耐久上限并回复 120，每局最多三次。'],stats:[7,9,9,7]
});
export const arenas=[
 {name:'潮汐港',en:'TIDAL DOCK',tag:'海上发射场',sky:0x203247,horizon:0xa9b6bb,fog:0x83939f,sun:0xffd5a3,ground:0x48525c,ambient:0xb5d8ff,dir:V(-.32,.24,1).normalize()},
 {name:'赤砂断层',en:'EMBER FAULT',tag:'峡谷矿区',sky:0x414876,horizon:0xffae70,fog:0xe6a376,sun:0xffba77,ground:0x987265,ambient:0xffe4ee,dir:V(.7,.38,-.62).normalize()},
 {name:'静海星环',en:'LUNAR RELAY',tag:'月面中继站',sky:0x06091d,horizon:0x2c3865,fog:0x414e79,sun:0xcbe7ff,ground:0x464f68,ambient:0xb8ccff,dir:V(-.72,.45,-.33).normalize()},
 {name:'星海会战',en:'ORBITAL WAR',sky:0x060b1d,horizon:0x142443,fog:0x172442,sun:0xffe6c6,ambient:0xc7ddff,dir:V(-.65,.175,1).normalize()}
];

units.push({
 name:'凶鸟30th',en:'HUCKEBEIN 30th',code:'G',pt30:true,role:'重力突袭',hp:4010,stability:235,breakTime:.47,strainDecay:106,
 desc:'双必杀独立蓄能。远程黑洞炮压制，32 米内用零度分子剑突击。',
 speed:31,dash:109,drive:39,dashTime:.179,cancel:.095,dashCD:.404,turn:4.18,accel:19,boost:118,
 range:169,rate:.33,mag:9,reload:1.85,shot:95,vel:201,melee:[119,161,222],reach:22,cost:14,subCD:6.1,exCD:8.2,glow:0x5cdbff,ui:'#87d9ff',
 moves:['光子步枪','光束剑','跃斩轮刃','双管重力步枪','全功率黑洞加农炮','零度分子剑·超限轰击'],
 tips:['粉紫光束瞬发，沿瞄准方向命中，受掩体阻挡。','22 米内推进。点按一刀，按住循环三连斩。','左右各三片组成双环，交叉切割三轮，飞行中仍可自由攻击。','双枪交替射击，双轮侧切，最后双枪并拢齐射。','导弹压制后双手接住背部主炮，与两门肩炮齐射，重力场将附近目标拉向中心，再坍缩爆炸。','第二必杀，独立蓄能。32 米内双枪开路，轮刃配合双剑，最后巨剑穿斩。超出距离保留能量。'],stats:[9,9,7,10]
});
units.push({
 ...units[0],name:'X 机甲',en:'X / VIEWFINDER',code:'X',role:'影像干扰',
 desc:'按下快门让敌机像素化。卸掉装甲，再让它自己的必杀在取景框里循环回放。',
 hp:3900,glow:0x73e8de,ui:'#8ff1de',rate:.38,mag:8,subCD:7,exCD:7.6,
 moves:['UI 还原','取景光刃','localenv','快切突刺','e2eloop'],
 tips:['快门弹命中后，目标机体变成马赛克 1.5 秒；重复命中刷新。','近身三段光刃。','锁定敌机后解除防御，沉默并卸甲 2 秒。仍可移动，受到伤害增加 20%。','向前快速突刺，可接近战。','目标旋转 8 秒，每秒将自身必杀回放到自己身上。不会伤及旁人。'],stats:[7,8,8,10]
});

export const SF=units.length;
units.push({
 name:'强袭自由高达',en:'STRIKE FREEDOM',code:'H',sf:true,role:'全域机动射击',hp:3750,stability:214,breakTime:.48,strainDecay:105,
 desc:'双枪连射，龙骑兵交叉夹击。长按 U 或 O 多重锁定，L 展开双腰炮。',
 speed:33,dash:112,drive:40,dashTime:.177,cancel:.092,dashCD:.39,turn:4.31,accel:21,boost:118,
 range:166,rate:.266,mag:12,reload:1.96,shot:83,vel:216,melee:[92,108,134,207],reach:21,cost:13,subCD:14,exCD:7.8,railCD:4.6,glow:0x55ffd4,ui:'#8af4ff',
 moves:['MA-M21KF 高能光束步枪','MA-M02G 超级蝎虎座光束军刀','EQFU-3X 超级龙骑兵','MGX-2235 复相光束炮','高机动全弹齐射','MMI-M15E 旗鱼3电磁炮'],
 tips:['双枪交替点射。按住 0.72 秒连接长枪，消耗三发狙击。格挡时可单枪还击，M 头炮。','21 米突进，左右双刀四段连斩，末击倒地。','八枚离架夹击 10 秒。长按分配目标，再按集火回收。','腹部炮蓄能后持续照射，命中末段可接射击。','展开光翼、双枪、腰炮和腹炮，八枚龙骑兵同步开火。长按 O 分摊给多个目标。','独立键 L。左右腰炮滑出后接连发射，命中可接主射。'],stats:[10,8,6,10]
});

export const SI=units.length;
export const impulseReach={thrust:60,knife:20,spin:18};
units.push({
 name:'剑装脉冲高达',en:'SWORD IMPULSE',code:'I',sword:true,role:'重装近战',hp:4800,stability:330,breakTime:.43,strainDecay:98,
 desc:'回旋镖封路，突刺接双剑五连斩。觉醒时双刀对接，可接回旋横扫再纵劈。冲刺和追斩突进时受到的远程伤害降低 12%。',
 speed:29,dash:107,drive:38,dashTime:.188,cancel:.088,dashCD:.40,turn:4.19,accel:20,boost:120,
 range:139,rate:.392,mag:6,reload:2.27,shot:87,vel:187,melee:[104,112,121,144,252],reach:26,cost:11,subCD:5.7,exCD:5.2,railCD:4.1,glow:0xff244c,ui:'#ff7184',
 moves:['MA-BAR72 高能光束步枪','MMI-710 石中剑激光对舰刀','RQM60 闪光刃光束回旋镖','高速对舰刀突刺','对舰刀全力突贯','对舰刀连结形态'],
 tips:['六发点射，掩护接近。格挡时展开 MMI-RG59V 机动防盾。','长按五连斩。觉醒后双刀对接，前后刃交替，追斩增至 35 米。','双镖左右交叉飞出，折返时再切一次。可同时突进。',impulseReach.thrust+' 米内朝锁定目标直冲并上挑。可接 . + J 短刀四连、K 追斩或 O 终结。','锁定后自动追击，贴近再出刀。目标倒地或被遮挡时不消耗必杀槽。普通双刀起手，觉醒全程合刀，斜斩、反刃上挑后回旋纵劈。末击击破可斩裂敌机。','正前方 '+impulseReach.spin+' 米内可踏步接近。前后双刃横扫，每个目标只命中一次。普通击倒，觉醒后可接 K 或 O。'],stats:[6,10,10,9]
});

export const WATARU=units.length;
units.push({
 name:'龙神号',en:'RYUJINMARU',code:'J',dragon:true,role:'超力变身',hp:4170,stability:259,breakTime:.5,strainDecay:96,
 desc:'每次出招借用一种圣神之力，收招复原。必胜登龙剑锁定必中。觉醒后永久变为超魔神龙神号。',
 speed:29,dash:104,drive:37,dashTime:.18,cancel:.09,dashCD:.4,turn:4.18,accel:19,boost:116,
 range:164,rate:.51,mag:6,reload:2.24,shot:111,vel:220,melee:[137,161,248],reach:23,cost:12,subCD:6,exCD:5.6,railCD:15,thunderCD:9,glow:0xffb330,ui:'#ffce62',
 moves:['狮子光龙拳','剑王登龙剑','凤凰火炎弹','白虎冰牙拳','必胜登龙剑','月光波'],
 tips:['狮子形态。胸部宝玉射出金光，命中短暂封锁行动。','剑王形态。右臂一体曲刃，长按三连击。','凤凰形态。展开火翼，胸前连续放出五枚火炎弹。','白虎形态。挥剑卷起暴风雪，冻结前方 38 米内的敌人。','双手举剑，锁定后必中。觉醒后以剑王之剑施展。','月光形态。光盾升空，分三次恢复耐久与推进。受击可被打断。'],
 ascended:['剑尖突刺','双手连斩','连续斩击','突进上挑','必胜登龙剑','持剑防御','回旋横扫'],
 stats:[8,9,8,9]
});
