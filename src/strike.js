import {ZETA,MARK42,CLERK,PT30} from './content/roster.js';
import {poleKey,spinWindow} from './impulseForm.js';
import {SI,SF,WATARU,RX0,T,V,UP,clamp,wrap,smoothstep} from './common.js';
import {contactPhase} from './melee.js';
import {standing} from './physics/queries.js';
import {R,physicsReady} from './rapier.js';
import paths from './strikePaths.json' with {type:'json'};

// Millimetres in chassis coordinates. Normal strikes use 2% samples;
// the joined sweep has its own longer window and a track for each blade.
const identity=new T.Quaternion(),stations=new Map();
export const stationRadius=3.65;
let hull,station,tools;
physicsReady(api=>{
   hull=new api.Capsule(standing.halfHeight,standing.radius);
   station=new api.Ball(stationRadius);
   tools=[.38,.53,.36,.38,.92,.83,.38,.38,.36].map(r=>new api.Ball(r));
   tools[ZETA]=new api.Ball(.51);
   tools[RX0]=new api.Ball(.56);
   tools[WATARU]=new api.Ball(.5);
   tools[SI]=new api.Ball(.42)
});
export const bakedSlots=[0,1,2,3,4,5,6,SF,SI,WATARU,RX0,ZETA];
const history=new WeakMap();
function clip(a,h){
   const key=h.form?poleKey(h):h.knife?h.clip:h.assault&&h.step?'scissor':h.over?'over'+h.step:h.kind==='thrust'?'thrust':h.style&&h.style!=='normal'?h.style:h.step;
   // A preview rig may inherit the stock three-hit sword before it has its own bake.
   const library=paths[bakedSlots.indexOf(a.id)]??paths[0];
   if(h.tonfa)return library['tonfa'+h.step];
   if(a.st?.dragon&&a.awake)return library['royal'+(key==='flank'&&h.side<0?'flankLeft':key)]||library[key];
   if(key==='flank'&&h.side<0)return library.flankLeft||library.flank;
   return library[key]||library[h.step]||library[0]
}
// Commit before the first live frame. Subsequent sidesteps can evade a
// cut, and changing lock never bends an already moving blade to a new foe.
function guide(a,h,phase){
   const target=h.target;
   if(!target||target.dead||phase>-.06&&h.aimVector)return;
   const delta=target.p.clone().sub(a.p),heading=h.heading??a.yaw;
   const limit=h.kind==='thrust'?.19:h.step?.47:.36;
   const angle=heading+clamp(wrap(Math.atan2(delta.x,delta.z)-heading),-limit,limit);
   const d=clamp(Math.hypot(delta.x,delta.z),4,8.9);
   h.aimVector=V(Math.sin(angle)*d,4.28+clamp(delta.y,-3,3),Math.cos(angle)*d)
}

export function edgeAt(a,h,phase,back=false){
   const table=h.spin?paths[bakedSlots.indexOf(a.id)][back?'wheelBack':'wheel']:clip(a,h);
   const u=clamp(h.spin?(phase-spinWindow.start)*spinWindow.samplesPerCycle:phase*50+5,0,table.length/6-1);
   const k=Math.min(Math.floor(u),table.length/6-2),i=k*6;
   const sample=offset=>V().fromArray(table,i+offset).lerp(V().fromArray(table,i+offset+6),u-k)
      .multiplyScalar(.001).applyAxisAngle(UP,a.yaw);
   const base=sample(0),tip=sample(3);
   if(!h.spin&&h.aimVector&&a.id!==MARK42&&a.id!==CLERK){
      const dir=tip.clone().sub(base),length=dir.length();
      const grip=a.id===PT30&&h.over&&h.heavy?length*.47/5.07:.47;
      dir.normalize();base.addScaledVector(dir,-grip);
      const weight=1-smoothstep(Math.abs(phase),.028,.161);
      dir.lerp(h.aimVector.clone().sub(base).normalize(),weight).normalize();
      base.addScaledVector(dir,grip);tip.copy(base).addScaledVector(dir,length)
   }
   return {base:base.add(a.p),tip:tip.add(a.p)}
}
export function prepareStrike(a,h,targets){
   const phase=h.t/h.len-contactPhase(h);
   if(h.spin){
      // The pole rotates freely. Steering its leading edge at the lock
      // would also steer the far end, cutting a hole in the swept arc.
      if(phase<spinWindow.start||phase>spinWindow.end)return
   }else{
      if(h.connected||phase<-.19||phase>=.168)return;
      guide(a,h,phase);
      if(phase<-.09)return
   }
   const old=history.get(h);
   const sample={...edgeAt(a,h,phase),targets:new Map()};
   if(h.spin)sample.back=edgeAt(a,h,phase,true);
   for(const q of targets)if(q.team!==a.team&&!q.dead)sample.targets.set(q,q.p.clone());
   history.set(h,sample);
   return {old:old||sample,now:sample}
}

