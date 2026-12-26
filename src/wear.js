import {HINU,RANGER} from './content/roster.js';
import {V,clamp} from './common.js';

// Fixed slots are also the wire format. A thousand is a failed subsystem.
// No random rolls and no second subtraction from hull health.
export const SENSOR=0,SHIELD=1,WEAPON=2,LEGS=3,DRIVE=4,MOUNT=5;
export const parts=['头部光学','左臂护盾','右臂火控','腿部液压','背部推进','浮游挂架'];
const deskParts=['耳麦','工牌','键盘','滑轮','电池'];
export const faults=['远距脱锁','仅紧急格挡','主射散布增大','地速下降','推进消耗增加','出击数 −2'];
export const partName=(a,i)=>a?.desk?deskParts[i]:parts[i];
export const broken=(a,i)=>a?.wear?.[i]===1000;
export const failures=a=>a.wear?.reduce((n,x)=>n+(x===1000),0)||0;
export const tracking=a=>broken(a,SENSOR)?96:Infinity;
export const propulsion=a=>broken(a,DRIVE)?1.22:1;
export const aimError=(a,d)=>broken(a,WEAPON)?Math.min(2.48,d*.025):0;
export const hasMount=a=>a.id===HINU||a.id===RANGER;
export function restore(a,full=true){
   if(!a.wear){
      a.wear=Array(hasMount(a)?6:5).fill(0);a.focus=-1;a.fractures=0;a.partSide=1
   }else if(full)a.wear.fill(0);
   else{
      const worst=a.wear.indexOf(Math.max(...a.wear));
      a.wear=a.wear.map((n,i)=>i===worst?0:n===1000?n:Math.max(0,n-400))
   }
}
export function cycleSight(a){
   const b=a.target;
   a.focus=b?.wear&&!b.breed&&a.focus+1<b.wear.length?a.focus+1:-1
}
export function focusPoint(a,b,y=4.45){
   const i=b?.wear&&!b.breed&&a.focus<b.wear.length?a.focus:-1;
   if(i==null||i<0)return b.p.clone().add(V(0,y,0));
   const x=[0,1.36,-1.36,.64,0,1.03][i];
   const z=[0,0,0,0,-1,-.88][i],c=Math.cos(b.yaw),s=Math.sin(b.yaw);
   return b.p.clone().add(V(x*c+z*s,[7.04,5.24,5.24,1.78,4.97,6.14][i],z*c-x*s))
}

// Project the first skin contact to the centre plane. It keeps the result
// independent of a projectile's radius and the pilot's selection *after* fire.
export function locate(b,pos,dir){
   const dx=pos.x-b.p.x,dz=pos.z-b.p.z;
   const t=clamp(-(dx*dir.x+dz*dir.z)/(dir.x*dir.x+dir.z*dir.z||1),-2.3,2.3);
   const s=Math.sin(b.yaw),c=Math.cos(b.yaw);
   const h=pos.y-b.p.y+t*dir.y,x=(dx+t*dir.x)*c-(dz+t*dir.z)*s;
   const rear=dir.z*c+dir.x*s>.43;
   if(h<3.19)return LEGS;
   if(h>6.55)return SENSOR;
   if(rear&&hasMount(b)&&h>5.56)return MOUNT;
   if(rear&&Math.abs(x)<.96)return DRIVE;
   if(Math.abs(x)>.64)return x>0?SHIELD:WEAPON;
   const side=dir.x*c-dir.z*s;
   if(Math.abs(side)>.43)return side<0?SHIELD:WEAPON;
   return -1 // A square hit on the chest distributes wear across adjacent mounts.
}
export function impactWear(sim,a,b,amount,pos,dir,melee,sweep){
   if(!b.wear||b.breed||!b.hp||failures(b)>=2||!Number.isFinite(amount))return;
   const i=locate(b,pos,dir);
   let primary=melee&&i<0?(sweep>0?SHIELD:WEAPON):i;
   if(primary===-1)primary=pos.y-b.p.y>4.84?SENSOR:LEGS;
   const strength=amount*4250/Math.max(2400,b.max);
   const rates=[1.46,1.25,1.25,1.19,1.36,1.6];
   const parts=b.wear;
   const hit=primary;
   // Centre mass and area hits are less efficient than a clean module strike.
   const gain=strength*(i===-1?(melee?1.02:.47):rates[hit]);
   for(let j=0;j<parts.length;j++){
      if(broken(b,j))continue;
      const n=j===hit?Math.min(1000,Math.round(gain)):Math.round(strength*(i===-1?.175:.097));
      parts[j]=Math.max(parts[j],Math.min(j===hit?1000:920,parts[j]+n));
      if(j===LEGS&&j===hit)b.partSide=(pos.x-b.p.x)*Math.cos(b.yaw)-(pos.z-b.p.z)*Math.sin(b.yaw)>=0?1:-1;
      if(parts[j]===1000){
         a.fractures=(a.fractures||0)+1;
         sim.emit('fracture',{a,b,part:j,dir:dir.clone(),pos:pos.clone()})
      }
   }
}
