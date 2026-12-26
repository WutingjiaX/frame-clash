import {V,UP,XAXIS,clamp,smoothstep,wrap} from './common.js';
import {torqueAt} from './dynamics.js';

// LaunchSleeve's outer ring is centred at 3.956 with a depth of .047 m.
// The carriage, shell and flash use this same bore, even on an elevated shot.
export const boreLength=3.9795,raiseTime=.2,returnTime=1.25;
const speed=140;
export const launcherAge=a=>returnTime-(a.poseRocket??a.rocketTime??0);
export function carriage(pitch){
   // Lead the shoulder when depressing the barrel over the pauldron.
   const down=smoothstep(-pitch,.1,.89);
   const up=smoothstep(pitch,.01,.84);
   return V(-2.41-1.18*down-.58*up,7.98+.46*down+.29*up,.42+.89*down+1.17*up)
}
export function launchPose(a){
   const {rocketYaw:yaw,rocketPitch:pitch}=a;
   const axis=V(0,0,1).applyAxisAngle(XAXIS,-pitch).applyAxisAngle(UP,yaw+a.yaw);
   const joint=carriage(pitch).applyAxisAngle(UP,a.yaw).add(a.p);
   return {axis,joint,muzzle:joint.clone().addScaledVector(axis,boreLength)}
}
export function raiseLauncher(sim,a,b){
   // Draw the spread once. Re-evaluating the sight while the arm moves must
   // neither jitter the tube nor advance the battle's RNG on every tick.
   a.act={kind:'bazooka',target:b,t:0,len:raiseTime,spread:sim.spread(a,b)};
   a.aim=a.recoilTime=a.recoil=a.charge=0;
   a.rocketPitch=a.pitch;a.rocketYaw=0;
}
export function stepLauncher(sim,a,aligned){
   const h=a.act,b=h.target;
   if(aligned){
      const joint=carriage(a.rocketPitch).applyAxisAngle(UP,a.yaw).add(a.p);
      const point=sim.aimPoint(a,b,joint,speed,1,boreLength,h.spread);
      const d=point.sub(joint);
      // Compensate gravity only over the free flight beyond the muzzle.
      if(!sim.fleet){
         const dy=d.y;
         for(let i=0;i<3;i++){
            const time=Math.max(0,d.length()-boreLength)/speed;
            d.y=dy+18*time*time
         }
      }
      a.rocketPitch=clamp(Math.atan2(d.y,Math.hypot(d.x,d.z)),-1.5,1.5);
      a.rocketYaw=clamp(wrap(Math.atan2(d.x,d.z)-a.yaw),-.97,.97)
   }
   if(h.t+1e-8<h.len)return;
   a.act=null;
   const {joint,muzzle,axis}=launchPose(a);
   a.shots++;a.rocketTime=returnTime;
   a.kick.addScaledVector(a.airborne?axis:V(axis.x,0,axis.z),-12);
   torqueAt(a,muzzle,axis,-596);
   sim.emit('auxShot',{a,pos:muzzle.clone(),heavy:true,dir:axis.clone()});
   // A barrel pressed against a wall or a hull must not shoot through it.
   const hit=sim.collide(joint,muzzle,a.team,.53);
   if(hit.t<=1){
      sim.blast(a,hit.point,325,8,'shell',hit.target);
      if(hit.cover)sim.damageCover(hit.cover,325*1.31,hit.point,a);
      return
   }
   sim.shots.push({key:++sim.lastID,a,b,p:muzzle,v:axis.multiplyScalar(speed),dmg:325,
      type:'shell',damageKind:'shell',radius:.53,gravity:sim.fleet?0:36,age:0,life:1.75})
}
