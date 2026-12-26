import {V,T,TAU,rng,UP,XAXIS,clamp,smoothstep} from './common.js';

// Stable samples in a local cylindrical frame. No calls into the battle RNG
// and no spawn probability per rendered frame. A pause freezes the same motes.
const random=rng(702631),samples=Array.from({length:512},()=>({
   angle:random()*TAU,phase:random(),pitch:random(),reach:random(),size:random(),life:random()
}));
const x=V(),y=V(),p=V(),q=V(),v=V(),h=V(),n=V();
const white=new T.Color(0xbafaff),gold=new T.Color(0xff9b2c),ember=new T.Color(0xff4915);
function basis(axis){
   n.copy(axis).normalize();
   x.crossVectors(n,Math.abs(n.y)>.94?XAXIS:UP).normalize();
   y.crossVectors(n,x)
}
function point(out,center,s,r,angle){
   return out.copy(center).addScaledVector(n,s)
      .addScaledVector(x,Math.cos(angle)*r).addScaledVector(y,Math.sin(angle)*r)
}
const frac=f=>f-Math.floor(f);

// A converging helix and a shower of individual grains have distinct speeds.
// The charge winds up faster as it collapses into the bore.
export function windup(fx,center,axis,color,energy,radius,heavy,seed){
   if(energy<.035)return;
   basis(axis);
   const t=fx.time,hot=energy**2,span=radius*(.36+.64*energy);
   const width=radius*(heavy?.069:.098);
   const count=heavy?97:27;
   for(let i=0;i<count;i++){
      const j=samples[(i+seed)&511];
      const u=frac(t*(1.42+j.pitch*1.5)+j.phase);
      const a=j.angle+u*(heavy?2.15:1.3)+t*.6;
      const r=(1.-u)**.78*span*(.46+j.reach*.86);
      const d=(1.-u)*span*(j.life*1.73-.65);
      point(p,center,d,r,a);
      const tail=.025+j.size*j.size*.18;
      point(q,center,d*(1+tail),r+tail*span,a-tail*1.8);
      const gain=(1.1+2.6*j.life)*energy*smoothstep(u,.0,.26);
      fx.sparks.put(q,p,(.11+.28*j.size)*width,0,i%6?color:white,gain)
   }
   if(heavy){
      for(let b=0;b<3;b++){
         // The arcs are bent in 3D, with the ends fading into the field.
         for(let j=0;j<=23;j++){
            const u=j/23,ang=t*(4.7+b*.52)+u*3.2+b*TAU/3;
            const r=span*(1-u)*(.81+.14*Math.sin(t*7+b));
            point(p,center,Math.sin(u*4.5+t*3+b)*r*.75,r,ang);
            if(j)fx.sparks.put(q,p,width*.19,1,color,hot*1.44*Math.sin(u*3.13));
            q.copy(p)
         }
      }
   }
   const spin=t*(heavy?2.4:3.89)+seed;
   fx.flares.put(center,n,radius*(.28+.55*energy+.3*hot),0,color,energy*(1.14+.81*hot),0,t,spin);
   if(heavy){
      fx.flares.put(center,n,radius*(1.06-.69*hot),3,color,energy*1.86,.1,t,spin);
      fx.flares.put(center,n,radius*(.85+.24*hot),2,color,hot*.49,.1,t,seed)
   }
   fx.illuminate(center,center,color,energy*radius*.25,radius*1.42,0);
}

// Advect small luminous clumps on the skin of the beam. Some leave the flow
// on tangents, so a heavy cannon sheds an uneven shower rather than a tube.
export function entrain(fx,a,b,color,width,t,seed,power,heavy,needle){
   v.subVectors(b,a);const length=v.length();
   if(length<.3||power<.05)return;
   basis(v);
   const num=heavy?Math.min(146,48+Math.floor(length*1.6)):needle?9:24;
   const size=clamp(width,.34,1.82);
   const radius=heavy?width*1.26:width*1.43;
   for(let i=0;i<num;i++){
      const j=samples[(i+seed)&511];
      const speed=(heavy?43:72)*(1.+1.35*j.pitch);
      const s=frac(j.phase+t*speed/length)*length;
      const u=s/length;
      const spin=t*(j.life-.5)*8+j.angle+u*2.2;
      const r=radius*(.78+j.reach*j.reach*1.94)+.066;
      const tail=Math.min(s,.14+size*(.18+2.1*j.size**3));
      point(p,a,s,r,spin);
      point(q,a,s-tail,r*(1.-tail*.046),spin-.014*tail);
      const gain=power*(1.26+j.reach*1.6)*smoothstep(u,0,.067)*(1-smoothstep(u,.9,1.));
      fx.sparks.put(q,p,(.022+.038*j.life)*Math.sqrt(size),0,i%6?color:white,gain)
   }
}

