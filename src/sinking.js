import {T,V,PI,UP,rng,sat,group,smoothstep} from './common.js';
import {warship,hullPaint,turrets} from './capital.js';
import {prop} from './foundry.js';
import {ignition,fireworks,launchPlan} from './fireworks.js';
import {plasma} from './plasma.js';

export const sinkDuration=12.4;
const splitAt=6.36;
const blue=0x36adff,white=0xfff6d8,gold=0xffb552,heat=0xff5012;
const ring=new T.Quaternion().setFromUnitVectors(V(0,0,1),UP);
const path=[
 // time, local point on the hull, radius in metres
 [.04,19,11,-8,12],[.57,17,5,6,9],[1.02,12,6,21,11],[1.62,2,8,32,15],
 [2.12,0,7,43,18],[2.76,4,10,22,15],[3.14,-4,5,13,9],[3.51,5,7,7,13],
 [3.87,6,9,-3,14],[4.17,0,14,-13,18],[4.63,3,18,-20,17],[4.98,15,4,-34,15],
 [5.36,-13,3,-32,17],[5.59,4,1,-42,21],[splitAt,1,5,-6,39],
 [6.87,13,6,12,21],[7.37,-9,-1,-16,24],[8.32,10,6,41,24],
 [9.06,27,-9,-33,14],[10.08,-24,4,-40,11]
];
// Preserve the exact triangles and coating of the live ship. Separate the two
// nacelles, bridge, bow and central frames so they tumble with different inertia.
function sections(root,team,random,clock){

   const hull=warship(team),index=hull.index.array,vertices=hull.attributes.position;
   const chunks=Array.from({length:8},()=>[]);
   for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      const x=(vertices.getX(a)+vertices.getX(b)+vertices.getX(c))/3;
      const y=(vertices.getY(a)+vertices.getY(b)+vertices.getY(c))/3;
      const z=(vertices.getZ(a)+vertices.getZ(b)+vertices.getZ(c))/3;
      const k=z>27?0:y>9&&z<0?1:x>10?2:x< -10?3:z< -25?4:z>6?5:x>0?6:7;
      chunks[k].push(a,b,c)
   }
   const material=hullPaint(),coat=material.onBeforeCompile;
   material.customProgramCacheKey=()=>'armada-wreck-1';
   material.onBeforeCompile=shader=>{
      coat(shader);
      shader.uniforms.wreckTime=clock;
      shader.fragmentShader='uniform float wreckTime;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
         // The ignition front runs forward along the hangar, then back
         // through the ammunition trunk. The pattern moves with the plating.
         vec2 uvScar=vPanel.xz*.043+vPanel.yy*vec2(.039,.054);
         float charred=texture2D(nuCoat,uvScar).b*.55+texture2D(nuCoat,uvScar*2.76).a*.52;
         float fuse=2.08+(44.-vPanel.z)*.041;
         if(vPanel.x>10. && vPanel.z>-14.)fuse=min(fuse,abs(vPanel.z+10.)*.041);
         float elapsed=wreckTime-fuse+charred*.51;
         float ash=smoothstep(-.16,.68,elapsed);
         float cuts=smoothstep(.56,.69,charred);
         outgoingLight*=1.-ash*(.87-.26*charred);
         outgoingLight+=vec3(1.,.103,.015)*ash*cuts*(.41+2.93*exp(-max(elapsed,0.)*.79));
         outgoingLight+=vec3(1.,.31,.05)*ash*exp(-abs(elapsed-.35)*3.)*.39;
         #include <opaque_fragment>`)
   };
   const velocities=[[1.7,3.8,6.4],[-3.5,5.6,-2.7],[6.62,-2.25,-2.12],[-6.85,1.23,-3.5],
      [1.43,-3.78,-5.32],[-1.35,-1.94,3.14],[3.22,1.3,.65],[-3.63,-3.98,1.85]];
   const parts=chunks.map((ids,i)=>{
      const mesh=new T.BufferGeometry(),remap=new Map();
      for(const id of ids)if(!remap.has(id))remap.set(id,remap.size);
      for(const [key,src] of Object.entries(hull.attributes)){
         const len=src.itemSize,buffer=new src.array.constructor(remap.size*len);
         for(const [id,j] of remap)for(let n=0;n<len;n++)buffer[j*len+n]=src.array[id*len+n];
         mesh.setAttribute(key,new T.BufferAttribute(buffer,len,src.normalized))
      }
      mesh.setIndex(ids.map(id=>remap.get(id)));mesh.computeBoundingBox();
      const label=mesh.boundingBox.getCenter(V()),body=group(root,...label.toArray());
      const panel=new T.Mesh(mesh,material);panel.position.copy(label).negate();body.add(panel);
      const add=(kit,name,x,y,z)=>prop(body,kit,name,x-label.x,y-label.y,z-label.z);
      const spin=V(random()-.5,random()-.5,random()-.5).normalize();
      return {label,body,add,spin,velocity:V(...velocities[i]),turn:(.16+random()*.29)*(i===0?.57:1)}
   });
   parts[2].add('armada','FlightDeck',18.9,6.5,3);
   parts[2].reactor=parts[2].add('armada','Reactor',18.9,10.1,-8);
   parts[1].add('armada',team?'CrimsonIsland':'AzureIsland',0,0,0);
   parts[3].add('armada',team?'CrimsonHangar':'AzureHangar',0,0,0);
   for(const [z,y] of turrets)parts[z>27?0:z>6?5:6].add('fleet','TwinMount',0,y,z).rotation.y=.67;
   return parts
}

