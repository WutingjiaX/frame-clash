import {fireRay} from './beamClash.js';
import {focusPoint,broken,WEAPON} from './wear.js';
import {V,clamp} from './common.js';
import {redArmor} from './awakening.js';
import {startProtection} from './simulation/ultimate.js';

// Simulation owns the transformation. Both the local and network rigs derive
// their appearance from the current action, never from a presentation timer.
export const forms=['lion','king','phoenix','tiger','toryu','moon','thunder'];
export const colors={base:0xff4436,lion:0xff2032,king:0xff8b25,phoenix:0xff4c13,tiger:0x7de3ff,
   toryu:0xffdf55,moon:0x36ffe1,thunder:0xae8bff,super:0xffd85c};
export const dragonMoves=a=>a.awake?a.st.ascended:a.st.moves;
export function formOf(a){
   if(a.awake)return 'super';
   if(a.act?.dragon===7)return 'tiger';
   if(a.act?.kind==='slash')return 'king';
   return forms[a.act?.dragon]??(a.fired>0?'lion':'base')
}
export function dragonWeapon(a,kind){
   // Phoenix rounds can still be airborne after an awakening.
   if(kind==='iceShard'||kind==='gatling')return '白虎冰牙弹';
   if(kind==='fireOrb')return a.st.moves[2];
   const index={bolt:0,slash:1,royalCut:2,ice:3,royalLift:3,ult:4,thunder:6,royalSpin:6,vulcan:6}[kind];
   return index===6&&!a.awake?'冰牙雷龙拳':dragonMoves(a)[index]
}
const live=b=>b&&!b.dead&&b.hp>0;
const chest=(a,y=4.2)=>a.p.clone().add(V(0,y,0));
// Simulation and presentation sample the same beat for each repeated action.
export const volley={start:.17,period:.116,count:5};
export const flurry={start:.18,period:.167,count:4};
export const healing={start:.35,period:.29,count:3};
export const barrage={start:.32,period:.112,count:3,half:9,speed:114};
const times=[0,0,.84,.72,2.48,1.23,.8,.94];
const superTimes=[0,0,.89,.65,2.48,.92,.7];
export function invoke(sim,a,b,i){
   const len=(a.awake?superTimes:times)[i];
   a.request='';a.chain=a.comboWait=a.meleeBuf=a.fired=0;
   a.act={kind:i===4?'ult':'dragon',dragon:i,t:0,tick:0,target:b,len,lock:chest(b)};
   a.aim=len;
   if(i===4){
      startProtection(a);a.brace=len;a.v.setScalar(0);a.kick.setScalar(0)
   }else if(i===7){
      a.gatling=a.st.iceCD;
      a.fireBuf=0;
      sim.emit('ex',{a,pos:chest(a),iceCharge:true,name:dragonWeapon(a,'iceShard')})
   }else if(i===5||i===6){
      if(i===5)a.rail=a.awake?6:a.st.railCD;
      else a.headGun=a.st.thunderCD;
      sim.emit('ex',{a,pos:chest(a),rail:i===5,name:i===5?dragonMoves(a)[5]:dragonWeapon(a,'vulcan')})
   }
}
function stop(b,time){
   if(live(b)&&!b.guard&&!b.down&&!b.brace&&!b.port&&!b.breed&&!redArmor(b)){
      b.stun=Math.max(b.stun,time)
   }
}
export function shine(sim,a,b,damage){
   a.fired=.38;
   const from=chest(a,a.awake?4.47:4.36),dir=broken(a,WEAPON)?sim.aimAt(a,b,from,Infinity):focusPoint(a,b,4.2).sub(from).normalize();
   const hit=sim.collide(from,from.clone().addScaledVector(dir,a.st.range),a.team,a.awake?.48:.31);
   sim.emit('shoot',{a,pos:from.clone()});
   fireRay(sim,{a,from,to:hit.point,kind:'bolt',width:a.awake?.82:.49,duration:.21,contact:hit.t<1},
     hit,damage*(a.awake?1.32:1),dir,false,'bolt',target=>{if(!a.awake)stop(target,.29)})
}
function sweep(sim,a,radius,arc,dmg,kind,hold){
   const f=V(Math.sin(a.yaw),0,Math.cos(a.yaw));
   const origin=chest(a);
   if(sim.armada)sim.fleet.sweepArc(sim,a,origin,f,radius,arc);
   for(const {target:b,point} of sim.areaTargets(a,origin,radius,chest)){
      const dir=point.clone().sub(origin);
      if(dir.length()>radius||dir.normalize().dot(f)<arc||!sim.raid&&!sim.line(a,b))continue;
      if(sim.damage(a,b,dmg,kind,point,false,dir)){
         stop(b,hold);
         if(kind==='royalLift'&&live(b)&&!b.down&&!b.guard&&!b.brace&&!b.port&&!b.breed&&!redArmor(b)){
            b.v.y=21;b.launch=.32;b.airborne=true
         }
      }
   }
}
export const impactAt=1.78;
function descend(sim,a,h){
   let b=h.target;
   if(!live(b)&&!h.tick)b=h.target=sim.opponents(a)[0];
   if(!h.tick&&b){
      if(h.t>1.23&&h.t<impactAt){
         // A short rush carries the raised sword to contact range. Walls
         // still stop the body, the projected edge completes the lock.
         const gap=b.p.clone().sub(a.p),prev=a.p.clone();
         const delta=h.t-(h.lastT||1.23);
         const step=Math.min(260*delta,Math.max(0,gap.length()-7.5)*delta/Math.max(delta,1.7-h.t));
         a.p.addScaledVector(gap.normalize(),step);
         sim.constrain(a,prev);h.lastT=h.t
      }
      h.lock.copy(chest(b));
      a.yaw=Math.atan2(b.p.x-a.p.x,b.p.z-a.p.z);
      a.inv=Math.max(a.inv,.06);
      a.brace=h.len-h.t
   }
   if(h.tick||h.t<impactAt)return;
   // Resolve exactly once. Like Hi-Nu, wait through protected recovery,
   // keeping the original victim even after a manual lock change.
   if(b?.down){h.t=impactAt-.003;return}
   h.tick=1;
   if(!b){a.gauge=100;return}
   const from=chest(a,9),pos=h.lock.clone(),dir=pos.clone().sub(from).normalize();
   // As with rays, let both seats commit their controls for this tick
   // before resolving impact. A same-tick counter works from either seat.
   const power=a.awake?1810:1510;
   (sim.swordImpacts??=[]).push({a,b,power,pos,dir});
   sim.emit('nova',{a,from,pos,dir,contact:true});
   sim.emit('swing',{a,step:2,pos,finish:true,over:true});
   a.recoilTime=.25
}
// Anchor the fan on first release. Later rows fill its gaps rather than
// snapping to a different victim if the pilot changes locks mid-burst.
function iceVolley(sim,a,h){
   const {half,speed}=barrage, wave=h.tick++;
   const origin=chest(a,4.4);
   if(!wave)h.fan=live(h.target)?sim.aimAt(a,h.target,origin,speed,.38):h.lock.clone().sub(origin).normalize();
   sim.emit('ex',{a,pos:origin.clone(),iceWave:wave,name:dragonWeapon(a,'iceShard')});
   const forward=h.fan;
   const side=V(forward.z,0,-forward.x);
   if(side.lengthSq()<1e-6)side.set(Math.cos(a.yaw),0,-Math.sin(a.yaw));
   side.normalize();
   const up=V().crossVectors(forward,side);
   for(let j=-half;j<=half;j++){
      const lane=(j+[0,.47,-.47][wave])/half;
      const yaw=lane*(.49-.04*wave);
      const pitch=(.045+.119*Math.abs(lane))*Math.sin(j*2.4+wave*2.1);
      const v=forward.clone().addScaledVector(side,Math.tan(yaw)).addScaledVector(up,pitch).setLength(speed);
      sim.shots.push({key:++sim.lastID,a,b:h.target,p:origin.clone(),v,type:'iceShard',
         radius:.36,dmg:Math.abs(j)<=1?28:12,age:0,life:1.16,track:true})
   }
}