// A pulse ejects a cone at the muzzle. Impacts spray into the incoming
// hemisphere. Hot chips cool through amber to red while ions stay chromatic.
export function spray(fx,batch,gravity){
   const {point:at,axis,color,t,scale,seed,mode,count}=batch;
   const contact=mode==='metal'||mode==='guard';
   const guard=mode==='guard',blast=mode==='nova';
   basis(axis);
   const spread=Math.sqrt(scale);
   for(let i=0;i<count;i++){
      const j=samples[(i+seed)&511];
      const age=t-j.phase*(blast?.086:.034);
      if(age<0)continue;
      const spark=contact&&!guard&&i%2===1;
      const life=(.105+.28*j.life)*(contact?1.33:blast?1.72:1.23);
      if(age>=life)continue;
      const f=age/life;
      const side=(6.+j.reach*(blast?46.:contact?38.:21.))*spread;
      const along=(guard?-2.3*j.pitch:contact?-3.-j.pitch**2*28.:blast?58.*(j.pitch-.4):6.+j.pitch*29.)*spread;
      const roll=j.angle+(guard?age*5:0);
      point(v,at,along*age,side*age,roll);
      if(spark)v.y-=gravity*age*age*.5;
      const before=Math.max(0,age-(.008+.045*j.size*j.size)*(1.-f*.86));
      point(h,at,along*before,side*before,roll);
      if(spark)h.y-=gravity*before*before*.5;
      const gain=(1.-f*f)*(3.1+1.7*j.size);
      const width=(.031+.068*j.size)*Math.sqrt(spread)*(1.-.73*f);
      const tint=spark?(f>.58?ember:gold):i%5?color:white;
      fx.sparks.put(h,v,width,0,tint,gain);
      if(i%9===0&&j.size>.37)fx.flares.put(v,n,width*15,2,tint,.38*gain,f,t,j.pitch)
   }
   const life=blast?.46:contact?.34:scale>1.32?.42:.32;
   if(t>=life)return;
   const u=t/life,decay=1.-u;
   const radius=(contact?4.54:4.17)*scale*(.53+.65*Math.sin(3.14159*u));
   fx.flares.put(batch.tip||at,n,radius,contact?1:0,color,decay**1.38*(blast?1.4:1.16),u,t,seed*.13);
   if(blast){
      // A pair of expanding pressure fronts run down the clipped segment.
      // Keep their emission in world space after the gun starts to retract.
      for(let i=0;i<2;i++){
         const f=(u-.13*i)*1.49;
         if(f<=0||f>=1)continue;
         v.copy(batch.from).lerp(at,1.-(1.-f)**1.64);
         fx.flares.put(v,n,(2.29+6.15*f)*(1.-i*.18),4,color,(1.-f)*1.21,f,t,seed+i)
      }
      fx.flares.put(at,n,1.6+12.*(1.-decay**2),4,color,decay**1.58*2.3,u,t,seed);
      fx.flares.put(at,UP,2.1+13.6*Math.sqrt(u),4,color,decay**1.86*.97,u,t,seed+12)
   }else if(guard||mode==='muzzle'&&scale>=1){
      point(v,at,(contact?-.32:3.4)*scale*u,0,0);
      fx.flares.put(v,n,scale*(.48+(1.-decay**2)*(guard?5.6:2.78)),3,color,
         decay**1.45*(guard?2.9:1.63),u,t,seed)
   }
}

