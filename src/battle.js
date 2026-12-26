import {ignition,fireRay,advanceBeams,settleBeams,cancelBolts} from './beamClash.js';
import {bladeClashes} from './bladeClash.js';
import {invoke,shine,dragonAction,dragonWeapon,dragonMoves} from './dragon.js';
import {linkedTiming,poleThrust,poleSpin,spinWindow} from './impulseForm.js';
import {extraUnits,formation,sizes} from './formation.js';
import * as freedom from './freedom.js';
import {newBrain,pilotCommand} from './cpu.js';
import {registerHit,clearLinks,opening,rifleFlinch,canRecover,chaseBonus,follow} from './links.js';
import {redArmor,redArmorScale,canPilot,earn,resetAwakening,stepAwakening,amplify,deflectShell} from './awakening.js';
import {syncPose} from './flightTape.js';
import {rated,boostScale,attackPower} from './career.js';
import {prepareStrike,strikeContact,raidStrike,stationRadius} from './strike.js';
import {sweepCover,resolvePair} from './collision.js';
import {initMotion,beginStep,lastPosition,massProperties,steer,drive,vertical,torqueAt,loadLanding,resolveMotion} from './dynamics.js';
import {restore,broken as failed,cycleSight,focusPoint,impactWear,tracking,aimError,propulsion,SHIELD,LEGS,MOUNT} from './wear.js';
import {impulseCuts,impulseHold,slashTiming,contactPhase,impactPause,repeatMelee,meleeFacing,bladeReach,hitLink,bladeFlinch} from './melee.js';
import {modules,assistHit} from './modules.js';
import {equip,resetRack,tickRack,afterHit,reflect,recycle,shellActive} from './auxiliary.js';
import {photon,wheel,stepWheel,startGravity,beginFinisher,rushStep,gravityStep,wellStep,gravityStun} from './gravity.js';
import {newDesk,feedback,proposals,stamp,updateStamp} from './office.js';
import {Fleet} from './fleet.js';
import {cutRange,gainBurst,impulseReach,T,V,PI,TAU,sides,UP,rng,units,MARK42,XFRAME,lerp,clamp,damp,wrap,sat,angleLerp} from './common.js';
import {assembleLegion,advanceSuit} from './legion.js';
import {resetArray,updateArray,psiBlock,resonate,fieldHit,absorb,commandArray,auxiliaries} from './axiom.js';
import {raiseLauncher,stepLauncher} from './shoulderLauncher.js';
import {supporting,charging,gunPose,landAt,fireAt,interval,supportLen} from './support.js';
import {makeCover,EDGE,CEILING} from './layout.js';
import {knockDown,touchDown,updateDown,wakeVelocity,gravity,inFlight} from './knockdown.js';
export {contactPhase};
export const modes=[
 {name:'自由对战',tag:'1v1',en:'VERSUS',desc:'击破敌机，超时比较剩余耐久比例。',seconds:150},
 {name:'自由对战',tag:'小队战',en:'VERSUS',desc:'每队两次增援，超时比较各队剩余耐久占初始总量的比例。',seconds:240},
 {retired:true,seconds:0},
 {name:'自由训练',tag:'TRAINING',en:'PRACTICE',desc:'目标反复重生，武装快速冷却。按 T 切换靶机行动方式。',seconds:Infinity},
 // Keep legacy tape IDs stable. New matches cannot select either slot.
 {retired:true,seconds:Infinity}, {retired:true,seconds:Infinity},
 {name:'舰队决战',tag:'ARMADA',en:'ARMADA',desc:'击沉全部 7 艘护航舰，解除旗舰无敌。破盾后可登舰引爆反应堆。旗舰存活期间机体会重新出击，超时比较旗舰剩余耐久。',seconds:300},
 {name:'讨伐战',tag:'RAID',en:'RAID',desc:'1–4 机协同作战。Z 切换部位，击破部位可打断攻击并使核心露出。限时 4 分钟。',seconds:240}
];
export const difficulties=['新手','标准','精锐'],dummies=['静止','移动','反击','近战连段','镜像'];
// Group firing modes by weapon. Several chassis share a projectile type.
const moveSlot={longRifle:0,xiphias:5,dragoon:2,calidus:3,wheel:2,gravity:3,salvo30:4,singularity:4,overShot:5,pink:2,gold:2,blue:2,facts:3,stamp:4,bolt:0,charged:0,pellet:0,shell:0,slash:1,drone:2,node:2,missile:2,mortar:2,unibeam:2,
                thrust:3,rail:3,ult:4,artillery:4,salvo:4,legion:4};
