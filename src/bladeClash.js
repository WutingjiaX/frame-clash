import {MARK42,CLERK,SIEGE} from './content/roster.js';
import {tickRate} from './simulation/clock.js';
import {V,clamp} from './common.js';
import {spinWindow} from './impulseForm.js';
import {edgeAt} from './strike.js';
import {contactPhase} from './melee.js';
import {massProperties} from './dynamics.js';
import {redArmor} from './awakening.js';

// Compare contact times on one simulation clock, before either actor advances.
// An established combo, a backstab or a dagger cannot be converted into a bind.
const windowSeconds=3/tickRate;
function candidate(a,dt){
 const h=a.act;
 if(!h||a.dead||a.down||a.stun||a.hitStop||a.guard||a.inv||h.chaseLeft||h.connected||
    h.knife||h.dragon!=null||!(h.kind==='slash'||h.kind==='thrust'))return;
 const phase=contactPhase(h),axis=V(Math.sin(a.yaw),0,Math.cos(a.yaw));
 if(h.spin){
    // The joined wheel enters contact before the usual peak. Sample both
    // physical ends, and only consider the one currently sweeping forward.
    const t=h.t+dt,offset=t/h.len-phase;
    if(offset<spinWindow.start||offset>spinWindow.end)return;
    const front=edgeAt(a,h,offset),rear=edgeAt(a,h,offset,true);
    const edge=front.tip.clone().sub(rear.tip).dot(axis)>0?front:rear;
    return {a,h,left:dt,t,axis,edge}
 }
 const t=phase*h.len,left=t-h.t;
 if(left<0||left>dt+windowSeconds)return;
 return {a,h,left,t,axis,edge:edgeAt(a,h,0)}
}

// Project a shared crossing point onto the two real baked blades. Both wrists
// must be able to catch it during the final part of their wind-up.
function projection(edge,p){
 const v=edge.tip.clone().sub(edge.base);
 const f=p.clone().sub(edge.base).dot(v)/Math.max(.0001,v.lengthSq());
 return edge.base.clone().addScaledVector(v,clamp(f,.12,.96))
}
function canCatch({edge,a},p){
 const d=p.clone().sub(edge.base),blade=edge.tip.clone().sub(edge.base);
 if(a.id===MARK42||a.id===CLERK)return d.length()<1.7;
 // At point blank an overhand cut can already have passed the other
 // wrist on the baked contact frame. Catch that stroke just above its grip.
 return d.length()<=blade.length()+.28&&(d.length()<2.35||d.dot(blade)>.38*d.length()*blade.length())
}
function crossing(x,y,sim,dt){
 const {a,axis}=x,b=y.a;
 if(a.team===b.team||Math.min(x.left,y.left)>dt||Math.abs(x.left-y.left)>windowSeconds+1e-7)return;
 const delta=b.p.clone().sub(a.p),gap=delta.length();
 if(gap>16||gap<.01||Math.abs(delta.y)>3.5||axis.dot(delta)<gap*.75||
    y.axis.dot(delta)>-gap*.75||axis.dot(y.axis)>-.65||!sim.line(a,b))return;
 const mid=a.p.clone().lerp(b.p,.5);mid.y+=4.65;
 const p=projection(x.edge,mid),q=projection(y.edge,mid);
 if(x.h.spin&&p.distanceTo(mid)>1.16||y.h.spin&&q.distanceTo(mid)>1.16)return;
 p.lerp(q,.5).lerp(mid,.36);
 if(gap<5)p.y+=.52;
 if(!canCatch(x,p)||!canCatch(y,p))return;
 return {x,y,p,gap}
}
function weight({a,h,axis}){
 const speed=clamp(a.v.dot(axis),0,76);
 return (h.form?2.3:h.over?2:h.heavy?1.6:h.assault||h.kind==='thrust'?.95:0)
   +(a.id===SIEGE?.85:0)+(massProperties(a).mass-60)*.011+speed*.012+.48*a.sprint
}
function engage(sim,{x,y,p}){
 const a=x.a,b=y.a;
 const repeat=a.lastClashKey===b.key&&b.lastClashKey===a.key&&sim.t-a.lastClashAt<1.2;
 const heavy=!repeat&&[x,y].some(({a,h})=>h.form||h.heavy||h.over||h.kind==='thrust'||h.assault||a.id===SIEGE);
 const duration=heavy?41/tickRate:.10;
 const diff=heavy?weight(x)-weight(y):0;
 const winner=Math.abs(diff)>.64?(diff>0?a:b):null;
 for(const {a:f,h,t} of [x,y]){
    const foe=f===a?b:a;
    f.lastClashAt=sim.t;f.lastClashKey=foe.key;
    f.bladeBind={foe,point:p.clone(),duration,heavy,repeat,winner,breaks:Math.abs(diff)>1.75};
    h.t=t;h.aimVector=p.clone().sub(f.p);h.queued=0;
    f.hitStop=duration;f.stopGrace=.075;f.kick.setScalar(0);f.v.setScalar(0);
    f.meleeBuf=f.chain=f.comboWait=f.pursueTime=f.dashCD=0;
    f.recovery=.32;f.bindTime=repeat?0:.30
 }
 sim.emit('clash',{a,b,pos:p,heavy,repeat,voice:x.h.kind==='thrust'?'thrust':'slash',over:!!x.h.over})
}
function release(sim,a,b,bind){
 const interrupted=a.dead||b.dead||a.down||b.down||!a.act||!b.act||a.stun||b.stun;
 const {winner,heavy,repeat,breaks}=bind;
 for(const f of [a,b]){
    const rival=f===a?b:a;
    f.bladeBind=null;f.hitStop=0;f.bindTime=0;
    if(f.dead||f.down||!f.act||f.stun)continue;
    f.act=null;f.brace=0;
    if(interrupted){f.recovery=.08;continue}
    const win=winner===f,lose=winner&&!win;
    const force=repeat?119:win?7:lose?(breaks?78:49):heavy?37:24;
    f.kick.subVectors(f.p,rival.p).normalize().multiplyScalar(force);
    f.recovery=repeat?.39:win?.06:lose?.43:.32;
    if(lose&&!redArmor(f))f.stun=breaks?.32:.17;
    if(repeat){
       f.pursuitLock=.64;f.meleeBuf=0;
       if(f.contactInput)delete f.contactInput.meleeTap
    }else if(!lose)f.bindTime=.30
 }
 if(!interrupted)sim.emit('unbind',{a,b,pos:bind.point,heavy,repeat,winner,breaks,voice:'slash'})
}
export function bladeClashes(sim,dt){
 const ready=[];
 for(const a of sim.actors){
    const lock=a.bladeBind;
    if(lock){
       const b=lock.foe;
       if(!a.hitStop||!a.act||!b.act||a.dead||b.dead||a.down||b.down||a.stun||b.stun)
          release(sim,a,b,lock);
       continue
    }
    const x=candidate(a,dt);
    if(x)ready.push(x)
 }
 if(ready.length<2)return;
 ready.sort((x,y)=>x.a.key-y.a.key);
 const pairs=[];
 for(let i=0;i<ready.length;i++)for(let j=i+1;j<ready.length;j++){
    const pair=crossing(ready[i],ready[j],sim,dt);
    if(pair)pairs.push(pair)
 }
 for(const pair of pairs.sort((l,r)=>l.gap-r.gap)){
    if(!pair.x.a.bladeBind&&!pair.y.a.bladeBind)engage(sim,pair)
 }
}
