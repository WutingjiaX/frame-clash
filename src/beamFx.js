import {HINU,MARK42,RANGER,SIEGE,PT30,CLERK,RAPTOR} from './content/roster.js';
import {T,V,FWD,sat,smoothstep} from './common.js';
import {sfBeam} from './freedomLight.js';
import {gunPose,releaseAt} from './support.js';
import {batches} from './beamShaders.js';
import {windup,spray,entrain,wake,streamers,residue} from './beamParticles.js';

// These codes select a radiance profile in beamShaders. They do not alter
// weapon dimensions, contacts or the simulation clock.
const BOLT=0,NEEDLE=1,RAY=2,TORRENT=3,GRAVITY=4,TRACER=5,GUIDE=6,TRAIL=7,SIGHT=8;
const lookup=new Map();
function colour(hex){
   let value=lookup.get(hex);
   if(!value){
      value=new T.Color(hex);
      // Keep saturation in the outer sheath through the ACES rolloff.
      value.multiplyScalar(1/Math.max(.01,value.r,value.g,value.b));
      lookup.set(hex,value)
   }
   return value
}
const flareBlue=colour(0x6fdfff);
const start=V(),end=V(),axis=V(),out=V(),tail=V(),gun=V();
const energyKinds=new Set(['bolt','charged','node','shieldBeam','photon','singularity','gravity',
   'overShot','drone','legion','unibeam','ult','rail','nucleus','pierce','facts','discharge','naval','fireSupport','strike','orbitals']);
// Single discharges shed a luminous column. Their endpoints stay fixed
// after release, including when the shooter changes targets mid-flash.
const exposure=new Map(Object.entries({
   photon:.32,charged:.46,rail:.52,node:.205,gravity:.39,singularity:.35,
   overShot:.24,nucleus:.59,drone:.18,legion:.19,shieldBeam:.24
}));
const held=new Set(['ult','unibeam']);
const slim=new Set(['node','drone','photon','legion','orbitals']);
const gravity=new Set(['gravity','singularity','nucleus','overShot']);
const muzzleKinds=new Set(['charged','photon','rail','ult','unibeam']);
const colors={photon:0xfa189f,nucleus:0x9b17ff,gravity:0xb40010,singularity:0xde1259,overShot:0xbf0013};
function spectrum(a,tint,kind){
   if(a.st?.zeta)return colour(kind==='vulcan'?0xffcd67:kind==='calidus'?0xff2876:0xff78c8);
   if(a.st?.unicorn)return colour(kind==="vulcan"?0xffcd67:kind==="gatling"?0x5ffffa:0xff227c);
   if(a.st?.dragon&&kind==='bolt'&&!a.awake)return colour(a.act?.dragon===2?0xff5209:0xff1023);
   if(a.st?.dragon&&kind==='thunder')return colour(0x70bfff);
   if(a.st?.sword&&kind==='bolt')return colour(0x55ff73);
   if(a.st?.sword&&kind==='vulcan')return colour(0xffd479);
   if(a.st?.sf)return colour(sfBeam(kind)??tint);
   if(kind==='bolt'&&a.st?.pt30)return colour(colors.photon);
   if(kind==='module'||kind==='strike'||kind==='orbitals'||kind==='pierce'||kind==='discharge'||kind==='afterimage')return colour(tint);
   if(colors[kind])return colour(colors[kind]);
   if(!a.team&&!a.tint){
      if(a.id===HINU)return colour(kind==='node'?0x058cff:kind==='shieldBeam'?0x36ceff:0x1066ff);
      if(a.id===MARK42)return colour(0x02b6ff);
      if(a.id===RANGER)return colour(0x00ccff);
      if(a.id===SIEGE&&kind==='rail')return colour(0x994aff)
   }
   return colour(tint)
}
const PLASMA=10,RAILSHOT=11;
function profile(kind,width,a,index){
   if(a.st?.sf){
      if(kind==='calidus'||kind==='ult'&&index===4)return PLASMA;
      if(kind==='xiphias'||kind==='ult'&&(index===2||index===3))return RAILSHOT;
      if(kind==='dragoon'||kind==='ult'&&index>=5)return NEEDLE;
      if(kind==='ult')return RAY
   }
   if(slim.has(kind))return NEEDLE;
   if(held.has(kind)||kind==='strike'||width>=1.7)return TORRENT;
   return gravity.has(kind)?GRAVITY:RAY
}

