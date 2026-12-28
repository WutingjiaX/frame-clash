import { missilePairs, rifleAt, coreAt, coreTick, bladeRifleAt } from './thirtyTiming.js';
import {ignition,fireRay} from './beamClash.js';
import {poleOver,cleave} from './impulseForm.js';
import {redArmor} from './awakening.js';
import {focusPoint,broken,WEAPON} from './wear.js';
import {V,PI,clamp,sat} from './common.js';
import {centerOf,forward,right,canAim} from './simulation/rules.js';

const alive=a=>a&&!a.dead&&a.hp>0;
const mount=(a,side,y,z)=>centerOf(a,y).addScaledVector(right(a.yaw),side).addScaledVector(forward(a.yaw),z);
const sight=b=>centerOf(b,4.2);

const wellLife=.85,crossAt=1.016;

// Durations are floors, never additive. Ordinary shots obey the shared
// opening/pressure budgets. A direct core hit lasts until its own collapse.
export function gravityStun(h,b,kind){
 if(kind==='singularity')return wellLife+1/60;
 if(b.armorBreak)return 0;
 // The flanking discs share their parent's damage name. Only the gun
 // volleys bridge into the next hit, leaving the mid-sequence dodge gap.
 if(kind==='gravity'&&h?.kind==='gravity'){
    if(h.tick<2)return .26;
    if(h.tick===2&&h.t>=crossAt)return .36
 }
 if(kind==='wheel')return .19;
 if(kind==='overShot'&&h?.kind==='overdriveCut')return .46;
 if(b.stun||b.linkRest)return 0;
 if(kind==='salvo30')return .16;
 return kind==='bolt' ? .14 : 0
}