// Local flow curls around a pulse in flight. The streaks left behind slow
// down as their parent moves away. Tail never leads the projectile.
export function wake(fx,head,axis,color,age,speed,width,seed,ship=false){
   basis(axis);
   const count=ship?12:29;
   const length=ship?Math.min(44,speed*.22):28.6;
   for(let i=0;i<count;i++){
      const j=samples[(i+seed)&511];
      const f=frac(j.phase+age*(ship?3.:4.6));
      const d=length*f;
      if(d>speed*age)continue;
      const r=width*(.6+j.reach*2.4+f*3.46);
      point(p,head,-d,r,j.angle);
      point(q,head,-Math.min(speed*age,d+(.29+1.36*j.size)*(1.-.62*f)),r*.87,j.angle);
      fx.sparks.put(q,p,(ship?.052:.037)*(1.+j.pitch*.78),0,i%7?color:white,(1.-f)*2.8)
   }
}

// Conductive streamers start and end in the same volume as the beam.
// Coherent intermediate knots move between two seeded shapes. Randomising
// the line every frame would turn a moving arc into distracting flicker.
export function streamers(fx,a,b,color,radius,time,seed,gain,heavy,gravity){
   v.subVectors(b,a);
   const length=v.length();
   if(length<1.5||gain<.06)return;
   basis(v);
   const bands=heavy?4:2;
   const steps=clamp(Math.ceil(length/(heavy?.67:1.06)),12,58);
   const clock=time*16;
   const shape=Math.floor(clock),blend=smoothstep(frac(clock),0,1);
   for(let strand=0;strand<bands;strand++){
      const j=samples[(seed+strand*71)&511];
      const extent=heavy?.4+j.size*.5:.62;
      const start=frac(time*(.94+j.life*.4)+j.phase)*(1.-extent);
      const angle=j.angle+time*(j.pitch-.5)*6.;
      const r=radius*(heavy?1.33:1.84);
      const width=heavy?.026+.018*j.size:.027;
      for(let i=0;i<=steps;i++){
         const f=i/steps,u=start+extent*f;
         const envelope=Math.sin(f*Math.PI);
         const k=seed+strand*79+i*5+shape*61;
         const j0=samples[k&511],j1=samples[(k+61)&511];
         const dx=j0.reach+(j1.reach-j0.reach)*blend-.5;
         const dy=j0.pitch+(j1.pitch-j0.pitch)*blend-.5;
         const az=angle+f*(gravity?6.85:2.45)+.48*Math.sin(u*16.+time*15.+seed);
         const reach=(.47+.56*envelope+.16*Math.sin(27.*u-time*17.+j.angle));
         point(p,a,u*length,r*reach,az).addScaledVector(x,r*dx*.38).addScaledVector(y,r*dy*.38);
         if(i>0)fx.sparks.put(q,p,width,1,strand===0?white:color,gain*envelope*(.66+.52*envelope));
         if(heavy&&i%14===6&&envelope>.5){
            h.copy(p).addScaledVector(n,-.43).addScaledVector(x,r*dx*1.27).addScaledVector(y,r*dy*1.27);
            fx.sparks.put(p,h,width*.86,1,color,gain*.62)
         }
         q.copy(p)
      }
   }
}

// Residual grains remain at the previous discharge even when the muzzle
// moves. Drag shortens each trail and the last few grains cool to embers.
export function residue(fx,r){
   const {a,b,seed,t,heavy,color}=r;
   v.subVectors(b,a);
   const length=v.length();
   if(length<.25)return;
   basis(v);
   const width=Math.min(1.92,r.width);
   const count=heavy?118:r.thin?13:35;
   for(let i=0;i<count;i++){
      const j=samples[(seed+i)&511];
      const age=t-j.pitch*(heavy?.12:.06);
      const life=(heavy?.52:.34)*(.56+.56*j.life);
      if(age<0||age>life)continue;
      const f=age/life,speed=1.-Math.exp(-age*5);
      const radius=width*(.48+2.9*j.reach+speed*(.3+2.78*j.size));
      const s=length*j.phase+(1-j.phase)*speed*width*3;
      point(p,a,s,radius,j.angle+age*(j.pitch-.5));
      point(q,a,s-(.052+.284*j.pitch)*(1-f),radius-.08*(1-f),j.angle+age*(j.pitch-.5));
      const hot=i%11===0?white:color;
      const size=(.018+.049*j.size)*(1-f*.59);
      fx.sparks.put(q,p,size,0,hot,(1.-f)**1.3*(1.71+1.76*j.size));
      if(i%13===0)fx.flares.put(p,n,size*17.,2,hot,.42*(1-f),f,t,seed+i)
   }
}