export class Sinking{
 constructor(sim,fx,index,settings,events){
    const u=sim.fleet.ships[index];
    this.ship=u;this.duration=sinkDuration;this.clock={value:0};this.settings=settings;
    this.core=!!events.find(e=>e.type==='sunk'&&e.ship===index)?.core;
    this.origin=u.p.clone();this.previous=-1;
    for(const obj of fx.root.children)if(!obj.isLight)obj.visible=false;
    for(const light of fx.lights)light.intensity=0;
    const root=this.root=group(fx.root);
    root.position.copy(this.origin);root.rotation.y=u.face<0?PI:0;root.scale.setScalar(u.size);
    const seed=sim.fleet.seed^Math.floor(sim.t*120),random=rng(seed);
    this.parts=sections(root,u.team,random,this.clock);
    this.plumes=Array.from({length:settings.quality?4:2},()=>{
       const clock={value:0},cloud=plasma(clock,settings.quality,true);
       fx.root.add(cloud);return {cloud,clock}
    });
    const clock=this.starClock={value:0};
    const sparks=this.sparks=fireworks(launchPlan(true,settings.quality,seed),clock,-1e4,settings.quality);
    sparks.scale.setScalar(3.25);sparks.position.copy(this.origin);fx.root.add(sparks);
    this.scrap=[];
    for(const [when,x,y,z,r] of path){
       const n=Math.floor((when===splitAt?134:22)*(settings.quality?1:.65));
       for(let i=0;i<n;i++){
          const d=V(random()-.5,random()-.41,random()-.5).normalize();
          const v=d.multiplyScalar(r*(.45+random()*2.48));
          this.scrap.push({when:when+random()*.167,p:V(x,y,z),v,size:.061+r*.027*random()**2,
             life:.51+random()*(when===splitAt?4.9:1.85),spark:i%4!==0,spin:random()*7+1})
       }
    }
    this.stage=Object.create(sim.fleet);
    // Keep the wider battle in motion, without advancing the authoritative
    // simulation or obscuring the cut with a foreground patrol.
    this.stage.units=sim.fleet.units.filter(q=>!q.dead&&q!==u&&q.p.distanceTo(u.p)>(q.ship?139:61))
       .map(q=>({...q,start:q.p.clone(),p:q.p.clone(),fire:0,flash:0,aim:null,shock:0}));
    this.stage.rounds=[];
    this.view={fleet:this.stage,player:{target:null}};
    this.pools=[fx.glints,fx.fragments,fx.wheel,fx.flares,fx.cores,fx.plumes,fx.fireballs,fx.spalls];
    fx.fireballs.mesh.renderOrder=13;fx.glints.mesh.renderOrder=15;fx.flares.mesh.renderOrder=11
 }
 point(x,y,z){
    const u=this.ship;
    return V(x*u.face,y,z*u.face).multiplyScalar(u.size).add(this.origin)
 }
 camera(cam,t){
    let eye,look,angle,roll;
    if(t<2.58){
       const k=t/2.58;
       eye=this.point(43+21*k,14+9*k,16+31*k);look=this.point(14-8*k,9,-6+29*k);
       angle=47+k*6;roll=.044-.087*k
    }else if(t<5.94){
       const k=(t-2.58)/3.36;
       eye=this.point(84+k*11,35-k*17,63-k*109);look=this.point(0,4,15-k*36);
       angle=41+k*4;roll=-.057+.118*k
    }else{
       const k=t-5.94,w=1-Math.exp(-Math.max(0,k-.41)*2.6);
       const d=96+w*38+k*7.1,f=.42-k*.102;
       eye=this.point(d*Math.cos(f),14+22*w+2.4*k,d*Math.sin(f));look=this.point(0,0,-2);
       angle=42+3*w+1.5*k;roll=.042-.014*k
    }
    cam.fov=angle;
    cam.position.copy(eye).sub(look).multiplyScalar(Math.max(1,1.42/cam.aspect)).add(look);
    cam.lookAt(look);cam.rotateZ(roll);
    if(this.settings.shake){
       const shock=path.reduce((k,[when,,,,r])=>when>t?k:k+r*.045*Math.exp((when-t)*9),0);
       cam.translateX(shock*.34*Math.sin(t*56));cam.translateY(shock*.42*Math.cos(t*65));cam.rotateZ(shock*.013*Math.sin(t*29))
    }
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 cues(t,audio){
    for(const [when,x,,z,r] of path)if(when>this.previous&&when<=t){
       const pan=clampPan(when<2.58?-.31+x*.021:-z*.013);
       if(when===splitAt)audio.finale('burst',pan);
       else if(r>16)audio.finale('shell',pan,r*.79);
       else audio.finale('vent',pan)
    }
    for(const when of [1.74,4.08,5.66,7.88])if(when>this.previous&&when<=t)audio.finale('hull');
    this.previous=t
 }
 draw(fx,sim,cam,t){
    this.clock.value=t;this.camera(cam,t);
    const k=Math.max(0,t-splitAt),peel=k*(1-Math.exp(-3*k)),roll=-.023*t;
    fx.cameraQ.copy(cam.quaternion);
    this.root.rotation.z=roll;this.root.rotation.x=.042*smoothstep(t,2,7);
    for(const {body,label,velocity,spin,turn} of this.parts){
       body.position.copy(label).addScaledVector(velocity,peel);
       body.quaternion.setFromAxisAngle(spin,turn*peel)
    }
    this.parts[2].reactor.visible=t<.26;
    rootEmbers(fx,this.parts,cam,t,k);
    this.stage.time=sim.fleet.time+t;
    for(const q of this.stage.units)if(!q.ship){
       q.p.copy(q.start).addScaledVector(q.v,t*.38);
       q.dead=q.p.distanceToSquared(this.origin)<54**2||q.p.distanceToSquared(cam.position)<47**2
    }
    fx.land.orbit.draw(fx,this.view,cam);
    this.starClock.value=t-splitAt+ignition;this.sparks.visible=t>=splitAt-ignition&&t<splitAt+2.85;
    const coreLight=fx.lights[0],rim=fx.lights[1];
    coreLight.color.setHex(0xff7538);coreLight.intensity=0;rim.color.setHex(0x4c9bff);
    rim.position.copy(this.point(0,18,1));rim.intensity=1800*(1-smoothstep(k,.04,1.22));
    let plume=0;
    const glare=(p,s,w,c,a)=>fx.glints.add(p,s,w,1,c,cam.quaternion,a);
    for(let i=path.length-1;i>=0;i--){
       const [when,x,y,z,r]=path[i],age=t-when;
       if(age<0||age>3.4)continue;
       const central=when===splitAt;
       const p=this.point(x,y,z),rise=1-Math.exp(-age*6.2),spread=r*(.17+.86*rise+.21*age);
       const flash=Math.exp(-age*6.4),fire=1-smoothstep(age,.24,1.63);
       if(age<2.31&&plume<this.plumes.length){
          const {clock,cloud}=this.plumes[plume++];
          cloud.visible=true;clock.value=age+ignition;cloud.position.copy(p);cloud.position.y+=age*.94;
          cloud.scale.setScalar(spread);cloud.quaternion.copy(cam.quaternion)
       }
       if(age<.74){
          const pt=p.clone().lerp(cam.position,.045);
          fx.fireballs.add(pt,spread*1.5,spread*1.5,1,new T.Color(age/.74,0,0),cam.quaternion);
          if(!coreLight.intensity){coreLight.position.copy(p);coreLight.intensity=7200*flash*(central?10:1)}
          fx.glow(pt,r*4,central?blue:heat,2.31*flash);
          fx.glow(pt,r*1.7,white,3.83*flash);
          glare(pt,r*7,r*.16,central?blue:gold,1.86*flash);
          glare(pt,r*5,r*.029,white,3.04*flash);
          const size=r*2.69*rise;
          if(r>=14)fx.wheel.add(p,size,size,size,central?blue:gold,cam.quaternion,fire*(1-rise*.94))
       }
       if(central&&age<1.85){
          const radius=152*(1-Math.exp(-age*1.74));
          fx.wheel.add(p,radius,radius,radius,blue,ring,2.15*(1-age/1.85)**2);
          glare(p,286,1.48,blue,1.68*Math.exp(-age*2.65))
       }
       if(age<1.9)fx.glow(p,r*2.3,gold,.32*fire)
    }
    for(;plume<this.plumes.length;plume++)this.plumes[plume].cloud.visible=false;
    if(t>5.46&&t<splitAt){
       const rise=smoothstep(t,5.46,splitAt),p=this.point(0,13,-6);
       fx.glow(p,55*rise,blue,1.72*rise);glare(p,150*rise,.88,blue,2.21*rise);
       fx.glow(p,19*rise,white,1.84)
    }
    const rot=new T.Quaternion(),axis=V(.24,.91,.27).normalize();
    for(const q of this.scrap){
       const age=t-q.when;if(age<0||age>q.life)continue;
       const p=this.point(q.p.x+q.v.x*age,q.p.y+q.v.y*age,q.p.z+q.v.z*age);
       const alpha=sat((q.life-age)/.45),size=q.size*alpha;
       if(q.spark){
          const end=p.clone().sub(V(q.v.x*this.ship.face,q.v.y,q.v.z*this.ship.face).multiplyScalar(.093));
          fx.flares.segment(p,end,.136+size*.23,heat,1.68*alpha);
          fx.cores.segment(p,end,.047+size*.089,gold,1.4*alpha);
          fx.glow(p,size*3,heat,1.41*alpha)
       }else{
          rot.setFromAxisAngle(axis,age*q.spin);
          fx.spalls.add(p,size*2,size*1.6,size*1.8,0xfcbea1,rot)
       }
    }
    for(const pool of this.pools)pool.flush()
 }
 hud(h,sim){
    const t=this.clock.value,w=h.w,y=h.h,k=smoothstep(t,0,.15);
    const col=sim.result.win?'#ffdc92':'#ff7f71',dark='#020710f5';
    h.rect(0,0,w,63*k,dark);h.rect(0,y-62*k,w,63*k,dark);
    const c=h.ctx;c.save();c.globalAlpha=k;
    const label=sim.result.draw?'DRAW':sim.result.win?'FLAGSHIP DOWN':'FLAGSHIP LOST';
    h.text(label,w*.5,31,30,col,'center','barlow-condensed',700);
    h.text(this.ship.name+'  /  '+(this.core?'反应堆被引爆':'旗舰结构崩溃'),52,y-31,18,'#f5f9ff');
    h.text('ENTER   跳过',w-52,y-31,14,'#bdd2eb','right');
    const title=t<2.58?'01   舰体破裂':t<5.94?'02   弹药库殉爆':t<8.17?'03   主炉解体':'04   残骸漂流';
    h.text(title,w*.5,y-32,15,col,'center');
    h.rect(0,y-3,w*sat(t/sinkDuration),3,col);c.restore()
 }
}
function rootEmbers(fx,parts,cam,t,k){
   for(const [i,{body}] of parts.entries()){
      const age=t-[2.04,4.04,.09,3.37,4.92,2.65,3.56,3.87][i];
      if(age<0)continue;
      const strength=(.45+.49*Math.exp(-age*.67))*(1+.24*Math.sin(t*11+i))*sat(age*4);
      const pt=body.getWorldPosition(V()),front=pt.clone().lerp(cam.position,.09);
      fx.glow(front,(17+7*Math.cos(i*2.6))*strength,heat,.72*strength);
      if(k<.21)continue;
      const end=pt.clone().add(V(Math.sin(i)*11,5,Math.cos(i)*10));
      fx.glow(end,13,heat,.68*strength);
      for(let j=0;j<4;j++){
         const a=(t*(1.72+j*.09)+i*.11+j*.27)%1;
         const p=end.clone().add(V(2*Math.sin(j+3*i)*a,5*a,4*Math.cos(i+j)*a));
         fx.flares.segment(p,end.clone().lerp(p,.7),.166,0xff6e23,(1-a)*2.3)
      }
   }
}
const clampPan=n=>Math.max(-.78,Math.min(.78,n));
