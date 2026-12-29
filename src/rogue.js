import {SIEGE,RAPTOR,MARK42,PT30,RANGER} from './content/roster.js';
import {Battle,centerOf,forward,right} from './battle.js';
import {V,TAU,rng,units} from './common.js';
import {proposals} from './office.js';

export const ROGUE=5,goal=9;
export const isBoss=wave=>wave%3===0;
const officers=[
 {id:1,name:'铁幕',attack:'轨道轰炸'},
 {id:2,name:'裂爪',attack:'交叉封锁'},
 {id:6,name:'天蚀',attack:'引力坍缩'}
];
const identity=[
 ['棱镜枪阵',n=>`每次开火追加 ${n*2} 道交叉光束，齐射压制锁定目标。`],
 ['震地连爆',n=>`榴弹沿目标去向再引爆 ${n*2} 次。装填或架炮时减伤 35%。`],
 ['影刃追袭',n=>`近战命中后追加 ${n} 道追击斩，每道基础伤害 68。`],
 ['星环扩列',n=>`浮游炮出击时增援 ${10*n} 枚。长按副武器可让 ${6+n*10} 枚同时围猎。`],
 ['电弧过载',n=>`掌心炮或冲拳命中时触发 ${n} 次电弧，优先跳向附近的另一台敌机。`],
 ['拉个项目群',n=>`释放「多元兼容」时叫来 ${2*n} 位同事，各自再投一轮方案。`],
 ['微型黑洞',n=>`光子步枪每命中 3 次，引爆半径 ${12+4*n} 米的引力场，先聚怪再坍缩。`],
 ['重影曝光',n=>`快门弹命中时追加一次曝光，造成 ${65*n} 基础伤害。`]
];
identity.push(['流光追击',n=>'双枪开火时追加 '+(2*n)+' 道交叉光束。']);
identity.push(['赤影追斩',n=>'近战命中后追加 '+n+' 道残影追斩。']);
identity.push(['宝玉追击',n=>'主射命中追加 '+(65*n)+' 点基础伤害。']);
identity.push(['精神感应共振',n=>'马格南命中追加 '+(65*n)+' 点基础伤害。']);
const cards={
 salvo:['弹链超频','火力','主武器射速 +30%，弹匣 +35%，装填更快。',3,'burst'],
 edge:['延展光刃','近战','近战伤害 +45%，起手追击距离 +4 米。',3,'blade'],
 leech:['汲血刀锋','近战','近战造成的实际伤害有 20% 转为耐久。',3,'blade'],
 rocket:['尾焰弹仓','机动','每次闪避或冲刺起步，向锁定目标发射 3 枚追踪弹。',3,'burst'],
 flow:['惯性驱动','机动','闪避冷却缩短，推进上限 +20，脱身冷却加快。',3,'reactor'],
 arc:['雷暴线圈','反制','精准格挡或精准闪避后，雷击所有存活的敌机。',3,'ultimate'],
 relay:['并联冷却','技能','副武器和特殊动作的冷却速度 +45%，浮游炮回能更快。',3,'drone'],
 nova:['殉爆核心','火力','击破敌人引发 34 米连环爆炸，并回复 12% 必杀能量。',3,'ultimate'],
 charge:['超导蓄能','技能','每秒额外积攒 2% 必杀能量，每波开场额外获得 12%。',3,'reactor'],
 shield:['复合装甲','防御','耐久上限 +650，立即补满新增部分，额外获得 8% 减伤。',3,'board'],
 lance:['贯穿射线','火力','每射击 4 次，追加一束贯穿机体和掩体的轨道光束。',3,'target'],
 pulse:['环形脉冲','近战','每 3 秒释放一次 25 米冲击波，震伤周围敌机。',3,'drone'],
 repair:['战地修复','补给','额外修复 42% 最大耐久，下一波开始时必杀充满。',Infinity,'add'],
 power:['反应堆升级','火力','所有武器和改装造成的伤害 +15%。',Infinity,'reactor'],
 plate:['记忆合金','防御','耐久上限 +400，立即补满新增部分，失衡阈值 +50。',Infinity,'board'],
 // Before bosses one choice offers a trade-off. The distance contracts conflict.
 close:['贴身搏杀','超限','距离不超过 25 米时伤害 +85%，更远时伤害 −25%。',1,'blade'],
 sniper:['远距校准','超限','距离超过 45 米时伤害 +70%，近处伤害 −20%。',1,'target'],
 glass:['脆性核心','超限','所有伤害输出 +55%，同时受到的伤害 +30%。',1,'burst'],
 drain:['断供协议','超限','所有伤害输出 +45%。从下次清场起，失去波间自动修复。',1,'reactor'],
 // Gold modules are offered after a boss.
 orbit:['双星护航','传说','永久部署两枚护航炮，自动索敌并持续交替射击。',1,'drone'],
 recycle:['永动回路','传说','每次开必杀后，立即返还 50% 必杀能量。',1,'reactor'],
 blood:['纳米蜂群','传说','每造成 100 点实际伤害，回复 9 点耐久，所有攻击生效。',1,'ultimate'],
 rage:['极限解放','传说','全伤害 +45%，低于半血时改为 +90%。',1,'burst'],
 warp:['相位突袭','传说','闪避或冲刺起步时引爆 35 米冲击波，并获得 0.45 秒无敌。',1,'blade'],
 aegis:['熔断保险','传说','每波首次降到 30% 耐久以下且仍存活时，立即回复 35% 并无敌 2 秒。',1,'board']
};
const gold=id=>cards[id][1]==='传说',risk=id=>cards[id][1]==='超限';
const shuffled=(pool,random)=>{
 const arr=[...pool];
 for(let i=arr.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}
 return arr
};
export function cardFor(slot,id,rank=1){
 if(id==='signature'){
    const [name,detail]=identity[slot];
    return {id,rank,name,text:detail(rank),group:'机体专属',icon:String(slot),limit:3}
 }
 const [name,group,text,limit,icon]=cards[id];
 return {id,rank,name,group,text,limit,icon}
}
export function planWave(seed,wave){
 const random=rng((seed^Math.imul(wave,0x9e3779b1))>>>0);
 const boss=isBoss(wave)?officers[(wave/3-1)%officers.length]:null;
 const size=[1,2,1,2,3,2,2,3,3][Math.min(8,wave-1)];
 const pool=shuffled(units.map((_,i)=>i).filter(i=>boss?.id!==i),random);
 const ids=boss?[boss.id,...pool.slice(0,size-1)]:pool.slice(0,size);
 return {wave,boss,ids}
}
const alive=a=>a&&!a.dead&&a.hp>0;
const attackStyle=kind=>kind==='slash'||kind==='thrust';
const weaponLabels={pursuit:'尾焰弹仓',discharge:'雷暴线圈',chainBurst:'殉爆核心',pierce:'贯穿射线',ringPulse:'环形脉冲',orbitals:'双星护航',blink:'相位突袭'};
import {restore} from './wear.js';
const heal=(p,n)=>{if(alive(p))p.hp=Math.min(p.max,p.hp+Math.round(n))};
const hpRate=wave=>wave<=goal?1:1+.115*(wave-goal);