// Only nudge shards already near the target. At most ~4 degrees of turn
// over their whole flight. Keep velocity constant and never turn back.
export function steerIce(s,dt){
   const b=s.b;
   if(!s.track||s.age<.085||s.age>.48||!live(b))return;
   const offset=chest(b).sub(s.p);
   if(b.dash||offset.dot(s.v)<=0){s.track=false;return}
   const speed=s.v.length(),dir=offset.normalize();
   if(dir.dot(s.v)<speed*.968)return;
   const angle=Math.acos(clamp(dir.dot(s.v)/speed,-1,1));
   const fraction=Math.min(.18*dt/Math.max(.00001,angle),1);
   s.v.lerp(dir.multiplyScalar(speed),fraction).setLength(speed)
}
export function dragonAction(sim,a,h){
   const b=h.target,i=h.dragon,t=h.t,n=h.tick;
   if(i===4)descend(sim,a,h);
   else if(i===7){
      if(n<barrage.count&&t>=barrage.start+n*barrage.period)iceVolley(sim,a,h)
   }else if(i===5){
      if(a.awake){
         if(t<.78)a.inv=Math.max(a.inv,.04)
      }else if(n<healing.count&&t>=healing.start+healing.period*n){
         h.tick++;
         const total=k=>Math.round(a.max*.15*k/healing.count);
         a.hp=Math.min(a.max,a.hp+total(n+1)-total(n));
         if(h.tick===healing.count){
            a.energy=a.st.boost;a.hot=0;a.moonWard=6
         }
      }
   }else if(i===2&&!a.awake){
      if(live(b)&&n<volley.count&&t>=volley.start+n*volley.period){
         h.tick++;
         const p=chest(a,4.35),v=sim.aimAt(a,b,p,155,1);
         sim.shots.push({key:++sim.lastID,a,b,p,v:v.multiplyScalar(155),type:'bolt',damageKind:'fireOrb',radius:.64,dmg:93,age:0,life:1.1});
         sim.emit('shoot',{a,from:p.clone(),pos:p.clone(),dir:v.clone().normalize()})
      }
   }else if(i===2){
      if(n<flurry.count&&t>=flurry.start+n*flurry.period){
         h.tick++;sweep(sim,a,27,.12,149,'royalCut',.2);
         sim.emit('swing',{a,step:n%2,pos:chest(a),finish:n===3})
      }
   }else if(i===3&&a.awake){
      if(live(b)&&t<.36){
         const prev=a.p.clone(),delta=b.p.clone().sub(a.p);
         a.p.addScaledVector(delta.clone().normalize(),clamp(delta.length()-6,0,135*(t-(h.lastT||0))));
         h.lastT=t;sim.constrain(a,prev)
      }else if(!n){
         h.tick++;sweep(sim,a,15,.08,456,'royalLift',.46)
      }
   }else if(!n&&t>=.32){
      h.tick++;
      if(i===3)sweep(sim,a,38,.45,310,'ice',.59);
      else if(a.awake)sweep(sim,a,21,-1,564,'royalSpin',.36);
      else if(live(b)){
         const before=b.hp;
         const hit=sim.cast(a,chest(a,4.7),chest(b),281,'thunder',1.24,.38);
         h.lock.copy(hit.point);
         if(hit.target===b&&b.hp<before)stop(b,.73)
      }
   }
   if(h.t>=h.len&&a.act===h)a.act=null
}
