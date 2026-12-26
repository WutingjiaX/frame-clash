import {SIEGE} from './content/roster.js';
import {tickRate} from './simulation/clock.js';
import {clamp} from './common.js';
import {fireAt} from './support.js';

// The same ignition times drive the weapons and the near-simultaneous
// comparison. Only the first pulse can bring an opponent's shot forward.
export const ignition={gravity:.29,calidus:.37,unibeam:.45,ult:.561,burst:1.46};
function firstPulse(a){
 const h=a.act;
 if(!h||h.tick||a.hitStop||a.down||a.stun||a.dead||a.beamBind||a.id===SIEGE)return Infinity;
 const time=h.support?fireAt:a.st.sf&&h.kind==='ult'?ignition.burst:ignition[h.kind];
 return time==null?Infinity:time-h.t
}
function alignPulse(sim,a,dt){
 const b=a.act?.target;
 if(!b||b.act?.target!==a||a.team===b.team||a.act.support)return;
 const left=firstPulse(a);
 if(!Number.isFinite(left)||left<=dt||left>dt+3/tickRate)return;
 const other=firstPulse(b);
 if(other<=dt&&other>=0&&left-other<=3/tickRate+1e-7&&sim.line(a,b))a.act.t+=left-dt*.98
}

// Only the main emitter can contest a stream. Other barrels, funnels, shells,
// splash damage and area effects retain their own targets and damage clocks.
const sustained={calidus:3,unibeam:2.8,gravity:3.6,ult:5};
const pulses={bolt:1,photon:1,shieldBeam:1.25,charged:1.6,longRifle:1.65};
function strength(e){
 if(e.kind==='ult'&&e.a.st.sf&&e.index!==4)return 0;
 if(e.kind==='ult'&&e.a.nodes)return 10;
 return sustained[e.kind]||pulses[e.kind]||0
}
function apply(sim,r){
 const {beam:e,hit,damage,dir,kind,last,after}=r;
 if(hit.target&&sim.damage(e.a,hit.target,damage,kind,hit.point,last,dir,r.guaranteed,false,r.emitter))after?.(hit.target);
 if(hit.cover)sim.damageCover(hit.cover,damage,hit.point,e.a);
 sim.emit('beam',e)
}
// A ray describes an already traced shot. Collect opposing fire before a
// stagger can delete the other pilot's attack in this same simulation tick.
export function fireRay(sim,beam,hit,damage,dir,last=false,kind=beam.kind,after,guaranteed=false){
 const r={beam,hit,damage,dir,last,kind,after,guaranteed,power:strength(beam)};
 const b=hit.target;
 // Preserve ordinary first-hit timing when the other side has no beam
 // winding up. Photons and breath can fire immediately without an action.
 if(!sim.rayFrame||!b||b.port||b.breed||(!r.power&&beam.kind!=='ult')||
    (!sustained[b.act?.kind]&&!b.st?.pt30&&!b.st?.dragon&&!b.st?.sf&&
     !(b.nodes&&(b.charge||beam.kind==='shieldBeam'))))return apply(sim,r);
 if(kind==='gravity'&&beam.a.act?.kind==='gravity'){
    // The weapon advances its tick before the two-sided pass. Preserve
    // which pulse actually fired for the twin guns' stagger rules.
    const {tick,t}=beam.a.act;
    r.emitter={kind,tick,t}
 }
 sim.rayFrame.push(r)
}
function rendezvous(x,y){
 const e=x.beam,f=y.beam;
 if(e.a.team===f.a.team||x.hit.target!==f.a||y.hit.target!==e.a)return;
 const v=f.from.clone().sub(e.from),gap=v.length();
 if(gap<7||x.dir.dot(y.dir)>-.91||x.dir.dot(v)<gap*.94||y.dir.dot(v)>-gap*.94)return;
 const p=e.from.clone().addScaledVector(x.dir,gap*.5);
 const q=f.from.clone().addScaledVector(y.dir,gap*.5);
 // The two steerable twin mounts can each converge by their 1.68 m
 // shoulder offset. Restrict this allowance to actual tracking barrels.
 const span=(x.kind==='gravity'?1.68:0)+(y.kind==='gravity'?1.68:0);
 if(p.distanceTo(q)>1.5+span+e.width+f.width||
    e.from.distanceTo(e.to)<gap*.45||f.from.distanceTo(f.to)<gap*.45)return;
 return p.lerp(q,.5)
}
function clip(sim,r,pos){
 r.spent=true;
 sim.emit('beam',{...r.beam,to:pos.clone(),contact:false,duration:.11,clipped:true})
}
function repel(f,rival,force){
 // Keep the other twelve channels of a full burst alive.
 if(f.act?.kind==='ult'&&f.st.sf)f.act.coreLost=true;
 else{
    f.act=null;f.brace=0;f.aim=Math.min(f.aim,.15);
    f.recovery=Math.max(f.recovery,.22)
 }
 f.kick.addScaledVector(f.p.clone().sub(rival.p).normalize(),force)
}
function meet(sim,x,y,pos){
 const a=x.beam.a,b=y.beam.a;
 if(x.guaranteed&&y.guaranteed)return;
 const difference=x.power-y.power;
 const winner=Math.abs(difference)>.25?(difference>0?a:b):null;
 const instant=x.guaranteed||y.guaranteed||!sustained[x.kind]||!sustained[y.kind];
 if(instant){
    if(a!==winner)clip(sim,x,pos);
    if(b!==winner)clip(sim,y,pos);
    if(x.guaranteed&&sustained[y.kind])repel(b,a,14);
    if(y.guaranteed&&sustained[x.kind])repel(a,b,14)
 }else{
    for(const r of [x,y]){
       const e=r.beam,f=e.a;
       f.beamBind={foe:r.hit.target,kind:e.kind,index:e.index,color:e.color,width:e.width,
          origin:e.from.clone().sub(f.p),point:pos.clone(),start:sim.t,winner,damage:r.damage,last:r.last};
       clip(sim,r,pos)
    }
 }
 sim.emit('beamClash',{a,b,pos,instant,winner,dir:x.dir,voice:x.kind})
}
function valid(a){
 return !a.dead&&!a.down&&!a.stun&&a.act?.kind===a.beamBind?.kind
}
function finish(sim,a,b,interrupted){
 const lock=a.beamBind,{winner,point:pos}=lock;
 const state=winner?.beamBind;
 for(const f of [a,b]){
    const h=f.act;
    f.beamBind=null;
    if(interrupted||f===winner||!h)continue;
    repel(f,f===a?b:a,winner?14:8)
 }
 sim.emit('beamBreak',{a,b,pos,interrupted:!!interrupted,winner:interrupted?null:winner,dir:b.p.clone().sub(a.p).normalize()});
 if(!winner||interrupted)return;
 // Only the winning pulse breaks through. Trace again so a new obstacle,
 // a third pilot or a destroyed target cannot be bypassed.
 const from=winner.p.clone().add(state.origin),to=state.foe.p.clone();to.y+=4.1;
 const dir=to.clone().sub(from).normalize(),hit=sim.collide(from,to,winner.team,state.width*.72);
 const {kind,width,index,color}=state;
 apply(sim,{beam:{a:winner,from,to:hit.point,kind,width,index,color,duration:.16,contact:!!hit.target},
   hit,damage:state.damage,kind,dir,last:state.last})
}
export function advanceBeams(sim,dt){
 for(const a of sim.actors){
    const lock=a.beamBind;
    if(!lock){
       if(a.act)alignPulse(sim,a,dt);
       continue
    }
    const b=lock.foe,other=b.beamBind;
    if(other?.foe!==a){a.beamBind=null;continue}
    if(a.key>b.key)continue;
    const p=a.p.clone().add(lock.origin),q=b.p.clone().add(other.origin);
    const interrupted=!valid(a)||!valid(b)||!!sim.coverHit(p,q,.22).cover;
    const u=clamp((sim.t-lock.start)/.4,0,1);
    const gain=lock.winner?(lock.winner===a?1:-1)*.39*u*u:0;
    lock.point.copy(p).lerp(q,.5+gain+.018*Math.sin(u*Math.PI*6));
    other.point.copy(lock.point);
    if(interrupted||u>=1-1e-7)finish(sim,a,b,interrupted)
 }
}
export function settleBeams(sim){
 const rays=sim.rayFrame;sim.rayFrame=null;
 if(!rays.length)return;
 // Match the most powerful emitter first. Stable keys break multi-way ties
 // only when a single pilot could join two different contests.
 const active=rays.filter(r=>r.power).sort((x,y)=>y.power-x.power||x.beam.a.key-y.beam.a.key);
 for(let i=0;i<active.length;i++){
    const x=active[i],a=x.beam.a;
    if(x.spent||a.beamBind)continue;
    for(let j=i+1;j<active.length;j++){
       const y=active[j];
       if(y.spent||y.beam.a.beamBind)continue;
       const p=rendezvous(x,y);
       if(p){meet(sim,x,y,p);break}
    }
 }
 for(const r of rays){
    if(r.spent)continue;
    const lock=r.beam.a.beamBind;
    if(lock&&r.power&&lock.kind===r.kind)clip(sim,r,lock.point);
    else apply(sim,r)
 }
}

