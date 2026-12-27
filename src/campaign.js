import {VERSUS} from './content/modes.js';
import {gainBurst,T,V,clamp,sat,wrap,damp} from './common.js';
import {Battle} from './battle.js';
import {centerOf} from './simulation/rules.js';
import {makeCover} from './layout.js';
import {Director} from './chronicle/director.js';
import {Odessa} from './odessa.js';
import {pilotCommand} from './cpu.js';
import {campaignOf,campaigns,missionById,missionTime} from './campaigns.js';
import {descend,entryState,steerEntry} from './entryPhysics.js';

const turn=(a,b)=>Math.atan2(b.p.x-a.p.x,b.p.z-a.p.z);
const hull=p=>({p,hp:4000,max:4000,flash:0});
const threats={air:'第一道封锁',armor:'第二道封锁',breakout:'最后防线'};
const alive=a=>a&&!a.dead&&a.hp>0;

// Mount offsets come from reentry.py. The turret and its projectile share
// a pivot and firing axis. Jets fire off the wing, then acquire guidance.
export function hardpoint(b){
 const jet=b.breed==='jet';
 const rot=new T.Euler(b.pitch||0,b.yaw,jet?b.roll:0,'YXZ');
 const barrel=V(0,0,1).applyEuler(rot);
 const mount=jet?V((b.key%2?1:-1)*3.27,-.54,.65):V(0,.94,6.53);
 const from=centerOf(b,jet?4.1:2.42).add(mount.applyEuler(rot));
 return {from,barrel}
}