// Sweep points along the *whole* moving edge. Spacing is smaller than its
// diameter. Split large angular changes so the tip follows the arc and
// does not cut across the inside of a rapid spin. Test both moving bodies.
export function sweepEdge(id,old,now,from,to,port=false,radius=0){
   if(radius&&!stations.has(radius))stations.set(radius,new R.Ball(radius));
   const sphere=tools[id],body=port?(stations.get(radius)||station):hull;
   const start=from.clone(),end=to.clone();
   start.y+=port?4.1:standing.center;end.y+=port?4.1:standing.center;
   const axis=old.tip.clone().sub(old.base),next=now.tip.clone().sub(now.base);
   const len=axis.length(),last=next.length();
   const steps=Math.max(1,Math.ceil(axis.angleTo(next)/.16));
   const n=Math.max(1,Math.ceil(Math.max(len,last)/.48));
   const q=new T.Quaternion().setFromUnitVectors(axis.normalize(),next.normalize());
   let root=old.base,edge=old.tip,p=start;
   const r=V(),v=V();
   for(let k=1;k<=steps;k++){
      const t=k/steps,base=old.base.clone().lerp(now.base,t);
      const tip=steps===1?now.tip:base.clone().addScaledVector(axis.clone().applyQuaternion(identity.clone().slerp(q,t)),len+(last-len)*t);
      const goal=start.clone().lerp(end,t),drift=goal.clone().sub(p);
      let first=1,contact=null;
      for(let i=0;i<=n;i++){
         r.lerpVectors(root,edge,i/n);v.lerpVectors(base,tip,i/n).sub(r);
         const hit=sphere.castShape(r,identity,v,body,p,identity,drift,0,first,true);
         if(!hit)continue;
         first=hit.time_of_impact;
         contact=p.clone().addScaledVector(drift,first).add(hit.witness2);
         if(first===0)break
      }
      if(contact)return contact;
      root=base;edge=tip;p=goal
   }
   return null
}
export function strikeContact(a,q,path){
   if(!path)return null;
   const {old,now}=path;
   const from=old.targets.get(q)||q.p;
   const contact=sweepEdge(a.id,old,now,from,q.p,!!q.port,q.meleeRadius);
   if(contact||!now.back)return contact;
   return sweepEdge(a.id,old.back,now.back,from,q.p,!!q.port,q.meleeRadius)
}

// Test the whole blade against the posed armour, not just a sphere around
// the selected weapon. Subdivide by tip travel so fast sweeps cannot skip
// narrow fingers or cannon barrels between simulation ticks.
export function raidStrike(sim,a,{old,now}){
   const radius=tools[a.id].radius,origin=a.p.clone().addScaledVector(UP,4.1);
   const travel=(p,q)=>Math.max(p.base.distanceTo(q.base),p.tip.distanceTo(q.tip));
   const distance=Math.max(travel(old,now),now.back?travel(old.back,now.back):0);
   const steps=Math.max(1,Math.ceil(distance/radius)),base=V(),tip=V();
   const trace=(p,q,t)=>{
      base.lerpVectors(p.base,q.base,t);tip.lerpVectors(p.tip,q.tip,t);
      const hit=sim.hull.trace(sim,base,tip,radius);
      if(hit&&!sim.coverHit(origin,hit.point).cover)return hit
   };
   for(let i=1;i<=steps;i++){
      const t=i/steps,first=trace(old,now,t);
      if(first)return first;
      if(now.back){
         const second=trace(old.back,now.back,t);
         if(second)return second
      }
   }
}