const auxiliary={vulcan:'头部火神炮',gatling:'右臂机枪',shieldBeam:'盾内光束炮',missile:'盾载四联导弹'};
export function weaponName(a,kind){
   if(a.st?.dragon){
      const name=dragonWeapon(a,kind);
      if(name)return name
   }
   if(a.st?.sword){
      if(kind==='vulcan')return 'MMI-GAU25A 20mm胸部近防机关炮';
      if(kind==='gatling'||kind==='slash'&&a.act?.knife)return 'M71-AAK 折叠式反装甲短刀';
      if(kind==='slash'&&a.act?.spin)return a.st.moves[5];
      if(kind==='slash'&&a.act?.over)return a.st.moves[4]
   }
   if(a.st?.sf&&kind==='vulcan')return '头部机关炮';
   if(kind==='fireSupport')return '旗舰火力支援';
   if(kind.startsWith('aux')&&modules[kind.slice(3)])return modules[kind.slice(3)].name;
   if(a.procNames?.[kind])return a.procNames[kind]
   if(kind==='slash'&&a.act?.over)return a.st.moves[5];
   if(a.id===3){
      if(kind==='shell')return a.st.moves[3];
      if(auxiliary[kind])return auxiliary[kind]
   }
   return a.st.moves[moveSlot[kind]]??'其他伤害'
}
export function weaponResults(actors){
   return actors.flatMap((a,unit)=>Object.entries(a.weaponDamage).map(([name,damage])=>({unit,name,damage})))
     .sort((a,b)=>b.damage-a.damage)
}
export const techCost=16;
export const canTech=a=>!a.impulseHold&&a.launch>0&&a.energy>=techCost&&!a.hot&&!a.dash&&!a.act;
const frozenTaps=['awaken','part','order','home','salvo','lock','dash','rail','fireTap','meleeTap','sub','ult','ex','reload','block','aux1','aux2','aux3'];
// Only the participants stop. Keep one-shot commands and the direction at press.
function bufferContact(a,c){
   const pending=a.contactInput??={};
   for(const key of frozenTaps)if(c[key])pending[key]=true;
   if(a.st.sword&&c.assist&&(c.fire||c.fireTap))pending.assist=pending.fire=true;
   if(c.dash){pending.x=c.x||0;pending.z=c.z||0}
}
export function stopActor(a,seconds){
   // An overlapping volley shares a single pause. Never refresh a frozen timer.
   if(a.hitStop||a.stopGrace)return;
   a.hitStop=seconds;a.stopGrace=.075
}
function stopPair(a,b,seconds){
   stopActor(a,seconds);stopActor(b,seconds)
}
export const escapeCooldown=5,retreatRange=24;
const retreatTime=.24;
const sprintDuration=3.5,sprintRefill=3,sprintThreshold=.16;
// Follow a live lock independently of chassis yaw. A side input selects
// a directional dodge instead. Leave the last few metres for melee.
const forwardBoost=(x,z)=>z>.28&&Math.abs(x)<z*.4;
function pursue(a,b,goal,speed){
   const point=focusPoint(a,b,4.1);
   point.y-=4.1;
   goal.subVectors(point,a.p);
   const d=goal.length();
   return goal.multiplyScalar(d>4.6?Math.min(speed,(d-4.6)*12)/d:0)
}
function resetSprint(a){
   a.dashYaw=a.crossHeading=a.crossTarget=0;a.closing=a.sonic=false;
   a.beamBind=null;a.bladeBind=null;a.lastClashKey=0;a.lastClashAt=0;
   a.contactInput=null;a.hitStop=a.pressure=0;
   a.sprint=1;a.sprinting=a.lockRush=false;a.dashHold=0;a.sprintX=0;a.sprintZ=1
}
export function nearbyThreat(a,actors){
   let best=null,range=retreatRange;
   for(const q of actors)if(q.team!==a.team&&active(q)){
      const d=dist(a,q);
      if(d<=range){range=d;best=q}
   }
   return best
}
// Contact is shared by attack timing, the arm swing and the blade trail.
const bearing=(a,b)=>Math.atan2(b.p.x-a.p.x,b.p.z-a.p.z);
export const facing=(a,b)=>Math.abs(wrap(bearing(a,b)-a.yaw));
const striking=a=>a.act?.kind==='slash'||a.act?.kind==='thrust';
const aimCone=a=>a.id===1?.28:a.id===2?.59:.42;
export const canAim=(a,b)=>facing(a,b)<=aimCone(a)&&(!!b.port||dist(a,b)<=tracking(a));
export function rushBlock(sim,a,b){
   if(b.down)return '待起身';
   if(!b.port&&dist(a,b)>tracking(a))return '超距';
   return sim.line(a,b)?'':'遮挡'
}
export const centerOf=(a,dy=4.1)=>a.p.clone().add(V(0,dy,0));
export const forward=yaw=>V(Math.sin(yaw),0,Math.cos(yaw));
export const right=yaw=>V(-Math.cos(yaw),0,Math.sin(yaw));
const dist=(a,b)=>a.p.distanceTo(b.p), hori=(a,b)=>Math.hypot(a.p.x-b.p.x,a.p.z-b.p.z);
const timers=['impulseHold','linkRest','bindTime','pursueTime','crossTime','crossCD','crossCam','stopGrace','tech','launch','techDelay','strainGrace','pressureWait','exposed','cd','reload','sub','ex','dash','dashCD','aim','inv','stun','fall','flashTime','landing','lockDelay','guardLock','shimmer','brace','meleeBuf','inputGrace','armorBreak','recovery','respawnWait','hitCD','comboWait','hot','regenWait','rocketTime','recoilTime','pursuitLock','fired','guardBuffer','counter','fireBuf','strainHold','broken','reaction','brake','overdrive','evadeWindow','riposte','escapeWindow','escapeCD','retreat'];
const axes=['x','y','z'];
export function boxHit(a,b,c,r=0){
 let tmin=0,tmax=1;
 for(const k of axes){
   const min=(k==='x'?c.left:k==='z'?c.near:-.22)-r;
   const max=(k==='x'?c.right:k==='z'?c.far:c.h)+r;
   const v=b[k]-a[k];
   if(Math.abs(v)<1e-7){if(a[k]<min||a[k]>max)return Infinity;continue}
   let t0=(min-a[k])/v,t1=(max-a[k])/v;if(t0>t1){const k=t1;t1=t0;t0=k}
   tmin=Math.max(tmin,t0);tmax=Math.min(tmax,t1);if(tmax<tmin)return Infinity;
 }
 return tmin
}
function actorHit(from,to,a,r){
 // Closest point against the standing capsule, plus the two small end caps.
 const vx=to.x-from.x,vy=to.y-from.y,vz=to.z-from.z,dx=from.x-a.p.x,dy=from.y-a.p.y,dz=from.z-a.p.z;
 const l=vx*vx+vz*vz,m=l+vy*vy,lo=a.fall>.08?.72:1.62,hi=a.fall>.08?3.82:6.32;
 const t=sat(-(dx*vx+dz*vz)/(l||1)),y=dy+vy*t;
 const u=y<lo||y>hi?sat(-(dx*vx+dz*vz+(dy-(y<lo?lo:hi))*vy)/(m||1)):t;
 const h=dy+vy*u,dd=(dx+vx*u)**2+(dz+vz*u)**2+(h-clamp(h,lo,hi))**2;
 return dd<(r+1.78)**2?u:Infinity
}
function active(a){return a&&!a.dead&&a.hp>0}
// The seat order also determines the camera shortcuts and the scoreboard.
export const watchFormats={free:'自由对战',ffa:'四机混战',training:'自由训练',fleet:'舰队决战',raid:'讨伐战',campaign:'战役任务'};
export function seatInfo(format,i){
   const paired=format==='2v2'||format==='fleet',team=format==='fleet'?i%2:paired?Math.floor(i/2):i;
   const badge='ABCD'[team]+(paired?String(1+(format==='fleet'?Math.floor(i/2):i%2)):'');
   return {team,badge,tint:['#64e4ff','#ff7669','#ffcc52','#c594ff'][team]}
}
export function seats(format,c){
   if(format==='free'||format==='raid')return formation(c).map(s=>s.key);
   return format==='campaign'?['slot']:['1v1','training'].includes(format)?['slot','enemy']:format==='2v2'?['slot','ally','enemy','other']:['slot','enemy','ally','other']
}
export class Battle{
 constructor(config={},seed=Math.floor(Math.random()*2**31)){
    this.cfg={...extraUnits,slot:0,enemy:1,ally:2,other:0,map:0,mode:0,diff:1,...config};
    const cfg=this.cfg;
    if(cfg.mode===2)cfg.mode=0;
    if(!cfg.online&&['1v1','2v2'].includes(cfg.watch)){
       cfg.blue=cfg.red=cfg.watch==='2v2'?2:1;
       if(cfg.watch==='1v1')cfg.watch='free'
    }
    this.watching=!cfg.online&&(Object.hasOwn(watchFormats,cfg.watch)||cfg.watch==='2v2');
    if(this.watching)cfg.mode=cfg.watch==='free'?(cfg.blue>1||cfg.red>1?1:0):({'2v2':1,training:3,fleet:6,raid:7})[cfg.watch]||0;
    this.mode=this.cfg.mode;this.training=this.mode===3;
    this.reset(seed)
 }
 reset(seed){
    const cfg=this.cfg;
    // Campaign ace uses elite targeting and reaction timing. Its distinct
    // pressure, resources and objectives are handled by Campaign.
    this.combatRank=Math.min(cfg.diff,2);
    this.enemyDamage=[.56,.81,1.01][this.combatRank];
    this.seed=seed;this.driveLog=null;this.fleet=cfg.map===3?new Fleet(seed):null;this.rand=rng(seed);this.t=0;this.timeLeft=modes[this.mode].seconds;this.cd=2.25;
    this.zones=[];this.events=[];this.bots=[];this.shots=[];this.drones=[];this.scheduled=[];this.cover=makeCover(cfg.map);
    this.lastID=0;this.actors=[];this.result=null;this.halt=0;this.wave=1;this.reserves=[this.mode===1?2:0,this.mode===1?2:0];
    this.dummy=this.training&&cfg.clashDrill?4:this.training&&cfg.recoveryDrill?3:0;this.combo=0;this.hitCount=0;this.score=0;this.comboDmg=0;this.comboTimer=0;this.comboTarget=null;this.fatalTarget=null;
    this.setupActors(cfg)
 }
 setupActors(cfg){
    if(this.watching?cfg.watch==='free':this.mode===1){
       const pads=[[0,-42],[-22,-27],[43,-41],[-46,-42]];
       if(this.watching&&!cfg.reinforce)this.reserves=[0,0];
       this.initialReserves=[...this.reserves];
       for(const {key,index,team,badge} of formation(cfg)){
          const [x,z]=pads[index],sign=team?-1:1;
          const a=this.spawn(cfg[key],team,x*sign,z*sign,!this.watching&&(key==='slot'||!!cfg.online));
          if(this.watching)Object.assign(a,{badge,tint:team?'#ff7669':'#64e4ff'})
       }
       this.player=this.actors[0];
       for(const [i,a] of this.actors.entries()){
          if(i<2)a.target=this.actors[1-i];else this.findTarget(a);
          a.yaw=bearing(a,a.target)
       }
       return
    }
    if(this.watching){
       const duel=seats(cfg.watch).length===2,squad=cfg.watch==='2v2';
       if(this.training)this.dummy=2;
       this.reserves=cfg.watch==='ffa'?[0,0,0,0]:squad&&cfg.reinforce?[2,2]:[0,0];
       const pads=duel?[[0,-42],[0,42]]:[[-33,-33],[33,-33],[33,33],[-33,33]];
       seats(cfg.watch).forEach((key,i)=>{
          const {team,badge,tint}=seatInfo(cfg.watch,i);
          const a=this.spawn(cfg[key],team,...pads[i]);
          a.badge=badge;a.tint=tint
       });
       this.player=this.actors[0]; // Camera subject only. All seats remain bots.
       for(const [i,a] of this.actors.entries()){
          a.target=this.actors[squad?3-i:(i+1)%this.actors.length];
          a.yaw=bearing(a,a.target)
       }
       return
    }
    this.player=this.spawn(cfg.slot,0,0,this.training?-20:-42,true);
    let rival=this.spawn(cfg.enemy,1,0,this.training?16:42,!!cfg.online);
    if(this.training&&cfg.drill!=null){
       const d=[7,24,72,24][cfg.drill]||24;
       this.player.p.z=-d/2;rival.p.z=d/2;
       if(cfg.drill===3)for(const s of sides)this.spawn(s===1?cfg.ally:cfg.other,1,s*12,19)
    }
    if(this.training&&cfg.clashDrill){
       rival.bot.pilot=true;
       rival.st=this.player.st;rival.max=rival.hp=this.player.max;rival.energy=rival.st.boost
    }
    this.player.target=rival;
    for(const a of this.actors)this.findTarget(a)
 }
 pilotStats(id,seat){
    return rated(units[id],this.cfg.ratings?.[seat],boostScale(this.cfg))
 }
 transferTo(mate){
    this.player.isPlayer=false;mate.isPlayer=true;this.player=mate;
    mate.bot.pilot=false;mate.request='';mate.meleeBuf=mate.fireBuf=0;mate.focus=-1;
    mate.st=this.pilotStats(mate.id,0);
    this.emit('transfer',{a:mate})
 }
 spawn(id,team,x,z,isPlayer=false){
    const st=isPlayer?this.pilotStats(id,this.actors.length):units[id];
    const a={key:++this.lastID,id,team,st,isPlayer,p:V(x,0,z),v:V(),kick:V(),yaw:team?PI:0,spin:0,meleeHeld:false,target:null,pitch:0,dead:false,ground:0,airborne:false,alt:0,speed:0,strafe:0,forward:0,
    hp:Math.round(st.hp),max:Math.round(st.hp),energy:st.boost,mag:st.mag,gauge:this.training?100:22,act:null,down:null,guard:false,guardTime:0,heat:0,chain:0,
    shots:0,hit:0,dealt:0,weaponDamage:Object.create(null),received:0,kills:0,deaths:0,deflects:0,highCombo:0,attackNum:0,gunSide:-1,ddir:V(),burst:false,
    bot:newBrain(this.rand)};
    for(const k of timers)a[k]=0;
    clearLinks(a);
    if(this.fleet){a.p.y=a.alt=32;a.airborne=true}
    if(id===3)resetArray(a);
    if(a.st.sf)freedom.resetFreedom(a);
    if(st.pt30)a.cutGauge=a.gauge;
    if(a.st.sword||a.st.dragon)a.rail=a.headGun=a.gatling=0;
    resetSprint(a);resetAwakening(a,this.training);restore(a);
    if(st.office)a.desk=newDesk();
    if(this.cfg.kits)equip(a,this.cfg.kits[this.actors.length]);
    initMotion(a);
    this.actors.push(a);if(!isPlayer)this.bots.push(a);
    return a
 }
 emit(type,data={}){
    if(this.fleet&&type==='beam')this.fleet.sweep(this,data.a,data.from,data.to,data.width*1.5);
    this.events.push({type,...data})
 }
 drain(){return this.events.splice(0)}
 schedule(delay,fn){this.scheduled.push({when:this.t+delay,fn})}
 living(team){return this.actors.filter(a=>a.team===team&&active(a))}
 opponents(a){return this.actors.filter(q=>q.team!==a.team&&active(q))}
 areaTargets(a,pos,radius,center=centerOf){
    return this.opponents(a).map(target=>({target,point:center(target)}))
 }
 findTarget(a,cycle=false){
    let choices=this.opponents(a);
    if(!choices.length){a.target=null;return}
    if(cycle){
      a.target=choices[(choices.indexOf(a.target)+1)%choices.length];this.emit('lock',{a,target:a.target});return
    }
    let best=Infinity;
    for(const b of choices){
       const cost=dist(a,b)+(b.inv>.4?43:0)+(b===a.target?-14:0)+(this.mode===1&&this.actors.some(friend=>friend.team===a.team&&friend!==a&&friend.target===b&&active(friend))?21:0);
       if(cost<best){best=cost;a.target=b}
    }
 }
 coverHit(from,to,r=0){
    let cover=null,t=Infinity;
    for(const c of this.cover)if(c.alive){
       const x=boxHit(from,to,c,r);if(x<t){t=x;cover=c}
    }
    return {cover,t}
 }
 line(a,b){return !this.coverHit(centerOf(a,4.7),centerOf(b,4.3),.16).cover}
 collide(from,to,team,r=0,pass=false){
    let {cover,t}=this.coverHit(from,to,r),target=null;
    if(pass){t=Infinity;cover=null}
    for(const a of this.actors)if(a.team!==team&&active(a)){
       const u=Math.min(fieldHit(a,from,to,r),actorHit(from,to,a,r));if(u<t){target=a;t=u;cover=null}
    }
    if(!this.fleet&&to.y<0&&from.y>=0){
       const floor=from.y/(from.y-to.y);if(floor<t){t=floor;target=cover=null}
    }
    return {cover,t,target,point:t<=1?from.clone().lerp(to,t):to}
 }
 step(dt,input={},pilots=null){
    if(this.result)return;
    if(this.cd>0){this.fleet?.step(this,dt);this.cd=Math.max(0,this.cd-(input.skip?4:dt));if(!this.cd)this.emit('start');return}
    if(this.halt>0){this.halt-=dt;return}
    this.t+=dt;this.timeLeft=Math.max(0,this.timeLeft-dt);
    this.comboTimer-=dt;
    if(this.comboTimer<=0){this.combo=0;this.comboDmg=0;this.comboTarget=null}
    if(input.dummy&&this.training){
       this.dummy=this.cfg.recoveryDrill?(this.dummy?0:3):this.cfg.clashDrill?(this.dummy+1)%5:(this.dummy+1)%3;
       this.emit('dummy',{mode:this.dummy})
    }
    for(let i=this.scheduled.length-1;i>=0;i--)if(this.scheduled[i].when<=this.t){const job=this.scheduled.splice(i,1)[0];job.fn()}
    for(const a of this.actors)if(!a.dead)beginStep(a);
    advanceBeams(this,dt);this.rayFrame=[];
    bladeClashes(this,dt);
    for(const a of this.actors){
       if(a.dead){
          if(a.respawn>0&&(a.respawn-=dt)<=0)this.respawn(a);
          continue
       }
       let cmd=pilots?(pilots[a.key]||((this.armada||this.raid)&&!a.isPlayer?null:{})):a.isPlayer?input:null;
       if(!cmd&&this.training&&this.dummy===4&&!this.watching){
          // Mirror the opener, then let the player practise a counter or disengage.
          cmd=a.bladeBind||a.bindTime?{}:{...input}
       }
       if(a.hitStop>0){
          // Freeze in deck coordinates. The support keeps moving even while
          // a blade and its target share a contact pause.
          if(a.deck>=0){
             const u=this.fleet.ships[a.deck];
             a.motion.support.copy(u.v);a.p.addScaledVector(u.v,dt);
             if(a.latch>=1)a.ground=a.p.y
          }
          // The 180 ms launch commitment includes the contact frames.
          a.techDelay=Math.max(0,a.techDelay-dt);
          a.hitStop=a.hitStop<=dt+1e-8?0:a.hitStop-dt;
          if(cmd)bufferContact(a,cmd);
          continue
       }
       if(!active(a.target))this.findTarget(a);
       if(!cmd)cmd=this.brain(a,dt);
       if(a.contactInput){
          cmd={...cmd,...a.contactInput};a.contactInput=null
       }
       if(a.isPlayer&&cmd.lock&&!supporting(a))this.findTarget(a,true);
       if(cmd.part&&this.raid&&!cmd.lock&&!supporting(a))this.findTarget(a,true);
       else if(cmd.part&&!a.target?.port&&!supporting(a))cycleSight(a);
       if(a.rack)tickRack(this,a,cmd,dt);
       if(!a.dead)this.updateActor(a,cmd,dt)
    }
    settleBeams(this);
    this.separate();this.fleet?.step(this,dt);
    for(const a of this.actors)if(!a.dead){
       // Solve the shoulder after movement and pair separation, on the same
       // transform that the renderer and network snapshot will use.
       const h=a.act;
       if(h?.kind==='bazooka'&&!a.hitStop)stepLauncher(this,a,active(h.target)&&canAim(a,h.target));
       resolveMotion(a,dt)
    }
    for(const a of this.actors)if(a.nodes)updateArray(this,a,dt);else if(a.pods)freedom.pods(this,a,dt);
    this.updateZones(dt);this.updateDrones(dt);this.updateShots(dt);
    this.checkResult(dt);
    if(this.cfg.ratings&&!this.cfg.online&&!this.training)for(const a of this.actors)syncPose(a)
 }
 // Choose a clear route away from the actual attacker. Scan once at ignition.
 // The normal physics step still sweeps the hull against cover and other units.
 retreatDirection(a,threat,side){
    const yaw=active(threat)?bearing(a,threat):a.yaw;
    const away=forward(yaw).negate(),lateral=right(yaw);
    const enemies=this.actors.filter(q=>active(q)&&q.team!==a.team&&dist(a,q)<34);
    const prefer=Math.sign(side)||1;
    let best=away,bestScore=-Infinity;
    for(const offset of [0,.42,-.42,.83,-.83,1.25,-1.25,PI/2,-PI/2,1.98,-1.98,2.42,-2.42,PI]){
       const angle=prefer*offset;
       const dir=away.clone().multiplyScalar(Math.cos(angle)).addScaledVector(lateral,Math.sin(angle));
       const end=a.p.clone().addScaledVector(dir,32);
       let clear=1;
       for(const k of ['x','z'])if(Math.abs(end[k])>EDGE)clear=Math.min(clear,(Math.sign(end[k])*EDGE-a.p[k])/(32*dir[k]));
       for(const c of this.cover)if(c.alive&&a.p.y<c.h+.04)clear=Math.min(clear,boxHit(a.p,end,c,1.639));
       end.lerpVectors(a.p,end,clear);
       let gap=48;
       for(const q of enemies){
          const delta=q.p.clone().sub(a.p);
          if(delta.addScaledVector(dir,-clamp(delta.dot(dir),0,32*clear)).length()<4.19)clear=0;
          gap=Math.min(gap,end.distanceTo(q.p))
       }
       const score=32*clear+gap*.69+7*Math.cos(angle-.79*side);
       // Mirrored paths often tie under a straight knockback. Keep scan
       // order across engines even when the two distances differ by one ulp.
       if(score>bestScore+1e-8){bestScore=score;best=dir}
    }
    return best
 }
 startRetreat(a,threat,side,emergency){
    clearLinks(a);
    if(emergency){
       a.escapeCD=escapeCooldown;
       a.down=null;
       a.launch=a.techDelay=a.guardBuffer=a.stun=a.broken=a.fall=a.reaction=a.counter=a.riposte=0;
       a.kick.setScalar(0);a.inv=.22;a.evadeWindow=0;
    }else{
       a.energy-=19;
       a.evadeWindow=a.inv?0:a.st.cancel;
       a.dodgeOrigin={p:a.p.clone(),fall:0};
       a.inv=Math.max(a.inv,a.st.cancel)
    }
    a.escapeWindow=0;a.request='';a.meleeBuf=a.recovery=a.chain=a.comboWait=0;
    a.act=null;a.guard=false;a.brake=0;
    a.retreat=a.dash=retreatTime;
    a.dashCD=Math.max(a.dashCD,emergency?.45:.61*(a.overdrive?.6:1));
    a.regenWait=Math.max(.48,a.regenWait);
    a.ddir.copy(this.retreatDirection(a,threat,side));
    if(a.dashHold){a.sprintX=a.ddir.dot(right(a.yaw));a.sprintZ=a.ddir.dot(forward(a.yaw))}
    // Break the lunge's homing, without cancelling an already committed swing.
    for(const q of this.actors)if(striking(q)&&q.act.target===a)q.act.catch=false;
    this.emit('dash',{a,pos:centerOf(a,3.54),dir:a.ddir.clone(),retreat:true,emergency})
 }
 airTech(a){
   clearLinks(a);
   const dir=forward(a.yaw).multiplyScalar(a.dashZ).addScaledVector(right(a.yaw),a.dashX).normalize();
   a.energy-=techCost;a.regenWait=.44;a.techFromFall=a.fall;
   a.techDown=a.down;a.down=null;
   a.launch=a.techDelay=a.stun=a.fall=a.broken=a.reaction=a.guardBuffer=0;
   a.strainGrace=.21;
   a.escapeWindow=a.meleeBuf=a.recovery=a.evadeWindow=a.counter=a.riposte=0;
   a.request='';a.kick.setScalar(0);a.v.y=this.fleet?0:3.2;
   a.dash=a.tech=a.techDuration=a.id===4 ? .145 : .17;a.ddir.copy(dir);
   a.techSide=Math.sign(a.dashX)||Math.sign(a.dashZ)||1;
   a.dashCD=Math.max(.39,a.dashCD);a.inv=.18;
   for(const q of this.actors)if(striking(q)&&q.act.target===a)q.act.catch=false;
   this.emit('dash',{a,pos:centerOf(a,3.6),dir,tech:true})
 }
 updateActor(a,c,dt){
   const st=a.st,b=a.target,hp=a.hp,hasTarget=active(b);
   // Use the sixth weapon tap for the sword. Preserve the keyboard/touch
   // chord in old replays even if guard is released during input buffering.
   if(st.pt30&&c.block&&c.ult)c={...c,block:false,ult:false,rail:true};
   const d=hasTarget?dist(a,b):1e4,dxy=hasTarget?hori(a,b):1e4;
   const prevReload=a.reload,wasAir=a.airborne;
   if(prevReload&&a.rack?.code.includes('Q'))a.reload-=.35*dt;
   for(const key of timers)a[key]=Math.max(0,a[key]-dt);
   if(stepAwakening(this,a,c.awaken,dt))resonate(a);
   if(a.down)updateDown(this,a,c);
   if(!a.tech&&a.techDown)a.techDown=null;
   a.recoil=sat(a.recoilTime/.148);a.flash=sat(a.flashTime/.113);
   if(prevReload&&!a.reload){if(a.desk)a.desk.version=1;a.mag=st.mag;this.emit('reload',{a})}
   if(!a.comboWait||a.comboEnemy!==b){a.chain=0;a.comboWait=0}
   if(!a.strainHold)a.heat=Math.max(0,a.heat-dt*st.strainDecay);
   if(!a.pressureWait)a.pressure=0;
   if(canPilot(a)&&c.block&&(a.stun||a.fall)){
      const window=a.escapeWindow&&!a.down ? .57 : .34;
      a.guardBuffer=clamp(a.stun+.075,.21,window)
   }
   if(a.string&&a.string.until<=this.t)clearLinks(a);
   const link=follow(a,b,this.t);
   if(st.sword||st.dragon){
      for(const k of ['rail','headGun','gatling'])a[k]=Math.max(0,(a[k]||0)-dt);
      if(c.assist)a.fireBuf=0
   }
   if(c.fireTap&&!(st.sword&&c.assist)&&!(a.nodes&&(c.block||c.assist)))a.fireBuf=link ? .26 : .14;
   gainBurst(a,dt*(this.training?35:1.18));
   if(this.training&&(this.watching||a.isPlayer||this.dummy===4)&&!this.cfg.recoveryDrill&&this.cfg.meleeDrill==null&&!this.cfg.driveTest){a.energy=st.boost;a.hot=0;a.sub=Math.max(0,a.sub-2.2*dt);a.ex=Math.max(0,a.ex-2.2*dt)}
   if(hasTarget){
      // The camera can keep its lock even while the chassis is still braking into a turn.
      const h=a.act,trackingCut=st.sword&&h?.over&&h.catch&&active(h.target)&&h.t/h.len<contactPhase(h)-.06;
      const error=wrap(bearing(a,trackingCut?h.target:b)-a.yaw);
      // Passing transversely at high speed is harder to track for every chassis.
      const sightRate=Math.abs((b.p.z-a.p.z)*(b.v.x-a.v.x)-(b.p.x-a.p.x)*(b.v.z-a.v.z))/Math.max(4,dxy*dxy);
      const tracking=clamp(1-(sightRate-1.9)*.16,.52,1);
      const authority=a.stun||a.fall?0:a.dash?.32:striking(a)?(a.act.t/a.act.len<.20?.44:a.act.connected&&a.act.t/a.act.len>.45?.55:.08):a.act?.kind==='cannon'?.15:supporting(a)?1:a.act?.kind==='ult'?.24:a.guard?.56:1;
      if(trackingCut){
         // Turn the chassis with its locked target, then commit the edge.
         a.spin=clamp(error*32,-10,10);
         a.yaw=wrap(a.yaw+a.spin*dt);h.heading=a.yaw
      }else steer(a,error,authority*tracking,dt);
      const pitch=Math.atan2((b.p.y-a.p.y)-1.22,dxy);
      a.pitch+=clamp(pitch-a.pitch,-3.4*dt,3.4*dt)
   }else{a.spin=0;a.pitch=damp(a.pitch,0,5,dt)}
   const aligned=hasTarget&&canAim(a,b);
   let f=forward(a.yaw),r=right(a.yaw);
   const x=c.x||0,z=c.z||0,dir=f.clone().multiplyScalar(z).addScaledVector(r,x).clampLength(0,1);
   const tap=c.meleeTap||c.melee&&!a.meleeHeld;
   a.meleeHeld=!!c.melee;
   if(a.bindTime&&(a.stun||a.fall||a.dash||a.guard))a.bindTime=0;
   // Holding K resumes the regular combo. A deliberate re-press beats that
   // recovery but commits boost, leaving less for the following escape.
   if(a.bindTime&&tap&&canPilot(a)&&!c.dash&&!c.block&&a.sprint>=.15&&
      hasTarget&&d<st.reach&&facing(a,b)<meleeFacing(a,0)){
      a.sprint-=.15;a.bindTime=a.recovery=0;
      this.slash(a,b,d,c,0,'rebound')
   }
   // A held input is read live at every link, never copied to a future swing.
   // Explicit taps queue within this string, plus a late re-tap on the finisher.
   else if(tap&&canPilot(a)&&(a.act?.kind==='slash'||a.act?.assault)){
      const h=a.act;
      if(!h.over&&!h.blocked&&h.target===b){
         const limit=h.assault||h.knife?1:h.heavy?Number(h.t/h.len>=.55):st.melee.length-h.step-1;
         h.queued=Math.min((h.queued||0)+1,limit)
      }
   }else if(tap&&(!a.act||a.act.kind==='orbit'||striking(a)&&a.act.t/a.act.len>.24)){
      // A heavy chassis needs time to turn back after a lateral dodge.
      a.meleeBuf=a.riposte?Math.min(a.riposte,.57):.26
   }
   if(a.riposte&&(c.fire||c.fireTap||c.block||c.ex||c.sub||c.ult||st.pt30&&c.rail))a.meleeBuf=0;
   // A held button never repeats a dash, a perfect dodge or an emergency escape.
   a.sprinting=false;
   if(c.dashHeld){
      if(!a.dashHold){a.sprintX=0;a.sprintZ=1}
      a.dashHold=Math.min(sprintThreshold,a.dashHold+dt);
      // Keep the last stick direction during a hold, including a neutral retreat.
      if(dir.lengthSq()>.08){a.sprintX=x;a.sprintZ=z}
   }else{
      a.dashHold=0;a.sprint+=dt/sprintRefill*(a.rack?.code.includes('P')?1.3:1);
      if(a.sprint>1-1e-8)a.sprint=1
   }
   if(a.act?.kind==='orbit'){this.orbitStep(a,dt);return}
   if(canPilot(a)){
     // A buffered shield command must never become a bazooka or funnel
     // attack when the player releases guard during hitstun.
     const shieldCommand=a.nodes&&c.block&&(c.ex||c.sub||c.fire);
     if(shieldCommand&&(a.request==='ex'||a.request==='sub'))a.request='';
     // Save the chord as a weapon, even when both keys are released during hitstop.
     const knife=st.sword&&c.assist&&(c.fire||c.fireTap)&&!a.gatling;
     const queue=c.dash&&(!a.down||a.launch)?'dash':st.pt30&&c.rail?'rail':c.ult?'ult':knife?'knife':c.rail&&(st.sf||st.sword||st.dragon)?'rail':shieldCommand?'':c.ex?'ex':c.sub?'sub':'';
     if(queue){
        a.request=queue;
        a.inputGrace=queue==='dash'?((a.stun||a.fall) ? .32 : .134):st.sword&&striking(a)?.39:.283;
        if(queue==='dash'){a.dashX=x;a.dashZ=z}
     }
     // The last sword stroke passes through the target. Keep a charged
     // cannon tap until the chassis turns back, without snapping its yaw.
     if(a.request==='ult'&&st.pt30&&a.gauge>=99.99&&this.t<a.cutTurnUntil){
        a.inputGrace=Math.max(a.inputGrace,a.cutTurnUntil-this.t)
     }
     if(!a.inputGrace)a.request='';
     if(a.request==='knife'){
        if(c.block||!hasTarget||a.gatling)a.request='';
        else{c={...c,assist:true,fire:true};a.fireBuf=0}
     }else if(a.request)c={...c,[a.request]:true}
   }
   if(a.pursueTime&&(!hasTarget||a.comboEnemy!==b||!b.launch||b.tech||b.down||b.retreat||
      a.down||a.stun||a.fall||a.dash||a.act&&a.act.style!=='lift'))a.pursueTime=0;
   if(a.pursueTime&&c.dash&&canPilot(a)&&a.sprint>=.2&&!c.block&&Math.abs(x)<.5&&
      d<Math.min(st.reach,23)&&facing(a,b)<.65&&this.line(a,b)&&!a.pursuitLock){
      a.request='';a.pursueTime=0;a.sprint-=.2;c={...c,dash:false};
      this.slash(a,b,d,c,0,'pursuit');
      this.emit('pursue',{a,b,pos:centerOf(a)})
   }
   const emergency=canPilot(a)&&!a.impulseHold&&a.escapeWindow>0&&!a.escapeCD&&!a.act&&!a.dash;
   if(c.dash&&!a.techDelay){
      if(canPilot(a)&&canTech(a)&&Math.hypot(a.dashX,a.dashZ)>.28)this.airTech(a);
      else if(emergency)this.startRetreat(a,a.meleeSource,a.dashX,true)
   }
   const locked=a.stun>0||a.fall>0||a.dead;
   // A normal cut gives shield and dodge eleven ticks of priority over
   // weapons. Only a successful defense ends the remaining hitstun.
   const defendCut=a.stun>0&&a.stun<=11/120&&a.escapeWindow>0&&!a.impulseHold&&!a.broken&&!a.launch&&!a.fall&&!a.act&&!a.dash;
   const canDash=(!locked||defendCut)&&!a.dash&&!a.dashCD&&a.energy>=19&&!a.hot&&(!a.act||striking(a)&&a.act.t/a.act.len>(a.act.connected&&!a.act.blocked?.47:a.act.blocked?.94:.69));
   if(c.dash&&canDash)a.stun=0;
   if(c.dash&&canDash&&canPilot(a)){
      const near=nearbyThreat(a,this.actors);
      const neutral=Math.hypot(a.dashX,a.dashZ)<.28;
      if(near&&(a.dashZ<-.48||neutral&&dist(a,near)<=12))this.startRetreat(a,near,a.dashX,false)
   }
   if(c.dash&&canDash&&!a.retreat){
      if(canPilot(a)&&dir.lengthSq()<.08)dir.copy(f).multiplyScalar(a.dashZ).addScaledVector(r,a.dashX);
      a.request='';a.dash=st.dashTime;a.dashCD=st.dashCD*(a.overdrive?.5:1);a.ddir.copy(dir.lengthSq()>.08?dir:f).normalize();
      a.dashYaw=a.yaw;
      a.lockRush=!!hasTarget&&forwardBoost(canPilot(a)?a.dashX:x,canPilot(a)?a.dashZ:z);
      if(a.lockRush&&!c.up&&!c.down)pursue(a,b,a.ddir,1).normalize();
      a.dodgeOrigin={p:a.p.clone(),fall:0};
      a.evadeWindow=a.inv>0?0:st.cancel;
      a.inv=Math.max(a.inv,st.cancel);a.energy-=19;a.regenWait=.481;a.act=null;a.meleeBuf=0;a.guard=false;
      clearLinks(a);a.recovery=0;a.chain=a.comboWait=0;this.emit('dash',{a,pos:centerOf(a,3.54),dir:a.ddir.clone()})
   }
   // A buffered weapon switch takes priority over holding the old button.
   // Keep startup, ammo, boost and the actual projectile path authoritative.
   const gun=(c.fire||a.fireBuf)&&aligned&&!a.reload&&a.mag&&!c.assist&&!(a.nodes&&a.charge);
   const switchGun=link&&link.slot!=='J'&&gun&&!a.cd;
   const switchKnife=st.sword&&c.assist&&c.fire&&!a.gatling&&d<=impulseReach.knife;
   // A glancing first K can overshoot the rifle cone during braking.
   // Allow the wrist to turn into this same marked target, never a new lock.
   const knifeAim=aligned||switchKnife&&b?.impulseHold&&b.meleeSource===a&&facing(a,b)<.82;
   const switchSkill=hasTarget&&(switchKnife&&knifeAim||aligned&&(((st.sf||st.sword||st.dragon)&&c.rail&&!a.rail)||(c.sub&&!a.sub&&!a.nodes)||
      (c.ex&&!a.ex&&!a.hot&&a.energy>=st.cost&&(a.id!==2||d<=48))));
   const cut=st.pt30&&c.rail;
   const ultRequested=(cut?a.cutGauge>=99.99&&d<=cutRange:c.ult&&a.gauge>=99.99)&&!a.overdrive&&hasTarget;
   const blockedRush=ultRequested&&st.sword&&rushBlock(this,a,b);
   const superReady=ultRequested&&!blockedRush&&(st.sword||st.dragon||aligned||a.id===2||a.id===MARK42||a.nodes);
   const finishCancel=superReady&&!st.sword&&a.act?.heavy&&a.act.target===b&&b.down;
   const change=canPilot(a)&&(link||finishCancel)&&!locked&&!c.block&&!c.dash&&
      (switchGun||switchSkill||superReady);
   if(canRecover(a.act,link)&&canPilot(a)&&!locked&&!c.block&&(change||a.meleeBuf||c.melee)){
      if(a.act.kind==='cannon')a.brace=0;
      a.act=null
   }
   if(change&&striking(a)&&!(a.act.assault&&!a.act.step)&&a.act.target===b&&a.act.connected&&!a.act.blocked&&!a.act.over&&
      a.act.t/a.act.len>(st.sword?contactPhase(a.act)+.036:.44)&&(!a.act.heavy||superReady)){
      if(st.sword){
         if(switchGun&&!switchSkill&&!superReady)c={...c,fire:true};
         a.fireBuf=0;
         if(c.sub||c.ex||c.rail||c.ult||switchKnife)a.chain=a.comboWait=0
      }
      a.act=null;a.meleeBuf=0
   }
   const repeat=repeatMelee(a,c)&&!change;
   // End the coast early on an attack, keeping the initial dodge commitment.
   if(!a.tech&&!a.retreat&&a.dash>0&&(a.dash<=st.dashTime-st.cancel||a.riposte&&a.meleeBuf)&&(a.meleeBuf||repeat||c.fire||a.fireBuf||c.block||c.sub||c.rail||c.ex||c.ult))a.dash=0;
   if((a.act?.kind==='slash'||a.act?.assault)&&canPilot(a)&&(c.block||c.dash))a.act.queued=0;
   // Confirmed hits can flow straight into a shot, guard or boost. Preserve whiff recovery.
   if(striking(a)&&!a.act.over&&a.act.connected&&!a.act.blocked&&!a.act.heavy&&a.act.t/a.act.len>.6&&
      !repeat&&!a.meleeBuf&&!a.act.queued&&(c.block||c.up||!st.sword&&(c.fire&&!(a.act.knife&&c.assist)||a.fireBuf||c.sub||c.ex)))a.act=null;
   // A shot during withdrawal must not cut propulsion or pull the pilot back in.
   if(a.retreat){
      a.meleeBuf=0;
      if(a.retreat<=.11&&aligned&&!(a.nodes&&(c.assist||c.block))&&(c.fire||a.fireBuf)&&!a.cd&&a.mag&&!a.reload){
         this.shoot(a,b,d,st);a.fireBuf=0;a.aim=.52
      }
   }
   const free=!locked&&!a.dash&&!a.act&&!a.recovery;
   if(free&&st.pt30&&hasTarget&&aligned&&(cut||c.ult)){
      a.request='';
      if(superReady){
         if(cut)a.cutGauge=0;
         else a.gauge=0;
         beginFinisher(this,a,b,!!cut);return
      }
      if(cut&&a.cutGauge>=99.99&&d>cutRange)this.emit('arrayInfo',{a,name:'超限轰击 · '+cutRange+' 米内启动'})
   }
   const guarding=(free||defendCut&&!a.dash||a.bindTime&&!locked&&!a.act&&!a.dash)&&(c.block||a.guardBuffer)&&!a.hot&&!a.guardLock&&a.energy>1;
   if(guarding&&!a.guard){
      clearLinks(a);
      a.guardTime=defendCut||a.guardBuffer&&!c.block ? .184 : 0;
      a.stun=0;this.emit('shield',{a})
   }
   a.guard=!!guarding;if(guarding&&a.bindTime)a.recovery=0;if(a.dash)a.guardBuffer=0;
   if(a.guard){a.guardTime+=dt;a.energy-=dt*9;a.regenWait=.21}
   if(st.sword&&free&&aligned&&hasTarget&&!a.guard&&c.vulcan&&!a.headGun&&!a.hot&&a.energy>=2&&d<70){
      a.headGun=.083;a.energy-=2;
      const from=centerOf(a,6.46).addScaledVector(right(a.yaw),a.chestSide?.64:-.64);
      a.chestSide=!a.chestSide;
      this.cast(a,from,this.aimPoint(a,b,from,379),15,'vulcan',.105,.07)
   }
   if(st.sf)freedom.auxiliary(this,a,b,c,dt,free,aligned);
   if(a.nodes){
      if(!locked)commandArray(this,a,c,dt);
      // Unavailable shield (overheat/guard lock) cannot fire a normal gun.
      if(c.block&&!a.guard&&(c.fire||c.ex))c={...c,fire:false,ex:false};
      auxiliaries(this,a,c,dt,free,aligned)
   }
   if(free&&!a.guard&&!hasTarget&&st.dragon&&c.rail&&!a.rail){
      invoke(this,a,a,5)
   }else if(free&&!a.guard&&!hasTarget&&a.isPlayer&&(a.meleeBuf||repeat)){
      // In training the next target can spawn mid-string.
      this.slash(a,null,Infinity,c)
   }
   if(free&&!a.guard&&hasTarget){
      if(blockedRush){
         a.request='';
         this.emit('arrayInfo',{a,name:'对舰刀全力突贯 · '+blockedRush})
      }else if(!st.pt30&&superReady){
         a.request='';a.gauge=0;
         if(st.dragon)invoke(this,a,b,4);
         else if(st.sword){
            rushStep(a,b,0);a.inv=Math.max(a.inv,.28);a.chain=a.comboWait=a.meleeBuf=0;
            if(d>10)this.emit('rush',{a,pos:centerOf(a)})
         }else if(st.sf)freedom.burst(this,a,b);
         else if(a.desk)stamp(this,a,b);
         else if(a.id===2){
            a.overdrive=5;a.mag=st.mag;a.reload=a.dashCD=0
         }else if(a.id===MARK42){
            a.act={kind:'assemble',t:0,len:.52,target:b};assembleLegion(this,a,b)
         }else{
            a.act={kind:'ult',t:0,len:a.id===1?.84:a.nodes?supportLen:1.64,support:!!a.nodes,target:b,tick:0,lock:centerOf(b)};
            if(a.nodes)a.charge=0;
            a.inv=Math.max(a.nodes?fireAt:.32,a.inv);a.brace=a.act.len;a.aim=a.act.len
         }
         this.emit('ult',{a,pos:centerOf(a),name:st.moves[4]})
       }else if(st.dragon&&c.rail&&!a.rail){
         invoke(this,a,b,5)
       }else if(st.dragon&&c.vulcan&&!a.headGun&&(a.awake||aligned)){
         invoke(this,a,b,6)
       }else if(st.sword&&c.rail&&!a.rail){
         a.request='';a.rail=st.railCD;a.aim=a.chain=a.comboWait=a.meleeBuf=0;
         // Step only into a clear forward opening. A close crowd should
         // stay within both edges, even when the lock is behind the pilot.
         const approach=d>bladeReach(a)&&d<=impulseReach.spin&&facing(a,b)<.68&&
            !b.down&&!b.retreat&&!b.tech&&!b.dash&&this.line(a,b);
         a.act={kind:'slash',heading:approach?bearing(a,b):a.yaw,spin:true,step:4,heavy:true,t:0,
            dock:!a.awake,catch:approach,len:.74,contact:.49,target:b,style:'normal'};
         if(a.awake)Object.assign(a.act,poleSpin,{step:0,heavy:false});
         a.attackNum++;this.emit('ex',{a,pos:centerOf(a),name:st.moves[5],rail:true})
       }else if(st.sword&&c.assist&&c.fire){
         if(knifeAim&&!a.gatling){
            a.request='';a.gatling=1.45;a.aim=a.chain=a.comboWait=a.meleeBuf=0;
            a.act={...impulseCuts.knife[0],heading:bearing(a,b),t:0,catch:d<=impulseReach.knife&&!b.retreat&&!b.down,target:b};
            if(a.act.catch&&d>10)this.emit('rush',{a,pos:centerOf(a)});
            a.inv=Math.max(.102,a.inv);a.attackNum++
         }
       }else if(st.sf&&c.rail&&!a.rail&&aligned){
         freedom.rail(a,b);this.emit('ex',{a,pos:centerOf(a),name:st.moves[5],rail:true})
      }else if(c.ex&&!a.ex&&aligned&&(a.id!==2||d<=48)&&!a.hot&&a.energy>=st.cost){
         // Straight flight can leave a ±1e-17 lateral projection. Treat it as
         // neutral so a replay never flanks on the other side of the target.
         a.orbitSide=Math.sign(x)||(a.strafe < -1e-6?-1:1);a.request='';this.useEx(a,b,d)
      }else if(!change&&(a.meleeBuf||repeat)&&facing(a,b)<(a.riposte?.22:meleeFacing(a,a.chain))){
         this.slash(a,b,d,c)
      }else if(!a.nodes&&c.sub&&!a.sub&&(aligned||a.id===0)){
         a.request='';this.useSub(a,b);
      }else if(aligned&&!a.join&&!(a.nodes&&(a.charge||c.assist))&&(c.fire||a.fireBuf)&&!a.cd&&a.mag>0&&!a.reload){
         a.fireBuf=0;this.shoot(a,b,d,st);a.aim=.52
      }else if(c.reload&&a.mag<st.mag&&!a.reload){
         a.reload=st.reload
      }
   }
   if(a.act||a.guard)a.escapeWindow=0;
   if(a.act?.kind==='orbit'){this.orbitStep(a,dt);return}
   const act=a.act;
   if(act)this.updateAction(a,b,act,dt,c);
   const strike=a.act&&(a.act.kind==='slash'||a.act.kind==='thrust');
   // The backpack arm works while the pilot keeps strafing and flying.
   const bracing=a.act&&a.act.kind!=='bazooka';
   if(a.dashHold>=sprintThreshold&&a.sprint>0&&!locked&&!a.dash&&!bracing&&!a.guard&&!a.recovery){
      a.sprinting=true;a.sprint-=dt*propulsion(a)*((st.sf||st.sword)?(a.awake?.6:a.wings?.8:1):a.awake&&a.id===2?.5:1)/sprintDuration;
      if(a.sprint<1e-8)a.sprint=0;
      dir.copy(f).multiplyScalar(a.sprintZ).addScaledVector(r,a.sprintX).normalize()
   }
   const jump=!!(c.up&&!locked&&!a.hot&&a.energy>1&&!a.guard&&!bracing&&a.p.y<CEILING-.09);
   const following=!!c.dashHeld&&forwardBoost(x,z);
   if(a.crossTime&&(!hasTarget||a.crossTarget!==b.key||locked||a.act||c.up||c.down||a.guard||
      !(a.dash||a.sprinting&&following)))a.crossTime=0;
   const guided=!a.crossTime&&!!hasTarget&&!locked&&!a.tech&&!a.retreat&&!c.up&&!c.down&&
      (a.dash>0?a.lockRush||following:a.sprinting&&following);
   const mobility=st.dragon&&a.awake?1.14:st.sf&&a.awake?1.25:a.nodes&&a.awake?1.16:a.awake&&a.id===2?1.22:a.fatigue?.78:1;
   const boostSpeed=mobility*(st.sf&&a.wings&&!a.awake?1.2:1)*(a.dash?st.dash*(1.47-.95*(1-a.dash/st.dashTime)):st.speed*2.12);
   const goal=dir.clone();
   a.closing=!!guided&&!a.act&&!a.guard;
   if(a.crossTime){
      a.v.y=damp(a.v.y,0,24,dt)
   }else if(guided){
      // Use a single 3D speed budget and the same boost curve as a flat dash.
      pursue(a,b,goal,boostSpeed);
      if(a.dash){
         a.ddir.copy(goal).normalize();
         a.v.y=damp(a.v.y,goal.y,104,dt)
      }else vertical(a,goal.y,dt);
      if(!wasAir&&goal.y>0)this.emit('launch',{a,pos:a.p.clone()})
   }else if(this.fleet&&!strike){
      const down=c.down&&!locked&&!bracing&&!a.guard&&a.p.y>0;
      if(locked)a.v.y=damp(a.v.y,0,3.7,dt);
      else vertical(a,jump?36:down?-36:0,dt,!jump&&!down);
      if(jump){a.energy-=dt*15*propulsion(a);a.regenWait=.28}
   }else if(jump){
      if(!wasAir&&a.v.y<=0){a.v.y=st.speed*.67+8;this.emit('launch',{a,pos:a.p.clone()})}
      vertical(a,st.speed*.78+16,dt);a.energy-=dt*27*propulsion(a);a.regenWait=.41;
   }else if(!strike){
      if(c.down&&!locked&&!bracing)vertical(a,-59,dt);
      else if((a.dash||bracing||a.guard)&&!locked)a.v.y=damp(a.v.y,0,21,dt);
      else if(a.airborne||a.v.y>.01)a.v.y=Math.max(a.down?-59:-31,a.v.y-(a.down?gravity:53)*dt);
      else a.v.y=0
   }
   a.rising=jump||guided&&goal.y>0;
   if(!guided)goal.multiplyScalar(mobility*st.speed*(a.guard?.36:bracing?.24:1)*(a.airborne?1.13:1));
   let ease=st.drive*(wasAir?.71:1);
   const stopping=a.speed>st.speed*.74&&dir.lengthSq()<.01;
   if(!locked&&!strike&&!a.dash&&!a.brake&&!a.airborne&&stopping){
      a.brake=.17;this.emit('brake',{a,pos:a.p.clone(),dir:a.v.clone().normalize()})
   }
   if(stopping)ease=st.drive*(wasAir?.45:.68);
   if(a.v.dot(goal)<0)ease=st.drive*1.25;
   if(locked){
      goal.setScalar(0);ease=8;
      if(a.down?.move){wakeVelocity(a,goal);ease=49}
   }
   else if(a.crossTime){
      // Reciprocal right slips, driven through the normal collision solver.
      const slip=clamp((a.crossTime-.155)*12,0,1);
      goal.copy(forward(a.crossHeading)).addScaledVector(right(a.crossHeading),slip*.52)
         .normalize().multiplyScalar(Math.max(68,boostSpeed));ease=76
   }
   else if(a.retreat>0){
      const u=1-a.retreat/retreatTime;
      goal.copy(a.ddir).multiplyScalar((a.st.sf?139:[123,113,135,132,130,129,134][a.id]??123)*(1.43-.86*u));ease=104
   }
   else if(a.tech>0){goal.copy(a.ddir).multiplyScalar(st.dash*.81);ease=78}
   else if(a.dash>0||a.sprinting){
      if(!guided)goal.copy(a.dash?a.ddir:dir).multiplyScalar(boostSpeed);
      ease=a.dash?104:st.drive*.65
   }
   else if(strike){
       const tar=a.act.target;
       const u=a.act.t/a.act.len;
       goal.set(0,0,0);ease=54;
       if(a.act.connected&&u>.51){
          // A short skating follow-through keeps the feet moving between cuts.
          goal.copy(dir).multiplyScalar(st.speed*(a.act.heavy?.22:.52))
       }
       if(!active(tar)){
          goal.copy(dir).multiplyScalar(st.speed*.62)
       }else if(st.sword&&a.act.over){
          const h=a.act;
          if(h.catch&&!tar.down&&(h.chaseLeft||!tar.retreat&&!tar.tech)&&u<contactPhase(h)-.06){
             // Match the target's velocity at blade distance, including altitude.
             // Lead from the live bearing, never by relocating either body.
             const gap=h.form?6.25:5.25;
             const heading=hori(a,tar)>.1?bearing(a,tar):a.yaw;
             goal.subVectors(tar.p,a.p).addScaledVector(forward(heading),-gap).multiplyScalar(24);
             if(tar.v)goal.add(tar.v);
             goal.clampLength(0,194)
          }
          a.v.y=damp(a.v.y,goal.y,54,dt)
       }else{
          const toward=tar.p.clone().sub(a.p),distance=toward.length();
          const fast=a.act.kind==='thrust';
          const error=wrap(bearing(a,tar)-a.act.heading);
          const vcap=a.act.assault?176:fast?156:(a.act.velocity||95);
          // Brake at the weapon's cutting distance. Closing all the way
          // to the hull puts the hand, instead of the edge, inside it.
          const stop=a.act.spin?8.3:a.act.knife?4.95:a.act.assault?7.38:a.act.form?6.25:4.6;
          const until=a.act.spin ? .24 : a.act.knife?contactPhase(a.act):.50;
          if(u<until&&distance>stop+.28&&a.act.catch&&!tar.retreat&&!tar.down&&Math.abs(error)<(a.act.step?.96:.85)){
             // Commit to the approach line. A sidestep can beat the swing.
             const horizontal=Math.hypot(toward.x,toward.z);
             const commit=a.act.assault&&!a.act.step&&u<.24&&!tar.dash;
             const limit=commit?.29:fast||tar.dash?.14:a.act.step?.32:.22;
             const steer=a.act.heading+clamp(error,-limit,limit);
             toward.set(Math.sin(steer)*horizontal,toward.y,Math.cos(steer)*horizontal).normalize();const v=Math.min(vcap,Math.max(0,(distance-stop)*26));
             goal.copy(toward).multiplyScalar(v);
             if(a.act.style==='flank'&&u<.22){
                goal.addScaledVector(r,a.act.side*(u<.05?14:-5));a.inv=Math.max(a.inv,.032)
             }
             a.v.y=damp(a.v.y,goal.y,54,dt)
          }else{
             if(a.act.catch||this.fleet)a.v.y=damp(a.v.y,0,38,dt);
             // Out of thrust range, let the pilot step freely. A missed
             // swing must never pull the user back after a successful escape.
             if(!a.act.catch&&!a.act.connected)goal.copy(dir).multiplyScalar(st.speed*(u<.5?.52:.78))
          }
       }
       // Follow an already launched opponent down during the long windup.
       // Never move the victim, or magnetize a whiff to a fresh target.
       if(st.sword&&a.act.catch&&active(tar)&&tar.impulseHold&&tar.meleeSource===a&&
          !tar.tech&&!tar.retreat&&!tar.down&&tar.v.y<0&&u<contactPhase(a.act)&&a.p.y>tar.p.y){
          a.v.y=damp(a.v.y,clamp(tar.v.y+(tar.p.y-a.p.y)*12,-48,0),52,dt)
       }else if(a.act.pursuit&&u<.56&&active(tar)&&!tar.tech&&!tar.retreat&&!tar.down){
          a.v.y=damp(a.v.y,clamp(tar.v.y+(tar.p.y-a.p.y)*15,-19,48),49,dt)
       }
       if(!a.act.catch||!active(tar)){
          // An endless series of missed cuts must not grant free hover.
          if(!this.fleet&&a.airborne)a.v.y=Math.max(-31,a.v.y-53*dt);
          else if(!active(tar))a.v.y=damp(a.v.y,0,38,dt)
       }
   }
   if(a.act?.kind==='gravity'&&a.act.t<.45&&!a.fall){
      goal.addScaledVector(r,(a.orbitSide||1)*24);ease=31
   }
   if(strike&&a.act.over&&a.act.heavy&&!st.sword&&a.act.connected&&!a.act.blocked&&a.act.t/a.act.len<.88){
      // Carry the crossing cut beyond the target even through its landing skid.
      const u=a.act.t/a.act.len-contactPhase(a.act);
      // Break out past the flank instead of tunnelling through the body.
      goal.copy(forward(a.act.heading)).multiplyScalar(u<.123?111:157)
         .addScaledVector(right(a.act.heading),u<.138?101:u<.26?0:-47);ease=69
   }
   if(act?.support){
      // Hold the launch position through the last release tick, even when
      // updateAction has just cleared a.act. The cannon itself absorbs recoil.
      goal.setScalar(0);a.v.setScalar(0);a.kick.setScalar(0)
   }
   if(failed(a,LEGS)&&!a.airborne&&!a.dash&&!strike)goal.multiplyScalar(.84);
   drive(a,goal,dt,ease,locked,strike,!!this.fleet||guided);
   if(!a.regenWait&&!a.dash&&!jump&&!a.guard)a.energy+=dt*(this.fleet?30:a.airborne?6:37);
   if(a.energy<.05&&!a.hot){a.hot=1.31;a.regenWait=.43;this.emit('empty',{a})}
   a.energy=clamp(a.energy,0,st.boost);
   const p=a.p,prev=p.clone(),fallV=a.v.y+a.kick.y;
   p.addScaledVector(a.v,dt).addScaledVector(a.kick,dt);a.kick.multiplyScalar(Math.exp(-dt*6.57));
   p.y=Math.min(CEILING,p.y);if(p.y===CEILING&&a.v.y>0)a.v.y=0;
   this.constrain(a,prev,dt);
   if(this.fleet){
      if(p.y<=0){p.y=0;a.v.y=Math.max(0,a.v.y);a.kick.y=Math.max(0,a.kick.y)}
      a.airborne=true
   }else if(p.y<=a.ground+.004){
      p.y=a.ground;
      if(wasAir&&inFlight(a)&&fallV<0){
         touchDown(this,a,-fallV)
      }
      else if(wasAir&&fallV< -6){loadLanding(a,-fallV);this.emit('landing',{a,pos:p.clone(),speed:-fallV})}
      a.v.y=Math.max(0,a.v.y);a.kick.y=Math.max(0,a.kick.y);a.airborne=false
   }else a.airborne=true;
   a.alt=p.y-a.ground;
   a.speed=Math.hypot(a.v.x,a.v.z);
   if(!this.fleet){
      const speed=a.v.length();
      if(speed<41)a.sonic=false;
      if(!a.sonic&&speed>83&&(a.dash||strike||a.sprinting)){
         a.sonic=true;this.emit('pressureWave',{a,pos:centerOf(a),dir:a.v.clone().normalize()})
      }
   }
   a.strafe=clamp(a.v.dot(r)/st.speed,-1,1);a.forward=clamp(a.v.dot(f)/st.speed,-1,1)
 }
 constrain(a,prev=a.p){sweepCover(a,prev,this.cover)}
 separate(){
    const u=this.actors;
    for(let i=0;i<u.length;i++)for(let j=i+1;j<u.length;j++){
       const a=u[i],b=u[j];
       if(!active(a)||!active(b))continue;
       resolvePair(this,a,b);
       if(a.target!==b||b.target!==a||a.team===b.team||a.hitStop||b.hitStop)continue;
       const gap=hori(a,b);
       if(a.crossTime&&b.crossTime&&!a.crossCam&&!b.crossCam&&gap<14&&
          forward(a.crossHeading).dot(b.p.clone().sub(a.p))<0){
          a.crossCam=b.crossCam=.38;
          this.emit('cross',{a,b,pos:centerOf(a).lerp(centerOf(b),.5)})
       }
       // A single diagonal boost can also skim past a stationary lock.
       // Observe the actual swept positions without steering either pilot.
       if(!a.crossCD&&!b.crossCD&&gap<12.5&&Math.abs(a.p.y-b.p.y)<4){
          for(const runner of [a,b]){
             const foe=runner.target;
             if(!runner.dash||runner.lockRush||runner.retreat||runner.tech||runner.speed<55||
                facing(runner,foe)<1.1||!this.line(runner,foe))continue;
             const dir=forward(runner.dashYaw);
             if(runner.ddir.dot(dir)<.36)continue;
             if(lastPosition(foe).dot(dir)<=lastPosition(runner).dot(dir)||foe.p.dot(dir)>runner.p.dot(dir))continue;
             runner.crossHeading=runner.dashYaw;foe.crossHeading=runner.crossHeading+Math.PI;
             a.crossCam=b.crossCam=.38;a.crossCD=b.crossCD=1.4;
             this.emit('cross',{a:runner,b:foe,pos:centerOf(a).lerp(centerOf(b),.5)});
             break
          }
       }
       if(!a.closing||!b.closing||a.crossCD||b.crossCD||gap<7||gap>18||
          Math.abs(a.p.y-b.p.y)>4||facing(a,b)>.52||facing(b,a)>.52||
          forward(a.yaw).dot(a.v)<30||forward(b.yaw).dot(b.v)<30||!this.line(a,b))continue;
       for(const actor of [a,b]){
          actor.crossTime=.246;actor.crossCD=1.4;
          actor.crossHeading=bearing(actor,actor.target);actor.crossTarget=actor.target.key
       }
    }
 }
 muzzle(a,side=a.gunSide){
    const reach=a.st.sf?5.86:[5.62,6.51,4.4,6.16,2.55,2.3,5.62][a.id]??5.62,f=forward(a.yaw),r=right(a.yaw);
    return centerOf(a,5.78+Math.sin(a.pitch)*reach).addScaledVector(f,Math.cos(a.pitch)*reach).addScaledVector(r,-side*(a.id===MARK42?1.06:1.58))
 }
 spread(a,b){
    const err=((a.isPlayer?.072:[2.42,1.27,.61][this.combatRank])+aimError(a,dist(a,b)))*(a.st.aptitude?.scatter??1);
    const x=(this.rand()-.5)*err*2,z=(this.rand()-.5)*err*2;
    return V(x,(this.rand()-.5)*err*1.55,z)
 }
 aimAt(a,b,from,vel,lead=1){
    return this.aimPoint(a,b,from,vel,lead).sub(from).normalize()
 }
 aimPoint(a,b,from,vel,lead=1,reach=0,spread=this.spread(a,b)){
    const aim=focusPoint(a,b,b.port?4.1:4.45),diff=this.combatRank;
    let predict=b.v.clone();predict.y*=b.airborne?.68:.18;
    predict.clampLength(0,26);
    if(!a.isPlayer)lead*=[.31,.65,.89][diff];
    if(b.dash)lead*=.24;
    const target=aim.clone();
    for(let n=0;n<2;n++)target.copy(aim).addScaledVector(predict,Math.min(Math.max(0,target.distanceTo(from)-reach)/vel,.94)*lead);
    if(!this.fleet&&b.airborne&&b.v.y<=0)target.y=Math.max(4.1+b.ground,target.y-6*(dist(a,b)/vel)**2);
    return target.add(spread)
 }
 // One reward per boost, including a shotgun volley. Test both the moving
 // hull and the vacated capsule so a clean sidestep also earns the refund.
 evade(a,attacker){
    if(!a.evadeWindow||!a.inv||!a.dash)return;
    a.evadeWindow=0;a.riposte=.85;earn(a,16);
    a.energy=Math.min(a.st.boost,a.energy+11);
    a.dashCD=Math.max(0,a.dashCD-.12);
    a.cd=Math.min(a.cd,.08);
    if(a.rack)recycle(this,a);
    this.emit('evade',{a,b:attacker,pos:centerOf(a.dodgeOrigin),to:centerOf(a)})
 }
 incoming(a){
    if(!active(a)||a.inv||a.fall)return null;
    let next=null;
    const warn=(eta,origin,label)=>{
      if(eta>0&&eta<.49&&(!next||eta<next.eta))next={eta,origin,label};
    };
    for(const b of this.actors){
      if(b.team===a.team||!active(b))continue;
      const h=b.act;
      if(h?.kind==='cannon'&&!h.tick){
        const from=this.muzzle(b),end=from.clone().addScaledVector(h.lock.clone().sub(from).normalize(),218);
        const t=actorHit(from,end,a,1.1);
        if(t<=1&&t<this.coverHit(from,end,.55).t)warn(.735-h.t,from,'轨道炮')
      }else if(striking(b)&&!h.connected&&h.target===a&&dist(a,b)<(h.catch?b.st.reach+11:9)&&facing(b,a)<1&&this.line(b,a)){
        warn(contactPhase(h)*h.len-h.t,b.p,'近战')
      }
    }
    const center=centerOf(a);
    for(const s of this.shots){
       if(s.a.team===a.team||s.type==='pellet')continue;
       const relative=s.v.clone().sub(a.v),eta=center.clone().sub(s.p).dot(relative)/Math.max(1,relative.lengthSq());
       if(eta<=0||eta>.49||eta>s.life-s.age||next&&eta>=next.eta)continue;
       const end=s.p.clone().addScaledVector(s.v,eta);
       end.y-=.5*(s.gravity||0)*eta*eta;
       const target={p:a.p.clone().addScaledVector(a.v,eta)};
       if(actorHit(end,end,target,s.radius+(s.type==='shell'||s.type==='mortar'?3:.36))>1||this.coverHit(s.p,end,s.radius).cover)continue;
       warn(eta,s.p,s.type==='missile'?'导弹':s.type==='shell'||s.type==='mortar'?'炮弹':'射击')
    }
    return next
 }
 shoot(a,b,d,st){
   if(a.nodes)a.charge=.001;
   if(st.sf&&a.mag>=4)a.join=.001;
   const charged=a.riposte>0,damage=st.shot*(charged?1.4:1)*(a.desk?1+.12*(a.desk.version-1):1);
   a.riposte=0;
   if(!a.overdrive)a.mag--;
   a.cd=st.rate*(a.overdrive?.62:st.sf&&a.awake?.7:1);a.gunSide=a.id===2||a.id===MARK42||st.sf?-a.gunSide:-1;a.recoilTime=.165;a.shots++;a.fired=.18;
   if(!a.mag)a.reload=st.reload;
   if(st.dragon)return shine(this,a,b,damage);
   let from=this.muzzle(a);
   if(d<10||this.coverHit(centerOf(a,5),from).cover)from=centerOf(a,5.1).addScaledVector(right(a.yaw),-a.gunSide*.85);
   torqueAt(a,from,forward(a.yaw),a.id===1?-525:a.id===2?-91:-64);
   if(a.st.pt30)return photon(this,a,b,from,damage);
   const dir=this.aimAt(a,b,from,st.vel,.992);
   if(a.id===1){
      const time=Math.min(st.range,d)/st.vel;
      const velocity=dir.multiplyScalar(st.vel);if(!this.fleet)velocity.y+=.5*36*time;
      this.shots.push({key:++this.lastID,a,b,p:from,v:velocity,type:'shell',dmg:damage,radius:.49,age:0,life:st.range/st.vel,gravity:this.fleet?0:36});
      a.kick.addScaledVector(forward(a.yaw),-8)
   }else if(a.id===2){
      const volley={hit:false},side=right(a.yaw);
      for(let i=0;i<7;i++){
         const theta=i*TAU/6+a.gunSide*.21;
         const v=dir.clone(),cone=a.st.aptitude?.scatter??1;
         if(i){v.addScaledVector(side,.145*Math.cos(theta)*cone);v.y+=.126*Math.sin(theta)*cone}
         this.shots.push({key:++this.lastID,a,b,p:from.clone(),v:v.normalize().multiplyScalar(st.vel),type:'pellet',volley,dmg:damage,radius:.16,age:0,life:st.range/st.vel})
      }
   }else this.shots.push({key:++this.lastID,a,b,p:from,v:dir.multiplyScalar(st.vel),type:'bolt',dmg:damage,radius:.41,age:0,life:st.range/st.vel});
   this.emit('shoot',{a,pos:from.clone(),charged})
 }
 blast(a,pos,dmg,radius,kind,contact=null){
    this.fleet?.sweep(this,a,pos,pos,radius);
    this.emit('blast',{a,pos:pos.clone(),radius,kind});
    let targets=this.areaTargets(a,pos,radius);
    if(contact?.port)targets=[...targets.filter(q=>!q.target.port),{target:contact,point:pos}];
    for(const {target:q,point:center} of targets){
       const d=pos.distanceTo(center);
       if(q!==contact&&(d>=radius||this.coverHit(pos,center).cover))continue;
       const direct=q===contact||d<1;
       const incoming=direct?q.p.clone().sub(a.p):center.sub(pos);
       if(this.damage(a,q,dmg*(direct?1:1-.73*d/radius),kind,pos,false,incoming)&&kind==='shell'&&q===contact)a.hit++
    }
 }
 updateZones(dt){
   for(let i=this.zones.length-1;i>=0;i--){
      const z=this.zones[i];z.left-=dt;
      if(z.kind==='well'){wellStep(this,z,dt);if(z.left<=0)this.zones.splice(i,1);continue}
      if(z.kind==='stamp'){
         updateStamp(this,z);if(z.left<=0)this.zones.splice(i,1);continue
      }
      if(z.left<=0){
         this.blast(z.a,z.p,247,z.r,'artillery');this.zones.splice(i,1)
      }
   }
 }
 slash(a,b,d,c,queued=0,follow=''){
   if(a.st.dragon)a.fired=0;
   const pursuit=follow==='pursuit',rebound=follow==='rebound';
   const step=a.chain%a.st.melee.length;
   let style='normal';
   if(step===0&&canPilot(a)){
      const above=a.airborne&&b&&a.p.y-b.p.y>3;
      style=rebound||a.counter>0||a.riposte?'counter':a.airborne&&c.down?'dive':
         c.z<-.56?'lift':Math.abs(c.x)>.56?'flank':c.z>.56?'stab':above?'dive':'normal'
   }
   const bonus=b&&canPilot(a)&&!a.pursuitLock?chaseBonus(a,b,this.t):0;
   const reach=a.st.reach*(a.st.sword&&a.awake?1.35:1)+Math.max(bonus,style==='counter'?10:0);
   // The weapon works at zero boost. Only an actual powered approach costs
   // energy. Do not home on a retreating pilot or a protected knockdown.
   const cost=!pursuit&&!rebound&&d>bladeReach(a)?a.st.cost*(step?.6:1):0;
   const chase=!!b&&d<=reach+.45&&!a.pursuitLock&&!b.down&&!b.retreat&&(!cost||!a.hot&&a.energy>=cost);
   const velocity=pursuit?139:bonus?148:style==='counter'?148:style==='dive'?136:style==='stab'?124:a.id===1?78:a.id===2?121:108;
   const wind=chase?clamp((d-7)/velocity-.074,0,.319):0;
   const timing=a.st.sword&&a.awake?linkedTiming(step,style==='counter'):slashTiming(a.id,step,style==='counter');
   // Don't let a fast second swing beat a buffered defensive air tech.
   const delay=pursuit?Math.max(wind,.175-timing.len*timing.contact):wind;
   if(cost&&chase){a.energy-=cost;a.regenWait=.37}
   a.act={kind:'slash',heading:a.yaw,step,queued,heavy:step===a.st.melee.length-1,t:-delay,
      ...timing,catch:chase,target:b,connected:false,pursuit:pursuit||!!(bonus&&chase&&b.launch),style,velocity,side:Math.sign(c.x)||1};
   if(style==='counter'){a.counter=a.riposte=0;if(!rebound&&chase)a.inv=Math.max(a.inv,.239)}

   a.meleeBuf=0;a.aim=0;a.comboWait=0;a.attackNum++;a.recovery=0;
   if(a.act.catch&&d>11)this.emit('rush',{a,pos:centerOf(a)});if(style!=='normal'&&chase)this.emit('style',{a,style})
 }
 useSub(a,b){
   a.sub=a.st.subCD;
   if(!a.st.sf&&!a.st.sword)a.aim=.54;
   this.emit('sub',{a,pos:centerOf(a),name:(a.st.dragon?dragonMoves(a):a.st.moves)[2]});
   if(a.st.dragon)return invoke(this,a,b,2);
   if(a.st.sf)return freedom.launch(this,a,b);
   if(a.st.sword)return wheel(this,a,b);
   if(a.st.pt30)return wheel(this,a,b);
   if(a.desk)return proposals(this,a,b);
   if(a.id===MARK42){
     a.act={kind:'unibeam',t:0,len:1.15,target:b,tick:0,lock:centerOf(b,4.2)};a.aim=a.act.len
   }else if(a.id===2){
     const targets=[b,...this.opponents(a).filter(c=>c!==b)];
     for(let i=0;i<8;i++)this.schedule(i*.055,()=>{
       if(!active(a))return;
       const t=active(targets[i%targets.length])?targets[i%targets.length]:a.target;if(!active(t))return;
       const s=i%2===0?1:-1,dir=forward(a.yaw),r=right(a.yaw);
       const p=centerOf(a,5.5).addScaledVector(r,s*1.59);
       const v=dir.multiplyScalar(21).addScaledVector(r,s*(17+this.rand()*19));v.y=11+this.rand()*23;
       this.shots.push({key:++this.lastID,a,b:t,p,v,type:'missile',dmg:51,radius:.42,age:0,life:3.1,track:true})
     })
   }else if(a.id===1){
     const side=right(a.yaw),from=centerOf(a,6.6);
     const time=.81+Math.min(1,dist(a,b)/135)*.55;
     const goal=centerOf(b,1).addScaledVector(b.v,time*.48);
     for(let i=-2;i<=2;i++){
        const v=goal.clone().addScaledVector(side,i*8).sub(from).multiplyScalar(1/time);
        if(!this.fleet)v.y+=.5*95*time;
        this.shots.push({key:++this.lastID,a,b,p:from.clone(),v,type:'mortar',dmg:149,radius:.39,age:0,life:time+.025,gravity:this.fleet?0:95})
     }
   }else this.launchDrones(a,b,false)
 }
 launchDrones(a,b,big){
    const count=(big?8:6)-(failed(a,MOUNT)?2:0);
    for(let i=0;i<count;i++){
       const theta=i*TAU/count+.274;
       const p=centerOf(a,5.7).addScaledVector(right(a.yaw),i%2?1.19:-1.19);
       this.drones.push({key:++this.lastID,a,b,p,theta,i,age:-Math.floor(i/2)*.064,big,rounds:big?3:(a.id===1?2:1),n:0,back:false,fireAt:Math.min(.86+.051*i+dist(a,b)/171,2),time:0})
    }
 }
 useEx(a,b,d){
    a.ex=a.st.exCD;a.energy-=a.st.cost;a.regenWait=.65;
    this.emit('ex',{a,pos:centerOf(a),name:(a.st.dragon?dragonMoves(a):a.st.moves)[3],launcher:!!a.nodes});
    if(a.st.dragon)return invoke(this,a,b,3);
    if(a.desk){
       const samples=a.desk.sampleKey===b.key?a.desk.samples:0;
       const origin=centerOf(a,5.1);
       this.cast(a,origin,centerOf(b),247,'facts',.5+.13*samples,.23);
       a.aim=.46;a.recoilTime=.17;return
    }
    if(a.st.sword){
       a.act={...impulseCuts.thrust[0],...(a.awake?poleThrust[0]:null),heading:bearing(a,b),
          t:-clamp((d-32)/176,0,.17),catch:d<=impulseReach.thrust&&!b.retreat&&!b.down,target:b};
       if(a.act.catch&&d>11)this.emit('rush',{a,pos:centerOf(a)});
       a.inv=Math.max(.16,a.inv);a.aim=a.chain=a.meleeBuf=a.comboWait=0;a.attackNum++;return
    }
    if(a.st.sf)return freedom.abdomen(a,b);
    if(a.st.pt30)return startGravity(a,b);
    if(a.nodes){raiseLauncher(this,a,b)}else if(a.id===0||a.id===MARK42||a.id===XFRAME){
       a.act={kind:'thrust',heading:a.yaw,t:0,len:.54,step:0,catch:d<=34,target:b};a.inv=Math.max(.189,a.inv);a.aim=0
    }else if(a.id===1){
       a.act={kind:'cannon',t:0,len:1.18,target:b,tick:0,lock:centerOf(b,4.4)};a.brace=.662;a.aim=1.126
    }else{
       const side=a.orbitSide||1,axis=forward(bearing(a,b)),lat=right(bearing(a,b));
       const start=a.p.clone(),end=b.p.clone().addScaledVector(axis,6).addScaledVector(lat,side*.55);
       const via=b.p.clone().addScaledVector(axis,-.32*d).addScaledVector(lat,side*Math.max(11+d*.10,7+.28*d));
       const len=.266+d*.0051;
       a.act={kind:'orbit',start,end,via,t:0,len,initial:a.yaw,
         turn:wrap(Math.atan2(b.p.x-end.x,b.p.z-end.z)-a.yaw)};
       a.inv=Math.max(a.inv,len*.48);a.guard=false;a.spin=0;
       this.emit('dash',{a,pos:centerOf(a),dir:via.clone().sub(start).normalize()})
    }
 }
 orbitStep(a,dt){
    const h=a.act,prev=a.p.clone(),u=sat((h.t+=dt)/h.len);
    const t=u*u*(3-2*u);
    const goal=h.start.clone().multiplyScalar((1-t)**2).addScaledVector(h.via,2*t*(1-t)).addScaledVector(h.end,t*t);
    a.p.copy(goal);this.constrain(a,prev,dt);
    // A fixed path must yield to a body that steps into it, not carry it along.
    const intercepted=this.actors.some(q=>q!==a&&active(q)&&Math.abs(q.p.y-a.p.y)<6&&hori(a,q)<4.22&&
       hori(a,q)<Math.hypot(prev.x-q.p.x,prev.z-q.p.z));
    if(intercepted){a.p.copy(prev);this.constrain(a,prev)}
    const blocked=intercepted||goal.distanceToSquared(a.p)>.0001;
    a.p.y=clamp(a.p.y,a.ground,CEILING);
    a.yaw=wrap(h.initial+h.turn*t);
    a.spin=blocked?0:h.turn*(6*u*(1-u))/h.len;
    const previous=a.v.clone();
    a.v.copy(a.p).sub(prev).multiplyScalar(1/dt);
    a.motion.thrust.subVectors(a.v,previous).divideScalar(dt);
    a.motion.braking=a.motion.thrust.dot(previous)<0?sat(a.motion.thrust.length()/700):0;
    a.speed=Math.hypot(a.v.x,a.v.z);a.alt=a.p.y-a.ground;a.airborne=!!this.fleet||a.alt>.01;
    a.strafe=clamp(a.v.dot(right(a.yaw))/a.st.speed,-1,1);
    a.forward=clamp(a.v.dot(forward(a.yaw))/a.st.speed,-1,1);
    if(blocked||u>=1){a.act=null;a.v.clampLength(0,8);if(blocked){a.inv=0;a.recovery=.15}}
 }
 updateAction(a,b,h,dt,c={}){
    const target=h.target;
    // Later hits follow small displacements only. A real escape breaks the string.
    if(a.st.sword&&h.over&&h.step&&(!active(target)||dist(a,target)>15))h.catch=false;
    if(h.chaseLeft){
       const gap=active(target)?dist(a,target):Infinity;
       h.chaseLeft-=dt;
       if(gap<h.bestGap-.5){h.stalled=0;h.bestGap=gap}
       else h.stalled+=dt;
       if(!active(target)||target.down||!h.catch||h.chaseLeft<=0||h.stalled>.58){
          a.act=null;a.brace=0;a.recovery=.16;return
       }
       // Do not advance animation, hit tests or follow-up timers in transit.
       a.brace=h.len*.79;
       if(gap>10||Math.abs(a.p.y-target.p.y)>3||facing(a,target)>.32||
          target.retreat||target.tech||!this.line(a,target))return;
       h.chaseLeft=0;h.heading=a.yaw
    }
    if(a.beamBind&&!(a.st.sf&&h.kind==='ult'))return;
    h.t+=dt;const u=h.t/h.len;
    if(h.dragon!=null)return dragonAction(this,a,h);
    if(a.st.sf&&['xiphias','calidus','ult'].includes(h.kind))return freedom.action(this,a,h,c);
    if(h.kind==='bazooka')return;
    if(h.kind==='gravity'||h.kind==='collapse'||h.kind==='overdriveCut')return gravityStep(this,a,h);
    if(h.kind==='slash'||h.kind==='thrust'){
       const thrust=h.kind==='thrust',start=contactPhase(h),paired=h.knife||h.assault;
       if(u>=start+(h.spin?spinWindow.start:-.21)&&!h.played){this.emit('swing',{a,step:h.step,form:h.form,pos:centerOf(a),thrust,knife:!!h.knife,over:!!h.over,finish:!!h.heavy,style:h.style});h.played=true}
       if(this.fleet&&!h.spin&&u>=start&&!h.swept){
          const at=centerOf(a);this.fleet.sweep(this,a,at,at.clone().addScaledVector(forward(a.yaw),8),4.5);h.swept=true
       }
       const targets=(this.armada||this.raid)?this.opponents(a):this.actors;
       const path=prepareStrike(a,h,targets);
       if(path&&(h.spin||u>=start)){
          // Both blades share a single breakable-surface hit per swing.
          for(const {base,tip} of path.now.back?[path.now,path.now.back]:[path.now]){
             if(h.spin&&this.fleet)this.fleet.sweep(this,a,base,tip,.42);
             if(h.wall||this.mission)continue;
             const {cover,t}=this.coverHit(base,tip,.19);
             if(!cover?.breakable)continue;
             h.wall=true;
             const pos=base.clone().lerp(tip,t);
             const power=thrust?360:h.heavy?560:Math.max(210,a.st.melee[h.step]*1.45);
             this.emit('slice',{a,pos,thrust,over:!!h.over,id:cover.id,lethal:power>=cover.hp,
                tilt:h.style==='lift'?.43:h.style==='dive'?-.49:h.step%2?.23:-.24});
             this.damageCover(cover,power,pos,a)
          }
       }
       if(path&&(h.spin||u>start)&&!(this.raid&&h.connected)){
          // A raid boss is a single enemy. Its first touched surface owns
          // the swing even if the player is tracking a different hardpoint.
          const surface=this.raid?raidStrike(this,a,path):null;
          const candidates=this.raid?(surface?[surface.target]:[]):targets;
          for(const q of candidates){
             if(!active(q)||q.team===a.team||h.sweptKeys?.includes(q.key))continue;
             // Broad phase only. Keep both tips and the outer hull in range;
             // the actual swept blade must touch before damage is dealt.
             const reach=(h.spin?impulseReach.spin:h.knife?6.7:thrust?9.7:bladeReach(a))+Math.max(0,(q.meleeRadius||0)-stationRadius);
             const inside=v=>dist(v,a)<=reach&&(h.spin||facing(a,v)<=(thrust?.48:a.id===1?.59:1.08))&&this.line(a,v);
             if(q.inv>0){
               if(q.evadeWindow&&(inside(q)&&strikeContact(a,q,path)||q.dodgeOrigin&&inside(q.dodgeOrigin)&&strikeContact(a,q.dodgeOrigin,path)))this.evade(q,a);
               continue
             }
             if(!surface&&!inside(q))continue;
             const contact=surface?.point??strikeContact(a,q,path);
             if(!contact)continue;
             const last=!!h.heavy;
             const boost=h.style==='counter'?1.75:h.style==='stab'?1.18:h.style==='lift'?1.11:1;
             const guarded=q.guard&&facing(q,a)<1.36;
             const power=h.spin?319:h.knife||h.assault?h.power:thrust?235:h.over?(a.st.sword?[230,277,723]:[234,269,754])[h.step]:a.st.melee[h.step]*boost;
             // The hit may start grace itself. Only pre-existing grace prevents the lift.
             const canLaunch=!q.strainGrace;
             const hit=this.damage(a,q,power,thrust?'thrust':'slash',contact,last,null,false,true);
             if(hit&&!guarded&&!q.port&&!q.down&&canLaunch&&!q.brace&&!redArmor(q)&&active(q)){
                if(h.style==='lift'){
                   q.v.y=27;q.airborne=true;q.launch=.4;q.techDelay=.18;
                   if(!q.impulseHold)q.escapeWindow=.4;
                   a.v.y=9.48;a.airborne=true;q.stun=Math.max(.24,q.stun);
                   if(q===b)a.pursueTime=.4
                }else if(h.style==='dive'){
                   q.kick.y=Math.min(q.kick.y,-38);a.v.y=-14;
                   this.emit('plunge',{a,b:q,pos:contact})
                }
             }
             if(hit&&!guarded&&!q.port&&!h.assault&&h.style==='stab'&&active(q))q.kick.addScaledVector(forward(a.yaw),18);
             if(a.act!==h)return;
             if(hit){
                if(h.spin){
                   (h.sweptKeys??=[]).push(q.key);
                   if(q!==target&&!this.raid)continue
                }
                h.connected=true;h.blocked=guarded;
                if(!last&&!guarded){
                   a.chain=thrust||paired||h.spin?0:h.step+1;a.comboWait=.72;a.comboEnemy=this.raid&&active(target)?target:q;
                   if((h.form||h.over&&a.st.sword)&&q===target&&!q.port&&!q.down&&!q.retreat&&!redArmor(q)&&!q.brace)q.kick.multiplyScalar(h.over?.2:.55);
                   if(paired&&q===target&&!q.port&&!q.down&&!q.retreat&&!redArmor(q)&&!q.brace&&q.dash<=0){
                      // Keep a clean opener within the return stroke. Do not
                      // reel in a retreating target or override an armoured action.
                      if(h.knife)q.kick.multiplyScalar(h.step===3?.52:.34);
                      else if(!h.step)q.kick.multiplyScalar(.24)
                   }
                }
             }
          }
       }
       // A miss links later than a hit. Keep the next swing even if the
       // target dodged, but each strike must close the gap and connect itself.
       if(h.over&&!h.heavy&&u>=.77&&!h.blocked&&active(target)){
          a.chain=a.meleeBuf=a.comboWait=0;rushStep(a,target,h.step+1);return
       }
       // A clean hit on the locked enemy opens the automatic return.
       // A parry, side hit, loss of range or a dodge cannot grant damage.
       const next=paired&&(h.knife?impulseCuts.knife:impulseCuts.thrust)[h.step+1];
       if(next&&u>=start+(h.knife?.20:.135)&&h.connected&&!h.blocked&&target===a.comboEnemy&&
          active(target)&&!target.down&&!target.retreat&&!target.tech&&this.line(a,target)&&dist(a,target)<(h.knife?10:12)){
          a.act={...next,...(h.form?poleThrust[1]:null),t:0,heading:bearing(a,target),target,catch:true,queued:h.queued};
          a.attackNum++;a.comboWait=0;return
       }
       const whiffLink=a.isPlayer&&!paired&&!thrust&&!h.spin&&!h.heavy&&!h.blocked&&!h.connected&&target===b&&(active(b)||!b);
       if(whiffLink&&u>=.74&&!a.comboWait){
          a.chain=h.step+1;a.comboWait=.58;a.comboEnemy=b
       }
       const held=repeatMelee(a,c);
       const wantNext=h.queued||held||a.meleeBuf;
       // When K is buffered, fold the knife on the way out of the
       // return stroke. Only accelerate the recovery after real contact.
       if(h.knife&&!next&&h.connected&&!h.blocked&&wantNext&&u>=.38&&u<.57&&!h.sheathe)h.sheathe=u;
       const restart=h.heavy&&(held||h.queued);
       const linkAt=h.spin&&!h.heavy?.565:h.sheathe?Math.min(.95,h.sheathe+.19):paired?.57:thrust?.60:h.heavy?.90:h.connected?hitLink:.86;
       const linked=h.spin&&!h.heavy?h.connected:paired?!next&&h.connected:thrust?h.connected:restart||a.chain&&a.comboEnemy===b;
       const onTarget=target===b&&(!b||active(b)&&facing(a,b)<meleeFacing(a,restart?0:a.chain));
       const retarget=held&&!active(target)&&target!==b&&(!b||facing(a,b)<meleeFacing(a,0));
       if(!h.over&&!h.blocked&&wantNext&&u>=linkAt&&(linked&&onTarget||retarget)&&
          !a.stun&&!a.fall&&!c.block&&!c.dash){
          // Hand directly to the next swing. Even one idle pose tick here
          // would stow the blade and snap the shoulders to neutral.
          if(restart||thrust||paired||h.spin||retarget)a.chain=0;
          this.slash(a,b,b?dist(a,b):Infinity,c,retarget?0:Math.max(0,(h.queued||0)-1));return
       }
       if(u>=1){
          if(!h.connected&&!whiffLink||h.heavy||h.blocked){
             a.chain=a.comboWait=a.meleeBuf=0
          }
          // The tail of a swing includes its recovery. Only a deflection
          // or a committed special keeps the actor locked afterwards.
          if(a.st.pt30&&h.over&&h.heavy&&!h.blocked&&target===b)a.cutTurnUntil=this.t+.85;
          if(h.blocked)a.recovery=.33;
          else if(h.over||thrust)a.recovery=h.connected?h.heavy?.128:.009:.19;
       }
    }else if(h.kind==='unibeam'){
      if(h.t<.36&&active(target))h.lock.copy(centerOf(target,4.2));
      if(h.tick<5&&h.t>=ignition.unibeam+h.tick*.105){
         const from=centerOf(a,5.82).addScaledVector(forward(a.yaw),.74);
         if(!h.tick)this.emit('beamStart',{a,pos:from});
         this.cast(a,from,h.lock,105,'unibeam',.83+.11*h.tick,.14);
         a.recoilTime=.09;h.tick++
      }
      if(u>=1)a.recovery=.17
    }else if(h.kind==='cannon'||h.kind==='ult'){
      const tar=active(target)?target:null;
      if(h.kind==='cannon'){
        // Lock the predicted line early. A dodge after the tell defeats the rail shot.
        if(h.t<.405&&tar&&canAim(a,tar))h.lock.copy(centerOf(tar,4.3)).addScaledVector(tar.v,.22);
        if(!h.tick&&h.t>=.735){
           const from=this.muzzle(a),dir=h.lock.clone().sub(from).normalize();
           const end=from.clone().addScaledVector(dir,218);
           const wall=this.coverHit(from,end,.55);
           let screen=wall.t,defender;
           for(const q of this.opponents(a)){
              const t=fieldHit(q,from,end);
              if(t<screen){screen=t;defender=q}
           }
           if(defender){end.lerpVectors(from,end,screen);if(defender.awake)psiBlock(this,defender,a,end,dir,'rail');else absorb(this,defender,end,518)}
           else if(wall.cover){end.lerpVectors(from,end,wall.t);this.damageCover(wall.cover,640,end,a)}
           if(this.raid){
              const hit=this.hull.trace(this,from,end,1.1);
              if(hit)this.damage(a,hit.target,518,'rail',hit.point,false,dir)
           }else for(const q of this.opponents(a)){
              if(q===defender)continue;
              const contact=actorHit(from,end,q,1.1)<=1;
              if(q.evadeWindow&&(contact||actorHit(from,end,q.dodgeOrigin,1.1)<=1))this.evade(q,a);
              if(contact)this.damage(a,q,518,'rail',centerOf(q),false,dir)
           }
           this.emit('beamStart',{a,pos:from});
           this.emit('beam',{a,from,to:end,width:1.23,duration:.245,kind:'rail'});
           torqueAt(a,from,dir,-1150);a.kick.addScaledVector(forward(a.yaw),-27);a.recoilTime=.2;h.tick=1
        }
      }else if(a.id===1){
        if(!h.tick){
           for(let i=0;i<9;i++){
              const theta=i*2.4,r=i%3===0?0:9+i*.91;
              const p=h.lock.clone().add(V(Math.cos(theta)*r,0,Math.sin(theta)*r));
              if(!this.fleet)p.y=1.6;
              this.zones.push({a,p,r:12.5,left:.71+i*.219})
           }
           h.tick=1
        }
      }else if(h.support){
         this.supportStep(a,h)
      }else if(h.t>=ignition.ult+.115*h.tick&&h.tick<8){
         if(!h.tick)this.emit('beamStart',{a,pos:centerOf(a),big:true});
         if(tar&&canAim(a,tar))h.lock.lerp(centerOf(tar,4.23).addScaledVector(tar.v,.045),.51);
         const from=this.muzzle(a);
         if(h.lock.clone().sub(from).dot(forward(a.yaw))<=0)h.lock.copy(from).addScaledVector(forward(a.yaw),150);
         this.cast(a,from,h.lock,104,'ult',1.83,.151);
         a.recoilTime=.146;a.gunSide=-1;h.tick++
      }
      if(u>=1){a.recovery=.266;a.aim=.248}
    }
    if(u>=1&&a.act===h)a.act=null
 }
 supportStep(a,h){
    // Keep the original lock unless the marked unit has been destroyed.
    if(!active(h.target))h.target=active(a.target)?a.target:this.opponents(a)[0];
    const b=h.target;
    if(b){a.target=b;h.lock.copy(centerOf(b,4.23))}
    if(!h.landed&&h.t>=landAt){
       h.landed=true;
       const pos=gunPose(a).origin;pos.y=a.p.y+.15;
       this.fleet?.sweep(this,a,pos,pos,22);
       this.emit('supplyImpact',{a,pos});
       for(const q of this.opponents(a)){
          if(q.port||redArmor(q)||(q!==b&&dist(a,q)>32)||supporting(q)||q.down)continue;
          const dir=this.retreatDirection(q,a,0);
          q.guard=false;q.act=null;q.dash=q.retreat=q.evadeWindow=q.meleeBuf=q.chain=q.comboWait=q.escapeWindow=q.brace=0;
          q.request='';q.v.set(0,13,0);q.kick.copy(dir).multiplyScalar(hori(a,q)<21?155:76);
          q.launch=q.techDelay=0;q.stun=Math.max(q.stun,.5);q.reaction=.38;q.impact={power:1.24,dir,side:1,duration:.38};
          this.emit('repulse',{a,b:q,pos:centerOf(q),dir})
       }
    }
    if(h.tick>=11||h.t<fireAt+h.tick*interval)return;
    // Keep the guaranteed lock, holding the shot through knockdown protection.
    if(charging(b)||b?.down){
       h.t=fireAt+h.tick*interval;
       a.brace=a.aim=h.len-h.t;return
    }
    const {muzzle:from,axis:dir}=gunPose(a);
    if(!h.tick)this.emit('beamStart',{a,pos:from,big:true,support:true});
    const final=h.tick===10,point=h.lock.clone();
    if(b){
       const wall=this.coverHit(centerOf(a,5),point,1.4);
       if(wall.cover?.breakable)this.damageCover(wall.cover,600,centerOf(a,5).lerp(point,wall.t),a);
    }
    fireRay(this,{a,from,to:point,kind:'ult',width:final?3.84:2.42,duration:final?.26:.105,contact:!!b},
       {target:b,point},final?440:129,dir,final,'ult',null,true);
    if(final){
       this.emit('nova',{a,pos:point,from,dir,contact:!!b});
       torqueAt(a,from,dir,-975)
    }
    a.recoilTime=.146;a.gunSide=-1;h.tick++
 }