// Use the visible muzzle after the rig is posed. Reject implausible offsets
// (an imported mesh, close-range fallback, interrupted attack or stale packet).
function socketAt(fx,a,key,from){
   const tip=!a.dead&&fx.rigs.get(a.key)?.rig.socketWorld?.(key,gun);
   return tip&&tip.distanceToSquared(from)<16?tip:from
}
function mount(fx,a,kind,at,side,limit=4.35){
   if(a?.st?.sf&&kind==='ult')return at;
   if(!muzzleKinds.has(kind)||!a||a.dead||a.breed)return at;
   const rig=fx.rigs.get(a.key)?.rig;
   if(!rig)return at;
   if(kind==='ult'&&a.id===HINU){
      if(!a.act?.support||a.act.t>=releaseAt+.18)return at;
      gun.copy(gunPose(a).muzzle)
   }else{
      const tip=kind==='unibeam'||a.st?.dragon&&rig.form==='phoenix'?rig.reactor:rig.guns?.find(g=>g.s===side)?.front||rig.guns?.[0]?.front;
      if(!tip)return at;
      tip.getWorldPosition(gun)
   }
   return gun.distanceToSquared(at)<limit**2?gun:at
}

export class BeamFX{
 constructor(root){
    this.layer=new T.Group();root.add(this.layer);
    Object.assign(this,batches(this.layer));
    this.channels=[];this.bursts=[];this.paths=new Map();this.drift=[];this.shots=[];this.time=0;this.sequence=0;
    this.light={a:V(),b:V(),color:new T.Color(),gain:0,radius:0,power:0};
    this.stats={rays:0,sparks:0,flares:0,bursts:0,channels:0,dropped:0}
 }
 sampleDepth(target){
    this.umbra.depth(target);this.rays.depth(target);this.flares.depth(target);this.sparks.depth(target)
 }
 begin(dt,cam){
    this.time+=dt;this.cam=cam;this.light.gain=this.best=0;
    this.dt=dt;
    for(const p of this.paths.values())p.live=false
 }
 // The most prominent channel drives the depth-aware surface pass. Avoid
 // distant background salvos replacing a near muzzle or charge.
 illuminate(a,b,color,gain,radius,power){
    const score=gain*radius/(18+Math.min(a.distanceTo(this.cam.position),b.distanceTo(this.cam.position)));
    if(score<=this.best)return;
    this.best=score;
    const l=this.light;l.a.copy(a);l.b.copy(b);l.color.copy(color);l.gain=gain;l.radius=radius;l.power=power
 }
 seed(){return (++this.sequence*157)&511}
 burst(point,axis,color,scale,mode,count){
    if(this.bursts.length>=64)this.bursts.shift();
    const dir=axis.lengthSq()>.000001?axis.clone().normalize():FWD.clone();
    const burst={point:point.clone(),axis:dir,color,t:0,scale,seed:this.seed(),mode,count};
    this.bursts.push(burst);
    return burst
 }
 flash(e,tint){
    if(e.a.st?.dragon&&e.a.act?.dragon!==2)return;
    if(e.a.id===PT30||e.a.desk||e.a.breed)return;
    if(this.shots.length<32)this.shots.push({a:e.a,socket:e.socket,dir:e.dir,from:e.pos.clone(),side:e.a.gunSide,color:spectrum(e.a,tint,'bolt')})
 }
 impact(e,tint){
    if(!e.a||!energyKinds.has(e.kind))return;
    const kind=e.kind,guard=e.guard||e.screen||e.type==='parry';
    // Full burst damage has no muzzle index. The corresponding beam event
    // already draws a colour-matched contact flare for each channel.
    if(e.a.st?.sf&&kind==='ult'&&!guard)return;
    if(kind==='bolt'){
       let best=48*48,found;
       for(const p of this.paths.values())if(p.a===e.a&&!p.closed&&!p.shed&&!p.ballistic){
          const d=e.pos.distanceToSquared(p.head);
          if(d<best){found=p;best=d}
       }
       if(found){found.head.copy(e.pos);found.closed=true}
       else{
          // At close range a 120 Hz tick can emit and consume a shot
          // between two rendered frames. Keep the actual contact segment.
          for(let i=this.shots.length-1;i>=0;i--){
             const s=this.shots[i];
             if(s.a===e.a&&!s.contact){s.contact=e.pos.clone();break}
          }
       }
    }
    const n=e.dir||axis.subVectors(e.pos,e.a.p);
    if(!e.dir)n.y-=4.2;
    const color=guard?flareBlue:spectrum(e.a,tint,kind);
    const size=held.has(kind)?1.11:slim.has(kind)?.78:kind==='bolt'?.86:1.21;
    this.burst(e.pos,n,color,size,guard?'guard':'metal',guard?37:slim.has(kind)?23:held.has(kind)?32:42)
 }
 // A damage tick refreshes an existing channel. Simultaneous beams from
 // different emitters (including twins and fin funnels) remain independent.
 cast(e,tint){
    const {a,kind,from,to,width,duration}=e;
    if(!from||!to||from.distanceToSquared(to)<.00001)return;
    const keep=held.has(kind)||kind==='calidus',color=e.color?colour(e.color):spectrum(a,tint,kind);
    let r=keep&&this.channels.find(o=>o.owner===a&&o.kind===kind&&o.channel===e.index&&o.socket===e.socket&&o.age<(a.st?.sf&&kind==='ult'?.46:.205));
    if(!r){
       if(this.channels.length>=80)this.channels.shift();
       r={from:V(),to:V(),owner:a,socket:e.socket,side:a.gunSide,color,kind,channel:e.index,profile:profile(kind,width,a,e.index),
          seed:this.seed(),age:0,t:0,pulse:0,emitted:false};
       // Both gravity guns can fire on one tick. The event carries the
       // simulated source, while gunSide only records the last hand.
       if(gravity.has(kind)&&a.st?.pt30){
          const x=from.x-a.p.x,z=from.z-a.p.z;
          if(x*x+z*z>1)r.bore=kind==='nucleus'?0:Math.sign(x*Math.cos(a.yaw)-z*Math.sin(a.yaw))
       }
       if(kind==='node'&&a.nodes){
          let best=3.75**2;
          for(const m of a.nodes){
             const d=m.p.distanceToSquared(from);
             if(d<best){best=d;r.index=m.i}
          }
       }
       if(a.st?.dragon){
          if(kind==='thunder')r.source='ice';
          if(kind==='bolt')r.source=a.awake?'royal':'lion'
       }
       this.channels.push(r)
    }
    r.from.copy(from);r.to.copy(to);
    r.dark=kind==='gravity'||kind==='overShot';
    r.duration=kind==='xiphias'?.41:a.st?.sf&&kind==='ult'&&r.profile===RAILSHOT?.413:Math.max(duration,kind==='gravity'&&width>.6?.54:exposure.get(kind)||0);
    r.width=r.dark?width*1.38:width;
    r.age=0;r.pulse++;r.fresh=true;r.contact=!!e.contact;
    r.duel=!!(e.clipped&&a.beamBind);
    r.clipped=!!e.clipped;
    r.final=kind==='ult'&&a.id===HINU&&width>3
 }
 charge(center,axis,hex,amount,size,heavy,key=0){
    windup(this,center,axis,colour(hex),sat(amount),size,heavy,key*73)
 }
 guide(a,b,width,hex,gain=1,sight=false){
    if(a.distanceToSquared(b)>.01)this.rays.put(a,b,width,sight?SIGHT:GUIDE,colour(hex),gain,0,this.time)
 }
 // Raid emitters share the pilot optics, but their endpoints and age
 // are supplied by the attack pattern, never by client-side targeting.
 salvo(a,b,width,hex,age,ultimate){
    if(a.distanceToSquared(b)<.01||width<=0)return;
    const ink=colour(hex),u=sat(age*2.84),power=(1.-u*u)*(ultimate?1.19:.96);
    const seed=a.x*.53+a.z*.29;
    this.rays.put(a,b,width,ultimate?TORRENT:RAY,ink,power,u,this.time,seed);
    axis.subVectors(b,a).normalize();
    this.flares.put(a,axis,Math.min(16,width*4.2),0,ink,power,u,age,seed);
    this.illuminate(a,b,ink,power,Math.min(15,width*3.6),ultimate?1:.5)
 }
 arc(a,b,dir,len,time,seed,power,main=0xffdb05,fork=0xffcf08,spread=.79){
    const side=V(-dir.z,0,dir.x).normalize(),up=V().crossVectors(side,dir);
    const steps=Math.min(42,Math.max(6,Math.ceil(len/1.68)));
    const phase=Math.floor(time*26)+seed*53;
    const p=a.clone(),point=V(),twig=V();
    for(let j=1;j<=steps;j++){
       const u=j/steps,k=phase+j*9.162;
       const radius=Math.min(spread,len*(spread>1?.105:.071))*Math.sin(Math.PI*u)**.45;
       point.copy(a).lerp(b,u).addScaledVector(side,radius*Math.sin(k*2.732))
          .addScaledVector(up,radius*Math.cos(k*13.17));
       this.coil(p,point,.089,main,power*1.36);
       if(j%4===1&&j+1<steps){
          twig.copy(point).addScaledVector(dir,len/steps*1.77).addScaledVector(side,radius*Math.sin(k)*1.89);
          this.coil(point,twig,.054,fork,power*.8)
       }
       p.copy(point)
    }
 }
 // A pair of counterposed streaks spins around the actual, clipped ray.
 lion(a,b,dir,length,t,gain){
    const side=V(-dir.z,0,dir.x).normalize(),up=V().crossVectors(side,dir);
    const count=Math.min(60,Math.ceil(length*1.8));
    for(const sign of [-1,1]){
       const p=a.clone(),q=V();
       for(let j=1;j<=count;j++){
          const u=j/count,angle=u*Math.min(22,length*.91)-t*41;
          const r=sign*Math.min(1.27,length*.067)*Math.sin(u*Math.PI)**.53;
          q.copy(a).lerp(b,u).addScaledVector(side,r*Math.sin(angle)).addScaledVector(up,r*Math.cos(angle));
          this.coil(p,q,.138,0xff182c,gain);p.copy(q)
       }
    }
 }
 coil(a,b,width,hex,pulse){
    this.sparks.put(a,b,width,1,colour(hex),pulse)
 }
 exhaust(at,up,hex,length,gain,seed){
    const tint=colour(hex);
    tail.copy(at);tail.y+=length*up;
    this.rays.put(tail,at,.25,TRACER,tint,gain,.1,this.time,seed);
    for(let i=0;i<6;i++){
       const u=(this.time*2.5+seed*.081+i*.381966)%1;
       const spin=seed+i*2.4;
       start.copy(at);start.y+=length*up*u;
       start.x+=Math.sin(spin)*(.21+u*.57);
       start.z+=Math.cos(spin)*(.21+u*.57);
       end.copy(start);end.y+=length*up*(.05+u*.13);
       this.sparks.put(end,start,.041,0,tint,(1.-u)*gain*2.6)
    }
 }
 gunCharge(fx,a,kind,from,aim,hex,power,radius){
    start.copy(mount(fx,a,kind,from,a.gunSide));
    axis.subVectors(aim,start).normalize();
    windup(this,start,axis,spectrum(a,hex,kind),sat(power),radius,true,a.key*73)
 }
 bolt(fx,s,dir,hex){
    const color=spectrum(s.a,hex,'bolt'),comet=s.a.id===MARK42;
    const speed=s.v.length(),d=speed*s.age;
    const len=comet?17:34,seed=(s.key*73)&511,r=comet?.66:.57;
    let path=this.paths.get(s.key);
    if(!path||path.ballistic||path.a!==s.a||path.age>s.age+.07){
       const from=s.p.clone().addScaledVector(dir,-d);
       path={a:s.a,from,start:from.clone(),head:V(),t:0,age:s.age,live:true,color,seed,r};
       if(this.paths.size>=64)this.paths.delete(this.paths.keys().next().value);
       this.paths.set(s.key,path)
    }
    path.head.copy(s.p);path.live=true;path.age=s.age;
    if(s.age<.058)path.start.copy(mount(fx,s.a,'charged',path.from,s.a.gunSide));
    if(d>68)path.start.copy(s.p).addScaledVector(dir,-68);
    tail.copy(s.p).addScaledVector(dir,-Math.min(d,len));
    if(d<len&&s.a.id!==CLERK)tail.lerp(mount(fx,s.a,'charged',tail,s.a.gunSide),1-smoothstep(d,len*.55,len));
    if(tail.distanceToSquared(s.p)<.003)return;
    this.rays.put(tail,s.p,r,BOLT,color,.98,0,s.age,seed);
    this.flares.put(s.p,dir,r*7.7,0,color,1.03,.4,s.age,seed);
    wake(this,s.p,dir,color,s.age,speed,r,seed);
    this.illuminate(tail,s.p,color,.48,4.45,0)
 }
 // Ballistic tracers follow only the last observed stretch of flight.
 // A cooling streak can't extend past a wall or follow the next volley.
 tracer(s,dir,hex,width,span,life){
    const distance=Math.min(span,s.age*s.v.length());
    if(distance<.05)return;
    let p=this.paths.get(s.key);
    if(!p||!p.ballistic||p.a!==s.a||p.age>s.age+.07){
       if(this.paths.size>=64)this.paths.delete(this.paths.keys().next().value);
       p={a:s.a,start:V(),head:V(),r:width,color:colour(hex),seed:this.seed(),ballistic:life};
       this.paths.set(s.key,p)
    }
    p.start.copy(s.p).addScaledVector(dir,-distance);
    p.head.copy(s.p);p.age=s.age;p.t=0;p.live=true
 }
 afterglow(a,b,width,seed,color,heavy,thin){
    if(this.drift.length===32)this.drift.shift();
    this.drift.push({a:a.clone(),b:b.clone(),width,seed,color,heavy,thin,t:0})
 }
 trails(){
    for(const [key,p] of this.paths){
       if(p.ballistic){
          if(!p.live)p.t+=this.dt;
          const u=p.t/p.ballistic;
          if(u>=1){this.paths.delete(key);continue}
          tail.copy(p.start).lerp(p.head,.88*u);
          this.rays.put(tail,p.head,p.r,TRACER,p.color,(1-u)**1.4,u,p.age+p.t,p.seed);
          continue
       }
       const life=p.a.id===MARK42?.285:.39;
       if(!p.live){
          if(!p.shed){this.afterglow(p.start,p.head,p.r,p.seed,p.color,false,false);p.shed=true}
          p.t+=this.dt;
          if(p.t>=life){this.paths.delete(key);continue}
       }
       if(p.head.distanceToSquared(p.start)<=.09)continue;
       // The core burns out from the released end. Keep the impact fixed
       // and leave a dim, full-length ion trail as the core contracts.
       const u=p.t/life,glow=1-smoothstep(u,.16,1);
       this.rays.put(p.start,p.head,p.r*.82,TRAIL,p.color,.86*glow,.0,p.age+p.t,p.seed);
       if(!p.live){
          tail.copy(p.start).lerp(p.head,smoothstep(u,.16,.94));
          if(u<.88)this.rays.put(tail,p.head,p.r*(.88-.52*u),BOLT,p.color,.91*glow,u,p.age+p.t,p.seed);
       }
    }
    for(let i=this.drift.length-1;i>=0;i--){
       const r=this.drift[i];
       if(r.t>.59)this.drift.splice(i,1);
       else{residue(this,r);r.t+=this.dt}
    }
 }
 naval(a,b,width,source,age,travel,main=true){
    const size=source.ship,hot=colour(source.color);
    axis.subVectors(b,a);
    const d=axis.length();
    if(d<.04)return;
    axis.divideScalar(d);
    const seed=source.key||source.index||0;
    const radius=width*(size?.82:.87);
    this.rays.put(a,b,radius,TRACER,hot,main?.89:.61,age/travel,age,seed);
    if(main){
       this.flares.put(b,axis,radius*5.6,2,hot,.66,.19,age,seed);
       if(size&&age<.18){
          const u=age/.18;
          this.flares.put(a,axis,radius*(9+8*u),0,hot,(1.-u)**2*1.44,u,age,seed);
          this.flares.put(a,axis,radius*(1.7+6*u),3,hot,1.-u,u,age,seed)
       }
       if(size&&b.distanceToSquared(this.cam.position)<180**2){
          wake(this,b,axis,hot,age,d/Math.max(.017,Math.min(.4*travel,age)),radius,seed,true);
          this.illuminate(a,b,hot,.29,5.25,0)
       }
    }
 }
 draw(fx,sim){
    const now=this.time,dt=this.dt;
    for(const shot of this.shots){
       const {a,from,side,color}=shot;
       let at=shot.socket?socketAt(fx,a,shot.socket,from):mount(fx,a,'charged',from,side);
       if(shot.contact){
          const to=shot.contact;
          if(axis.subVectors(to,at).dot(tail.subVectors(to,from))<=0)at=from;
          if(at.distanceToSquared(to)>.002){
             this.rays.put(at,to,.38,BOLT,color,.96,0,0,this.seed());
             // Even a point-blank hit with no rendered flight frame gets
             // the same release as a distant shot. Never bridge to a new aim.
             if(this.paths.size>=64)this.paths.delete(this.paths.keys().next().value);
             this.paths.set(shot,{a,start:at.clone(),head:to.clone(),closed:true,live:false,
                r:a.id===MARK42?.66:.57,color,seed:this.seed(),age:0,t:0})
          }
       }
       axis.set(Math.sin(a.yaw)*Math.cos(a.pitch),Math.sin(a.pitch),Math.cos(a.yaw)*Math.cos(a.pitch));
       if(shot.socket&&shot.dir)axis.copy(shot.dir);
       const b=this.burst(at,axis,color,a.id===SIEGE?1.68:a.id===RAPTOR?1.32:1.04,'muzzle',a.id===SIEGE?39:23);
       b.anchor=shot
    }
    this.shots.length=0;
    for(let i=this.channels.length-1;i>=0;i--){
       const r=this.channels[i];
       if(r.emitted)r.t+=dt;
       if(!r.fresh)r.age+=dt
       const {kind,owner:a,color,width,profile:shape}=r;
       if(r.duel){
          const lock=a.beamBind;
          if(!lock||lock.kind!==kind||lock.index!==r.channel){this.channels.splice(i,1);continue}
          r.from.copy(a.p).add(lock.origin);r.to.copy(lock.point);
          r.age=Math.min(r.age,.04)
       }
       const hold=held.has(kind),large=shape===TORRENT||shape===PLASMA,thin=shape===NEEDLE;
       const life=hold&&!r.final?Math.max(.19,r.duration):r.duration;
       if(r.age>=life){this.channels.splice(i,1);continue}
       const u=r.age/life;
       // Switch off at the muzzle first. Detached grains remain in the
       // world while the last bright front travels to the contact point.
       const pulse=!r.duel&&exposure.has(kind);
       const drain=r.final?smoothstep(u,.37,.99):pulse?smoothstep(u,.43,.99):0;
       const electric=shape===RAILSHOT;
       const glow=1.-smoothstep(u,electric?(kind==='ult'?.83:.56):r.final?.42:hold?.66:pulse?.53:.29,1.);
       const salvo=a.st?.sf&&kind==='ult';
       const scale=salvo?(thin?.81:large?.81:electric?1.32:.62):large?.79:kind==='photon'?1.73:thin?1.25:pulse?1.22:1.04;
       const size=width*scale;
       const radius=size*(.64+.36*glow)*(1.-.54*drain);
       const seed=r.seed;
       const node=r.index==null?null:a.nodes?.[r.index];
       if(r.released)start.copy(r.released);
       else if(r.socket){
          // Let the leading flash ride the muzzle, then detach the pulse before recoil.
          if(!r.emitted||r.age<.045){
             const tip=socketAt(fx,a,r.socket,r.from);
             if(axis.subVectors(r.to,tip).dot(out.subVectors(r.to,r.from))>0)(r.attachment??=V()).copy(tip)
          }
          start.copy(r.attachment||r.from)
       }
       else if(a.st?.sf&&r.channel!=null&&kind!=='vulcan'){
          const slot=kind==='longRifle'?1:r.channel;
          const tip=fx.rigs.get(a.key)?.rig.emitters?.[slot];
          if(tip&&!a.dead&&(hold||!r.emitted||kind==='calidus')){
             tip.getWorldPosition(gun);
             if(gun.distanceToSquared(r.from)<64&&axis.subVectors(r.to,gun).dot(out.subVectors(r.to,r.from))>0)
                (r.attachment??=V()).copy(gun)
          }
          start.copy(r.attachment||r.from)
       }else if(r.source){
          const rig=fx.rigs.get(a.key)?.rig;
          const socket=r.source==='lion'?rig?.reactor:rig?.blades?.[0]?.tip;
          const active=r.source==='ice'?rig?.form==='thunder':a.fired&&!a.act&&(r.source==='royal')===!!a.awake;
          if(socket&&active&&!a.dead){
             socket.getWorldPosition(gun);
             // Keep the effect on the near side of a wall or point-blank victim.
             const ray=out.subVectors(r.to,r.from),delta=axis.subVectors(gun,r.from);
             if(delta.dot(ray)>0&&delta.dot(ray)<ray.lengthSq())(r.attachment??=V()).copy(gun)
          }
          start.copy(r.attachment||r.from)
       }else if(r.bore!=null){
          const kit=fx.rigs.get(a.key)?.rig.pt;
          const barrel=r.bore?kit?.guns.find(g=>g.s===r.bore):kit?.main;
          // Only move the light. Cover, damage, and the hit point remain
          // authoritative even if a target is inside the length of a barrel.
          if(barrel?.travel>.96&&!a.dead){
             barrel.tip.getWorldPosition(gun);
             const delta=axis.subVectors(gun,r.from);
             if(delta.lengthSq()<81&&delta.dot(out.subVectors(r.to,gun))>0)
                (r.attachment??=V()).copy(gun)
          }
          start.copy(r.attachment||r.from)
       }else if(node&&node.p.distanceToSquared(r.from)<49)start.copy(node.p);
       else if(!r.emitted||hold||kind==='charged'||kind==='photon')start.copy(mount(fx,a,kind,r.from,r.side));
       else start.copy(r.from);
       if(pulse&&!r.released&&(r.age>=.065||a.dead)){
          if(axis.subVectors(r.to,start).dot(out.subVectors(r.to,r.from))<=0)start.copy(r.from);
          r.released=start.clone()
       }
       end.copy(r.to);
       if(electric&&kind==='xiphias'){
          // Travel as a finite bolt, up to 30m long, with no change to hit range.
          const d=start.distanceTo(end)||1;
          const head=Math.min(1,.14+u*3.3);
          const tail=Math.max(0,head-30/d,smoothstep(u,.46,.96));
          end.lerp(start,1-head);start.lerp(end,tail/head)
       }
       if(drain>0)start.lerp(end,drain);
       axis.subVectors(end,start);
       const length=axis.length();
       if(length<.002){r.fresh=false;continue}
       axis.divideScalar(length);
       if(electric)this.arc(start,end,axis,length,now,seed,glow);
       if(r.source==='ice')this.arc(start,end,axis,length,now,seed,glow,0xb1efff,0xa088ff,1.73);
       if(r.source==='lion')this.lion(start,end,axis,length,now,glow);
       const power=glow*(electric?1.09:salvo?(thin?.68:large?1:.58):large?.81:thin?1.13:.99);
       const force=(r.final?1.3:.72)*Math.exp(-r.age*24);
       const batch=shape===PLASMA?this.umbra:this.rays;
       batch.put(start,end,radius,shape,color,r.dark?power*.57:power,u,r.t,seed,force);
       if(r.dark)this.umbra.put(start,end,radius,9,color,glow,u,r.t,seed);
       if(!r.emitted||r.final&&r.fresh){
          const smallBore=r.socket&&(kind==='vulcan'||kind==='gatling');
          const scale=smallBore?(kind==='vulcan'?.21:.39):large?Math.min(2.48,size*1.33):thin?.64:1.13;
          const b=this.burst(start,axis,color,scale,'muzzle',smallBore?6:large?72:thin?9:34);
          if(r.socket||muzzleKinds.has(kind)||node)b.anchor={a,socket:r.socket,from:r.from.clone(),side:r.side,kind,index:r.index};
          if(r.final&&r.contact){
             const wave=this.burst(end,axis,color,1.88,'nova',121);
             wave.from=start.clone()
          }
          r.emitted=true
       }
       if((!r.shed&&u>.23)||(large&&r.t>=(r.nextDust??.11))){
          this.afterglow(start,end,size,seed+r.pulse*13,color,large,thin);
          r.shed=true;r.nextDust=r.t+.225
       }
       if(r.contact||!r.clipped&&kind==='photon'&&length<a.st.range-.1){
          this.flares.put(end,axis,(thin?2.8:large?5.7:3.9)*Math.sqrt(Math.max(.7,size)),1,color,
             power*(salvo&&!large?.23:large?.86:.54),u,now,seed)
       }
       if(kind==='node'&&length>4){
          out.copy(start).lerp(end,Math.min(.99,.04+u*1.32));
          this.flares.put(out,axis,1.26,2,color,power*.85,u,now,seed);
          this.flares.put(out,axis,1.41+u,3,color,power*.87,u,now,seed)
       }
       if(large){
          this.flares.put(start,axis,radius*3.28,0,color,power*(.62+.31*force)*(1-drain),u,now,seed);
          const rings=kind==='ult'&&a.id===HINU?3:2;
          for(let k=0;k<rings;k++){
             const t=(r.t*2.1+k/rings)%1;
             const gap=Math.min(length*.87,size*10);
             out.copy(start).addScaledVector(axis,t*gap);
             this.flares.put(out,axis,radius*(.96+1.36*t),3,color,glow*(1.-t)*1.15*(1.-drain),t,now,seed+k)
          }
       }
       if(length>1.21&&power>.026){
          entrain(this,start,end,color,radius,r.t,seed,power,large,thin);
          if(large||shape===GRAVITY||kind==='charged'||kind==='rail'||kind==='module'&&width>.7)
             streamers(this,start,end,color,radius,r.t,seed,power,large,shape===GRAVITY);
          this.illuminate(start,end,color,power*(large?1.12:thin?.41:.78),large?Math.max(8,radius*6.5):thin?4.7:6.22,
             glow*(large?1.0:thin?0:.34))
       }
       r.fresh=false
    }
    this.trails();
    for(let i=this.bursts.length-1;i>=0;i--){
       const b=this.bursts[i];
       if(b.t>.67){this.bursts.splice(i,1);continue}
       b.tip=null;
       if(b.anchor&&b.t<.42){
          const {a,from,side,kind,index}=b.anchor;
          const node=index==null?null:a.nodes?.[index];
          const muzzle=b.anchor.socket?socketAt(fx,a,b.anchor.socket,from):node?node.p:mount(fx,a,kind||'charged',from,side,8);
          if(!a.dead&&muzzle.distanceToSquared(b.point)<64&&(!a.act||a.act.kind!=='slash')){
             b.tip=(b.socket??=V()).copy(muzzle);
             if(b.t<.04)b.point.copy(muzzle)
          }
       }
       spray(this,b,sim.fleet?0:44);
       b.t+=dt
    }
 }
 finish(){
    const s=this.stats;
    s.dropped=this.umbra.dropped+this.rays.dropped+this.sparks.dropped+this.flares.dropped;
    s.umbra=this.umbra.flush();s.rays=this.rays.flush();s.sparks=this.sparks.flush();s.flares=this.flares.flush();
    s.bursts=this.bursts.length;s.channels=this.channels.length;
    this.layer.visible=s.rays+s.sparks+s.flares>0
 }
}
