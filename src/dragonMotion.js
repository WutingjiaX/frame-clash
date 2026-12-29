import {V,PI,TAU,sat,clamp,smoothstep as ease} from './common.js';
import {impactAt,flurry,volley,healing,barrage} from './dragon.js';

// Time is in simulation seconds. Keys place the right palm and the point
// direction in chest space. The second hand follows the shaft during binds.
const draw=[
  [0,-3.58,-1.36,1.43, -.92,-.16,.31],
  [.17,-3.73,1.62,-1.39, .18,-.31,-1],
  [.255,-4.07,1.54,.87, -.93,.51,-.31],
  [.36,-1.28,.41,2.91, .48,.71,.42],
  [.62,-.17,.43,3.06, .05,1,.11],
  [1.12,-.06,3.27,2.69, 0,.92,-.4],
  [1.56,0,3.42,2.77, 0,.82,-.57],
  [1.67,0,3.21,3, 0,1,.18],
  [impactAt,0,.03,3.12, 0,.28,1],
  [1.91,0,-.92,2.89, 0,-.19,1],
  [2.15,0,-.92,2.89, 0,-.19,1],
  [2.48,-3.58,-1.36,1.43, -.86,.09,.68]
];
const frost=[
  [0,-3.58,-1.36,1.43, -.74,.16,.65],
  [.15,-3.68,1.28,.83, -.76,.59,-.25],
  [.23,-3.26,1.74,1.15, -.93,.46,.09],
  [.32,-1.13,.28,2.94, .11,-.04,1],
  [.44,.23,-.51,2.39, .98,-.23,.21],
  [.55,.13,-.39,2.35, .87,-.13,.41],
  [.72,-3.58,-1.36,1.43, -.74,.16,.65]
];
const lightning=[
  [0,-3.58,-1.36,1.43, -.74,.16,.65],
  [.14,-2.43,1.04,1.83, -.54,.83,.15],
  [.235,-2.61,.24,1.74, -.19,.19,1],
  [.32,-.66,.06,3.07, .07,0,1],
  [.64,-.71,.08,2.99, .08,0,1],
  [.8,-3.58,-1.36,1.43, -.74,.16,.65]
];
const launch=[
  [0,-4.17,-1.67,1.43, -.73,.08,.74],
  [.16,-2.63,-1.32,1.63, -.65,-.22,-.88],
  [.26,-1.37,-1.05,2.59, -.48,-.3,.77],
  [.36,-.09,-.27,3.11, .07,-.03,1],
  [.48,.42,2.34,2.65, .34,1,.13],
  [.54,.59,2.34,2.65, .48,1,.11],
  [.65,-4.17,-1.67,1.43, -.73,.08,.74]
];
function sample(track,t,g,axis){
   let j=1;
   while(j<track.length-1&&track[j][0]<t)j++;
   const a=track[j-1],b=track[j],u=sat((t-a[0])/(b[0]-a[0]));
   // Preserve velocity through contact, ease into the held poses.
   const w=u*.55+.45*u*u*(3-2*u),v=n=>a[n]+(b[n]-a[n])*w;
   g.set(v(1),v(2),v(3));axis.set(v(4),v(5),v(6))
}
const windowAt=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
export function dragonMotion(a,grip,off,axis){
   const h=a.act,i=h?.dragon,t=h?.t||0,asc=!!a.awake;
   let pitch=0,yaw=0,roll=0,rise=0,step=0,fan=0,bind=0,trail=0,charge=0;
   if(i===4){
      sample(draw,t,grip,axis);
      if(asc&&t<.36){
         // The royal blade is already in hand.
         const w=ease(t,0,.36);
         grip.set(-4.169,-1.67,1.43).lerp(V(-1.28,.41,2.91),w);
         axis.set(-.73,.082,.74).lerp(V(.48,.71,.42),w)
      }
      // The royal grip is higher, so drive the point further down at contact.
      if(asc)axis.y-=.2*windowAt(t,1.7,impactAt,impactAt,1.9);
      const lift=windowAt(t,.59,1.15,1.59,impactAt),sink=windowAt(t,1.67,1.91,2.13,2.48);
      const drawBack=asc?0:windowAt(t,0,.16,.16,.48);
      // Dip before takeoff, arch at the apex, compress on landing.
      const push=windowAt(t,.32,.57,.66,.96);
      pitch=.18*push-.38*lift+.37*sink;yaw=-.83*drawBack;roll=-.23*drawBack;
      rise=lift*3.16-sink*.49-.42*push;step=lift*.67+sink*1.12-.38*push;
      fan=.42*lift;bind=windowAt(t,.275,.46,2.15,2.42);
      charge=windowAt(t,.42,1.2,2.08,2.48);
      if(t>1.56&&t<2.04)trail=1
   }else if(i===5){
      if(asc){
         const brace=windowAt(t,0,.126,.78,.92);
         grip.lerp(V(-.87,.08,3.01),brace);
         axis.lerp(V(.94,.52,.03),brace);
         off.lerp(V(1.56,1.42,2.75),brace);
         pitch=.16*brace;yaw=.16*brace;step=brace*.87;rise=-.24*brace
      }else{
         const lift=windowAt(t,0,.32,.96,1.23);
         const beat=lift*(.5+.5*Math.cos(TAU*(t-healing.start)/healing.period));
         grip.lerp(V(-4.38,.71+.86*beat,.77),lift);off.copy(grip);off.x*=-1;
         pitch=-.17*lift;rise=.39*lift+.11*beat;fan=.31*lift
      }
   }else if(i===7){
      // Scoop the charge, compress it between the palms, then punch both
      // hands forward. Each row pushes the wrists apart and rocks the torso.
      const gather=windowAt(t,0,.16,.65,.94);
      const push=windowAt(t,.235,barrage.start,.61,.85);
      const beat=(t-barrage.start)/barrage.period;
      const kick=beat<0||beat>=barrage.count?0:Math.sin(PI*(beat%1))**2;
      const radius=1.34+.5*Math.sin(PI*ease(t,0,.26))+.68*kick;
      grip.lerp(V(-radius,-.31+.62*gather+.23*kick,2.18+1.12*push-.48*kick),gather);
      off.copy(grip);off.x*=-1;
      pitch=.24*gather-.38*push-.135*kick;rise=-.31*gather+.44*push;
      fan=.21*gather+.35*kick;step=.83*push
   }else if(i===2&&!asc){
      const spread=windowAt(t,0,.16,.65,.84);
      // Wind in, then let each of the five chest pulses kick the shoulders.
      const fold=windowAt(t,0,.076,.076,.17);
      const kick=spread*Math.max(0,Math.cos((t-volley.start)*TAU/volley.period));
      grip.lerp(V(-4.76,.46+.63*kick,.73-.82*kick),spread).lerp(V(-1.23,.17,2.44),fold);
      off.copy(grip);off.x*=-1;
      pitch=.32*fold+.14*spread-.24*kick;fan=.41*spread+.23*kick-.39*fold;
      rise=.51*spread+.13*kick;step=spread*.61
   }else if(!asc&&(i===3||i===6)){
      const thrust=i===6,wind=windowAt(t,0,.21,.23,.32),release=windowAt(t,.24,.32,thrust?.64:.5,h.len);
      sample(thrust?lightning:frost,t,grip,axis);
      const follow=thrust?0:windowAt(t,.32,.47,.5,h.len);
      yaw=-.84*wind+.97*follow;
      pitch=-.15*wind+.16*release;roll=.16*wind-.15*follow;
      step=.92*release-.4*wind;rise=-.22*wind+.13*release;
      off.lerp(V(1.73,.43,2.22),wind).lerp(V(4.04,-.54,-.7),release);
      if(!thrust&&t>.21&&t<.54)trail=1;
      if(thrust)bind=.95*windowAt(t,.13,.28,.65,.79)
   }else if(i===2){
      const count=clamp((t-flurry.start)/flurry.period,-.5,flurry.count-.5),swing=Math.sin(count*PI);
      const inCut=windowAt(t,0,.096,.765,.89),tilt=Math.cos(count*PI*.5+PI*.25);
      grip.lerp(V(.92*swing,.17-1.34*tilt,2.54+.42*(1-swing*swing)),inCut);
      axis.lerp(V(swing,-.76*tilt,.99-.82*swing*swing),inCut);
      yaw=.62*swing*inCut;roll=-.23*tilt*inCut;pitch=.14*inCut;
      bind=inCut;step=.79*inCut;fan=.25*inCut;
      if(t>.096&&t<.765)trail=Math.min(flurry.count,Math.floor(count+.5)+1)
   }else if(i===3){
      sample(launch,t,grip,axis);
      const crouch=windowAt(t,0,.18,.26,.36),lift=windowAt(t,.36,.48,.53,.65);
      yaw=-.66*crouch+.46*lift;pitch=.27*crouch-.27*lift;
      rise=-.65*crouch+1.19*lift;step=1.16*(crouch+lift);fan=.29*lift;
      bind=windowAt(t,.11,.25,.53,.65);
      if(t>.24&&t<.55)trail=1
   }else if(i===6){
      const wide=windowAt(t,0,.15,.55,.7);
      yaw=TAU*ease(t,.11,.61)-.53*wide;pitch=.07*wide;roll=.15*wide;
      grip.lerp(V(-3.49,.07,2.08),wide);axis.lerp(V(-1,.02,.24),wide);
      off.lerp(V(3.75,.32,-.85),wide);rise=-.25*wide;fan=.36*wide;
      if(t>.12&&t<.6)trail=1
   }else if(!h&&a.fired>0){
      const elapsed=.38-a.fired,recoil=1-ease(elapsed,.11,.38);
      if(asc){
         grip.lerp(V(-.55,.03,3.22),recoil);axis.lerp(V(.06,-.08,1),recoil);
         off.lerp(V(3.91,.18,-.62),recoil);pitch=.17*recoil;step=.96*recoil
      }else{
         const flare=.63+.37*Math.sin(PI*sat(elapsed/.17));
         grip.lerp(V(-4.44,.34+flare,.2-1.32*flare),recoil);off.copy(grip);off.x*=-1;
         pitch=-.26*recoil*flare;rise=-.14*recoil;fan=.66*recoil
      }
   }
   return {pitch,yaw,roll,rise,step,fan,bind,trail,charge}
}
