import {ZETA,CLERK,RANGER,MARK42,PT30} from './content/roster.js';
import {SI,SF,RX0,WATARU} from './common.js';
export const awakenings=[
 ['火控超频',0x56eaff,'主射间隔与装填时间缩短三分之一，副武器加速冷却'],
 ['移动要塞',0xffae53,'受伤降低 30%，爆破榴弹、迫击炮与轨道炮增伤 20%'],
 ['残影突袭',0xe1ff58,'推进速度提高 22%，冲刺条消耗减半，近战增伤 18%'],
 ['精神共振',0x245aff,'提速 16%，浮游炮增伤 20%。自动闪避或召回三炮结盾，防御结束后继续攻击'],
 ['聚变核心',0x71bfff,'持续回充推进，掌心炮与胸炮增伤 25%'],
 ['大小周',0x64ff97,'主射、装填、E 和 R 冷却速度翻倍，结束后疲劳 3 秒'],
 ['奇点领域',0xff456e,'近身扭偏来袭实弹，双管重力步枪与黑洞增伤 25%']
];
awakenings[ZETA]=['生化感应器',0xff80c6,'持续 15 秒，提速 20%，伤害提高 15%，减伤 25%，武器冷却缩短 25%。每 3 秒抵消一次普通光束，变形加快、近战追击距离提升。'];
awakenings[SF]=['SEED觉醒',0xffbc31,'推进速度提高 25%，冲刺消耗降低 40%，双枪和龙骑兵加快射击'];
export const redArmorReduction=.45;
awakenings[SI]=['SEED · 赤影',0xff102a,`双刀对接，切换连结刀法。受到的伤害降低 ${redArmorReduction*100}%，霸体免硬直、击退和倒地。近战增伤 30%，追斩距离增加 35%，冲刺消耗降低 40%`];
awakenings[RX0]=['NT-D · 毁灭模式',0xff163c,'持续 25 秒，移动速度提升 35%，近战增伤 25%，冲刺消耗降低 30%。双臂旋棍七连击，U 劫持浮游兵器，O 可能性之兽'];
awakenings[WATARU]=['超魔神龙神号',0xffcd54,'积攒较慢，变身后本局常驻，复活保留。剑王之剑替换全部武器，按 J 突刺、K 连斩、L 防御、U 连切、I 突进上挑、M 回旋横扫'];
export function resetAwakening(a,training){
   if(a.st?.dragon&&a.awake)return;
   a.awake=a.fatigue=0;a.resolve=training?100:a.st?.dragon?0:20
}
export const redArmor=a=>!!a.st?.sword&&a.awake>0;
// Apply before rounding, including hazards that bypass Battle.damage.
export const redArmorScale=a=>redArmor(a)?1-redArmorReduction:1;
export const canPilot=a=>a.isPlayer||!!a.bot?.pilot;
export function earn(a,n){
   if(canPilot(a)&&!a.awake&&!a.fatigue)a.resolve=Math.min(100,a.resolve+n*(a.st?.dragon ? .65 : 1))
}
export function amplify(a,kind){
   if(!a.awake)return 1;
   switch(a.id){
      case ZETA:return 1.15;
      case RX0:return kind==='slash'||kind==='thrust'?1.25:1;
      case WATARU:return kind==='slash'?1.25:1;
      case SI:return kind==='slash'||kind==='thrust'?1.3:1;
      case 1:return ['shell','mortar','rail'].includes(kind)?1.2:1;
      case 2:return kind==='slash'||kind==='thrust'?1.18:1;
      case 3:return kind==='node'?1.2:1;
      case 4:return kind==='bolt'||kind==='unibeam'?1.25:1;
      case 6:return ['gravity','singularity'].includes(kind)?1.25:1;
      default:return 1
   }
}
const reduce=(a,key,n)=>a[key]=Math.max(0,a[key]-n);
export function stepAwakening(sim,a,tap,dt){
   if(a.fatigue)reduce(a,'fatigue',dt);
   if(a.awake){
      if(!a.st?.dragon)reduce(a,'awake',dt);
      if(a.awake<1e-7){
         a.awake=0;
         if(a.id===CLERK)a.fatigue=3;
         sim.emit('awakeEnd',{a})
      }
   }else if(sim.training&&a.isPlayer)earn(a,dt*32);
   const trigger=tap&&canPilot(a)&&!a.awake&&awakenings[a.id];
   if(trigger){
      if(a.st?.dragon&&a.act||a.resolve<100||a.down||a.stun||a.fall||a.fatigue){
         sim.emit('awakeDenied',{a});return false
      }
      a.resolve=0;a.awake=a.st.zeta?15:a.st.unicorn?25:12;
      if(a.st.unicorn){a.rail=a.sub=a.ex=a.chain=a.comboWait=0}
      if(a.st?.dragon){
         a.sub=a.ex=a.rail=a.headGun=a.fired=a.cd=a.reload=0;
         a.mag=a.st.mag
      }
      sim.emit('awaken',{a,pos:a.p.clone().add({x:0,y:4.2,z:0})});
   }
   if(!a.awake)return false;
   if(a.st.zeta)for(const k of ['rail','cd','sub','ex','wire','confuse','gatling'])reduce(a,k,dt/3);
   if(a.id===RANGER||a.id===CLERK){
      for(const key of ['cd','sub','reload'])reduce(a,key,dt*(a.id===CLERK?1:.5));
      if(a.id===CLERK)reduce(a,'ex',dt)
   }
   if(a.id===MARK42)a.energy=Math.min(a.st.boost,a.energy+dt*24);
   return !!(trigger&&a.nodes)
}
// Rotate velocity without changing speed. Hitscan beams still penetrate.
export function deflectShell(s,actors,dt){
   if(!['shell','mortar','missile','pellet'].includes(s.type))return;
   for(const p of actors){
      if(!p.awake||p.id!==PT30||p.team===s.a.team||p.dead)continue;
      const delta=p.p.clone().sub(s.p);delta.y+=4;
      const d=delta.length();
      if(d>=15||s.v.dot(delta)<=0)continue;
      const axis=s.v.clone().cross(delta);
      if(axis.lengthSq()<.01)axis.set(0,1,0);
      s.v.applyAxisAngle(axis.normalize(),-dt*11*(1-d/15));
      if(s.track)s.track=false
   }
}
