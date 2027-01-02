import {RAPTOR,SIEGE,CLERK,MARK42} from './content/roster.js';
import {SI} from './common.js';
// Wire format is three ordered sockets, one ASCII letter per item. 0 is empty.
// Keep costs here: the hangar, the simulation and the room host use one ledger.
export const capacity=10, stock='000', socketCount=3;
const list=[
 // id, display, cost, cooldown, colour, deployment, range, role, action
 ['A','牵引飞锚',3,8,0xffb440,.20,46,'牵引','射出磁锚，命中后拉近最多 18 米。格挡、冲刺或退入掩体能断开牵索。'],
 ['B','萤火蜂巢',4,10,0xff865b,.28,112,'追踪','依次射出六枚追踪弹，优先锁定当前目标，多敌时分配火力。近距离冲刺能甩开导弹。'],
 ['C','熔穿重矛',5,13,0xff555d,.82,168,'穿甲','瞄准 0.46 秒后锁定射线，再过 0.36 秒击发。能熔穿一层可破坏掩体，穿透后威力降低。'],
 ['D','连锁闪电',3,7,0x51ccff,.17,55,'弹射','电弧命中后在 26 米内逐次跳向两名新敌人。每次传导保留 80% 威力。'],
 ['E','伏击雷',2,8,0xff9863,.12,0,'伏击','在当前位置布雷，0.35 秒后设防，持续 7 秒。敌机靠近 8 米内引爆，可以配合牵引飞锚。'],
 ['F','潮汐井',4,12,0xbd90ff,.36,96,'聚敌','在敌机前方生成持续 1.8 秒的引力井，聚拢 17 米内敌人后坍缩。冲刺可脱离。'],
 ['G','天顶裁决',6,17,0xffd765,.32,138,'轰击','标定目标 0.6 秒，落点固定后预警 0.65 秒，连续降下三道轨道光柱。及时离开 10 米爆心。'],
 ['H','排斥环',3,12,0x6eeaff,.09,0,'解围','受击僵直时也能起动。击退 18 米内的敌人并震散来弹。倒地和被击飞时无法使用。'],
 ['I','返照棱盾',4,11,0x6f9cff,.14,0,'反射','展开 1.65 秒。拦截一次远程直射，向来袭方向的射手反射光束。近战、范围爆炸与必杀可穿盾。'],
 ['J','回跃信标',3,10,0x42efcf,.12,0,'回跃','留下信标，5 秒内再按一次返回。路径受阻或落点被占时可再试。适合突进后脱身。'],
 ['K','箔云干扰',2,8,0x99e3fa,.13,0,'拦截','释放随身箔云，1.8 秒内摧毁 12 米内来弹，并立即恢复 25 推进。无法拦截光束。'],
 ['L','共生修复',4,16,0x64efa0,.27,0,'修复','每 0.5 秒为自己和 36 米内耐久比例最低的友军各修复 60，最多五次。承受伤害时中断。'],
 ['M','刃脉电容',2,5,0xff85c0,0,0,'追击','近战命中未格挡的敌人时自动补一次电击。无需按键，不会触发新的硬直连锁。'],
 ['N','余热回收',1,5,0xb3ec69,0,0,'续航','精准闪避或精准格挡后，额外恢复 18 推进和 35% 冲刺条，缩短下一次冲刺的等待。'],
 ['O','应急脱壳',3,24,0x55f2db,0,0,'自救','耐久首次跌至 35% 以下时自动抛出装甲，抵御后续部分伤害 2 秒并清空失衡积累。回到阈值以上后可再次触发。'],
 ['P','惯性飞轮',2,0,0x56dbff,0,0,'机动','松开冲刺后，冲刺条恢复速度提高 30%。'],
 ['Q','快换弹仓',2,0,0xffbd5b,0,0,'装填','主武器弹匣装填速度提高 35%，手动换弹和打空后换弹都生效。'],
 ['R','刃口校准',3,0,0xff7468,0,0,'格斗','普通近战和突刺命中未格挡的敌人时，伤害提高 10%。'],
 ['S','层叠装甲',4,0,0x83c4ff,0,0,'减伤','受到的远程伤害降低 10%，对必杀无效。'],
 ['T','远距火控',3,0,0xf9d577,0,0,'狙击','距离至少 40 米时，机体原装远程武器伤害提高 14%，不含必杀。'],
 ['U','伴射翼炮',4,6,0x56ceff,0,92,'追击','原装远程武器命中未格挡的敌人后，翼炮锁定同一目标补射一次。必杀和工坊武器不触发。'],
 ['V','近防哨兵',3,10,0xffb273,0,0,'拦截','敌方弹体进入 12 米时自动展开，连续拦截 1.2 秒。不能拦截光束直射。'],
 ['W','备用推进',3,13,0x61f3d1,0,0,'续航','推进能量降至 25% 时，立即补充 30 推进和 30% 冲刺条，并解除过热。'],
 ['X','反击电网',3,8,0xe895ff,0,18,'反制','被普通近战直接击中后，向攻击者放电。格挡、必杀和远程伤害不会触发。'],
 ['Y','急救工蜂',4,15,0x6cf594,0,0,'修复','耐久不高于 60% 且连续 4 秒未受伤时，自动修复自身 220 耐久。'],
 ['Z','警戒机炮',3,7,0xff797b,0,14,'警戒','自动瞄准附近最近的敌人开火，能防身后偷袭。无需切换锁定，无法穿透掩体。']
];
export const modules=Object.fromEntries(list.map(([id,name,cost,cd,color,wind,range,role,tip])=>
  [id,Object.freeze({id,name,cost,cd,color,wind,range,role,tip,auto:!wind,passive:!wind&&!cd,css:'#'+color.toString(16).padStart(6,'0')})]));