 cast(a,from,end,dmg,type,width,duration,finish=false){
    const dir=end.clone().sub(from).normalize(),to=from.clone().addScaledVector(dir,226);
    const hit=this.collide(from,to,a.team,width*.783);
    fireRay(this,{a,from,to:hit.point,kind:type,width,duration,contact:hit.t<1},hit,dmg,dir,finish);
    return hit
 }
 updateDrones(dt){
    for(let i=this.drones.length-1;i>=0;i--){
       const d=this.drones[i],a=d.a,b=d.b;d.age+=dt;
       if(!active(a)||d.age>5.6){this.drones.splice(i,1);continue}
       if(d.kind==='wheel'){if(!stepWheel(this,d,dt))this.drones.splice(i,1);continue}
       if(d.kind==='legion'){if(!advanceSuit(this,d,dt))this.drones.splice(i,1);continue}
       if(d.age<0)continue;
       if(!active(b)||d.n===d.rounds)d.back=true;
       const ang=d.theta+(d.big?1.3:.859)*d.age;
       const radius=d.big?19.1:13.85;
       const tar=d.back?centerOf(a,5.57):centerOf(b,7+Math.sin(ang*2)*3.7+Math.max(0,1-d.age)*12).add(V(Math.sin(ang)*radius,0,Math.cos(ang)*radius));
       const dist=d.p.distanceTo(tar);
       const l=Math.min((d.big?158:126)*dt,dist*(1-Math.exp(-10*dt)));
       if(dist>.001)d.p.lerp(tar,l/dist);
       for(const c of this.cover)if(c.alive&&d.p.x>c.left&&d.p.x<c.right&&d.p.z>c.near&&d.p.z<c.far)d.p.y=Math.max(d.p.y,c.h+1.1);
       d.time=Math.max(0,d.time-dt);
       if(!d.back&&d.age>=d.fireAt+d.n*.496){
          const aim=centerOf(b,4.3).addScaledVector(b.v,.071);
          this.cast(a,d.p.clone(),aim,d.big?33:a.id===1?38:67,'drone',d.big?.45:.312,.169);
          d.n++;d.time=.119;this.emit('drone',{a,pos:d.p.clone()})
       }
       if(d.back&&dist<1.78)this.drones.splice(i,1)
    }
 }
 updateShots(dt){
   cancelBolts(this,dt);
   for(let i=this.shots.length-1;i>=0;i--){
      const s=this.shots[i];s.age+=dt;
      if(s.age>s.life){
         if(s.type==='mortar')this.blast(s.a,s.p,s.dmg,9.6,s.type);
         this.shots.splice(i,1);continue
      }
      if(s.gravity)s.v.y-=s.gravity*dt;
      if(s.type==='missile'&&s.track&&active(s.b)&&s.age>.157){
         const v=s.p.distanceTo(s.b.p),b=s.b;
         if(b.dash>0&&v<21)s.track=false;
         const dir=centerOf(b,4.13).addScaledVector(b.v,clamp(v/150,0,.201)).sub(s.p).normalize();
         s.v.lerp(dir.multiplyScalar(92),1-Math.exp(-dt*(s.age<.51?7.77:4.9)));
      }
      deflectShell(s,this.actors,dt);
      const next=s.p.clone().addScaledVector(s.v,dt);
      const hit=this.collide(s.p,next,s.a.team,s.radius);
      this.fleet?.sweep(this,s.a,s.p,hit.point,s.radius+1.25);
      for(const q of this.actors)if(q.evadeWindow&&q.team!==s.a.team&&active(q)){
         if(hit.target===q||actorHit(s.p,next,q.dodgeOrigin,s.radius)<=Math.min(1,hit.t))this.evade(q,s.a)
      }
      if(hit.t<=1){
         const explosive=s.type==='shell'||s.type==='mortar';
         if(explosive)this.blast(s.a,hit.point,s.dmg,s.type==='shell'?8:9.6,s.type,hit.target);
         else if(hit.target){
            const dealt=this.damage(s.a,hit.target,s.dmg,s.damageKind||s.type,hit.point,false,s.v);
            if(dealt&&s.volley&&!s.volley.hit){s.a.hit++;s.volley.hit=true}
         }
         if(hit.cover)this.damageCover(hit.cover,s.dmg*1.31,hit.point,s.a);
         if(!explosive&&(!hit.target||s.type==='missile'))this.emit('impact',{pos:hit.point,a:s.a,kind:s.type,voice:s.damageKind||s.type});
         this.shots.splice(i,1)
      }else s.p.copy(next)
   }
 }
 damageCover(c,dmg,pos,a){
   if(!c.alive||!c.breakable)return;
   c.hp-=dmg;
   if(c.hp<=0){c.alive=false;this.emit('collapse',{c,pos:V(c.x,c.h*.43,c.z),a})}
 }
 damage(a,b,value,kind,pos,finish=false,incoming=null,guaranteed=false,skinContact=false,emitter=a.act){
    if(!active(b)||charging(b)||b.down)return false;
    if(b.nodes&&b.awake&&kind!=='slash'&&kind!=='thrust'&&!skinContact){
       psiBlock(this,b,a,pos,incoming,kind);return false
    }
    if(!guaranteed&&b.field&&kind!=='slash'&&kind!=='thrust'){absorb(this,b,pos,value);return false}
    if(!guaranteed&&(b.inv>0||b.fall>.06))return false;
    const melee=kind==='slash'||kind==='thrust',ult=a.st?.sword&&kind==='slash'&&a.act?.over||kind==='singularity'||kind==='salvo30'||kind==='overShot'||kind==='ult'||kind==='stamp'||kind==='salvo'||kind==='legion';
    const dir=(incoming?.clone()||b.p.clone().sub(a.p)).normalize();
    const guard=!guaranteed&&b.guard&&Math.abs(wrap(Math.atan2(-dir.x,-dir.z)-b.yaw))<1.36;
    if(b.rack&&!guaranteed&&!ult&&!guard&&reflect(this,b,a,kind,value))return false;
    const sweep=melee?(a.act?.step%2?-1:1):0;
    const push=V(dir.x,0,dir.z).normalize();
    if(melee){
       if(guard)pos=centerOf(b,4.28).addScaledVector(dir,-3.6);
       else if(!skinContact)pos=pos.clone().addScaledVector(dir,-1.26);
       if(kind==='slash'&&!finish&&a.act?.style!=='stab')push.addScaledVector(right(a.yaw),-.63*sweep).normalize()
    }
    if(kind==='facts'&&a.desk?.sampleKey===b.key)value+=70*a.desk.samples;
    const parry=guard&&b.guardTime<.184;
    if(guard){
       if(parry){
          b.inv=.211;b.counter=.89;b.energy=Math.min(b.st.boost,b.energy+16);gainBurst(b,9);b.deflects++;earn(b,12);
          if(melee&&!redArmor(a)){a.stun=.539;a.act=null;a.meleeBuf=a.chain=a.comboWait=0;a.kick.addScaledVector(forward(a.yaw),-35)}
          if(b.rack)recycle(this,b);
          this.emit('parry',{a,b,pos,dir,melee,voice:kind,over:!!a.act?.over});return false
       }
       // The short blade catches the shield latch; a perfect guard above still wins.
       b.energy-=melee&&a.act?.knife?42:value*.098;
       if(b.energy<=0){b.energy=0;b.guardLock=1.423;b.guard=false;if(!redArmor(b))b.stun=.54;this.emit('break',{a,b,pos,voice:kind,over:!!a.act?.over})}
       value*=failed(b,SHIELD)?.38:.178
    }
    const armored=redArmor(b);
    const solid=!guard&&!b.brace&&b.dash<=0;
    const link=registerHit(a,b,kind,this.t,solid&&!guaranteed&&!armored);
    const limit=link?.limit&&!finish;
    if(limit)finish=true;
    value*=link?.scale??1;
    const punish=!guard&&b.broken>0;
    if(b.exposed)value*=1.15;
    if(punish)value*=1.3;
    const rear=melee&&facing(b,a)>1.88;
    if(rear)value*=a.id===2?1.35:1.14
    value*=melee?.95:ult?.86:.71;
    if(!this.watching&&!a.isPlayer&&a.team===1)value*=this.enemyDamage;
    if(b.brace>0)value*=.61;
    if(b.st.sword&&!melee&&(b.sprinting||b.dash||b.act?.catch&&b.act.t/b.act.len<.5))value*=.88;
    const ordinary=!guaranteed&&!ult&&!(melee&&a.act?.over);
    const stockShot=ordinary&&!melee&&!kind.startsWith('aux');
    if(ordinary&&!melee&&b.rack?.code.includes('S'))value*=.9;
    if(ordinary&&melee&&!guard&&a.rack?.code.includes('R'))value*=1.1;
    if(stockShot&&a.rack?.code.includes('T')&&dist(a,b)>=40)value*=1.14;
    if(b.rack&&!guaranteed&&shellActive(b))value*=.55;
    value*=amplify(a,kind)*(b.id===1&&b.awake?.7:1)*redArmorScale(b);
    value*=attackPower(a,kind)*(b.st.aptitude?.armor??1);
    // Some campaign encounters have a physical second layer. Clamp after all
    // pilot and armour multipliers, including splash and simultaneous hits.
    const amount=Math.min(b.hp-(b.stopAt||0),Math.max(1,Math.round(value)));
    if(amount<=0)return false;
    earn(a,amount*.024);earn(b,amount*.034);
    b.hp-=amount;b.received+=amount;a.dealt+=amount;
    if(a.desk&&!kind.startsWith('aux'))feedback(this,a,b,kind,moveSlot[kind]);
    const weapon=weaponName(a,kind);
    a.weaponDamage[weapon]=(a.weaponDamage[weapon]||0)+amount;
    b.flashTime=.096;b.flash=.85;if(!ult)gainBurst(a,amount*.025,kind);
    gainBurst(b,amount*.022);
    if(this.cfg.online){
       if(a.comboEnemyKey!==b.key||!(a.comboUntil>this.t)){a.comboHits=0;a.comboDamage=0}
       a.comboEnemyKey=b.key;a.comboUntil=this.t+1.51;a.comboHits++;a.comboDamage+=amount;
       a.highCombo=Math.max(a.highCombo,a.comboHits)
    }else if(a.isPlayer){
       this.hitCount++;
       if(this.comboTarget!==b){this.combo=0;this.comboDmg=0;this.comboTarget=b}
       this.comboTimer=1.51;this.combo++;this.comboDmg+=amount;
       a.highCombo=Math.max(a.highCombo,this.combo);this.score+=Math.round(amount*(1+Math.min(.5,.037*(this.combo-1))));
    }
    if(kind==='bolt')a.hit++;
    if(guaranteed&&finish&&!armored&&!supporting(b)){
       b.tech=b.techDelay=b.launch=0;
       b.dash=b.evadeWindow=b.retreat=b.brace=0;b.guard=false
    }
    if(solid&&b.hp)impactWear(this,a,b,amount,pos,dir,melee,sweep);
    const shell=kind==='shell'&&amount>=100;
    const blast=shell||kind==='xiphias'||kind==='rail'||kind==='thrust'||kind==='artillery'||kind==='mortar'&&amount>=90;
    const light=kind==='dragoon'||kind.startsWith('aux')||!!a.procNames?.[kind]||kind==='node'||kind==='drone'||kind==='vulcan'||kind==='gatling'||kind==='pellet';
    // Consecutive impacts can deal damage without renewing control loss indefinitely.
    // A clean last cut cashes out the string even if a prior cut broke poise.
    // Guard, dash, armor, active knockdown and invulnerability still win.
    const impulse=melee&&a.st.sword&&a.act?.target===b&&!b.port&&!b.breed;
    // Grace stops crossfire and new openers, not the next real contact
    // of an uninterrupted, finite blade string on the same opponent.
    const returning=kind==='slash'&&a.act?.step>0&&a.act.target===b&&!a.act.over&&b.escapeWindow>0;
    const continuing=b.stun>0&&b.meleeSource===a&&(impulse&&b.impulseHold>0||returning);
    // The missile prelude can break poise just before the core or the
    // collapse. Neither stage may be suppressed by that recovery grace.
    const bird=a.st?.pt30&&!b.port&&!b.breed;
    const core=bird&&kind==='singularity';
    const overCut=bird&&melee&&a.act?.over&&a.act.target===b;
    const stagger=solid&&!armored&&(!b.strainGrace||core||overCut||continuing||limit||melee&&finish&&!b.breed)&&!assistHit(kind);
    if(stagger&&!b.armorBreak){
       const factor=melee ? .67 : light ? .82 : blast ? 1.18 : 1.14;
       const pry=melee&&a.act?.knife&&a.act.step===1?b.st.stability*.5:0;
       b.heat=Math.min(b.st.stability,b.heat+amount*factor+pry);
       b.strainHold=.39
    }
    const broken=!!(stagger&&!finish&&!b.armorBreak&&b.heat>=b.st.stability&&b.hp);
    const openingTime=stagger&&!finish&&!broken&&!blast?opening(b,link,dist(a,b),amount):0;
    if(link?.slot&&a.target===b&&canPilot(a)&&!a.reload&&
       (link.slot==='K'||link.slot==='E'||link.slot==='R'||a.st.sword&&(link.slot==='L'||link.slot==='knife')))a.cd=Math.min(a.cd,.064);
    const gravityTime=bird&&stagger&&!finish ? gravityStun(emitter,b,kind) : 0;
    const heavy=finish||broken||blast||core||a.act?.style==='counter'&&melee;
    const stage=a.act?.step||0;
    const bladePower=finish?1.63:broken?1.4:heavy?1.27:(a.id===1?1.2:a.id===2?.94:1.06)+stage*.085;
    const power=guard?.18:armored||b.brace?.15:melee?bladePower:finish?1.45:broken?1.22:heavy?1.08:openingTime?.68:light?.16:clamp(amount/180,.19,.6);
    const hold=impulse&&stagger&&!finish?impulseHold(a):0;
    const flinch=melee&&!finish?(overCut?.34:hold||bladeFlinch(a)):0;
    const duration=(guard||b.brace) ? .14 : finish ? .44 : core ? .46 : broken ? .40 :
       melee ? Math.max(flinch+.025,a.id===2?.263:.338) : heavy ? .40 : openingTime ? Math.max(.2,openingTime) : light ? .09 : .16;
    if(!armored&&(!b.reaction||power>=b.impact.power||b.reaction<b.impact.duration*.6)){
       b.impact={power,dir:push,side:sweep||Math.sign(dir.dot(right(b.yaw)))||1,broken,duration,cut:melee&&solid,finish};
       b.reaction=duration
    }
    if(!armored&&(stagger||guard))torqueAt(b,pos,push,(guard?.32:1)*(finish?1170:melee?710:heavy?490:210)*power);
    const pause=!armored&&melee&&(stagger||guard)?impactPause(a,guard,finish,broken,heavy):0;
    this.emit('damage',{a,b,pos,amount,kind,guard,finish,broken,heavy,power,dir,sweep,rear,punish,limit:!!limit,
       ...(melee?{pause,form:a.act?.form,style:a.act?.style,stage,knife:!!a.act?.knife,assault:!!a.act?.assault,over:!!a.act?.over}:null)});
    if(pause)stopPair(a,b,pause);
    else if(stagger&&heavy)stopActor(b,broken?.042:.025);
    if(!b.hp){
       a.kills++;b.deaths++;b.dead=true;b.sprinting=false;b.act=null;b.guard=false;b.v.set(0,0,0);b.respawn=0;
       if(this.armada)b.respawn=6;
       else if(this.training)b.respawn=1.691;
       else if(this.reserves[b.team]>0){this.reserves[b.team]--;b.respawn=2.62}
       this.emit('kill',{a,b,voice:kind,cleaved:!!(melee&&a.act?.form==='cleave'&&!guard),over:!!a.act?.over,pos:centerOf(b),respawn:b.respawn});
       if(a.isPlayer)this.score+=500;this.fatalTarget=b;return true
    }
    if(a.rack||b.rack)afterHit(this,a,b,amount,melee,guard,pos,ordinary,stockShot);
    if(stagger||(solid&&!armored&&finish&&guaranteed)){
       if(finish||melee||broken||blast||openingTime||gravityTime){
          b.chain=b.meleeBuf=b.comboWait=0;
          if(b.request!=='dash')b.request=''
       }
       if(melee){
          b.meleeSource=a;b.impulseHold=hold;b.escapeWindow=hold?0:.38;
          if(b.request==='dash')b.inputGrace=.32
       }
       const oldStun=b.stun;
       const force=clamp(Math.sqrt(55/massProperties(b).mass*250/b.st.stability),.78,1.24);
       if(finish){
          clearLinks(b);
          knockDown(this,b,push,force,melee);
          if(melee&&b.down&&a.act?.form==='cleave'){
             b.kick.multiplyScalar(.32);b.v.y=this.fleet?-19:b.p.y>b.ground+.2?-36:5;
             this.emit('plunge',{a,b,pos})
          }else if(melee&&b.down&&!this.fleet&&b.airborne&&b.p.y>2&&a.airborne){
             b.v.y=-Math.max(24,b.p.y*2.5);
             this.emit('plunge',{a,b,pos})
          }
       }else if(broken||blast||melee||openingTime||gravityTime){
          if(core)b.escapeWindow=b.launch=b.techDelay=0;
          // A short ranged flinch still leaves the second clean J eligible.
          if(openingTime>rifleFlinch||gravityTime&&kind==='salvo30')b.linkRest=1.48;
          if(broken){
             b.broken=b.st.breakTime;b.armorBreak=1.37;b.heat=0
          }
          const stun=broken ? b.st.breakTime : melee&&a.act?.assault&&!stage ? .24 : blast ? .40 : openingTime||flinch;
          b.stun=Math.max(b.stun,stun,gravityTime,hold);
          const kick=melee?(broken?21:heavy?19:(a.id===1?17:a.id===2?11:14)+stage*1.8):18;
          // Keep the twin pistol opener inside the 32 m rush envelope.
          const recoil=blast?30:bird&&kind==='overShot'?2:openingTime||gravityTime?5:kick;
          b.kick.copy(push).multiplyScalar(force*recoil);b.act=null;
          if(shell||kind==='rail'){
             b.launch=b.stun;b.techDelay=.18;b.v.y=Math.max(b.v.y,14)
          }
          b.pressure+=b.stun-oldStun;b.pressureWait=.55;
          if(b.pressure>=.49){b.strainGrace=b.stun+.24;b.pressure=0}
       }else if(!b.hitCD){
          b.kick.addScaledVector(push,force*4.5*power);b.hitCD=.095
       }
       if(melee&&!hold)b.escapeWindow=Math.max(b.escapeWindow,b.stun)
    }
    return true
 }
 brain(a,dt){
    const b=a.target,o=a.bot,t=this.t;
    if(this.training&&this.dummy!==2)o.pilot=false;
    if(!active(b)||this.training&&this.dummy===0)return {};
    if(this.training&&this.dummy===3){
       // A repeatable live string. No scripted damage, teleport or forced hit.
       if(a.act?.kind==='slash'){
          if(a.act.heavy||a.act.blocked)o.nextCut=t+2.58;
          return {meleeTap:a.act.connected&&!a.act.heavy&&!a.act.blocked}
       }
       if(t<(o.nextCut??.86)||b.down||b.inv||a.stun||a.hot||facing(a,b)>.58)return {};
       const high=b.p.y-a.p.y;
       if(dist(a,b)>a.st.reach-.5||Math.abs(high)>5)return {z:hori(a,b)>7?1:0,up:high>3,down:high< -3};
       return {meleeTap:true}
    }
    if(this.training&&this.dummy===1)return {x:Math.cos(t*.86)*.83,z:clamp((dist(a,b)-43)/12,-.55,.55),up:Math.sin(t*1.39)>.74};
    if(!this.mission)return pilotCommand(this,a);
    // Scripted campaign waves are timed against carrier attacks and flight
    // replays. Keep their original input cadence and seeded random sequence.
    const rand=this.rand;
    const diff=this.combatRank,hard=!this.watching&&a.team===0?1:diff;
    if(facing(a,b)>1.28){
       o.think=t+.075;o.cmd={};return {z:.16}
    }
    if(t<o.think){
       const c={...o.cmd};c.dash=c.meleeTap=c.ult=c.sub=c.ex=false;return c
    }
    const d=dist(a,b),dxy=hori(a,b),clear=this.line(a,b);
    const c={};
    o.think=t+[.219,.132,.086][hard]*(.86+rand()*.41);
    if(t>o.switchAt&&(this.mode===1||(this.watching&&this.cfg.watch==='ffa'))){this.findTarget(a);o.switchAt=t+1.96+rand()*3.2}
    if(t>o.strategy){
       o.direction=rand()<.5?1:-1;o.strategy=t+1.28+rand()*2.06;
       o.aggressive=rand()<[.27,.018,.63,.19,.24,.39,.39][a.id]||d>128;
       o.dest=o.aggressive?8:[48,76,17,59,43,33,37][a.id]+(rand()-.5)*21;
       if(rand()<.516&&a.energy>42)o.flight=t+.51+rand()*.86
    }
    const edge=this.edge||EDGE,offX=a.p.x/edge,offZ=a.p.z/edge;
    const r=right(a.yaw);
    if(Math.max(Math.abs(offX),Math.abs(offZ))>.795){
       const k=r.x*offX+r.z*offZ;
       if(Math.abs(k)>.16)o.direction=-Math.sign(k)
    }
    c.x=o.direction*(d<22?.45:clear?.83:1);
    c.z=clamp((d-o.dest)/18,-.8,1);
    if(!clear){c.z=1;c.x*=.56;if(a.energy>21)o.flight=t+.55}
    if(o.aggressive&&d<24){c.x*=.22;c.z=1}
    if(a.energy>22&&!a.hot&&(o.flight>t&&a.alt<28||b.p.y-a.p.y>11&&dxy<64))c.up=true;
    if(this.fleet){
       const delta=b.p.y+Math.sin(t*1.2+a.key)*7-a.p.y;
       c.up=delta>4&&a.energy>18;c.down=delta< -4
    }else if(a.alt>29||a.energy<18&&a.p.y>5)c.down=true;
    const threat=this.shots.some(s=>s.a.team!==a.team&&s.p.distanceToSquared(a.p)<32**2&&s.v.dot(a.p.clone().sub(s.p))>0);
    const rushed=striking(b)&&facing(b,a)<.95&&d<23;
    const zone=this.zones.some(z=>z.a.team!==a.team&&z.left<.49&&z.p.distanceTo(a.p)<z.r);
    if(a.id===1&&d<25){c.z=-1;c.x*=.5}
    if(zone)c.z=1;
    const danger=zone||threat||rushed||b.act?.kind==='collapse'||b.act?.kind==='gravity'||b.act?.kind==='ult'||b.act?.kind==='cannon';
    if(danger&&t>o.sinceDash&&rand()<(rushed?[.16,.48,.74]:[.086,.32,.53])[hard]){
       if(a.energy>19&&!a.dashCD&&rand()<.59){
          c.dash=true;c.x=o.direction;c.z=rushed?-.58:.042;o.sinceDash=t+.65+rand()*.74
       }else if(a.energy>15){o.guardTo=t+.25+rand()*.346;o.sinceDash=t+.72}
    }
    if(t<o.guardTo&&a.energy>6)c.block=true;
    if(!danger&&a.energy>54&&d>46&&t>o.sinceDash&&rand()<.089){
       c.dash=true;o.sinceDash=t+1.1;c.z=.81;c.x*=.75
    }
    if(t>o.rest){
       if(clear&&d<a.st.range-.93&&t>[1.45,1.09,.67][hard]){
          if(t>o.volley)o.volley=t+[.52,.85,1.02][hard]+rand()*.41;
          c.fire=true;
          if(o.volley-t<.187)o.rest=t+[1.21,.88,.57][hard]+rand()*.66
       }else if(!clear&&d>28)c.fire=rand()<.29;
    }
    const punish=a.counter||b.stun||b.recovery||facing(b,a)>1.77;
    const follow=striking(a)&&a.act.connected&&a.act.t/a.act.len>.32;
    if(clear&&!c.dash&&!c.block&&!b.guard&&d<a.st.reach&&a.energy>=a.st.cost&&
       (follow||punish||!a.act&&!rushed&&rand()<[.11,.27,.48][hard])){
       c.melee=true;c.meleeTap=true
    }
    if(a.nodes&&danger&&a.bank>45&&!a.field&&a.nodes[0].state!=='guard'&&t>o.skill){c.block=c.sub=true;o.skill=t+1.5}
    if(t>o.skill&&d<138){
       if(a.gauge>=100&&(clear||a.nodes)&&(a.id!==2||d<38)){c.ult=true;o.skill=t+1.06}
       else if(!a.sub&&d>(a.id===2?14:24)&&(clear||a.id!==2)){c.sub=true;o.skill=t+1.2+rand()}
       else if(!a.ex&&clear&&(a.id===1?d>22:a.id===2?d<42:a.nodes?d>23:a.st.pt30?d<96:d<34)){c.ex=true;o.skill=t+.69}
       else o.skill=t+.31
    }
    if(a.mag<a.st.mag*.34&&d>a.st.range*.71)c.reload=true;
    if(a.id===2&&!a.ex&&d>9&&d<32&&b.guard&&clear)c.ex=true;
    if(b.down||b.fall>.236||b.inv>.32){c.fire=c.melee=c.meleeTap=c.ult=c.ex=false;c.z*=.52}
    if(b.down)c.sub=false;
    o.cmd={...c};return c
 }
 respawn(a){
   if(!a.isPlayer&&!this.mission)a.bot=newBrain(this.rand);
   resetSprint(a);resetAwakening(a,this.training);restore(a);resetRack(a);a.down=a.techDown=null;
   if(a.desk){a.desk.version=1;a.desk.samples=0}
   a.respawn=0;a.dead=false;a.spin=0;a.meleeHeld=false;a.hp=a.max;a.request='';a.gauge=this.training?100:Math.max(36,a.gauge);
   if(a.st.pt30)a.cutGauge=this.training?100:Math.max(36,a.cutGauge);
   a.energy=a.st.boost;a.mag=a.st.mag;a.heat=0;a.guard=false;a.act=null;a.chain=0;
   const id=a.id;
   for(const k of timers)a[k]=0;
    if(id===3)resetArray(a);
    if(a.st.sf)freedom.resetFreedom(a);
    if(a.st.sword||a.st.dragon)a.rail=a.headGun=a.gatling=0;
   if(this.training){
      const at=this.watching?this.actors[0]:this.player;
      if(this.cfg.drill!=null){
         const d=[7,24,72,24][this.cfg.drill]||24;
         const extra=this.actors.indexOf(a)-1;
         a.p.set(extra>0?(extra===1?-12:12):0,this.fleet?32:0,extra>0?19:a===at?-d/2:d/2);
         this.constrain(a,a.p.clone())
      }
      else if(a===at){a.p.set(0,0,-21)}
      else{a.p.copy(at.p).addScaledVector(forward(at.yaw),33);a.p.x=clamp(a.p.x,-84,84);a.p.z=clamp(a.p.z,-84,84);a.p.y=0;this.constrain(a,a.p.clone())}
   }else{
      const z=a.team===0?-1:1;
      a.p.set(2+16*(this.actors.filter(b=>b.team===a.team).indexOf(a)),16,76*z)
   }
   a.inv=this.training?.41:1.64;
   a.v.setScalar(0);a.kick.setScalar(0);if(this.fleet)a.p.y=a.alt=32;a.airborne=a.p.y>1;
   this.findTarget(a);if(a.target)a.yaw=Math.atan2(a.target.p.x-a.p.x,a.target.p.z-a.p.z);
   initMotion(a);
   this.emit('respawn',{a,pos:centerOf(a)})
 }
 teamScore(team){
   let value=this.reserves[team];
   for(const a of this.actors)if(a.team===team)value+=a.respawn>0?1:a.dead?0:Math.max(0,a.hp/a.max);
   if(this.mode!==1)return value;
   const {blue,red}=sizes(this.cfg);
   return value/((team?red:blue)+(this.initialReserves?.[team]??2))
 }
 checkWatchResult(){
   const live=this.actors.filter(active);
   for(const a of live)if(!active(a.target))this.findTarget(a);
   if(!active(this.player)&&live.length)this.player=live.find(a=>a.team===this.player.team)||live[0];
   const timeout=this.timeLeft<=0;
   if(!timeout&&this.reserves.filter((_,team)=>this.actors.some(a=>a.team===team&&(active(a)||a.respawn>0))).length>1)return;
   const scores=this.reserves.map((_,team)=>this.teamScore(team));
   const high=Math.max(...scores),leaders=scores.flatMap((n,i)=>Math.abs(high-n)<1e-9?[i]:[]);
   const winner=leaders.length===1?leaders[0]:null;
   this.result={winner,draw:winner===null,timeout,t:this.t};
   this.emit('end',{result:this.result})
 }
 checkResult(){
   if(this.training||this.result)return;
   if(this.watching)return this.checkWatchResult();
   const any=team=>this.actors.some(a=>a.team===team&&(active(a)||a.respawn>0));
   const alive=any(0),enemies=any(1);
   if(!this.cfg.online&&this.mode===1&&alive&&this.player.dead&&this.player.respawn<=0){
      const mate=this.living(0)[0];
      if(mate){
         this.transferTo(mate)
      }
   }
   if(!alive||!enemies||this.timeLeft<=0){
     const delta=this.teamScore(0)-this.teamScore(1),tie=Math.abs(delta)<1e-9;
     const win=alive&&(!enemies||!tie&&delta>0);
     this.result=this.resultStats(win);
     if(tie)this.result.draw=true;
     if(this.cfg.online)this.result.winner=tie?null:win?0:1;
     this.emit('end',{result:this.result})
   }
 }
 resultStats(win){
    const friends=this.actors.filter(a=>a.team===0),sum=k=>friends.reduce((acc,a)=>acc+a[k],0);
    return {win,timeout:this.timeLeft<=0,t:this.t,score:this.score,kills:sum('kills'),damage:sum('dealt'),weapons:weaponResults(friends),taken:sum('received'),accuracy:sum('shots')?Math.round(sum('hit')/sum('shots')*100):0,combo:Math.max(...friends.map(a=>a.highCombo)),wave:this.wave,parries:sum('deflects')}
 }
}
