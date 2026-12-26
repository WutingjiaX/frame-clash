import {T,V,clamp} from './common.js';
import {EDGE} from './layout.js';
import {R,physicsReady} from './rapier.js';
import {massProperties,lastPosition,torqueAt} from './dynamics.js';

// The server and offline sim use the same stateless Rapier queries. Keep
// pilots upright, with walkable roofs and no restitution against a wall.
const zero=V(),identity=new T.Quaternion(),skin=.0025;
const bodyRadius=1.64,spacing=4.23;
let body,pilot;
physicsReady(api=>{
 body=new api.Capsule(2.18,bodyRadius);
 pilot=new api.Capsule(2.1,spacing/2)
});
const cache=new WeakMap();
function wall(c){
   let shape=cache.get(c);
   if(!shape){
      const {left,right,near,far}=c;
      // Lateral sweep in a vertical prism. Feet resolve support separately,
      // so tapping the curved end of the capsule never launches the pilot.
      shape={p:V((left+right)/2,0,(near+far)/2),box:new R.Cuboid((right-left)/2,16,(far-near)/2)};
      cache.set(c,shape)
   }
   return shape
}
function project(v,n){
   const d=v.dot(n);if(d<0)v.addScaledVector(n,-d)
}
function stopAt(a,n){
   const speed=-a.v.dot(n)-a.kick.dot(n);
   if(speed>23){
      const point=a.p.clone().addScaledVector(n,-bodyRadius);point.y+=2.6;
      torqueAt(a,point,n,Math.min(speed,100)*massProperties(a).mass*.18)
   }
   project(a.v,n);project(a.kick,n)
}
function flat(n){
   return V(Math.abs(n.x)<.001?0:n.x,0,Math.abs(n.z)<.001?0:n.z).normalize()
}
export function sweepCover(a,prev,cover){
   const p=a.p,r=bodyRadius+skin;
   a.ground=0;
   let from=null,move=null;
   for(let i=0;i<4;i++){
      let first=1,normal=null,push=0;
      const old=from||prev;
      const minX=Math.min(old.x,p.x)-r,maxX=Math.max(old.x,p.x)+r;
      const minZ=Math.min(old.z,p.z)-r,maxZ=Math.max(old.z,p.z)+r;
      for(const c of cover){
         if(!c.alive||maxX<c.left||minX>c.right||maxZ<c.near||minZ>c.far)continue;
         if(prev.y>=c.h+.183-.15||p.y>=c.h+.183-.066)continue;
         if(!from){from=V(prev.x,0,prev.z);move=V(p.x-prev.x,0,p.z-prev.z)}
         const {box,p:center}=wall(c);
         const pen=body.contactShape(from,identity,box,center,identity,0);
         if(pen&&pen.distance<-.00001){
            normal=flat(pen.normal2);first=0;push=-pen.distance;break
         }
         if(move.lengthSq()<1e-12)continue;
         const hit=body.castShape(from,identity,move,box,center,identity,zero,0,first,true);
         if(!hit)continue;
         const n=flat(hit.normal2);
         if(n.dot(move)>=-1e-7)continue;
         first=clamp(hit.time_of_impact,0,first);normal=n
      }
      if(!normal)break;
      from.addScaledVector(move,first).addScaledVector(normal,skin+push);
      move.multiplyScalar(1-first);project(move,normal);stopAt(a,normal);
      p.x=from.x+move.x;p.z=from.z+move.z
   }
   for(const k of ['x','z'])if(Math.abs(p[k])>EDGE){
      const s=Math.sign(p[k]);p[k]=s*EDGE;
      if(a.v[k]*s>0)a.v[k]=0;if(a.kick[k]*s>0)a.kick[k]=0
   }
   for(const c of cover){
      if(!c.alive||p.x<c.left-.875||p.x>c.right+.875||p.z<c.near-.875||p.z>c.far+.875)continue;
      const top=c.h+.183;
      if(prev.y>=top-.15||p.y>=top-.066)a.ground=Math.max(a.ground,top)
   }
}

function inverse(a){return a.hitStop||a.act?.support||a.deck>=0&&a.latch<1?0:1/massProperties(a).mass}
function exchange(a,b,n,ia,ib,key){
   const closing=b[key].dot(n)-a[key].dot(n);
   if(closing<=0)return;
   const impulse=closing/(ia+ib);
   a[key].addScaledVector(n,impulse*ia);
   b[key].addScaledVector(n,-impulse*ib)
}
// Sweep both pilots in their relative frame. If they start in contact,
// solve the remaining overlap on the shortest axis. The normal stays
// horizontal so pilots retain altitude control in a crowded brawl.
export function resolvePair(sim,a,b){
   const p=lastPosition(a),q=lastPosition(b),ap=a.p,bp=b.p;
   if(Math.min(p.x,ap.x)>Math.max(q.x,bp.x)+spacing||Math.min(q.x,bp.x)>Math.max(p.x,ap.x)+spacing||
      Math.min(p.z,ap.z)>Math.max(q.z,bp.z)+spacing||Math.min(q.z,bp.z)>Math.max(p.z,ap.z)+spacing||
      Math.abs(ap.y-bp.y)>6)return;
   const ia=inverse(a),ib=inverse(b);
   if(!ia&&!ib)return;
   const da=ap.clone().sub(p),db=bp.clone().sub(q);
   const delta=da.clone().sub(db);
   let normal=null,depth=0;
   if(delta.lengthSq()>.0001&&p.distanceToSquared(q)>spacing**2){
      const h=pilot.castShape(p,identity,da,pilot,q,identity,db,0,1,true);
      if(h&&h.time_of_impact>0){
         normal=flat(h.normal2);depth=-delta.dot(normal)*(1-h.time_of_impact)
      }
   }
   if(depth<1e-6){
      const h=pilot.contactShape(ap,identity,pilot,bp,identity,0);
      const axis=V(ap.x-bp.x,0,ap.z-bp.z),d=axis.length();
      if(d<.25){
         // Deeply coincident capsules have no unique separating normal.
         // Project the two rounded ends onto the horizontal plane.
         normal=d>1e-6?axis.divideScalar(d):V(a.key<b.key?-1:1,0,0);
         depth=Math.sqrt(spacing**2-Math.max(0,Math.abs(ap.y-bp.y)-4.2)**2)-d
      }else{
         if(!h||h.distance>=0)return;
         normal=flat(h.normal2);
         depth=-h.distance/Math.max(.65,Math.hypot(h.normal2.x,h.normal2.z))
      }
   }
   const pa=ap.clone(),pb=bp.clone(),perMass=(depth+skin)/(ia+ib);
   if(ia){ap.addScaledVector(normal,perMass*ia);sim.constrain(a,pa)}
   if(ib){bp.addScaledVector(normal,-perMass*ib);sim.constrain(b,pb)}
   // If one body was pinned against a wall, let the unobstructed one
   // make up the remaining separation instead of squeezing into it.
   const lossA=perMass*ia-(ap.x-pa.x)*normal.x-(ap.z-pa.z)*normal.z;
   const lossB=perMass*ib+(bp.x-pb.x)*normal.x+(bp.z-pb.z)*normal.z;
   if(lossA>skin&&ib){const x=bp.clone();bp.addScaledVector(normal,-lossA);sim.constrain(b,x)}
   if(lossB>skin&&ia){const x=ap.clone();ap.addScaledVector(normal,lossB);sim.constrain(a,x)}
   // Transfer residual momentum without applying another hit or stun.
   exchange(a,b,normal,ia,ib,'v');
   exchange(a,b,normal,ia,ib,'kick')
}
