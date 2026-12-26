import {VERSUS} from './content/modes.js';
import {chronicle} from './chronicle/chapters.js';

export const campaignDifficulties=['新手','标准','精锐','王牌'];
export function missionTime(m,diff){
 // Allow the original runway for the tutorials and flight sequences.
 if(!diff||campaigns.indexOf(campaignOf(m.id))<2)return m.seconds;
 return 5*Math.ceil(m.seconds*[1,.83,.69,.57][diff]/5)
}
export function markRange(diff){return [Infinity,66,54,45][diff]}
export function missionTip(m,diff){
 if(m.id==='sunpoint'&&diff)return '进入 '+markRange(diff)+' 米内标记炮台，聚光后撤到金圈外。留意要塞反击。';
 return m.tip
}

// Ordered operations, not arena presets. The hangar, guest book and verifier
// share this catalogue. A mission id stays stable when a new operation is added.
export const campaigns=[{
 id:'uc0079',name:'大气层突入战',era:'U.C. 0079',side:'地球联邦军',unit:'白色基地队',
 note:'《机动战士高达》TV 版 · 第 04 – 06 话',description:'从月神二号出港，护送白色基地前往南美的贾布罗。吉翁军选择在无法返航的高度发动袭击。',
 missions:[
  {id:'luna2',name:'月神二号脱出',place:'月神二号 · 宇宙港',en:'LUNA II',episode:4,map:3,seconds:150,
   brief:'吉翁军引爆了港内的水雷，麦哲伦号横在出口。趁白色基地还在掩体后，打断两处舰体连接部，给母舰开路。',
   steps:['打断两处连接部','击退追击队','掩护母舰出港'],
   tip:'母舰被瞄准时，按 Tab 优先锁定即将开炮的敌机。连续命中可打断炮击。',
   medals:['白色基地脱出','母舰耐久保留 70%','75 秒内完成'],
   success:'白色基地已驶出月神二号。前方是通往贾布罗的突入航线。',
   gift:'出港补给'},
  {id:'reentry',name:'大气层突入',place:'地球低轨 · 突入航线',en:'RE-ENTRY',episode:5,map:3,seconds:135,
   brief:'白色基地开始减速。吉翁突击队借突入窗口发起夹击，企图把我们逼离预定落点。越过返航极限后，必须靠机体自身穿越热障。',
   steps:['击退至少一架敌机','展开耐热膜','在云下与母舰会合'],
   tip:'按住 F 展开耐热膜，用 A / D 对准蓝色航道。穿云后按 W 接近回收圈，按 C 降低高度。',
   medals:['与白色基地会合','全程未过热','击破全部 3 架追兵'],
   success:'机体回收完毕。航线已经偏离，脚下是吉翁军控制的北美大陆。雷达上出现了新的编队。',
   gift:'回收整备'},
  {id:'north',name:'北美包围网',place:'北美大陆 · 荒野',en:'NORTH AMERICA',episode:6,map:1,seconds:210,
   brief:'白色基地落入敌方制空区。卡乌攻击空母放出多普战机，马哲拉坦克正从谷底逼近。顶住空袭，打通地面包围网。',
   steps:['迎击多普战机','截停坦克纵队','击破机动部队'],
   tip:'注意红色轰炸区。空袭时用 Shift 脱离，打断敌方瞄准能引导母舰还击。',
   medals:['突破三道封锁','母舰耐久保留 60%','自身耐久保留 50%'],
   success:'多普编队撤离，地面封锁线已经打开。白色基地穿过荒野，继续向贾布罗前进。'}
 ]
},{
 id:'odessa',name:'敖德萨作战',era:'U.C. 0079',side:'地球联邦军',unit:'欧洲战线',
 note:'《机动战士高达》TV 版 · 第 23 – 25 话',
 description:'白色基地在欧洲矿区遭伏，不得不迫降。敖德萨总攻在即，最后的引擎备件还在路上。',
 missions:[
  {id:'medea',name:'米迪亚救援',place:'欧洲前线 · 补给航路',en:'MEDEA',episode:23,map:1,seconds:110,
   brief:'白色基地中炮迫降，抢修急需新的引擎。三架米迪亚正飞越矿区，吉翁军借飞行踏板从上方截断了航线。至少护送一架运输机抵达。',
   steps:['解救运输队','击退空中伏兵','掩护运输机降落'],
   tip:'按 Tab 优先锁定正在瞄准的敌机。连续命中打断炮击，清空追兵后运输队会加速。',
   medals:['送达引擎备件','三架全部抵达','运输队耐久保留 80%'],
   success:'引擎备件已卸载，地勤开始抢修。雷达捕捉到三道贴地高速反应，正朝白色基地逼近。',
   gift:'运输队补给'},
  {id:'trinity',name:'黑色三连星',place:'矿区外围 · 夜间防线',en:'TRI-STARS',episode:24,map:1,seconds:135,
   brief:'总攻提前了。黑色三连星趁夜色逼近，三机排成纵队，轮流掠过同一条攻击线。白色基地还在抢修，必须击破其中一机，瓦解攻势。',
   steps:['看清攻击线','避开三连突击','集中击破一机'],
   tip:'红线锁定后按 A 或 D 加 Shift 横向冲刺。避开先头机，趁队形散开集中反击。',
   medals:['击破一机','未被连携冲锋命中','60 秒内完成'],
   success:'敌方纵队已被打散，余下两机撤走。前线传来总攻命令，黎明时分，联邦军将向敖德萨进发。',
   gift:'前线整备'},
  {id:'odessa-final',name:'敖德萨激战',place:'敖德萨 · 主攻战线',en:'ODESSA',episode:25,map:1,seconds:170,
   brief:'一架联邦军小型机刚从敌方矿区起飞。跟踪它，截获内应的通信，再驰援移动指挥部。吉翁军正在准备最后的反击。',
   steps:['追踪可疑飞机','阻击残余部队','空中截击核导弹'],
   tip:'按住 W 接近目标。导弹升空后按住 Shift 加速追击，进入 32 米内按 K 斩离弹头。',
   medals:['拦截核导弹','截获内应通信','提前 6 秒截断'],
   success:'弹头已分离，指挥部安全。吉翁军放弃矿区，联邦军夺回敖德萨。白色基地奉命前往贝尔法斯特整备。'}
 ]
},...chronicle];
export const chapterNo=c=>String(campaigns.indexOf(c)+1).padStart(2,'0');
export const episodeLabel=m=>m.episode?'第 '+String(m.episode).padStart(2,'0')+' 话':'剧场版';
export const operations=campaigns.flatMap(c=>c.missions);
export const missionById=id=>operations.find(m=>m.id===id);
export const chapterById=id=>campaigns.find(c=>c.id===id);
export const campaignOf=id=>campaigns.find(c=>c.missions.some(m=>m.id===id));
export const missionNo=m=>String(campaignOf(m.id).missions.indexOf(m)+1).padStart(2,'0');
export function recordOf(profile,m){
 const r=profile?.campaigns?.[m.id];
 return r&&Number.isInteger(r.stars)&&r.stars>=1&&r.stars<=3&&Number.isSafeInteger(r.best)&&r.best>0&&Number.isSafeInteger(r.clears)&&r.clears>0?r:null
}
export function recommended(profile,c=campaigns[0]){
 return c.missions.find(m=>!recordOf(profile,m))||c.missions[0]
}
export function supportFor(profile,m){
 const list=campaignOf(m.id).missions,previous=list[list.indexOf(m)-1];
 return previous&&recordOf(profile,previous)?.stars>=2?previous.gift:null
}
export function missionConfig(profile,m){
 return {mission:m.id,mode:VERSUS,map:m.map,enemy:0,ally:1,other:2,support:!!supportFor(profile,m)}
}
export function recordMission(profile,m,r){
 const old=recordOf(profile,m),stars=Math.max(old?.stars||0,r.stars);
 return {...profile.campaigns,[m.id]:{stars,clears:(old?.clears||0)+1,best:Math.min(old?.best||Infinity,Math.max(1,Math.round(r.t*1000)))}}
}
export function opTime(seconds){
 const n=Math.ceil(seconds);
 return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
}
