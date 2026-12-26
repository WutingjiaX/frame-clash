import {tickRate} from './simulation/clock.js';
import {V,PI,clamp,wrap} from './common.js';
import {CEILING} from './layout.js';
import {clearDeck,at} from './warfleet.js';
import {loadLanding} from './dynamics.js';

const flights=new WeakMap();
function point(path,t,out){
   const {start,end,tangent,duration,early,late}=path;
   const u=1-t,k=t*t*t*(10-15*t+6*t*t),arc=(4*t*u)**3;
   out.lerpVectors(start,end,k).addScaledVector(tangent,duration*t*u*u*u*(1+3*t));
   out.y+=5*duration*t*t*t*u*(1+3*u);
   out.addScaledVector(early,arc*u).addScaledVector(late,arc*t);
   const clearance=.34*path.duration*t; // maximum vertical patrol speed
   out.y=clamp(out.y,path.floor+clearance,path.roof-clearance);
   return out
}
function valid(u,path){
   const prev=path.start.clone(),p=V();
   const steps=Math.round(path.duration*tickRate);
   for(let i=1;i<=steps;i++){
      point(path,i/steps,p);
      // Reserve 3 m/s for ship motion on longer detours.
      if(prev.distanceToSquared(p)>(179/tickRate)**2||!clearDeck(u,prev,p))return false;
      prev.copy(p)
   }
   return true
}
// Solve in the local frame of the ship, then carry the route as it patrols.
// The Hermite tangents match the launch velocity and a 5 m/s landing. The
// extra arch has zero derivative at both ends, even on a side approach.
export function chart(a,u){
   const start=a.p.clone().sub(u.p),end=at(u,18.9,6.5,15).sub(u.p);
   const tangent=a.v.clone().add(a.kick).sub(u.v).clampLength(0,68);
   const gap=start.distanceTo(end),h=clamp(6+gap*.13+(end.y-start.y)*.18,4,19);
   const path={start,end,tangent,pitch:a.pitch,floor:-u.p.y,roof:CEILING-u.p.y,duration:Math.max(87,Math.ceil(gap*tickRate/76))/tickRate,
      early:V(0,h,0),late:V(0,h,0),yaw:a.yaw,turn:wrap((u.face>0?PI:0)-a.yaw)};
   if(!valid(u,path)){
      // Pick a bow, flank or high pass. A belly approach needs to clear
      // the silhouette before climbing. Never pull a pilot through a hull.
      let ok=false;
      const lead=V(start.x,0,start.z*.45).normalize();
      if(!lead.lengthSq())lead.x=u.face;
      const sides=[V(0,1,0),V(u.face,.22,0),lead,V(0,0,u.face),V(0,0,-u.face),V(-u.face,0,0),
         V(u.face,-.74,0),V(-u.face,-.74,0),V(0,-1,0),V(u.face,-1,0),V(-u.face,-1,0)];
      route:for(const brake of [false,true]){
         if(brake)tangent.setScalar(0);
         for(const radius of [10,20,32,45,63,88]){
            for(const side of sides){
               path.early.copy(side).multiplyScalar(radius*1.88);
               path.late.set(u.face*radius*.44,h+radius*.66,0);
               if(start.y<0)path.early.y-=radius*.50;
               path.duration=Math.max(87,Math.ceil((gap+radius*2.54)*tickRate/79))/tickRate;
               if(valid(u,path)){ok=true;break route}
            }
         }
      }
      // From the slot beneath the port hangar, clear the keel first,
      // then swing around the starboard deck before climbing to the pad.
      if(!ok){
         tangent.setScalar(0);
         outer:for(const x of [-.28,0,.28])for(const z of [0,1,-1]){
            path.early.set(x*u.face,-1,z*u.face).multiplyScalar(41*u.size);
            path.late.set(53*u.face,0,16*z*u.face).multiplyScalar(u.size);
            path.duration=Math.ceil((gap+102*u.size)*tickRate/75)/tickRate;
            if(valid(u,path)){ok=true;break outer}
         }
      }
      if(!ok)return false
   }
   flights.set(a,path);
   return true
}
export function clearFlight(a){flights.delete(a)}
export function approachDeck(sim,a,u,dt){
   const path=flights.get(a);
   if(!path){sim.eject(a);return}
   const t=a.latch=Math.min(1,a.latch+dt/path.duration);
   const k=t*t*(3-2*t),m=a.motion;
   const old=a.p.clone(),v0=a.v.clone();
   point(path,t,a.p).add(u.p).addScaledVector(u.v,dt);
   a.v.subVectors(a.p,old).divideScalar(dt);
   m.thrust.subVectors(a.v,v0).divideScalar(dt);
   m.support.copy(u.v);
   m.braking=m.thrust.dot(a.v)<0?clamp(m.thrust.length()/480,0,1):0;
   a.yaw=wrap(path.yaw+path.turn*k);a.spin=path.turn*(6*t*(1-t))/path.duration;
   a.pitch=path.pitch*(1-k);a.dash=a.retreat=0;a.sprinting=false;
   a.speed=Math.hypot(a.v.x,a.v.z);
   a.airborne=true;a.rising=a.v.y>2;
   a.alt=Math.max(0,a.p.y-u.p.y-path.end.y);
   if(t>=1-1e-8){
      const speed=Math.max(0,u.v.y-a.v.y);
      clearFlight(a);a.latch=1;a.airborne=a.rising=false;a.ground=a.p.y;
      a.v.setScalar(0);a.speed=a.alt=a.strafe=a.forward=a.spin=0;
      loadLanding(a,speed);
      sim.emit('landing',{a,pos:a.p.clone(),speed})
   }
}
