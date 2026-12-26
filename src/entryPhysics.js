import {V,clamp,sat,damp,wrap,smoothstep} from './common.js';
import {redArmorScale} from './awakening.js';
import {massProperties} from './dynamics.js';

// Compressed descent in a moving reference frame. Height (km) and inertial
// speed (km/s) travel with the convoy. Local offsets stay in arena metres.
export function entryState(){
 return {altitude:166,speed:7.6,heat:0,peak:0,film:0,flux:0,drag:0,drift:0,track:0,
    overheat:false,solo:false,ground:false,hotTime:0,stress:0,cross:0,wind:0,
    center:V(0,0,56),radius:21,recovery:0}
}
export function descend(e,p,c,dt,diff,clear){
 if(e.ground)return 0;
 if(e.altitude>108){
    // Fewer pursuers mean the carrier can turn into its descent earlier.
    e.altitude=Math.max(108,e.altitude-dt*(clear?9:1.86));
    e.film=sat(e.film+dt*(e.altitude<119&&c.block?1.9:-1.4));
    return 0
 }
 const h=e.altitude,hold=!!c.block;
 e.film=sat(e.film+dt*(hold?1.9:-1.48));
 const density=Math.exp((70-h)/11),ratio=e.speed/7.6;
 // Dynamic pressure determines braking. Thermal loading peaks much earlier
 // than maximum air density because it is cubic in relative speed.
 const mass=clamp(massProperties(p).mass/61,.82,1.16);
 e.drag=(.006+.0014*e.film)*density*e.speed**2/mass;
 e.flux=Math.sqrt(density)*ratio**3;
 e.speed=Math.max(.15,e.speed+(.026-e.drag)*dt);
 e.altitude=Math.max(0,h-dt*(1.61+.423*e.speed+2.9*(1-smoothstep(h,27,46))));
 e.hotTime+=dt;
 if(e.solo){
    const gust=Math.sin(e.hotTime*.66-3.8)*.46+Math.sin(e.hotTime*1.21)*.17;
    e.wind=gust;
    e.cross=damp(e.cross,(c.x||0)*1.85+gust,3.8/mass,dt);
    e.drift=clamp(e.drift+dt*e.cross,-1.55,1.55);
    e.track+=dt*(Math.abs(e.drift)<.45?1:0)
 }
 const outside=smoothstep(Math.abs(e.drift),.36,1.24);
 const load=e.flux*(42-26*e.film)*(1+outside*.66+(c.dashHeld?.5:0))*[.83,1,1.13][diff];
 e.heat=clamp(e.heat+(load-2-1.4*e.film-12*(1-smoothstep(h,25,48)))*dt,0,100);
 e.peak=Math.max(e.peak,e.heat);
 if(e.heat<100)return 0;
 e.overheat=true;
 e.stress+=dt*[520,720,900][diff]*redArmorScale(p);
 // Batch damage instead of rounding away energy at the fixed 120 Hz step.
 const loss=Math.floor(e.stress);e.stress-=loss;return loss
}

// Airflow carries the suit toward the recovery corridor. Banking affects both
// the physical approach and the thermal profile. Do not replace the actor or
// reroll equipment, ammunition or pilot state at the cloud boundary.
export function steerEntry(a,e,c,dt){
 const flow=smoothstep(e.hotTime,6,9);
 a.yaw+=clamp(wrap(-a.yaw),-dt*2.8,dt*2.8);
 a.pitch=damp(a.pitch,-.19,3,dt);a.spin=0;
 const goal=V(-e.drift*17,49+(c.up?10:c.down?-10:0),-51+clamp(c.z||0,-1,1)*12);
 const target=goal.sub(a.p).multiplyScalar(1.95).clampLength(0,49);
 a.v.lerp(target,1-Math.exp(-dt*4.8));
 a.p.addScaledVector(a.v,dt);
 a.speed=Math.hypot(a.v.x,a.v.z);a.strafe=sat(.5+e.cross*.28)*2-1;
 a.forward=.34+flow*.62;a.alt=a.p.y;a.airborne=true;a.ground=0;
 a.motion.thrust.copy(target).sub(a.v).multiplyScalar(3.5);
 a.energy=Math.min(a.st.boost,a.energy+12*dt)
}
