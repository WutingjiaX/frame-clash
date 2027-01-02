import {ZETA} from './content/roster.js';
import {SI,RX0,WATARU,V,clamp,wrap,sat} from './common.js';
import {broken,DRIVE,LEGS} from './wear.js';

// Game-scale tonnes, metres, seconds. [mass, COM height, COM fore/aft,
// radius of gyration in yaw, forward acceleration, braking, lift acceleration].
// A rack contributes its own mass and parallel-axis inertia, not its point cost.
const hulls=[
   [56,4.26,-.26,1.84,420,495,486],
   [92,3.91,-.41,2.28,248,320,338],
   [38,4.12,-.15,1.47,685,918,701],
   [65,4.68,-.61,2.03,515,585,552],
   [45,4.04,-.13,1.55,586,720,626],
   [41,3.62,-.24,1.67,494,565,557],
   [60,4.53,-.66,1.93,550,650,594],
   [52,4.19,.12,1.78,460,515,490],
   [54,4.46,-.59,1.84,596,765,641]
];
hulls[WATARU]=[58,3.94,-.33,1.86,535,671,598];
hulls[ZETA]=[55,4.39,-.46,1.75,598,739,639];
hulls[RX0]=[61,4.72,-.29,1.89,548,635,597];
hulls[SI]=[71,4.32,-.53,1.95,539,674,591];
const payload={A:1.9,B:2.8,C:3.6,D:1.4,E:1.2,F:2.6,G:2.3,H:1.5,I:1.7,J:1,K:.8,L:1.6,M:.7,N:.6,O:2.4,
   P:.9,Q:1.3,R:.8,S:2.8,T:.7,U:1.9,V:1.6,W:1.1,X:1.3,Y:1.5,Z:1.8};
const mounts=[[-2.45,5.38,-1.25],[2.45,5.38,-1.25],[0,5.96,-2.4]];
const fitted=new WeakMap();
export function massProperties(a){
   const code=a.rack?.code||'000',old=fitted.get(a);
   if(old?.id===a.id&&old.code===code)return old;
   const [dry,y,z,radius,launch,brake,lift]=hulls[a.id];
   const com=V(0,dry*y,dry*z),yaw=dry*radius**2;
   let mass=dry;
   for(let i=0;i<3;i++){
      const m=payload[code[i]]||0;
      mass+=m;
      const [x,y,z]=mounts[i];com.x+=x*m;com.y+=y*m;com.z+=z*m
   }
   com.divideScalar(mass);
   const inertia=V(dry*5.41,yaw,dry*5.95);
   function offset(m,x,y,z){
      x=(x-com.x)**2;y=(y-com.y)**2;z=(z-com.z)**2;
      inertia.x+=m*(y+z);inertia.y+=m*(z+x);inertia.z+=m*(x+y)
   }
   offset(dry,0,y,z);
   for(let i=0;i<3;i++)if(payload[code[i]])offset(payload[code[i]],...mounts[i]);
   const spec={id:a.id,code,mass,com,inertia,dry,yaw,drive:launch*dry,brake:brake*dry,lift:lift*dry};
   fitted.set(a,spec);return spec
}

// Only display state crosses the wire. Per-step scratch vectors and angular
// momentum belong to the authoritative simulation, not to the network pose.
const local=new WeakMap();
export function initMotion(a){
   a.motion={velocity:V(),thrust:V(),tilt:V(),support:V(),braking:0,compression:0};
   local.set(a,{prev:a.p.clone(),omega:V(),suspension:0,oldVy:0,skip:false});
}
export function beginStep(a){
   const cache=local.get(a);
   cache.prev.copy(a.p);cache.oldVy=a.v.y;cache.skip=!!a.hitStop;
   if(!cache.skip){
      a.motion.thrust.setScalar(0);a.motion.braking=0;
      a.motion.support.setScalar(0)
   }
}
export function lastPosition(a){return local.get(a)?.prev||a.p}
export function resetPosition(a){
   const data=local.get(a);
   if(data){data.prev.copy(a.p);data.oldVy=a.v.y;a.motion.velocity.setScalar(0)}
}
function efficiency(a){
   return (broken(a,DRIVE)?.81:1)*(a.hot?.88:1)
}
export function steer(a,error,authority,dt){
   if(!authority){a.spin=0;return}
   const p=massProperties(a),st=a.st;
   const cap=st.turn*authority;
   // A high moment of inertia costs both spin-up and stopping torque.
   const torque=st.accel*p.yaw*efficiency(a);
   const alpha=torque/p.inertia.y;
   const stop=Math.sqrt(2*alpha*Math.abs(error));
   const want=Math.sign(error)*Math.min(cap,stop,Math.abs(error)*15);
   const change=clamp(want-a.spin,-alpha*dt,alpha*dt);
   a.spin=clamp(a.spin+change,-st.turn,st.turn);
   a.yaw=wrap(a.yaw+a.spin*dt)
}