export function photon(sim,a,b,from,damage){
 const aim=broken(a,WEAPON)?sim.aimAt(a,b,from,Infinity):focusPoint(a,b,4.2).sub(from).normalize(),hit=sim.collide(from,from.clone().addScaledVector(aim,a.st.range),a.team,.31);
 fireRay(sim,{a,from,to:hit.point,kind:'photon',width:.343,duration:.102},hit,damage,aim,false,'bolt');
 sim.emit('shoot',{a,pos:from.clone()})
}
export function wheel(sim,a,b,kind='wheel'){
 // A matched pair shares one damage award per pass. Either blade may
 // connect if cover intercepts its partner. Retask in-flight blades in place.
 const struck=[];
 for(const wing of [-1,1]){
   const current=sim.drones.find(d=>d.kind==='wheel'&&d.a===a&&d.wing===wing);
   const p=current?current.p.clone():mount(a,wing*(a.st.sword?1.6:3.65),a.st.sword?6.8:8.2,a.st.sword?-2:-1);
   const d={kind:'wheel',source:kind,a,b,p,wing,struck,start:p.clone(),age:0,n:0,passes:a.st.sword?2:kind==='wheel'?3:2,back:false,travel:0};
   if(current)Object.assign(current,d);
   else sim.drones.push({...d,key:++sim.lastID})
 }
}
export function wheelPoint(d,travel,p){
 const u=sat(travel/d.time),v=sat((travel-d.time)/.132);
 p.lerpVectors(d.start,d.aim,u).addScaledVector(d.side,Math.sin(u*PI)*Math.min(11,d.time*32));
 if(v)p.lerpVectors(d.aim,d.end,v);
 return v
}
export function stepWheel(sim,d,dt){
 const {a,b,p}=d;
 if(!alive(b)||d.back){
    d.back=true;const home=mount(a,d.wing*(a.st.sword?1.6:2.75),7,a.st.sword?-2:-1);
    p.lerp(home,Math.min(1,dt*159/Math.max(.01,p.distanceTo(home))));
    return p.distanceTo(home)>.56
 }
 if(d.age<.20+(d.wing>0?.068:0))return true;
 if(!d.travel){
   d.start=p.clone();d.aim=sight(b);d.aim.y+=.62*d.wing;
   const range=p.distanceTo(d.aim);
   d.aim.addScaledVector(b.v,clamp(range/196,0,.32));
   const dir=d.aim.clone().sub(p).normalize();
   d.side=V(-dir.z,.29,dir.x).normalize().multiplyScalar(d.wing*(d.n%2?-1:1));
   d.end=d.aim.clone().addScaledVector(dir,10).addScaledVector(d.side,4);
   d.end.y=Math.max(1.8,d.end.y);
   d.time=clamp(range/149,.13,1.56);d.hit=false
 }
 d.travel+=dt;
 const prev=p.clone();
 const v=wheelPoint(d,d.travel,p);
 const hit=sim.collide(prev,p,a.team,1.21);
 if(hit.cover){d.back=true;p.copy(hit.point);sim.emit('impact',{a,pos:p.clone(),kind:'wheel'});return true}
 if(hit.target&&!d.hit){
   d.hit=true;
   if(!d.struck[d.n]&&sim.damage(a,hit.target,a.st.sword?118:d.source==='wheel'?135:82,d.source,hit.point,false,p.clone().sub(prev)))d.struck[d.n]=true
 }
 if(v>=1){d.n++;d.travel=0;d.back=d.n>=d.passes}
 return true
}
export function startGravity(a,b){
 a.act={kind:'gravity',len:1.59,t:0,target:b,tick:0,lock:sight(b)};
 a.aim=1.54
}
function pair(sim,a,to,side,power,kind,width){
 const shoulder=a.act?.kind==='collapse'||a.act?.kind==='overdriveCut';
 let from=mount(a,side*(kind==='gravity'&&width>.6?.5:1.68),shoulder?6.84:4.99,2.18);
 if(sim.coverHit(centerOf(a),from,.22).cover)from=centerOf(a);
 sim.cast(a,from,to,power,kind,width,.158);
 a.gunSide=side;a.recoilTime=.151
}
export function beginFinisher(sim,a,b,sword){
 a.aim=sword?.335:1.63;a.guard=false;a.guardBuffer=0;a.meleeBuf=a.chain=a.comboWait=0;
 a.act={kind:sword?'overdriveCut':'collapse',len:sword?.34:2.14,t:0,target:b,lock:sight(b),tick:0};
 a.brace=sword?.31:1.24;
 sim.emit('ult',{a,pos:centerOf(a),name:a.st.moves[sword?5:4]})
}
export function rushStep(a,b,step){
 const d=a.p.distanceTo(b.p),sword=a.st.sword;
 a.act={kind:'slash',over:true,heading:a.yaw,step,heavy:step===2,t:sword?0:-clamp((d-12)/153,0,.14),
   len:(sword?[.365,.382,.64]:[.283,.27,.477])[step],catch:sword?!step||!b.retreat:d<=33&&!b.retreat,
   target:b,connected:false,style:'normal',velocity:151,side:step===1?-1:1};
 if(a.st.sword){
    const motion=step===2?cleave:a.awake?poleOver[step]:null;
    if(motion)Object.assign(a.act,motion);
    a.act.dock=step===2&&!a.awake;
    // Only the opener has a chase phase. Allow for the larger fleet arena.
    if(!step){a.act.chaseLeft=.65+d/112;a.act.bestGap=d;a.act.stalled=0}
 }
 a.attackNum++;a.aim=0;a.brace=a.act.len*.79
}
export function gravityStep(sim,a,h){
 const b=h.target,t=h.t;
 if(h.kind==='gravity'||h.kind==='overdriveCut'){
   const sword=h.kind==='overdriveCut';
   if(!alive(b)){a.act=null;return}
   if(t<(sword?.21:.81)&&canAim(a,b))h.lock.copy(sight(b)).addScaledVector(b.v,sword?0:.079);
   if(h.tick<2&&t>=(sword?bladeRifleAt[h.tick]:ignition.gravity+h.tick*.189)){
     pair(sim,a,h.lock,h.tick?1:-1,sword?112:105,sword?'overShot':'gravity',.48);
     if(++h.tick===2)wheel(sim,a,b,sword?'overShot':'gravity')
   }
   if(sword&&t>=h.len){rushStep(a,b,0);return}
   if(!sword&&h.tick===2&&t>=crossAt){
     for(const sign of [-1,1])pair(sim,a,h.lock,sign,152,'gravity',.8);
     h.tick++;a.kick.addScaledVector(forward(a.yaw),-18);sim.emit('beamStart',{a,pos:centerOf(a)})
   }
 }else{
   // The flight pack fires ten pairs before both rails swing down.
   if(h.tick<missilePairs&&t>.04+h.tick*.041){
     for(const side of [-1,1]){
        const p=mount(a,side*2.19,6.94,-1.37),v=forward(a.yaw).multiplyScalar(29).addScaledVector(right(a.yaw),side*(10+h.tick*2.36));
        v.y=9+3*(h.tick%5);
        sim.shots.push({key:++sim.lastID,a,b,p,v,type:'missile',damageKind:'salvo30',dmg:18,radius:.31,age:0,life:3.25,track:true})
     }
     h.tick++
   }
   if(t<.86&&alive(b)&&canAim(a,b))h.lock.copy(sight(b)).addScaledVector(b.v,.134);
   // Split the old shoulder damage (113 per side) between the approach
   // and the final volley. Each shot gets its own collision and line of sight.
   const barrel=h.tick-missilePairs;
   if(barrel>=0&&barrel<rifleAt.length&&t>=rifleAt[barrel]){
     pair(sim,a,h.lock,barrel===0?-1:1,72,'gravity',.58);
     a.kick.addScaledVector(forward(a.yaw),-4);
     h.tick++
   }
   if(t>=coreAt&&h.tick===coreTick){
     let from=mount(a,0,4.81,1.76);
     if(sim.coverHit(centerOf(a),from,.24).cover)from=centerOf(a);
     const hit=sim.collide(from,h.lock,a.team,.78);
     const end=hit.cover||hit.target?hit.point:h.lock.clone();
     for(const side of [-1,1])pair(sim,a,h.lock,side,41,'singularity',.78);
     sim.emit('beam',{a,from,to:end,kind:'nucleus',width:1.41,duration:.39});
     sim.emit('beamStart',{a,pos:from,big:true});a.kick.addScaledVector(forward(a.yaw),-24);
     sim.zones.push({kind:'well',key:++sim.lastID,a,p:end.clone(),left:wellLife,r:17});
     h.tick++
   }
 }
 if(t>=h.len){a.recovery=.178;a.act=null}
}
export function wellStep(sim,z,dt){
 const {a,p,r}=z;
 for(const {target:b,point} of sim.areaTargets(a,p,r,sight)){
    const delta=p.clone().sub(point),distance=delta.length();
    if(distance>r||sim.coverHit(p,point,.05).cover)continue;
    if(z.left<=0)sim.damage(a,b,1190*(1-.46*distance/r),'singularity',point,true);
    else if(!b.inv&&!b.dash&&!b.brace&&!redArmor(b)&&!b.guard&&distance>1.8)b.kick.addScaledVector(delta.normalize(),dt*122*(1-distance/r))
 }
 if(z.left<=0)sim.emit('blast',{a,pos:p.clone(),kind:'collapse',radius:r})
}