export class RogueBattle extends Battle{
 constructor(config={},seed){super({...config,mode:ROGUE,online:false,watch:null},seed)}
 reset(seed=Math.floor(Math.random()*0x100000000)){
    // Combat randomness must never change the next draft or lineup.
    this.seed=seed>>>0;
    this.levels={};this.rerolls=2;this.cleared=0;this.rogue=true;
    super.reset(this.seed)
 }
 setupActors(){this.enterWave(1)}
 get equipped(){return Object.entries(this.levels).map(([id,n])=>cardFor(this.cfg.slot,id,n))}
 get remaining(){return this.living(1).length}
 get next(){return planWave(this.seed,this.wave+1)}
 get repairRate(){return this.levels.drain?0:[0.24,0.175,0.12][this.cfg.diff]}
 get waveHeal(){return Math.min(this.player.max-this.player.hp,Math.round(this.player.max*this.repairRate))}
 enterWave(wave){
    const old=wave===1?null:this.player,L=this.levels;
    this.wave=wave;this.phase='fight';this.offer=[];this.lineup=planWave(this.seed,wave);
    this.combo=this.comboDmg=this.comboTimer=0;this.comboTarget=this.fatalTarget=null;
    this.actors=[];this.bots=[];this.shots=[];this.zones=[];this.drones=[];this.scheduled=[];
    this.wings=[];this.fields=[];this.boss=null;this.halt=0;this.elapsed=0;
    this.shotCount=this.photonHits=this.healCarry=0;this.insurance=true;this.pulseAt=2;
    const p=this.player=this.spawn(this.cfg.slot,0,0,-40,true);
    const st=p.st;
    p.st={...st,mag:Math.ceil(st.mag*(1+.35*(L.salvo||0))),rate:st.rate/(1+.3*(L.salvo||0)),
      reload:st.reload/(1+.25*(L.salvo||0)),reach:st.reach+4*(L.edge||0),
      boost:st.boost+20*(L.flow||0),stability:st.stability+50*(L.plate||0)};
    p.procNames={...weaponLabels,signature:identity[p.id][0]};
    if(old){
       for(const key of ['shots','hit','dealt','received','kills','deaths','escortKills','weaponDamage','deflects','highCombo','hp','max','gauge','awake','resolve','fatigue','resonance'])p[key]=old[key];
       if(p.desk){p.desk.level=old.desk.level;p.desk.skills=[...old.desk.skills]}
       p.gauge=Math.min(100,p.gauge+12*(L.charge||0));
       p.inv=.9;this.cd=0
    }
    p.energy=p.st.boost;p.mag=p.st.mag;
    const {boss,ids}=this.lineup;
    const pads=ids.length===1?[[0,38]]:ids.length===2?[[-24,34],[24,34]]:[[0,50],[-47,39],[47,39]];
    for(const [i,id] of ids.entries()){
       const a=this.spawn(id,1,...pads[i]);
       const commander=boss&&i===0;
       const health=commander?[0,2550,3720,6000][Math.min(3,wave/3)]:[950,820,0,1150,920,900,1510,1170,960][Math.min(8,wave-1)];
       a.hp=a.max=Math.round(health*[.82,1,1.19][this.cfg.diff]*hpRate(wave));
       // Elite AI already boosts incoming damage and lands more attacks at the same HP.
       a.strength=(commander?.84:.38+.034*Math.min(wave,9))*(this.cfg.diff===2?.89:1)*(1+.055*Math.max(0,wave-9));
       a.gauge=commander?34:0;a.target=p;a.yaw=Math.atan2(p.p.x-a.p.x,p.p.z-a.p.z);
       a.bot.skill=this.t+1.2+i*.76;
       if(commander){
          this.boss=a;a.pilot=boss.name;a.commander=true;a.enraged=false;
          a.st={...a.st,stability:Math.round(a.st.stability*1.7)};a.nextStrike=2.7
       }
    }
    this.findTarget(p);p.yaw=Math.atan2(p.target.p.x-p.p.x,p.target.p.z-p.p.z);
    if(L.orbit)this.deployWings('orbit',2);
    if(wave>1)this.emit('wave',{wave})
 }
 draft(exclude=[]){
    const random=rng((this.seed^Math.imul(this.wave,0x1b873593)^Math.imul(this.redraw,0x85ebca6b))>>>0);
    const pool=Object.keys(cards).filter(id=>(this.levels[id]||0)<cards[id][3]&&
       !(id==='sniper'&&this.levels.close||id==='close'&&this.levels.sniper));
    const normal=shuffled(pool.filter(id=>!gold(id)&&!risk(id)),random);
    const bonus=shuffled(pool.filter(gold),random);
    const boss=isBoss(this.wave);
    const offered=[];
    if(!this.redraw&&(this.levels.signature||0)<3&&this.wave%3===1)offered.push('signature');
    if(isBoss(this.wave+1)){
       const stakes=shuffled(pool.filter(id=>risk(id)&&!exclude.includes(id)),random);
       if(stakes.length)offered.push(stakes[0])
    }
    if(boss){
       const best=bonus.filter(id=>!exclude.includes(id));
       offered.push(...(best.length?best:bonus).slice(0,2))
    }
    if((this.levels.signature||0)<3&&!offered.includes('signature')&&random()<.32)normal.unshift('signature');
    for(const id of [...normal.filter(k=>!exclude.includes(k)),...normal]){
       if(offered.length>=3)break;
       if(!offered.includes(id))offered.push(id)
    }
    this.offer=offered.map(id=>cardFor(this.cfg.slot,id,(this.levels[id]||0)+1))
 }
 reroll(){
    if(this.phase!=='draft'||this.rerolls<=0)return false;
    this.redraw++;this.rerolls--;this.draft(this.offer.map(c=>c.id));return true
 }
 choose(id){
    if(this.phase!=='draft'||!this.offer.some(c=>c.id===id))return false;
    const p=this.player;
    restore(p,id==='repair');heal(p,this.waveHeal);
    this.levels[id]=(this.levels[id]||0)+1;
    if(id==='repair'){heal(p,p.max*.42);p.gauge=100}
    if(id==='shield'||id==='plate'){
       const bonus=id==='shield'?650:400;p.max+=bonus;heal(p,bonus)
    }
    this.enterWave(this.wave+1);return true
 }
 bank(){
    if(this.phase!=='draft'||this.wave<goal)return false;
    this.finish(true);return true
 }
 finish(win){
    this.phase='end';
    this.result={...this.resultStats(win),cleared:this.cleared,seed:this.seed,build:this.equipped};
    this.emit('end',{result:this.result})
 }
 step(dt,input={}){if(this.phase==='fight')super.step(dt,input)}
 checkResult(dt){
    if(!alive(this.player)){this.finish(false);return}
    if(!this.remaining){
       this.cleared=this.wave;this.phase='draft';this.redraw=0;
       if(isBoss(this.wave))this.rerolls++;
       this.draft();this.emit('draft',{wave:this.wave})
    }
 }
 updateActor(a,cmd,dt){
    if(a===this.player){
       const L=this.levels;
       if(L.relay){
          for(const key of ['sub','ex','silo'])if(a[key]>0)a[key]=Math.max(0,a[key]-dt*.45*L.relay);
          if(a.nodes)a.bank=Math.min(100,a.bank+dt*5*L.relay)
       }
       if(L.flow)for(const key of ['dashCD','escapeCD'])a[key]=Math.max(0,a[key]-dt*.4*L.flow);
       if(L.charge)a.gauge=Math.min(100,a.gauge+dt*2*L.charge)
    }
    super.updateActor(a,cmd,dt)
 }
 damage(a,b,value,kind,...extra){
    const L=this.levels;
    if(a===this.player){
       value*=1+.15*(L.power||0)+(L.rage?(a.hp<a.max*.5?.9:.45):0);
       if(L.glass)value*=1.55;
       if(L.drain)value*=1.45;
       if(L.close)value*=a.p.distanceTo(b.p)<=25?1.85:.75;
       if(L.sniper)value*=a.p.distanceTo(b.p)>45?1.7:.8;
       if(attackStyle(kind))value*=1+.45*(L.edge||0)
    }else{
       value*=(a.strength??1)*(1-.08*(L.shield||0))*(L.glass?1.3:1);
       if(b.id===SIEGE&&L.signature&&(b.reload>0||b.act?.kind==='cannon'))value*=.65
    }
    const before=b.hp,hit=super.damage(a,b,value,kind,...extra);
    if(!hit)return false;
    if(b===this.player){
       if(L.aegis&&this.insurance&&alive(b)&&b.hp<=b.max*.30){
          this.insurance=false;heal(b,b.max*.35);b.inv=2;
          this.emit('rogueHeal',{a:b,pos:centerOf(b)})
       }
       return true
    }
    const melee=attackStyle(kind);
    this.healCarry+=(before-b.hp)*((L.blood?.09:0)+(melee?.2*(L.leech||0):0));
    if(this.healCarry>=1){const n=Math.floor(this.healCarry);heal(a,n);this.healCarry-=n}
    // Extra hits carry their own weapon tag so they cannot recursively retrigger.
    const n=L.signature;
    if(n&&((a.st.code==='X'||a.st.dragon)&&kind==='bolt'||a.st.unicorn&&kind==='charged')&&alive(b))this.zap(a,b,centerOf(b).add(V(0,5,0)),65*n,'signature');
    if(n&&(a.id===RAPTOR||a.st.sword)&&melee){
       for(let i=0;i<n;i++)this.schedule(.064+.075*i,()=>{
          if(!alive(b)||!alive(a))return;
          const cross=right(a.yaw).multiplyScalar(i%2?5:-5);cross.y=4;
          const pos=centerOf(b);
          this.emit('beam',{a,from:pos.clone().sub(cross),to:pos.clone().add(cross),kind:'afterimage',width:.49,duration:.125});
          this.damage(a,b,68,'signature',pos)
       })
    }
    if(n&&a.id===MARK42&&(kind==='bolt'||melee)){
       for(let i=0;i<n;i++)this.schedule(.06+i*.10,()=>{
          if(!alive(a))return;
          const pos=centerOf(b);
          const next=this.opponents(a).find(q=>q!==b&&q.p.distanceTo(b.p)<65);
          if(next)this.zap(a,next,pos,melee?133:81,'signature');
          else if(alive(b))this.zap(a,b,pos.add(V(6-i*5,9,-3)),melee?107:64,'signature')
       })
    }
    if(n&&a.id===PT30&&kind==='bolt'&&++this.photonHits%3===0)this.mark(a,centerOf(b),12+4*n,.56,120*n,'gravity',true);
    if(b.dead&&L.nova){
       a.gauge=Math.min(100,a.gauge+12*L.nova);
       const pos=centerOf(b);
       this.schedule(.08,()=>this.blast(a,pos,390*L.nova,34,'chainBurst'))
    }
    return true
 }
 blast(a,pos,dmg,radius,kind,contact=null){
    super.blast(a,pos,dmg,radius,kind,contact);
    if(a===this.player&&a.id===SIEGE&&kind==='shell'&&this.levels.signature){
       // Predict once at impact. A direction change still evades the later blasts.
       const target=contact||a.target;
       const drift=target?target.v.clone().clampLength(0,28):V();
       for(let i=0;i<2*this.levels.signature;i++){
          const delay=.105+.125*i;
          const origin=pos.clone().addScaledVector(drift,delay);
          this.mark(a,origin,16,delay,146,'aftershock')
       }
    }
 }
 shoot(a,b,d,st){
    super.shoot(a,b,d,st);
    if(a!==this.player)return;
    const L=this.levels;
    if((a.id===RANGER||a.st.sf)&&L.signature){
       const side=right(a.yaw),p=centerOf(a,6),aim=centerOf(b);
       for(let i=1;i<=L.signature;i++)for(const sign of [-1,1]){
          const from=p.clone().addScaledVector(side,sign*(1.5+1.13*i));from.y+=i*.61;
          this.cast(a,from,aim,26,'signature',.175,.137)
       }
    }
    if(L.lance&&++this.shotCount%4===0){
       const from=centerOf(a,5),axis=centerOf(b).sub(from).normalize();
       const to=from.clone().addScaledVector(axis,186);
       this.emit('beam',{a,from,to,kind:'pierce',width:.87,duration:.238});
       for(const enemy of this.opponents(a)){
          const pos=centerOf(enemy),along=pos.clone().sub(from).dot(axis);
          if(along>=0&&along<=186&&pos.distanceTo(from.clone().addScaledVector(axis,along))<=3.6)
             this.damage(a,enemy,224*L.lance,'pierce',pos,false,axis)
       }
    }
 }
 emit(type,data={}){
    super.emit(type,data);
    const p=this.player,L=this.levels;
    if(!p||!alive(p))return;
    if(L.arc&&((type==='parry'&&data.b===p)||(type==='evade'&&data.a===p))){
       this.schedule(.07,()=>{for(const q of this.opponents(p))this.zap(p,q,centerOf(q,31),300*L.arc,'discharge')})
    }
    if(data.a!==p)return;
    if(type==='ult'&&L.recycle)p.gauge=Math.min(100,p.gauge+50);
    if(type==='sub'&&L.signature){
       if(p.nodes){
          if(p.nodes.some(n=>n.state==='hunt'))this.deployWings('fin',10*L.signature);
          else this.wings=this.wings.filter(w=>w.type!=='fin')
       }
       if(p.desk)this.deployWings('office',2*L.signature)
    }
    if(type==='dash'){
       if(L.warp){
          p.inv=Math.max(p.inv,.45);
          const pos=centerOf(p);
          this.schedule(.02,()=>this.blast(p,pos,290,35,'blink'))
       }
       if(L.rocket&&alive(p.target)){
          const target=p.target;
          for(let i=0;i<3*L.rocket;i++)this.schedule(i*.043,()=>{
             const b=alive(target)?target:p.target;
             if(!alive(p)||!alive(b))return;
             const pos=centerOf(p,5.8),v=forward(p.yaw).multiplyScalar(26).addScaledVector(right(p.yaw),(i%2?1:-1)*(13+2*i));
             v.y=10+4*i;
             this.shots.push({key:++this.lastID,a:p,b,p:pos,v,type:'missile',damageKind:'pursuit',dmg:70,radius:.42,age:0,life:3.1,track:true})
          })
       }
    }
 }
 zap(a,b,from,raw,kind){
    const to=centerOf(b);
    this.emit('beam',{a,from,to,kind,width:.41,duration:.157});
    this.damage(a,b,raw,kind,to,false,to.clone().sub(from))
 }
 deployWings(type,count){
    this.wings=this.wings.filter(w=>w.type!==type);
    for(let i=0;i<count;i++){
       const row=Math.floor(i/10),fin=type==='fin';
       this.wings.push({type,i,age:0,p:centerOf(this.player,6),flash:0,
          angle:TAU*i/(fin?10:count)+row*.25,fired:0,
          next:fin?.85+i*.026:type==='office'?.43+i*.12:.45+i*.29})
    }
 }
 updateWings(dt){
    const a=this.player,enemies=this.opponents(a);
    for(let i=this.wings.length-1;i>=0;i--){
       const w=this.wings[i],fin=w.type==='fin',staff=w.type==='office',t=w.age+=dt;
       const life=fin?5.35:staff?2.45:Infinity;
       if(t>=life){this.wings.splice(i,1);continue}
       const theta=w.angle+t*(fin?1.23:staff?.33:1.79);
       const target=enemies[w.i%enemies.length];
       if(!target)continue;
       const row=Math.floor(w.i/10),r=fin?16+3.7*row:staff?9:6;
       const targetPos=centerOf(fin?target:a,fin?6+3.5*row+4*Math.cos(2*theta):7+1.5*Math.cos(theta));
       targetPos.add(V(Math.cos(theta)*r,0,Math.sin(theta)*r));
       w.p.lerp(targetPos,1-Math.exp(-dt*9));
       if(t<.5)w.p.y+=10*Math.sin(t*6.28)*dt;
       if(life-t<.4)w.p.lerp(centerOf(a),1-Math.exp(-dt*12));
       w.flash=Math.max(0,w.flash-dt);
       w.aim=centerOf(target);
       if(t<w.next)continue;
       if(staff){
          proposals(this,a,target,w.p,'signature');w.next=Infinity
       }else{
          const from=w.p.clone();
          this.cast(a,from,w.aim,fin?7:62,fin?'signature':'orbitals',fin?.135:.27,.145);
          w.next+=fin?.95:.64;
          if(fin&&++w.fired===4)w.next=Infinity
       }
       w.flash=.15
    }
 }
 mark(owner,pos,radius,delay,power,style,pull=false){
    this.fields.push({owner,pos,radius,delay,left:delay,power,style,pull})
 }
 commandStrike(){
    const b=this.boss;
    if(!alive(b))return;
    if(!b.enraged&&b.hp<=b.max*.5){
       b.enraged=true;b.nextStrike=Math.min(b.nextStrike,this.elapsed+.9);
       this.emit('rage',{a:b,pos:centerOf(b)})
    }
    if(this.elapsed<b.nextStrike)return;
    b.nextStrike=this.elapsed+(b.enraged?4.5:6.7);
    const p=this.player,pos=centerOf(p),style=this.lineup.boss.attack;
    const side=right(b.yaw),axis=forward(b.yaw);
    this.mark(b,pos,14,1.43,550,style,b.id===PT30);
    if(b.id===RAPTOR||b.enraged){
       for(const sign of [-1,1])this.mark(b,pos.clone().addScaledVector(side,19*sign),12,1.65,420,style)
    }
    if(b.id===PT30&&b.enraged){
       for(const sign of [-1,1])this.mark(b,pos.clone().addScaledVector(axis,19*sign),12,1.92,430,style)
    }
    this.emit('bossStrike',{a:b,pos})
 }
 updateZones(dt){
    super.updateZones(dt);
    if(!alive(this.player)||!this.remaining)return;
    this.elapsed+=dt;
    this.commandStrike();this.updateWings(dt);
    if(this.levels.pulse&&this.elapsed>=this.pulseAt){
       this.pulseAt=this.elapsed+3;
       this.blast(this.player,centerOf(this.player),280*this.levels.pulse,25,'ringPulse')
    }
    for(let i=this.fields.length-1;i>=0;i--){
       const f=this.fields[i],a=f.owner;
       if(!alive(a)){this.fields.splice(i,1);continue}
       f.left-=dt;
       if(f.pull)for(const b of this.opponents(a)){
          const delta=f.pos.clone().sub(centerOf(b)),d=delta.length();
          if(d<1||d>f.radius*1.7||b.dash||b.inv)continue;
          b.kick.addScaledVector(delta,(a===this.player?208:53)*dt/d)
       }
       if(f.left<=0){
          this.fields.splice(i,1);
          this.emit('beam',{a,from:f.pos.clone().add(V(0,75,0)),to:f.pos.clone(),kind:'strike',width:1.7,duration:.22});
          this.blast(a,f.pos,f.power,f.radius,a===this.player?'signature':'artillery')
       }
    }
 }
}
