import {V,clamp,damp,sat,smoothstep} from './common.js';
import {massProperties} from './dynamics.js';

// Head travels relative to the pilot's seat. Local axes are right, up and
// BACK, in metres. Integrate x'' + 2 ζ ω x' + ω² x = force exactly over
// each sample, including contact stops and variable-rate network samples.
function suspension(x,v,force,w,zeta,dt){
   const d=w*zeta,b=Math.sqrt(w*w-d*d),decay=Math.exp(-d*dt);
   const sn=decay*Math.sin(b*dt)/b,cs=decay*Math.cos(b*dt);
   for(const k of ['x','y','z']){
      const rest=force[k]/(w*w),dx=x[k]-rest,old=v[k];
      x[k]=rest+dx*(cs+d*sn)+old*sn;
      v[k]=old*(cs-d*sn)-dx*w*w*sn
   }
}
const recoil=[1,1.84,.52,1,.66,.53,.9];
export class Seat{
 constructor(){
    this.swing=V();this.hinge=V();this.drag=V();
    this.carriage=V();this.slide=V();this.baseForce=V();this.change=V();this.neck=V();
    this.offset=V();this.speed=V();this.angle=V();this.omega=V();
    this.force=V();this.torque=V();this.prev=V();this.origin=V();this.load=V();
    this.reset()
 }
 reset(a){
    this.actor=a;this.phase=this.travel=this.turn=this.flash=this.warning=this.side=0;
    this.peak=this.refractory=0;
    this.carriage.setScalar(0);this.slide.setScalar(0);this.neck.setScalar(0);
    this.offset.setScalar(0);this.speed.setScalar(0);this.angle.setScalar(0);this.omega.setScalar(0);
    this.load.setScalar(0);this.swing.setScalar(0);this.hinge.setScalar(0);
    if(!a)return;
    const {mass}=massProperties(a);
    this.mass=mass;this.rate=Math.sqrt(60/mass);
    this.prev.copy(a.motion?.velocity||a.v);this.origin.copy(a.p)
 }
 kick(x,y,z,pitch,yaw,roll){
    const m=this.rate**2;
    this.speed.x+=x*m;this.speed.y+=y*m;this.speed.z+=z*m;
    this.omega.x+=pitch*m;this.omega.y+=yaw*m;this.omega.z+=roll*m;
    this.hinge.x-=z*m*1.86;this.hinge.z+=x*m*1.86;this.hinge.clampLength(0,7);
    this.slide.x+=x*m*.38;this.slide.y+=y*m*.38;this.slide.z+=z*m*.38;
    this.slide.clampLength(0,1.42);
    this.speed.clampLength(0,2.6);this.omega.clampLength(0,4.2)
 }
 event(e,a){
    if(e.type==='transfer'||e.type==='respawn'&&e.a===a){this.reset(a);return}
    const own=a===e.a,hit=a===e.b;
    if(!own&&!hit)return;
    if(this.actor!==a)this.reset(a);
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw);
    const across=e.dir?e.dir.z*s-e.dir.x*c:0,forward=e.dir?e.dir.z*c+e.dir.x*s:0;
    if((e.type==='damage'||e.type==='navalHit')&&hit||e.type==='storyHit'&&own){
       const k=clamp(e.power||.55,.22,1.5)*(e.guard?.46:e.heavy?1.35:.88);
       const side=across+(e.sweep||0)*.27;
       this.kick(-across*.86*k,-.32*k,forward*.86*k,-.76*k,side*.65*k,side*1.02*k);
       this.side=-across;this.warning=Math.min(1,this.warning+k)
    }
    if(e.type==='beamClash'&&!e.instant)this.kick(0,-.13,.31,.2,0,0);
    if(e.type==='unbind'||e.type==='beamBreak')this.kick(own?.12:-.12,.16,-.42,-.32,0,own?.24:-.24);
    if(e.type==='parry'||e.type==='clash')this.kick(-across*.32,.19,.53,.47,.28*across,-.48*across);
    if(!own)return;
    if(e.type==='surge')this.kick(.11,-.62,-1.29,.75,.07,.23);
    if(e.type==='damage'&&e.sweep){
       const side=e.sweep*(e.heavy?.92:.51);
       this.kick(-side*.38,-.18,-.14,-.36,side*.84,-side*.48)
    }
    if(e.type==='landing'||e.type==='slam'||e.type==='supplyImpact'){
       const k=e.type==='landing'?clamp(e.speed/33,.16,1.4):e.type==='slam'?1.36:.84;
       this.kick(0,-.57*k,.06*k,-.78*k,.06*across*k,.27*across*k)
    }
    if(e.type==='shoot'||e.type==='beamStart'||e.type==='nova'||e.type==='auxShot'){
       const k=e.type==='shoot'?(recoil[a.id]||1)*(e.charged?1.55:1):e.type==='auxShot'?(e.heavy?2:.55):2.52;
       const side=e.type==='shoot'?a.gunSide||0:0;
       this.kick(side*.09*k,.074*k,.33*k,.55*k,.17*k*side,.16*k*side);
       this.flash=Math.min(1,this.flash+.49*k)
    }
 }
 step(a,dt,frozen=false){
    if(!a||dt<=0)return;
    if(this.actor!==a||dt>.25||this.origin.distanceTo(a.p)>Math.max(7,dt*262)){this.reset(a);return}
    const m=a.motion,v=m?.velocity||a.v,ground=m?.support;
    this.origin.copy(a.p);
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw),f=this.force.setScalar(0),t=this.torque.setScalar(0);
    if(!frozen){
       // Differentiate in WORLD coordinates first. Rotating underneath a
       // constant velocity is not a linear acceleration. Include deck motion
       // in inertia, but subtract it for ground-relative leg travel.
       const dx=(v.x-this.prev.x)/dt,dz=(v.z-this.prev.z)/dt;
       const rise=(v.y-this.prev.y)/dt;
       // Free fall does not press the helmet into the harness. A hard
       // reversal at a ceiling, boost ignition or impact still transmits.
       const dy=a.airborne&&m&&!m.thrust.y&&Math.abs(rise)<90?0:rise;
       this.prev.copy(v);
       f.set(dx*c-dz*s,-dy,dx*s+dz*c).clampLength(0,126/dt);
       this.load.lerp(f,1-Math.exp(-dt*9));
       f.multiplyScalar(.035);
       const pace=sat(Math.hypot(v.x-(ground?.x||0),v.z-(ground?.z||0))/a.st.speed);
       const walking=!a.airborne&&!a.dash&&!a.down&&!a.act&&pace>.04&&pace<.9;
       if(walking){
          const last=this.phase;
          this.phase+=dt*19*pace;
          const foot=Math.floor(this.phase/Math.PI);
          if(foot!==Math.floor(last/Math.PI)){
             const k=pace*(1-smoothstep(pace,.34,.90)),side=foot%2?1:-1;
             this.kick(side*.143*k,-.49*k,0,-.175*k,0,side*.38*k)
          }
       }else this.phase=0;
       this.travel=damp(this.travel,Math.min(v.length(),164),9,dt)
    }
    const tilt=m?.tilt,spin=clamp(a.spin||0,-6,6),w=17.6*this.rate;
    this.turn=damp(this.turn,spin,12,dt);
    // The head lags the yaw pivot. Coupling the slower neck spring to the
    // helmet position gives a small, delayed nod as the harness takes load.
    f.x+=this.turn*.58;
    // The seat rides on its own damped rails. Only acceleration left
    // after the carriage has moved drives the head relative to the seat.
    // The captive release loop has a lighter return spring and no neck
    // coupling. Its initial travel follows apparent acceleration at the arch.
    this.drag.set(-f.z,0,f.x).multiplyScalar(3.7);
    suspension(this.swing,this.hinge,this.drag,11.4,.32,dt);
    this.swing.clampLength(0,.42);
    const count=Math.ceil(240*dt),h=dt/count;
    this.baseForce.copy(f).multiplyScalar(.47);
    for(let i=0;i<count;i++){
       const change=this.change.copy(this.slide);
       suspension(this.carriage,this.slide,this.baseForce,w*1.27,.66,h);
       this.carriage.clampLength(0,.036);
       change.sub(this.slide).divideScalar(h).add(f);
       suspension(this.neck,this.speed,change,w,.58,h);
       this.neck.clampLength(0,.067);
       this.offset.addVectors(this.carriage,this.neck).clampLength(0,.072);
       t.set(this.offset.z*.94+this.offset.y*.45-(tilt?.x||0)*.036,
             (tilt?.y||0)*.11-this.turn*.0037,
             this.offset.x*.73-(tilt?.z||0)*.138+this.turn*.0051).multiplyScalar((w*1.23)**2);
       suspension(this.angle,this.omega,t,w*1.23,.63,h);
       this.angle.clampLength(0,.088)
    }
    this.refractory=Math.max(0,this.refractory-dt);
    const strength=this.speed.length();
    if(!this.refractory&&strength>.84){
       this.peak=sat((strength-.7)*.86);this.refractory=.168
    }
    this.flash*=Math.exp(-dt*16);this.warning*=Math.exp(-dt*8)
 }
}
