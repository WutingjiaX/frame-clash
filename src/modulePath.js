import {T,V,clamp} from './common.js';
import {boxHit} from './simulation/rules.js';

// Only the visible trail is routed here. Damage, line of sight, projectile
// lifetime and cover destruction remain in the fixed-rate simulation.
const local=new T.Matrix4(),test=new T.Ray(),axis=V(),hit=V();
const start=V(),end=V(),middle=V(),way=V(),final=V(),nearest=V();
const offsets=[];
for(const r of [.36,.85,1.43,2.13,3.03,4.11,5.35]){
 const n=Math.ceil(r*17);
 for(let k=0;k<n;k++){
    const theta=k*2.399963,y=1-(k+.5)*2/n,side=Math.sqrt(1-y*y);
    offsets.push(V(Math.sin(theta)*side,y,Math.cos(theta)*side).multiplyScalar(r))
 }
}
function intersects(pods,part,from,to){
 const length=axis.subVectors(to,from).length();
 if(length<.001)return false;
 test.set(from,axis.multiplyScalar(1/length));
 for(const box of pods.body){
   if(box!==part.box&&test.intersectBox(box,hit)&&hit.distanceTo(from)<length-.001)return true
 }
 return false
}
function surfacePoint(port,to,wall,sight){
 // A cannon can sit well outboard of the simulation's feed point. A wall hit
 // just in front of that feed must not turn the barrel back into the pilot.
 const u=boxHit(port,sight,wall,.012);
 if(u>=0&&u<=1)return port.clone().lerp(sight,u);
 return V(clamp(to.x,wall.left,wall.right),clamp(to.y,0,wall.h),clamp(to.z,wall.near,wall.far))
}
function deflect(pods,part){
 // A tether or arc can pass around a shoulder. Favour the shortest clear path
 // near the muzzle, including a target that swept across the lock at contact.
 const r=start.distanceTo(end);
 middle.copy(start).lerp(end,Math.min(.5,3.75/Math.max(.001,r)));
 let cost=Infinity;
 for(const delta of offsets){
    way.addVectors(middle,delta);
    const d=start.distanceTo(way)+way.distanceTo(end);
    if(d>=cost||intersects(pods,part,start,way)||intersects(pods,part,way,end))continue;
    cost=d;nearest.copy(way);
    if(d-r<.12)break
 }
 return cost<Infinity
}
export function trajectory(pods,i,origin,target,wall=null,sight=null){
 const p=pods.items[i],world=pods.rig.root.matrixWorld;
 const goal=wall&&sight?surfacePoint(origin,target,wall,sight):target;
 local.copy(world).invert();
 start.copy(origin).applyMatrix4(local);
 end.copy(goal).applyMatrix4(local);
 if(!intersects(pods,p,start,end))return [origin,goal];
 if(p.id!=='C'&&deflect(pods,p))return [origin,nearest.clone().applyMatrix4(world),goal];
 // The gravity projector can seed the top of its field if a rushing
 // target pulls the centre under our own arm before deployment.
 if(p.id==='F'){
   const centre=end.clone();
   for(const height of [2.4,4.8,7.2,9.6]){
     end.copy(centre);end.y+=height;
     if(!intersects(pods,p,start,end))return [origin,end.clone().applyMatrix4(world)];
     if(deflect(pods,p))return [origin,nearest.clone().applyMatrix4(world),end.clone().applyMatrix4(world)]
   }
   end.copy(centre)
 }
 // At touching distance, a hull contact or a wall's expanded collision box
 // may lie *inside* the animated shoulder. Find the nearest exposed surface
 // of that same target. A solid penetrator always travels in a straight line.
 for(const delta of offsets){
   if(!wall&&delta.lengthSq()>2.15**2)break;
   final.addVectors(end,delta);
   if(wall){
      final.applyMatrix4(world);
      const t=boxHit(origin,final,wall,.012);
      if(t<0||t>1)continue;
      final.lerpVectors(origin,final,t).applyMatrix4(local)
   }
   if(!intersects(pods,p,start,final))return [origin,final.clone().applyMatrix4(world)]
 }
 // The muzzle is flush against the obstruction: keep its flash and the
 // impact on the other side, without drawing an impossible connecting line.
 return [origin]
}
