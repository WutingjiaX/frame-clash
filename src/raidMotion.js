import {V,UP,clamp,wrap,angleLerp} from './common.js';
import {EDGE} from './layout.js';
import {chargeTime,drawingScale} from './raidData.js';

// A foot stays in world space until it is lifted, even while turning.
function rest(s,i,yaw=s.heading){
 const [width,,depth]=s.spec.ankle;
 const p=V(i?width:-width,0,depth).multiplyScalar(drawingScale*s.spec.scale).applyAxisAngle(UP,yaw);
 return p.add(s.origin).setY(0)
}
export function initWalk(s){
 s.feet=[0,1].map(i=>({p:rest(s,i),yaw:s.heading}));
 s.walk={v:V(),wish:V(),turn:0,focus:0,side:s.seed&2?1:-1,change:4,rethink:0,step:null,nextFoot:0}
}

// Prefer the current flank. Sample a short arc around blocked routes so a
// retreat can turn into a sidestep instead of pushing against the same wall.
function steer(s,angle,speed){
 const {walk:w,spec,origin}=s;
 const reach=6+speed,edge=EDGE-spec.clearance;
 let best=-Infinity;
 for(const k of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
    const yaw=angle+k*w.side*Math.PI/6;
    const dir=V(Math.sin(yaw),0,Math.cos(yaw));
    const to=origin.clone().addScaledVector(dir,reach);
    const wall=s.coverHit(origin,to,spec.clearance);
    let space=Math.min(1,wall.t);
    for(const axis of ['x','z'])if(Math.abs(to[axis])>edge)
       space=Math.min(space,(Math.sign(to[axis])*edge-origin[axis])/(to[axis]-origin[axis]));
    const score=2.5*space+Math.cos(yaw-angle)+.33*dir.dot(w.v)/spec.speed;
    if(score>best){best=score;w.wish.copy(dir).multiplyScalar(speed*clamp(space*2,0,1))}
    if(!k&&space===1)break
 }
}
function plan(s,live){
 const {walk:w,spec,origin,t}=s;
 let target,cost=Infinity;
 for(const a of live){
    // Do not spin between pilots at nearly identical ranges.
    const d=Math.hypot(a.p.x-origin.x,a.p.z-origin.z)-(w.focus===a.key?10:0);
    if(d<cost){cost=d;target=a}
 }
 w.focus=target.key;
 const x=target.p.x-origin.x,z=target.p.z-origin.z,d=Math.hypot(x,z);
 const bearing=d>.5?Math.atan2(x,z):s.heading;
 if(t>=w.change){w.side*=-1;w.change=t+(s.cfg.boss?5.6:4.2)}
 // Mk-II closes for the waist emitters. Destroy keeps a firing lane and
 // backs out earlier. Both become more aggressive as their armour fails.
 const forward=clamp((d-spec.range+4*(s.phase-1))/16,-.86,1);
 const side=w.side*(spec.flank+.58*(1-Math.abs(forward)));
 const speed=spec.speed*(s.parts[4].dead?.58:1)*(1+.07*(s.phase-1));
 steer(s,bearing+Math.atan2(side,forward),speed*Math.min(1,Math.hypot(side,forward)));
 w.rethink=t+.1
}

function stepFeet(s,dt,braced){
 const {walk:w,feet,spec}=s;
 if(!w.step){
    const i=w.nextFoot;
    const moving=w.v.lengthSq()>.25||Math.abs(w.turn)>.09;
    if(!moving&&feet[i].p.distanceToSquared(rest(s,i))<.04){
       if(feet[1-i].p.distanceToSquared(rest(s,1-i))<.04)return;
       w.nextFoot=1-i
    }
    const foot=feet[w.nextFoot];
    w.step={i:w.nextFoot,from:foot.p.clone(),yaw:foot.yaw,u:0};
    w.nextFoot=1-w.nextFoot
 }
 const step=w.step,foot=feet[step.i];
 const duration=braced?.32:spec.stepTime;
 const u=step.u=Math.min(1,step.u+dt/duration),f=u*u*(3-2*u);
 const lead=braced?0:duration*.5,yaw=s.heading+lead*w.turn;
 const goal=rest(s,step.i,yaw).addScaledVector(w.v,lead);
 // The chassis can be interrupted in mid-stride. Do not snap the raised
 // foot to a new destination when the lead velocity drops to zero.
 if(!step.to){step.to=goal;step.facing=yaw}
 else{
    step.to.add(goal.sub(step.to).clampLength(0,dt*15));
    step.facing+=clamp(wrap(yaw-step.facing),-dt*1.8,dt*1.8)
 }
 const to=step.to,travel=step.from.distanceTo(to);
 foot.p.lerpVectors(step.from,to,f);
 foot.p.y=16*u*u*(1-u)*(1-u)*Math.min(spec.lift,travel*.38);
 foot.yaw=angleLerp(step.yaw,step.facing,f);
 if(u===1){
    if(travel>1.4)s.emit('raidStep',{pos:foot.p.clone(),heavy:!!s.cfg.boss});
    w.step=null
 }
}

export function moveRaid(s,live,dt){
 if(dt<=0)return;
 const {walk:w,origin,spec,t}=s;
 const braced=!live.length||t<s.stagger||s.burstAt!=null&&t-s.burstAt<chargeTime+.42;
 if(braced){
    w.v.set(0,0,0);w.turn=0;w.rethink=0
 }else{
    let target=live.find(a=>a.key===w.focus);
    if(!target||t>=w.rethink){plan(s,live);target=live.find(a=>a.key===w.focus)}
    const x=target.p.x-origin.x,z=target.p.z-origin.z;
    const error=Math.hypot(x,z)>.5?wrap(Math.atan2(x,z)-s.heading):0;
    const turn=clamp(error*3,-spec.turnRate,spec.turnRate);
    w.turn+=clamp(turn-w.turn,-3*dt,3*dt);
    s.heading+=w.turn*dt;
    const wish=w.wish.clone().multiplyScalar(1-.55*clamp(Math.abs(error)-.7,0,1));
    w.v.add(wish.sub(w.v).clampLength(0,spec.speed*2.5*dt));
    const to=origin.clone().addScaledVector(w.v,dt);
    const edge=EDGE-spec.clearance;
    to.x=clamp(to.x,-edge,edge);to.z=clamp(to.z,-edge,edge);
    if(!s.coverHit(origin,to,spec.clearance).cover){
       w.v.subVectors(to,origin).divideScalar(dt);
       origin.copy(to)
    }else{w.v.set(0,0,0);w.rethink=0}
 }
 stepFeet(s,dt,braced);
 if(!braced){
    // Lower the chassis into foot contact, then rise as the free leg lifts.
    const lift=Math.max(s.feet[0].p.y,s.feet[1].p.y)/spec.lift;
    const dip=clamp(w.v.length()/spec.speed,0,1)*(.2*lift-.44);
    origin.y+=clamp(dip-origin.y,-1.3*dt,1.3*dt)
 }
}