// Each nozzle bank caps force in chassis space. Scripted maneuvers keep their
// timed velocity envelopes and use separate high-output jets. Impact momentum
// is stored in kick; automatic braking cannot erase it on the next input.
export function drive(a,goal,dt,ease,locked,strike,space){
   const p=massProperties(a),m=a.motion,v=a.v,old=local.get(a);
   const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
   const dx=goal.x-v.x,dz=goal.z-v.z;
   const longitudinal=dx*s+dz*c,side=dx*c-dz*s;
   const vf=v.x*s+v.z*c,vs=v.x*c-v.z*s;
   const braking=vf*longitudinal+vs*side<-.1;
   const boost=!!(a.dash||a.crossTime||a.tech||a.retreat||strike||a.act?.support);
   let fx,fz;
   if(locked||boost){
      const rate=1-Math.exp(-ease*dt);
      fx=side*rate;fz=longitudinal*rate
   }else{
      const output=efficiency(a)*(broken(a,LEGS)&&!a.airborne?.85:1);
      const total=output*dt/p.mass*(a.sprinting?1.69:1);
      // Beyond cruise speed, spend the residual boost in a short braking burn.
      const excess=Math.max(0,Math.hypot(vf,vs)-a.st.speed*1.13);
      const stopping=p.brake+excess*p.mass*22;
      const front=(vf*longitudinal<0?stopping:p.drive)*total;
      const lateral=(vs*side<0?stopping*.92:p.drive*.84)*total;
      const need=Math.max(1,Math.hypot(longitudinal/front,side/lateral));
      fx=side/need;fz=longitudinal/need
   }
   const x=fx*c+fz*s,z=fz*c-fx*s;
   v.x+=x;v.z+=z;
   const powered=!locked&&!a.down;
   if(powered){
      const vy=a.rising||strike||a.guard||a.act||space||a.v.y< -32?a.v.y-old.oldVy:0;
      m.thrust.set(x,vy,z).divideScalar(dt);
      m.braking=braking?sat(Math.hypot(x,z)*p.mass/(dt*p.brake)):0
   }
}
export function vertical(a,goal,dt,brake=false){
   const p=massProperties(a);
   const limit=dt*efficiency(a)*p.lift/p.mass*(brake?.76:1);
   a.v.y+=clamp(goal-a.v.y,-limit,limit)
}

// An impulse applied above or beside the centre of mass twists the chassis.
// Use its principal axes, leaving pilot aim independent of the spring return.
export function torqueAt(a,point,direction,impulse){
   const cache=local.get(a);if(!cache||a.breed)return;
   const {com,inertia}=massProperties(a);
   const c=Math.cos(a.yaw),s=Math.sin(a.yaw),x=point.x-a.p.x,z=point.z-a.p.z;
   const lever=V(x*c-z*s,point.y-a.p.y,z*c+x*s).sub(com).clampLength(0,5.2);
   const force=V(direction.x*c-direction.z*s,direction.y,direction.z*c+direction.x*s).multiplyScalar(impulse);
   cache.omega.add(lever.cross(force).divide(inertia)).clampLength(0,7.2)
}
export function loadLanding(a,speed){
   const cache=local.get(a);if(!cache)return;
   cache.suspension=clamp(speed*.32,1.6,11.6);
   a.landing=.205;a.landPower=clamp(speed/30,.31,1.24)
}
export function resolveMotion(a,dt){
   const cache=local.get(a),m=a.motion;if(!m||!cache)return;
   m.velocity.subVectors(a.p,cache.prev).divideScalar(dt);
   if(cache.skip||a.dead)return;
   const p=massProperties(a),t=m.tilt,w=cache.omega;
   const freq=17*Math.sqrt(60/p.mass);
   const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
   const acc=m.thrust,level=Math.min(p.mass/p.drive,.003);
   const pitch=clamp((acc.z*c+acc.x*s)*level,-1,1)*.19;
   const roll=clamp((acc.z*s-acc.x*c)*level,-1,1)*.205;
   const yaw=clamp(-a.spin*.041,-.15,.15);
   w.x+=((pitch-t.x)*freq**2-1.46*freq*w.x)*dt;
   w.y+=((yaw-t.y)*freq**2-1.46*freq*w.y)*dt;
   w.z+=((roll-t.z)*freq**2-1.46*freq*w.z)*dt;
   t.addScaledVector(w,dt).clampLength(0,.32);
   cache.suspension-=dt*(freq**2*m.compression+1.42*freq*cache.suspension);
   m.compression=clamp(m.compression+cache.suspension*dt,0,.44);
   if(!m.compression)cache.suspension=0
}