// Swept relative motion avoids tunnelling between two fast rifle bolts.
// Intercept only in open space and before either projectile's first solid hit.
export function cancelBolts(sim,dt){
 const bolts=sim.shots.filter(s=>s.type==='bolt'&&s.v.lengthSq()>1&&s.age+dt<=s.life);
 if(bolts.length<2)return;
 const hits=[];
 for(let i=0;i<bolts.length;i++)for(let j=0;j<i;j++){
    const a=bolts[i],b=bolts[j];
    if(a.a.team===b.a.team||a.v.dot(b.v)>-.988*a.v.length()*b.v.length())continue;
    const v=a.v.clone().sub(b.v),d=b.p.clone().sub(a.p);
    const t=clamp(d.dot(v)/v.lengthSq(),0,dt);
    // Only simultaneous, head-on bolts have overlapping muzzle sheaths.
    // Staggered shots need an actual body-to-body collision.
    const tolerance=Math.abs(a.age-b.age)<=1/60?1.28:0;
    if(d.addScaledVector(v,-t).lengthSq()>(a.radius+b.radius+tolerance)**2)continue;
    const p=a.p.clone().addScaledVector(a.v,t),q=b.p.clone().addScaledVector(b.v,t);
    if(sim.collide(a.p,p,a.a.team,a.radius).t<=1||sim.collide(b.p,q,b.a.team,b.radius).t<=1)continue;
    hits.push({a,b,t,pos:p.lerp(q,.5)})
 }
 if(!hits.length)return;
 const gone=new Set();
 for(const {a,b,pos} of hits.sort((a,b)=>a.t-b.t)){
    if(gone.has(a)||gone.has(b))continue;
    gone.add(a);gone.add(b);
    sim.emit('beamClash',{a:a.a,b:b.a,pos,instant:true,dir:a.v.clone().normalize(),voice:'bolt'})
 }
 for(let i=sim.shots.length-1;i>=0;i--)if(gone.has(sim.shots[i]))sim.shots.splice(i,1)
}