export class Campaign extends Battle{
 constructor(cfg,seed){
    const mission=missionById(cfg.mission);
    if(!mission)throw Error('未知战役任务');
    super({...cfg,mode:VERSUS,map:mission.map,online:false,watch:null},seed)
 }
 setupActors(cfg){
    this.mission=missionById(cfg.mission);
    this.flight={};this.pursuit=false;this.coverFireAt=0;this.cycleAt=-1;
    this.timeLeft=missionTime(this.mission,cfg.diff);
    const chapter=campaignOf(cfg.mission);
    this.chapter=campaigns.indexOf(chapter)+1;
    this.tactics=cfg.diff===3||cfg.diff>0&&this.chapter>=3;
    this.nextSpecial=[0,0,0];
    // Use one damage budget for the new encounters. Keep the old multiplier
    // and seeded input sequence for novice and the two opening operations.
    if(this.tactics)this.enemyDamage=1;
    this.signals=[];this.salvos=[];this.denied=0;this.lastSignal=-10;
    const orbital=cfg.map===3,luna=cfg.mission==='luna2';
    this.base=hull(orbital?V(34,18,luna?-68:24):V(1,13,-89));
    if(this.fleet&&chapter.id==='uc0079')this.fleet.units.length=luna?6:0;
    this.player=this.spawn(cfg.slot,0,0,orbital?-32:-44,true);
    if(cfg.support)gainBurst(this.player,25);
    if(chapter.id==='odessa')this.odessa=new Odessa(this);
    else if(chapter.id!=='uc0079'){
       this.story=new Director(this,chapter);
       this.story.start()
    }
    else if(luna){
       this.parts=[-1,1].map((s,i)=>{
         const b=this.enemy(0,i?'右舷接合部':'左舷接合部',s*17,36,29,740,'section');
         b.badge='靶';b.tint='#ffc05b';b.fix=b.p.clone();
         return b
       });
       this.enemy(0,'扎古先锋',-51,53,37,1040);
       this.enemy(0,'扎古僚机',60,61,22,890);
       this.setStage('gate','麦哲伦号堵住了航道。瞄准两侧标记，打开缺口！');
       this.player.target=this.parts[0]
    }else if(orbital){
       this.entry=entryState();
       this.enemy(0,'突击前卫',-8,28,33,820);
       this.enemy(0,'侧翼突击机',45,66,45,870);
       this.setStage('intercept','敌机追进突入航线了！至少击退一架，为母舰争取时间。')
    }else{
       this.raidAt=8;this.startFront('air')
    }
    for(const a of this.actors){
       if(!a.target)this.findTarget(a);
       if(a.target&&!a.breed)a.yaw=turn(a,a.target)
    }
 }
 say(text,who='白色基地',length=4.3,alarm){
    this.signals.push({text,who,t:this.t,length});
    if(this.signals.length>6)this.signals.shift();
    this.lastSignal=this.t;
    this.emit('comms',{urgent:who==='警报',alarm})
 }
 setStage(stage,text){
    this.stage=stage;this.stageAt=this.t;
    this.say(text,this.story?.radio||(this.mission.id==='odessa-final'?'前线指挥部':'白色基地'));this.emit('objective',{stage})
 }
 enemy(id,pilot,x,z,y,hp,breed){
    const b=this.spawn(id,1,x,z);
    b.pilot=pilot;b.p.y=b.alt=y;b.airborne=y>0;b.yaw=turn(b,this.player);
    b.hp=b.max=Math.round(hp*[.86,1,1.18,1.28][this.cfg.diff]);
    b.breed=breed;b.badge=breed==='jet'?'空':breed==='tank'?'陆':'MS';
    b.timeIn=this.t;b.anchor=b.p.clone();
    if(this.tactics)b.bot.skill+=this.t+(b.key%3)*.48;
    if(breed==='jet'){
       this.vehiclePosition(b,.01,0);const next=b.p.clone();
       this.vehiclePosition(b,0,0);b.v.copy(next).sub(b.p).multiplyScalar(100);
       b.yaw=Math.atan2(b.v.x,b.v.z);b.pitch=-Math.atan2(b.v.y,Math.hypot(b.v.x,b.v.z))
    }
    b.nextShot=this.t+1.6+this.rand()*1.28;
    if(breed!=='section')b.attackAt=this.t+3.9+(b.key%3)*2.45;
    b.windup=0;
    return b
 }
 startFront(stage){
    this.wave=['air','armor','breakout'].indexOf(stage)+1;
    this.front=[];this.nextFront=0;
    if(stage==='air'){
       for(let i=0;i<4;i++){
          const side=i%2?1:-1;
          this.front.push(this.enemy(0,'多普战机',side*(22+i*8),51+i*8,22+i*4,410,'jet'))
       }
       this.setStage(stage,'上空发现卡乌攻击空母。截下多普编队，保护白色基地！')
    }else if(stage==='armor'){
       for(const x of [-13,1,14])this.front.push(this.enemy(1,'马哲拉坦克',x,67-Math.abs(x),0,760,'tank'));
       this.front.push(this.enemy(0,'扎古掩护机',-57,34,0,960));
       this.setStage(stage,'敌战车正沿谷底推进。升空越过岩壁，打乱它们的炮击。')
    }else{
       this.front.push(this.enemy(0,'扎古后卫',48,45,0,1070));
       this.front.push(this.enemy(1,'炮击支援机',-44,24,0,1250));
       const lead=this.enemy(2,'突击队长',2,57,5,2180);lead.ace=true;lead.badge='长';
       this.front.push(lead);
       this.setStage(stage,'最后一道封锁线！清除机动部队，掩护母舰加速。')
    }
    this.findTarget(this.player)
 }
 urgentTarget(){
    let first=null;
    for(const b of this.bots)if(b.windup&&alive(b)&&(!first||b.windup<first.windup))first=b;
    return first
 }
 separate(){
    if(!this.odessa?.train&&!this.odessa?.locked&&!this.story?.restricted)super.separate();
    if(this.story)this.story.constrain(this.player)
 }
 findTarget(a,cycle=false){
    if(a.isPlayer&&this.story){
       if(this.story.restricted){a.target=null;return}
       const wanted=this.story.priority();
       if(wanted&&(!cycle||this.t-this.cycleAt>.84&&wanted!==a.target)){
          a.target=wanted;
          if(cycle){this.cycleAt=this.t;this.emit('lock',{a,target:wanted})}
          return
       }
    }
    if(a.isPlayer&&this.odessa?.locked){a.target=this.odessa.cut?null:this.odessa.missile;return}
    if(a.isPlayer&&cycle){
       // First tap prioritizes the salvo about to launch. Rapid taps can still
       // cycle through every opponent, including the two gate targets.
       const urgent=this.urgentTarget(),first=this.t-this.cycleAt>.84;
       this.cycleAt=this.t;
       if(first&&urgent&&urgent!==a.target){
          a.target=urgent;this.emit('lock',{a,target:urgent});return
       }
    }
    if(a.isPlayer&&!cycle&&this.stage==='gate'){
       const next=this.parts.find(alive);
       if(next){a.target=next;return}
    }
    super.findTarget(a,cycle)
 }
 brain(a,dt){
    if(a.breed||a.drop||a.platform||a.run||a.retire||this.story?.scene||a.sealed)return {};
    if(this.tactics){
       if(a.windup)return {x:a.bot.direction*.22};
       const rank=this.cfg.diff;
       a.bot.allowBurst=!!a.ace&&rank>=2;
       if(a.bot.allowBurst&&!a.bot.pilot){
          // A commander arrives with reserves, but must fight before spending them.
          a.resolve=rank===3?85:64;
          a.gauge=rank===3?78:52;
          if(a.st.pt30)a.cutGauge=a.gauge
       }
       // A flanker can keep firing while its wingman attacks. Stagger the
       // heavy launches, not melee confirms, so a sidestep is still viable.
       if(!a.ace)a.bot.skill=Math.max(a.bot.skill,this.nextSpecial[a.team]);
       const cmd=pilotCommand(this,a);
       if(cmd.sub||cmd.ex||cmd.ult||a.st.pt30&&cmd.rail)this.nextSpecial[a.team]=this.t+[0,2.2,1.55,.95][rank];
       return cmd
    }
    const cmd=super.brain(a,dt);
    // A machine lining up on the carrier cannot also fire at the pilot.
    if(a.windup)return {x:(cmd.x||0)*.3,z:(cmd.z||0)*.2};
    if(!a.ace)return {...cmd,ult:false,sub:false,ex:false};
    return {...cmd,ult:false}
 }
 firepower(a){
    const rank=this.cfg.diff;
    if(!this.tactics){
       const base=this.odessa?.final||this.story?(a.ace?.61:.46):(a.ace?.78:.55);
       return base*[.8,1,this.chapter===1?.96:1.12][rank]
    }
    if(this.chapter<=2)return this.chapter===1?.59:.69;
    const front=clamp((this.chapter-3)/7,0,1);
    const power=[0,.46,.50,.67][rank]+front*[0,.05,.12,.18][rank];
    return power*(a.ace?1.10:1)
 }
 damage(a,b,value,...args){
    if(this.odessa?.locked)return false;
    if(this.story){
       const pass=this.story.factor(a,b,value);
       if(!pass)return false;
       value*=pass
    }
    const old=b.hp;
    const scale=a.team?this.firepower(a):1;
    // Only a pilot hit can finish the third side's command target.
    const protectedLead=this.story?.lead===b&&a.team===2;
    if(protectedLead)b.stopAt=Math.ceil(.45*b.max);
    const hit=super.damage(a,b,value*scale,...args);
    if(protectedLead)b.stopAt=0;
    if(hit&&this.story){
       if(b.dead&&b.drop)this.story.airKills++;
       if(b.dead&&b.team===2&&a.isPlayer)this.story.purpleKills++;
       if(b.solar&&!b.dead&&b.hp<=b.stopAt&&!b.lit){
          b.lit=this.t||Number.EPSILON;b.attackAt=b.windup=0;
          this.story.warn('solar',V(-60,120,-130),centerOf(b),22,1.96,515);
          this.findTarget(this.player)
       }
    }
    if(hit&&b.windup){
       b.suppression+=old-b.hp;
       if(!alive(b)||b.suppression>=125){
          this.denied++;b.windup=0;b.attackAt=this.t+5.3;
          if((this.front||this.story?.broadside)&&this.t>=(this.coverFireAt||0)){
             this.coverFireAt=this.t+4;
             this.schedule(.52,()=>this.returnFire(b))
          }
          if(!this.front&&this.t-this.lastSignal>3)this.say('敌方锁定解除。'+(this.story?.asset||this.odessa?.asset||'母舰')+'安全。','火控',2)
       }
    }
    if(b.breed||b.drop||b.platform||b.run){
       if(b.platform||b.run||b.drop||b.model)b.hitStop=0;
       b.down=null;b.kick.setScalar(0);b.fall=b.launch=b.stun=b.inv=b.broken=b.heat=0
    }
    return hit
 }
 returnFire(threat){
    const p=this.player,b=alive(threat)?threat:((this.front||this.bots).find(alive));
    if(!b||!alive(p)||!this.base.hp)return;
    const pos=centerOf(b),from=this.base.p.clone();from.y+=9;
    const incoming=pos.clone().sub(from).normalize();
    this.emit('broadside',{pos:from.clone()});
    this.emit('beam',{a:p,from,to:pos,kind:'fireSupport',width:1.27,duration:.27,contact:true});
    this.damage(p,b,570,'fireSupport',pos,false,incoming);
    if(this.t-this.lastSignal>1.8)this.say('收到敌机坐标。主炮反击！',this.story?.radio||'白色基地',2)
 }
 updateActor(a,c,dt){
    const o=this.odessa,story=this.story;
    if(story){
       if(story.scene||story.field){
          if(a.isPlayer)story.steer(a,this.flight,dt);
          return
       }
       if(a.model||a.drop)return story.move(a,dt);
       if(a.isPlayer)c=story.steer(a,c,dt)
    }
    if(o){
       if(o.locked){
          if(a.isPlayer)return o.pursuit(this,a,this.flight,dt);
          if(a===o.missile)return o.advanceMissile(this,a,dt);
          a.p.addScaledVector(a.v,dt);return
       }
       if(a.platform&&o.fly(this,a,dt))return;
       if(a.run)return o.sweep(this,a,dt);
       if(a.isPlayer&&this.stage==='trace'){
          const d=o.scout.clone().sub(a.p),gap=Math.hypot(d.x,d.z);
          a.yaw+=clamp(wrap(Math.atan2(d.x,d.z)-a.yaw),-dt*3.6,dt*3.6);
          c={...c,z:c.z>0?c.z*sat((gap-19)/12):c.z,dashHeld:gap>34&&c.dashHeld}
       }
    }
    if(a.breed){this.vehicle(a,dt);return}
    if(a.isPlayer&&this.entry?.solo){
       if(!this.entry.ground){
          // Cool launchers as usual. Steering and bank use the local airflow.
          const pos=a.p.clone(),v=a.v.clone();
          super.updateActor(a,{},dt);
          a.p.copy(pos);a.v.copy(v);
          steerEntry(a,this.entry,c,dt);return
       }
       const toPad=this.entry.center.clone().sub(a.p);
       if(Math.hypot(toPad.x,toPad.z)>3)a.yaw+=clamp(wrap(Math.atan2(toPad.x,toPad.z)-a.yaw),-dt*2.9,dt*2.9);
       c={x:c.x,z:c.z,up:c.up,down:c.down,dash:c.dash,dashHeld:c.dashHeld}
    }
    super.updateActor(a,c,dt);
    if(a.isPlayer&&this.stage==='trace'){
       const d=o.scout.clone().sub(centerOf(a));
       a.pitch=damp(a.pitch,Math.atan2(d.y,Math.hypot(d.x,d.z)),8,dt)
    }
 }
 vehicle(b,dt){
    for(const k of ['recoilTime','reaction','flashTime','hitCD','strainGrace','stopGrace','exposed','armorBreak','strainHold'])b[k]=Math.max(0,b[k]-dt);
    b.flash=sat(b.flashTime/.11);
    if(b.fix){b.p.copy(b.fix);b.v.setScalar(0);return}
    const prev=b.p.clone(),jet=b.breed==='jet';
    this.vehiclePosition(b,this.t-b.timeIn,dt);
    b.v.copy(b.p).sub(prev).multiplyScalar(1/dt);b.alt=b.p.y;
    const p=this.player;
    if(jet){
       b.yaw=Math.atan2(b.v.x,b.v.z);
       b.pitch=-Math.atan2(b.v.y,Math.hypot(b.v.x,b.v.z))
    }else{
       const aim=b.windup?this.base.p.clone():centerOf(p).addScaledVector(p.v,.18);
       const delta=aim.sub(centerOf(b,2.42)),az=wrap(Math.atan2(delta.x,delta.z)-b.yaw);
       const el=Math.asin(Math.min(.99,.94/Math.max(1,delta.length())))-Math.atan2(delta.y,Math.hypot(delta.x,delta.z));
       b.yaw+=clamp(az,-dt*2.36,dt*2.36);
       b.pitch+=clamp(clamp(el,-.47,.16)-b.pitch,-dt*1.6,dt*1.6);
       if(Math.abs(az)>.12)return
    }
    if(this.t<b.nextShot||b.windup)return;
    b.nextShot=this.t+(jet?3.8:3.05)+this.rand()*.83;
    b.recoilTime=.24;
    const {from,barrel}=hardpoint(b);
    const v=barrel.multiplyScalar(jet?57:102);
    this.shots.push({a:b,b:p,key:++this.lastID,p:from,v,type:jet?'missile':'shell',track:jet,dmg:jet?103:192,
       age:0,life:2.8,radius:jet?.45:.68,gravity:0});
    this.emit('shoot',{a:b,pos:from.clone()})
 }
 vehiclePosition(b,age,dt){
    const side=Math.sign(b.anchor.x)||1,jet=b.breed==='jet';
    if(jet){
       const q=age*.216+(b.key-2)*.67;
       // Wide turn, shallow diving run and climbing egress above the canyon.
       const h=25+Math.cos(q)*11;
       b.p.set(side*(12+Math.sin(q*1.13)*42),h,24+Math.cos(q)*58);
       for(const c of this.cover)if(c.alive){
          const d=Math.hypot(Math.max(0,Math.abs(c.x-b.p.x)-c.w/2),Math.max(0,Math.abs(c.z-b.p.z)-c.d/2));
          b.p.y=Math.max(b.p.y,c.h+4-d*.83)
       }
       b.roll=side*.51*Math.sin(q+.4)
    }else{
       // Column narrows into the clear central lane before the rock spurs.
       const lane=Math.sign(b.anchor.x-1);
       b.p.z=Math.max(lane?-18:-6,b.anchor.z-age*2.6);
       b.p.x=damp(b.p.x,lane*8.4,1.25,dt);
       for(const c of this.cover)if(c.alive&&c.breakable&&Math.abs(b.p.x-c.x)<c.w/2+3.53&&Math.abs(b.p.z-c.z)<c.d/2+4.4)
          this.damageCover(c,c.hp,b.p,b)
    }
 }
 step(dt,input={}){
    this.flight=input;
    if(this.story?.restricted){
       super.step(dt,{x:input.x,z:input.z,block:input.block,dash:input.dash,dashHeld:input.dashHeld,skip:input.skip});
       return
    }
    super.step(dt,this.odessa?.locked?{skip:input.skip}:this.entry?.solo?{x:input.x,z:input.z,up:input.up,down:input.down,
       dash:input.dash,dashHeld:input.dashHeld,skip:input.skip}:input)
 }
 // A hostile has to hold a visible firing solution for 2.8 seconds. Hits can
 // interrupt it. Once fired the round is independent of its launcher's fate.
 siege(dt){
    const ship=this.base;
    ship.flash=Math.max(0,ship.flash-dt);
    for(const b of this.bots){
       if(!alive(b)||!b.attackAt)continue;
       if(b.windup>0){
          if(b.mark&&!b.mark.hp){b.windup=0;b.attackAt=this.t+1;b.mark=null;continue}
          b.windup=Math.max(0,b.windup-dt);
          if(!b.windup){
             if(b.breed)b.recoilTime=.24;
             this.salvos.push({from:b.breed&&!b.model?hardpoint(b).from:centerOf(b),t:this.t,target:b.mark||ship,duration:Math.max(.55,b.p.distanceTo((b.mark||ship).p)/110),power:b.ace?380:285});
             b.attackAt=this.t+(this.tactics?[0,6,5.2,4.5][this.cfg.diff]:6.7)+(b.key%3)
          }
       }else if(this.t>=b.attackAt&&!b.act&&!b.down&&!b.stun){
          b.windup=2.8;b.suppression=0;b.mark=this.odessa?.aim(this,b)||ship;
          if(this.t-this.lastSignal>5)this.say((this.story?.asset||this.odessa?.asset||'母舰')+'被锁定！攻击红色标记，打断炮击。','警报',2.6,'assetLock')
       }
    }
    for(let i=this.salvos.length-1;i>=0;i--){
       const s=this.salvos[i];
       if(this.t<s.t+s.duration)continue;
       this.salvos.splice(i,1);
       const dest=s.target||ship;
       if(!dest.hp)continue;
       dest.flash=.44;
       dest.hp=Math.max(0,dest.hp-Math.round(s.power*[.64,1,1.19,1.36][this.cfg.diff]));
       this.emit('hullHit',{pos:dest.p.clone()});
       if(!dest.hp&&dest!==ship){
          this.emit('fleetKill',{pos:dest.p.clone(),velocity:V(0,-2,-5),ship:true});
          this.say('米迪亚 '+(dest.index+1)+' 号机坠毁！优先打断正在瞄准的敌机。','警报',3.5,'transportLost')
       }
    }
 }
 finish(win,reason){
    const {player:p,mission:m,base:b,entry:e}=this,remaining=b.hp/b.max;
    const checks=this.story?this.story.bonus:this.odessa?this.odessa.checks(this):m.id==='luna2'?[remaining>=.7,this.t<=75]:e?[!e.overheat,p.kills===3]:[remaining>=.6,p.hp>=p.max*.5];
    const medals=[win,...checks.map(v=>win&&v)];
    this.result={...this.resultStats(win),mission:m.id,reason,medals,stars:medals.filter(Boolean).length,denied:this.denied,
       carrier:Math.ceil(remaining*100),peak:e?Math.round(e.peak):null};
    if(this.story){
       this.result.report=this.story.report||('击破 '+p.kills+'　 /　 用时 '+this.t.toFixed(1)+' 秒');
       if(win)this.result.timeout=false
    }
    if(this.odessa)this.result.report=this.odessa.summary();
    if(win&&this.odessa?.cut)this.result.timeout=false;
    this.emit('end',{result:this.result})
 }
 checkResult(dt){
    if(this.result)return;
    if(this.story)return this.story.update(dt);
    const {base:b,player:p,entry:e}=this;
    const o=this.odessa;
    if(!e?.solo&&!o?.locked)this.siege(dt);
    if(o?.convoy)o.integrity(this);
    if(p.dead)return this.finish(false,'机体被击破。侧向冲刺可以脱离交叉火力。');
    if(!b.hp&&o?.convoy)return this.finish(false,'运输队全灭。按 Tab 切至红色标记，连续攻击打断炮击。');
    if(!b.hp&&o?.final)return this.finish(false,'指挥部被摧毁。先跟踪飞机截获内应通信，减少前线压力。');
    if(!b.hp)return this.finish(false,'白色基地被击沉。优先打断带红色倒计时的敌机。');
    // Once the blade connects, the follow-through cannot turn a valid
    // interception into a timeout while the two halves are separating.
    if(o?.cut)return o.step(this,dt);
    if(!this.timeLeft)return this.finish(false,'作战窗口关闭。'+(this.stage==='recover'?'按 W 飞向蓝色回收圈，按 C 降低高度。':this.mission.tip));
    if(o)return o.step(this,dt);
    if(e)return this.reentry(dt);
    if(this.parts)return this.departure();
    this.north()
 }
 departure(){
    if(this.stage==='gate'){
       if(!this.parts.some(alive)){
          this.setStage('egress','航道打开！母舰正在加速，掩护我们出港。');
          const p=this.player;
          p.hp=Math.min(p.max,p.hp+Math.ceil(p.max*.14));p.mag=p.st.mag;p.reload=0;
       }
       return
    }
    if(!this.pursuit&&(!this.living(1).length||this.t-this.stageAt>=15)){
       this.pursuit=true;
       this.enemy(0,'扎古追击机',-36,79,31,880);
       const ace=this.enemy(2,'高速指挥机',43,59,41,1350);ace.ace=true;ace.badge='长';
       if(!alive(this.player.target))this.findTarget(this.player);
       this.say('高速追击队正从侧面切入。击退它们！','雷达')
    }
    const u=sat((this.t-this.stageAt)/24);
    this.base.p.set(34-22*u,18+12*u,-68+153*u);
    if(u===1&&!this.living(1).length)this.finish(true,this.mission.success)
 }
 north(){
    const p=this.player;
    if(this.t>=this.raidAt&&!this.nextFront){
       this.raidAt=this.t+11.8;
       const bomber=(this.front||this.bots).find(alive);
       if(bomber){
          const aim=p.p.clone().addScaledVector(p.v,.32);aim.y=.8;
          for(let i=-1;i<=1;i++)this.zones.push({a:bomber,p:aim.clone().add(V(i*13,0,i*3)),r:12.5,left:1.22+i*.17});
          if(this.t-this.lastSignal>3)this.say('上空投弹！离开红色轰炸区。','警报',2,'bombing')
       }
    }
    if(this.front.some(alive))return;
    if(this.stage==='breakout')return this.finish(true,this.mission.success);
    if(!this.nextFront){
       this.nextFront=this.t+3.8;this.base.hp=Math.min(this.base.max,this.base.hp+320);
       p.hp=Math.min(p.max,p.hp+Math.ceil(p.max*.20));p.mag=p.st.mag;p.reload=0;
       this.say(threats[this.stage]+'已突破。机体修复 20%，母舰修复 8%。','整备班',3)
    }else if(this.t>=this.nextFront)this.startFront(this.stage==='air'?'armor':'breakout')
 }
 reentry(dt){
    const {entry:e,player:p,base:b}=this;
    if(e.ground){
       const d=Math.hypot(p.p.x-e.center.x,p.p.z-e.center.z);
       e.recovery=d<=e.radius&&p.p.y<=26?Math.min(1,e.recovery+dt*2.4):0;
       if(e.recovery>=1)this.finish(true,this.mission.success);
       return
    }
    if(!e.backup&&(this.t>=9||p.kills>=2)){
       e.backup=true;
       const ace=this.enemy(2,'高速突击机',-47,52,26,1270);ace.ace=true;ace.badge='长';
       if(!alive(p.target))this.findTarget(p);
       this.say('左舷有高速反应。控制追击距离，准备冷却。','雷达')
    }
    const loss=descend(e,p,this.flight,dt,this.combatRank,p.kills===3);
    if(e.altitude<120&&this.stage==='intercept'){
       this.setStage('heat','接近返航极限！按住 F 展开耐热膜，停止冲刺。')
    }
    if(!e.solo&&e.altitude<=108&&(e.altitude<=78||p.kills===3)){
       if(!p.kills)return this.finish(false,'突击队封住了突入航线。抵达 78 km 前至少击退一架。');
       this.releaseToAir()
    }
    if(loss){
       const taken=Math.min(loss,p.hp);p.hp-=taken;p.received+=taken;
       if(!p.hp){p.dead=true;p.deaths++;this.emit('fleetKill',{pos:centerOf(p),velocity:p.v.clone(),ship:false});
          return this.finish(false,'热防护失效。提前按住 F，松开 Shift，用 A / D 保持在蓝色航道中。')}
    }
    if(e.solo&&e.altitude<=39&&this.stage!=='cloud'){
       this.setStage('cloud','热峰已过，可以松开 F。航向偏离贾布罗，准备在北美会合。')
    }
    if(e.solo&&e.altitude<=3.5){
       e.ground=true;this.fleet=null;this.cover=makeCover(1);
       b.p.set(2,18,100);p.v.y=-21;
       this.setStage('recover','看见你了！按 W 接近蓝色回收圈，保持在 26 米以下。')
    }
 }
 releaseToAir(){
    const {player:p,entry:e}=this;
    e.solo=true;e.soloAt=this.t;
    for(const a of this.living(1)){
       a.dead=true;a.windup=0;
       this.emit('fleetKill',{pos:centerOf(a),velocity:a.v.clone(),ship:false})
    }
    this.shots=[];this.scheduled=[];this.zones=[];this.salvos=[];
    p.target=p.act=p.down=p.contactInput=null;
    p.guard=p.sprinting=false;p.kick.setScalar(0);
    for(const key of ['stun','hitStop','launch','fall','dash','retreat','meleeBuf','chain','guardBuffer','pressure','inv','aim'])p[key]=0;
    this.setStage('descent','已脱离交战。按住 F 冷却，A / D 修正航向。')
 }
}