export const inventory=Object.values(modules);
// Automatic follow-ups deal damage without consuming a weapon link or staggering.
export const assistHit=kind=>kind.startsWith('aux')&&modules[kind.slice(3)]?.auto;
export function used(code){let n=0;for(const id of code)n+=modules[id]?.cost||0;return n}
export function kitIssue(code){
 if(typeof code!=='string'||code.length!==socketCount||!/^[0A-Z]{3}$/.test(code))return '请输入三位配装码，空槽用 0';
 const items=code.replaceAll('0','');
 if(new Set(items).size!==items.length)return '同一件武装只能安装一次';
 const excess=used(code)-capacity;
 return excess>0?'超过预算 '+excess+' 点':''
}
export const cleanKit=code=>kitIssue(code)?stock:code;
export const shareCode=code=>'MX1-'+cleanKit(code);
export const parseCode=value=>String(value).trim().toUpperCase().replace(/^MX1-/,'');
export const kitLabel=code=>[...cleanKit(code)].map(id=>modules[id]?.name).filter(Boolean).join(' · ')||'原装';
export const recommendations=[
 ['牵制游击','AJM','布置信标 → 飞锚拉近 → 近战追电 → 回跃脱离'],
 ['封锁炮阵','GF0','引力聚敌，让三重轰击覆盖逃生路线'],
 ['猎手奇袭','JAM','留标绕后，飞锚追回试图脱离的目标'],
 ['浮游堡垒','BIK','蜂巢配合浮游炮夹击，棱盾与箔云轮换防御'],
 ['突击回路','DHI','连锁电弧压阵，反射远射，排斥环断追'],
 ['团建专员','LDE','修复友军，连锁闪电压血线，布雷保护工位'],
 ['奇点狙击','CFN','潮汐井聚敌，重矛贯穿，精准闪避回能'],
 ['暗房快照','JAM','留标取景，飞锚拉近再切入']
];
recommendations.push(['光翼突围','BIK','蜂巢多线牵制，棱盾守住正面，箔云掩护脱身']);
recommendations.push(['破阵突入','JAM','标记目标，飞锚拉近，双刀追击后撤离']);
recommendations.push(['圣神追击','MRX','冰封后贴身挥剑，刃口校准提高连斩伤害']);
recommendations.push(['银色猎手','QTU','快速换弹、远程增伤与翼炮补射，接盾牌突击收尾']);
recommendations.push(['突浪奇袭','PTQ','加快冲刺恢复与装填，穿插射击后变形突入']);
export const handsFree=[
 ['远程伴射','QTU','快速换弹，40 米外增伤，命中后翼炮补射'],
 ['近身反击','MRX','近战增伤，砍中追电，被砍反击'],
 ['自动护航','VYZ','拦截来弹，近敌自动开火，脱战后修复'],
 ['长途奔袭','PSW','加速回冲刺条，减少远程伤害，低能量时补充推进']
];
export const automaticKit=id=>handsFree[id===SI||id===RAPTOR?1:id===SIEGE||id===CLERK?2:id===MARK42?3:0];
export const builds=[
 ['爆破钓手','EAF','先布雷再用飞锚拉入雷区，潮汐井限制走位'],
 ['零操作','MNO','挥刀带电，精防回能，低耐久自动脱壳'],
 ['纵深打击','GB0','轨道轰击逼出冲刺，随后放出追踪弹'],
 ['闪击脱离','JCM','留下信标，重矛封路，近战补刀后回跃'],
 ['全域救援','LHO','替友军修复，排斥近敌，残血自动减伤'],
 ...handsFree
];
