import {V,clamp,sat,smoothstep} from './common.js';

// Simulation seconds. Contact freeze is part of the flight, not extra stun.
// Only a grounded hit uses the floor sequence. A high launch can recover in air.
export const flight=.45,skid=.25,prone=.45,rise=.35;
export const recovery=skid+prone+rise,total=flight+recovery;
export const liftCost=8,gravity=80;
const turnBuffer=.26,techWindow=.75;
export const inFlight=a=>a.down&&!a.down.groundAt&&a.fall>rise+.04;
export const wakeName={stand:'原地起身',left:'左翻起身',right:'右翻起身',back:'后撤起身',lift:'推进升空'};
export function groundedPose(a){
   const d=a?.down;
   if(!d||d.space)return 0;
   const left=a.poseFall??a.fall;
   return smoothstep(d.duration-left,.19,.43)*smoothstep(left,0,rise)
}

export function knockDown(sim,b,push,force,melee){
   const duration=total-(b.hitStop||0),air=duration-recovery;
   // Invasion creatures have their own locomotion and never use pilot controls.
   const creature=!!b.breed;
   b.down=creature?null:{space:!!sim.fleet,groundAt:0,duration,move:'',side:b.impact.side||1};
   b.broken=b.heat=b.pressure=b.pressureWait=b.brake=b.landing=b.recovery=0;
   b.act=null;b.guard=b.sprinting=b.rising=false;
   b.stun=b.fall=creature?.59:duration;
   b.techDelay=.18;b.launch=creature?0:techWindow-(b.hitStop||0);
   b.escapeWindow=melee?b.launch:0;
   b.inv=b.fall+.18;b.strainGrace=b.fall+.21;
   b.kick.copy(push).multiplyScalar(84*force);
   // The integrator subtracts one tick of gravity before advancing position.
   b.v.y=creature?15:sim.fleet?10:.5*gravity*(air+1/120)
}

export function touchDown(sim,a,speed){
   const d=a.down;
   if(!inFlight(a)||d.space)return;
   d.groundAt=a.fall;
   a.launch=a.techDelay=a.escapeWindow=0;
   const dir=a.impact.dir;
   a.kick.copy(dir).multiplyScalar(clamp(12+speed*.61,19,34));
   a.v.x=a.v.z=0;
   sim.emit('slam',{a,pos:a.p.clone(),dir:dir.clone(),speed})
}

// Buffer only a deliberate, recent direction. Releasing a movement key long
// before get-up must not pay for a launch or steer the pilot off a platform.
export function updateDown(sim,a,c){
   const d=a.down;
   if(!d)return;
   if(!a.fall){a.down=null;return}
   if(!inFlight(a)){a.launch=a.escapeWindow=a.techDelay=0}
   if(d.groundAt&&d.groundAt-a.fall>=skid&&!d.move)a.kick.setScalar(0);
   if(d.move||a.fall>rise+turnBuffer)return;
   const x=c.x||0,z=c.z||0;
   if(c.up&&!a.hot&&a.energy>=liftCost)d.intent='lift';
   else if(z<-.48&&-z>=Math.abs(x))d.intent='back';
   else if(Math.abs(x)>.46)d.intent=x<0?'left':'right';
   else if(z>.48||c.block)d.intent='stand';
   if(a.fall>rise+1e-8)return;
   d.move=d.intent||'stand';
   if(d.move==='lift'){
      if(a.hot||a.energy<liftCost)d.move='stand';
      else{a.energy-=liftCost;a.regenWait=Math.max(a.regenWait,rise+.1)}
   }
   const lateral=d.move==='left'?-1:d.move==='right'?1:0;
   const yaw=a.yaw+(lateral?-lateral*Math.PI/2:Math.PI);
   d.dir=V(Math.sin(yaw),0,Math.cos(yaw));
   sim.emit('wake',{a,move:d.move,space:d.space,dir:d.dir.clone(),pos:a.p.clone()})
}

export function wakeVelocity(a,goal){
   const d=a.down;
   if(!d?.move||d.move==='stand')return;
   const u=sat(1-a.fall/rise);
   // Accelerate out of the brace, with the peak before the pilot regains aim.
   const burst=smoothstep(u,.09,.4)*(1-smoothstep(u,.68,1));
   if(d.move==='lift'){
      if(u>.20){a.v.y=38*smoothstep(u,.20,.62);a.rising=true}
   }else goal.copy(d.dir).multiplyScalar((d.move==='back'?54:41)*burst)
}

export function downLabel(a){
   const d=a.down;
   if(!d)return '';
   if(d.move)return d.space?'姿态恢复':wakeName[d.move];
   if(d.space)return '失控翻滚';
   if(!d.groundAt)return a.launch?'击飞':'空中调整';
   return d.groundAt-a.fall<skid?'着地滑行':'倒地保护'
}
