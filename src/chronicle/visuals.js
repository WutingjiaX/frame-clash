import {T,V,PI,TAU,sat,smoothstep} from '../common.js';
import {centerOf,forward} from '../simulation/rules.js';
import {model,Scenery} from './scenery.js';

const amber=0xffb24e,hot=0xff3927,blue=0x22daff,green=0x50ffc6;
const parts={bridge:'Bridge',turret:'Battery',jam:'Repeater',bit:'Remote',clamp:'Inductor',debris:'Shrapnel',core:'Inductor',float:'Pontoon'};
function projection(root,disc=false){
 const m=new T.ShaderMaterial({
    uniforms:{tint:{value:new T.Color()},clock:{value:0},load:{value:0}},
    defines:{RADIAL:Number(disc)},depthWrite:false,transparent:true,side:T.DoubleSide,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
     varying vec2 v;uniform float clock,load;uniform vec3 tint;
     void main(){
        vec2 p=v*2.-1.;
        #if RADIAL
         float r=length(p);if(r>1.)discard;
         float a=atan(p.x,p.y)/6.28318+.5;
         float band=step(.93,r)+step(.88,r)*step(.54,fract(a*56.+clock*.6));
         float segment=step(.73,r)*step(r,.826)*step(a,load);
         float stripe=1.-smoothstep(.0,.035,abs(fract(r-clock*.37)-.47));
         float alpha=.073+.49*band+.22*stripe+.73*segment+.12*load;
        #else
         float r=abs(p.x);
         float edge=step(.91,r)+step(.56,fract(v.y*22.))*step(.78,r);
         float stripe=step(.86,fract(v.y*27.+r*.56-clock*3.6));
         float alpha=.091+.43*edge+.19*stripe+.118*load;
        #endif
        gl_FragColor=vec4(tint+.29*alpha,min(.88,alpha));
        #include <colorspace_fragment>
     }`
 });
 const plane=new T.Mesh(new T.PlaneGeometry(1,1),m);
 plane.rotation.x=-PI/2;plane.renderOrder=2;root.add(plane);
 return plane
}
function place(o,where,w,h,yaw,colour,t,ratio){
 o.visible=true;o.position.copy(where);o.rotation.set(-PI/2,yaw,0,'YXZ');o.scale.set(w,h,1);
 const u=o.material.uniforms;u.tint.value.setHex(colour);u.clock.value=t;u.load.value=ratio
}
function membrane(parent){
 const mesh=new T.Mesh(new T.SphereGeometry(1,72,44),new T.ShaderMaterial({
   uniforms:{clock:{value:0},tint:{value:new T.Color()},power:{value:1},prism:{value:0}},
   transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`varying vec3 dir,sight;varying vec2 coord;
    void main(){dir=normal;coord=uv;sight=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying vec3 dir,sight;varying vec2 coord;
    uniform vec3 tint;uniform float power,prism,clock;
    void main(){
      float fres=pow(1.-abs(dot(normalize(dir),normalize(sight))),2.26);
      float arc=fract(coord.y*6.-clock*.49);
      float line=1.-smoothstep(.0,.037,abs(arc-.5));
      float phase=fract(clock*.33+coord.x*8.+sin(15.*coord.y)*.16);
      float brush=smoothstep(.76,.98,phase);
      vec3 spectrum=.58+.42*cos(vec3(.4,2.2,4.1)+clock*1.12+coord.x*31.+coord.y*13.);
      vec3 color=mix(tint,spectrum,prism);
      gl_FragColor=vec4(color*(1.+fres*1.6),(.024+brush*.048+.51*fres+line*.14)*power);
      #include <colorspace_fragment>
    }`
 }));
 parent.add(mesh);mesh.renderOrder=5;return mesh
}
function shell(m,pos,size,color,alpha,t,prism=0){
 m.position.copy(pos);m.visible=true;m.scale.setScalar(size);
 const u=m.material.uniforms;u.tint.value.setHex(color);u.power.value=alpha;u.clock.value=t;u.prism.value=prism
}

function arc(root){
 const g=new T.Mesh(new T.TorusGeometry(1,.028,6,78),
    new T.MeshBasicMaterial({color:blue,transparent:true,opacity:.84,blending:T.AdditiveBlending,depthWrite:false}));
 root.add(g);return g
}
export class ChronicleArt{
 constructor(root,g,s){
    const d=s.story;
    this.root=root;
    this.world=new Scenery(root,g,s);
    this.showShip=!!d.asset&&d.orbit&&!['crossfire','detonation'].includes(d.id);
    this.actors=new Map();this.nodes=new Map();this.markers=[];this.rings=[];
    this.globe=membrane(root);this.field=membrane(root);
    if(d.id==='ironwall'||d.id==='torrington'){
       const water=!d.orbit;
       this.armor=model(root,'Bastille',0,water?14:35.1,water?44:40,1,PI);
       this.armor.castShadow=true;
       this.core=model(root,'Inductor',0,water?14:35.1,water?39:35,1,PI)
    }
    if(d.id==='canopy'||d.id==='trail')this.patrol=model(root,'Courier',0,51,36,1.72,PI,'odessa');
    if(d.id==='miracle'||d.id==='rainbow'){
       this.halo=Array.from({length:7},()=>arc(root))
    }
    if(d.id==='escape'||d.id==='detonation')this.wreck=model(root,'Bastion',64,21,114,.88,PI*.41,'fleet');
    if(d.id==='detonation')model(root,'Signal',0,34,-90,1.88,0);
    if(d.id==='canopy'||d.id==='dublin')model(root,'Gantry',0,0,-102,1.3)
 }
 getShape(disc){
    const queue=disc?this.rings:this.markers;
    let mesh=queue.find(p=>!p.visible);
    if(!mesh){mesh=projection(this.root,disc);queue.push(mesh)}
    return mesh
 }
 draw(app,dt){
    const {sim:s,fx,camera}=app,{story:d,t}=s;
    const point=centerOf(s.player);
    this.world.draw(app,dt);
    for(const list of [this.markers,this.rings,this.halo||[]])for(const o of list)o.visible=false;
    this.globe.visible=this.field.visible=false;
    if(this.patrol){
       this.patrol.position.set(Math.sin(t*.24)*97,48+Math.cos(t*.48)*7,Math.cos(t*.24)*118);
       this.patrol.rotation.set(.067,t*.24+PI/2,-.24,'YXZ')
    }
    if(this.armor){
       const fall=d.scene?t-d.scene.t:0;
       this.armor.rotation.x=.14*fall;this.armor.rotation.z=-.22*fall;
       this.armor.position.y=(d.orbit?35.1:14)-fall*fall*2.42;
       this.armor.visible=this.armor.position.distanceTo(camera.position)>12;
       this.core.visible=this.armor.visible&&!d.core&&!d.cannon;
       if(!d.scene&&d.core)shell(this.globe,centerOf(d.core),32,0xff9c37,s.player.p.distanceTo(d.core.p)>32?.62:.21,t);
       if(!d.scene&&d.stage===2)fx.glow(this.armor.position,19,hot,1.28);
       if(fall>0&&dt&&Math.random()<dt*25){
          const q=V(Math.sin(t*41)*26,3*Math.sin(t*24),-4).add(this.armor.position);
          fx.chunk(q,V(4,8,-1),0xff6619,14,.54,'flame');fx.glow(q,14,hot,1.36)
       }
    }
    if(this.wreck){
       this.wreck.rotation.z=.45+.044*Math.sin(t*.59);
       if(dt&&Math.random()<dt*18)fx.chunk(this.wreck.position,V(1,11,-4),0xff4d28,9,.83,'flame')
    }
    for(const b of s.bots)this.contact(d,b,fx,camera);
    if(d.lead?.sealed){
       shell(this.globe,centerOf(d.lead),11,0xff2caf,.91,t);
       for(const b of d.bits)if(!b.dead)fx.beam(centerOf(b),centerOf(d.lead),.29,0xff52c2)
    }
    if(d.id==='rainbow'&&!d.stage){
       d.bits.forEach((b,i)=>{
          const mate=d.bits[(i+1)%3];
          if(!b.dead&&!mate.dead)fx.beam(centerOf(b),centerOf(mate),.47,0xab38ff)
       })
    }
    if(d.asset&&s.base.flash)fx.glow(s.base.p,41,0xff8134,s.base.flash*2.62);
    this.waypoints(d,fx,point,dt);
    if(d.scanning||t-d.pingAt<1.24){
       const size=d.scanning?5+32*d.pulse:37+(t-d.pingAt)*115;
       place(this.getShape(true),point.clone().setY(.36),size*2,size*2,0,blue,t,d.pulse);
       if(d.pulse>.02)shell(this.field,point,size,blue,.3,t);
       const wake=V(d.group===1?28:-28,.33,d.group===1?-43:45);
       fx.glow(wake,9,0x73ffdc,.71)
    }
    for(const h of d.hazards)this.hazard(d,h,fx);
    if(d.blastAt&&t-d.blastAt<3.75){
       const u=t-d.blastAt,pt=d.blastPos;
       shell(this.field,pt,26+58*u,0xffb754,1.49-u*.23,t);
       fx.glow(pt,112+u*47,0xffb66a,2.34)
    }
    if(d.field||d.scene)this.climax(d,point,fx,dt)
 }
 contact(d,b,fx,camera){
    if(!b.model&&!b.drop&&!this.actors.has(b))return;
    let mesh=this.actors.get(b);
    const t=d.s.t;
    if(!mesh){
       mesh=model(this.root,b.drop?'Chute':parts[b.model]);
       mesh.castShadow=!d.orbit;this.actors.set(b,mesh)
    }
    mesh.visible=!b.dead&&(!!b.drop||!!b.model);
    if(!mesh.visible)return;
    if(b.drop){
       mesh.position.copy(b.p);mesh.position.y+=4.4;
       mesh.rotation.set(.11*Math.cos(t*1.9+b.key),b.yaw,.08*Math.sin(2*t+b.key));return
    }
    const q=centerOf(b);
    mesh.position.copy(q);mesh.rotation.y=['float','bridge','core'].includes(b.model)?PI:b.yaw;
    mesh.rotation.z=b.track?.27*Math.sin(b.key+t):0;
    if(b.model==='debris'){
       mesh.rotation.set(t*.63,b.key+t*.49,Math.sin(t+b.key));
       fx.beam(q,q.clone().addScaledVector(b.v,-1.12),.79,0xff8348)
    }
    if(b.model==='turret')mesh.position.z-=sat(b.recoilTime/.24)*.46;
    if(b.sealed)fx.glow(q,7,0xb341ff,.61);
    else if(b.flashTime||b.deflected+ .22>t)fx.glow(q,11,amber,.92);
    if(b.lit)fx.glow(q,16,amber,1.41);
    if(b.model==='bit')fx.glow(q.clone().addScaledVector(forward(b.yaw),2.7),3.24,0xe85fff,1.19);
    if(q.distanceTo(camera.position)<2.4)mesh.visible=false
 }
 waypoints(d,fx,point,dt){
    if(!d.waypoints)return;
    const t=d.s.t;
    for(const n of d.waypoints){
       const selected=n===d.nav,flight=n.kind==='gate'||n.kind==='exit';
       let rec=this.nodes.get(n);
       if(!rec){
          const ring=arc(this.root);
          const type={fuse:'Signal',relay:'Signal',pod:'Lifeboat',evac:'Freighter',airlock:'Sluice',trail:'Courier'}[n.kind];
          const body=type&&model(this.root,type,0,0,0,n.kind==='evac'?.76:n.kind==='airlock'?.48:1,0,
             n.kind==='evac'||n.kind==='trail'?'odessa':'chronicle');
          rec={body,ring};this.nodes.set(n,rec)
       }
       const {ring,body}=rec;
       ring.visible=!!d.nav&&!n.done;
       const color=n.inside?green:selected?blue:0x648bb2;
       ring.position.copy(n.at);ring.material.color.setHex(color);
       ring.material.opacity=selected?.92:.33;
       const radius=n.radius*(1+.015*Math.sin(t*4));
       ring.scale.setScalar(radius);
       if(flight)ring.lookAt(point);else{
          ring.rotation.set(-PI/2,0,0);
          ring.position.y=d.orbit?n.at.y-3:.44
       }
       if(selected){
          const pos=n.at.clone();pos.y=ring.position.y;
          if(!flight)place(this.getShape(true),pos,n.radius*2,n.radius*2,0,color,t,n.seconds?n.hold/n.seconds:1);
          const beam=n.at.clone().add(V(0,13,0));
          fx.glow(beam,4,color,1.18);fx.beam(pos,beam,.15,color);
          for(let i=0;i<8;i++){
             const k=(i+(t*2)%1)/8,anchor=point.clone();anchor.y-=3.23;
             const a=anchor.clone().lerp(pos,k),b=anchor.lerp(pos,k+.047);
             fx.flares.segment(a,b,.17,color,.92)
          }
       }
       if(!body)continue;
       const age=n.done?t-n.done:0;
       body.position.copy(n.at);body.rotation.y=PI;
       if(n.kind==='pod'){
          if(age){
             const sign=n.i%2?-1:1;
             const theta=d.p.yaw;
             const escort=V(sign*(12+n.i*4),2+n.i*4,-12-n.i*4).applyAxisAngle(V(0,1,0),theta).add(point);
             body.position.lerp(escort,smoothstep(age,0,.84));body.rotation.y=theta;
             fx.flares.segment(point,body.position,.097,green,.74)
          }else body.rotation.z=.12*Math.sin(t*2+n.i)
       }else if(n.kind==='evac'){
          body.position.y=3+age*3+age*age*.57;body.position.z-=age*age*1.2;
          body.rotation.x=-sat(age*.134)*.37;
          if(age&&dt>0&&Math.random()<dt*19)fx.chunk(body.position,V(1,-6,4),0x999798,6,.96,'smoke')
       }else if(n.kind==='trail'){
          body.visible=!n.done;body.position.y=10+2*Math.sin(t*.7);
          body.rotation.z=.19*Math.sin(t*2);
          if(body.visible)fx.beam(body.position,body.position.clone().add(V(-21,2,12)),.82,amber)
       }else{
          body.position.y-=3.8;body.visible=!n.done;
          if(n.done)fx.glow(n.at,7,green,.76)
       }
    }
 }
 hazard(d,h,fx){
    const t=d.s.t,u=sat((t-h.start)/(h.end-h.start));
    const tint=h.kind==='solar'?amber:h.kind==='cross'?0xff2e92:hot;
    const from=h.from,to=h.to;
    if(h.fired){
       const v=1-sat((t-h.end)/.39);
       fx.beam(from,to,(h.line?2.13:h.r*.32)*v,tint);
       fx.glow(to,h.r*2.36,tint,v*1.6);
       if(!h.flash){
          h.flash=true;
          if(!h.line)fx.ring(to,h.r,tint,.43);
          fx.shine(from,tint,1240)
       }
       return
    }
    if(h.line){
       const z=to.clone().sub(from);z.y=0;
       const yaw=Math.atan2(z.x,z.z),q=from.clone().lerp(to,.5);
       const altitude=d.orbit?d.p.p.y+1:.53;
       q.y=altitude;
       place(this.getShape(false),q,h.r*2,z.length(),yaw,tint,t,u);
       for(const k of [-1,1]){
          const off=V(Math.cos(yaw),0,-Math.sin(yaw)).multiplyScalar(h.r*k);
          fx.flares.segment(from.clone().add(off).setY(altitude),to.clone().add(off).setY(altitude),.16,tint,.88)
       }
    }else{
       const q=to.clone();q.y=d.orbit?to.y-3:.29;
       place(this.getShape(true),q,h.r*2,h.r*2,0,tint,t,u);
       if(h.kind==='rock'||h.kind==='torpedo'){
          const head=from.clone().lerp(to,u*u);
          fx.glow(head,5,tint,1.23);
          fx.beam(head,from.clone().lerp(to,Math.max(0,u*u-.159)),1.14,tint)
       }
    }
    fx.flares.segment(from,to,.12+.21*u,tint,.84);
    fx.glow(from,4+10*u,tint,.95)
 }
 climax(d,point,fx,dt){
    const t=d.s.t,age=d.scene?t-d.scene.t:0;
    if(d.scene&&!this.ended){
       this.ended=true;
       const place={colossus:V(0,34,37),carrier:V(2,32,87),harbor:V(0,13,44),split:V(18,35,75),moussa:V(49,56,270),dublin:V(-5,33,253)}[d.scene.key];
       if(place)fx.boom(place,2.6,true)
    }
    if(!this.halo)return;
    const f=d.field,shield=d.id==='rainbow',lift=smoothstep(age,0,3.4);
    const focus=shield?(f?.center||d.scene.origin.clone().add(V(0,8,26))):this.world.edge.position.clone();
    const load=f?f.strength:1;
    if(!shield)focus.z-=.48;
    const glow=shield?0x3caeff:green;
    for(const [i,m] of this.halo.entries()){
       m.visible=true;
       const a=(i*.143+t*.247)%1;
       m.position.copy(focus);m.position.z+=i*(shield?1.84:-.34);
       m.rotation.set(.12*Math.sin(i+t*.47),.08*Math.cos(i*.7+t*.39),0);
       m.scale.setScalar(3+(shield?27:13)*a+lift*68);
       m.material.opacity=(.064+.28*load)*(1-a);
       m.material.color.setHSL((shield?i*.109+t*.047:.46+.09*a)%1,.94,.61)
    }
    const pressure=f?.pressure||0;
    shell(this.field,focus,shield?24+4*pressure+lift*42:8+lift*46,glow,.17+.35*load+.51*pressure,t,shield?1:.17);
    if(shield){
       const origin=V(104,98,375),scatter=smoothstep(age,.1,2.14);
       const radius=1.43+pressure*5+lift*4;
       // The laser meets the forward surface. After the last peak the
       // beam splits into separate spectral trails, then dies away.
       const contact=focus.clone().lerp(origin,(22+4*pressure+lift*42)/origin.distanceTo(focus));
       if(scatter<1)fx.beam(origin,contact,radius*(1-scatter),0xb3dfff);
       fx.glow(contact,17+28*pressure,0x59dfff,.82+pressure*1.1);
       const colors=[0xff416f,0xff8d42,0xffdd4a,0x6effa1,0x29dbff,0x6878ff,0xd862ff];
       for(let i=0;i<14;i++){
          const phase=t*.28+i*TAU/14;
          const radial=V(Math.cos(phase),Math.sin(phase),0);
          const v=focus.clone().addScaledVector(radial,22+pressure*4+36*lift);
          v.z+=6.8;const tail=v.clone().addScaledVector(radial,14+133*lift);
          tail.z-=6+32*scatter;
          fx.flares.segment(contact,v,.22+pressure*.26,colors[i%7],.26+.51*pressure);
          fx.flares.segment(v,tail,.21+.91*lift,colors[i%7],.19+scatter*.47+.27*pressure);
          fx.glow(v,3.18+pressure*2.5,colors[i%7],.61*load)
       }
    }
    if(dt&&Math.random()<(load+.32)*dt*34){
       const a=t*44;
       const pt=focus.clone().add(V(Math.cos(a)*14,Math.sin(a)*14,1));
       fx.chunk(pt,pt.clone().sub(focus).multiplyScalar(1.37),shield?0x999cff:green,.19,.77,'spark')
    }
    if(!shield&&load>.2){
       fx.glow(focus,13+12*lift,green,.33*load+.29*lift);
       const start=point.clone().add(V(0,1,-2));
       for(let i=0;i<28;i++){
          const a=i*2.4,r=3.7+(i%5)*1.32,depth=(i*.71+t*(1+load*.5))%1;
          const q=start.clone().add(V(r*Math.cos(a),r*Math.sin(a),-22*depth));
          const end=q.clone().add(V(0,-.14,-(1.1+load*2)));
          fx.flares.segment(q,end,.061+load*.029,green,.71*(1-depth))
       }
    }
 }
}
