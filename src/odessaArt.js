import {T,V,PI,TAU,group,rng,sat,smoothstep} from './common.js';
import {prop,instances,metal,asset} from './foundry.js';
import {centerOf,forward,right} from './simulation/rules.js';
import {lightFront} from './odessaSky.js';
import {scanRadius} from './odessa.js';

function lane(parent){
 const strip=group(parent);
 const plane=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    uniforms:{pulse:{value:0},armed:{value:0},distance:{value:0}},
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float pulse,armed,distance;
     void main(){
       float x=abs(v.x-.5)*2.;
       float p=(1.-v.y)*distance;
       float arrow=fract(p/11.+x*.36-pulse*1.4);
       float mark=step(.86,arrow)*(1.-smoothstep(.65,.73,x));
       float edge=smoothstep(.898,.96,x);
       float dashed=step(.64,fract(p*.41))*smoothstep(.77,.83,x);
       vec3 colour=mix(vec3(1.,.31,.033),vec3(1.,.035,.019),armed);
       gl_FragColor=vec4(colour+.1*edge,.126+.52*mark+.66*edge+.22*dashed+.044*sin(pulse*19.));
     }`
 }));
 plane.rotation.x=-PI/2;strip.add(plane);
 return {strip,plane}
}
function batch(parent,kit,key,items){
 const mesh=instances(parent,asset(kit,key),metal(),items.length);
 const tr=new T.Object3D();
 items.forEach(([x,y,z,w,h=w,d=w,yaw=0],i)=>{
    tr.position.set(x,y,z);tr.scale.set(w,h,d);tr.rotation.y=yaw;tr.updateMatrix();mesh.setMatrixAt(i,tr.matrix)
 });
 return mesh
}
function miningDistrict(root,g,s){
 const o=s.odessa,random=rng(2519),stacks=[],works=[],rigs=[],machine=[],cannon=[];
 g.objects=s.cover.map(c=>{
    const mesh=prop(root,'odessa',c.breakable?'Barrier':'Refinery');
    const bb=mesh.geometry.boundingBox,sz=bb.getSize(V()),middle=bb.getCenter(V());
    mesh.scale.set(c.w/sz.x,c.h/sz.y,c.d/sz.z);
    mesh.position.copy(V(c.x,c.h/2,c.z).sub(middle.multiply(mesh.scale)));
    return mesh
 });
 // Keep the armoured columns outside the playable apron. They exchange
 // tracer fire with the far ridge, independent of live projectiles.
 for(let i=0;i<22;i++){
    const a=TAU*(i+.14)/22,r=149+25*random(),x=Math.sin(a)*r,z=Math.cos(a)*r;
    const k=.72+random()*.95;
    if(i%4===0)stacks.push([x,0,z,k]);
    if(i%4===1||i%6===2)rigs.push([x,0,z,k]);
    for(let j=0;j<2;j++){
       const w=1+random()*.78;
       works.push([x+22*(random()-.5)+j*23,0,z+22*(random()-.5),w,.51+k*random(),1.24,a+PI])
    }
 }
 batch(root,'odessa','Derrick',rigs);
 batch(root,'odessa','Stacks',stacks);
 batch(root,'odessa','Refinery',works);
 if(o.final){
    for(const k of [-1,1])for(let j=0;j<6;j++){
       const x=k*(116+random()*17),z=-86+j*31,angle=-k*.48;
       machine.push([x,0,z,1,1,1,angle]);cannon.push([x,2.42,z,1,1,1,angle])
    }
    batch(root,'reentry','Crawler',machine);batch(root,'reentry','Turret',cannon)
 }
 return {stacks,cannon}
}
function afterburner(fx,obj,x,y,z,len,col=0x53eaff,s=.32){
 const from=V(x,y,z).applyMatrix4(obj.matrixWorld),to=V(x,y,z-len).applyMatrix4(obj.matrixWorld);
 fx.beam(from,to,s,col);fx.glow(from,6*s+1,col,1.43)
}
function mineWeather(art,fx,t,dt){
 const {stacks,cannon}=art;
 for(const [i,[x,,z,h]] of stacks.entries()){
    if(dt>0&&Math.random()<dt*5.2){
       const p=V(x,24*h,z);
       fx.chunk(p,V(-11,9,3),i%2?0x393339:0x645557,16,4.62,'smoke',1.64)
    }
    fx.glow(V(x,24.1*h,z),5.5,0xff3622,.84+.45*Math.sin(6*t+i))
 }
 for(const [i,[x,y,z]] of cannon.entries()){
    const u=(t+i*.468)%3.73;
    const from=V(x,y+1.53,z+4),to=V(-x*.84,1,136-i*3.1);
    if(u<.16)fx.glow(from,14,0xff7733,(.16-u)*10);
    if(u<1.14){
       const head=from.clone().lerp(to,u/1.14);
       const tail=from.clone().lerp(to,Math.max(0,u-.066)/1.14);
       fx.flares.segment(tail,head,.093,0xff9b42,.83)
    }else if(u<1.14+dt)fx.boom(to,.82)
 }
}

export class OdessaArt{
 constructor(root,land,s){
    const o=s.odessa;
    this.sky=lightFront(root,land,o);
    Object.assign(this,miningDistrict(root,land,s));
    if(o.convoy){
       this.planes=o.planes.map(()=>prop(root,'odessa','Freighter'));
       this.rafts=s.bots.map(()=>prop(root,'odessa','Raft'))
    }else if(o.trio){
       this.run=lane(root)
    }else{
       this.command=prop(root,'odessa','Command',s.base.p.x,0,s.base.p.z);
       this.courier=prop(root,'odessa','Courier');
       this.circle=new T.Mesh(new T.RingGeometry(scanRadius-.32,scanRadius,104),new T.MeshBasicMaterial({
          color:0xffdb65,side:T.DoubleSide,transparent:true,opacity:.66,depthWrite:false
       }));
       this.circle.rotation.x=-PI*.5;root.add(this.circle);
       this.case=prop(root,'odessa','Booster');this.cap=prop(root,'odessa','Cap');
    }
 }
 draw(app,dt){
    const {sim:s,fx,camera}=app,o=s.odessa,t=s.t;
    this.sky.position.copy(camera.position);this.sky.material.uniforms.uTime.value=t;
    mineWeather(this,fx,t,dt);
    if(o.convoy)this.escort(s,fx,dt,camera);
    else if(o.trio)this.charge(s,fx,dt);
    else this.interdict(s,fx,dt,camera)
 }
 escort(s,fx,dt,cam){
    const {odessa:o,t}=s;
    o.planes.forEach((b,i)=>{
       const jet=this.planes[i],age=t-b.lostAt;
       jet.visible=b.hp>0||age<1.44;
       if(!jet.visible)return;
       jet.position.copy(b.p);
       jet.rotation.set(-.044,PI-.116*Math.cos(o.progress*TAU),.094*Math.sin(t*.47+i+.51),'YXZ');
       if(!b.hp){
          jet.position.add(V(0,-14*age*age,-age*11));jet.rotation.z-=age*2.55;
          if(dt)fx.chunk(jet.position,V(1,5,0),0x312530,8,1.43,'smoke');
          if(age>=1.24&&!jet.userData.spent){
             jet.userData.spent=true;
             fx.boom(jet.position.clone().setY(.75),1.94,true)
          }
          return
       }
       jet.visible=cam.position.distanceToSquared(b.p)>120;
       if(!jet.visible)return;
       jet.updateMatrixWorld();
       for(const k of [-1,1]){
          afterburner(fx,jet,k*4.28,0,-5.48,3.51,0x43cdff,.52);
          afterburner(fx,jet,k*10.38,0,-7.35,3.16,0x47ceff,.498)
       }
       if(b.flash)fx.glow(jet.position,28,0xff7032,2*b.flash);
       if(dt&&b.hp<b.max*.62&&Math.random()<dt*18){
          const q=V(-4,.31,-5.48).applyMatrix4(jet.matrixWorld);
          fx.chunk(q,V(1.3,3.63,1.2),0x322733,3.83,1.95,'smoke');
          if(b.hp<b.max*.31)fx.chunk(q,V(0,2,0),0xff6c25,2.6,.35,'flame')
       }
    });
    this.rafts.forEach((jet,i)=>{
       const a=s.bots[i];jet.visible=!a.dead&&a.platform;
       if(!jet.visible)return;
       jet.position.copy(a.p);jet.rotation.y=a.yaw;jet.updateMatrixWorld();
       for(const k of [-1,1])afterburner(fx,jet,k*3.28,-.91,-3.47,4,0xff7128,.52)
    })
 }
 charge(s,fx,dt){
    const {odessa:o,t}=s,q=o.train,{strip,plane}=this.run;
    strip.visible=!!q;if(!q)return;
    strip.position.copy(q.start).lerp(q.end,.5);strip.position.y=.155;
    strip.rotation.y=Math.atan2(q.dir.x,q.dir.z);
    plane.scale.set(16.4,q.len,1);
    const u=plane.material.uniforms;
    u.pulse.value=t;u.armed.value=smoothstep(t-q.ready,-1,0);u.distance.value=q.len;
    for(const k of [-1,1]){
       const side=V(q.dir.z*k*8.2,.23,-q.dir.x*k*8.2);
       fx.flares.segment(q.start.clone().add(side),q.end.clone().add(side),.063,0xff3117,.9)
    }
    for(const a of o.wing){
       if(a.dead)continue;
       const now=t>=a.run.at&&t<a.run.at+q.span;
       const p=centerOf(a,1.74);
       fx.glow(p,now?11:5,0xb26fff,.78);
       for(const k of [-1,1]){
          const exhaust=p.clone().addScaledVector(right(a.yaw),k*.94).addScaledVector(forward(a.yaw),-1.06);
          const tail=exhaust.clone().addScaledVector(forward(a.yaw),now?-11:-1.5);
          fx.beam(exhaust,tail,now?.412:.216,0xad6bff);
          if(now&&dt>0){
             const v=forward(a.yaw).multiplyScalar(-6);
             v.y=2.1;
             fx.chunk(exhaust.setY(.51),v,0x766476,3.6,.79,'smoke',-2.3)
          }
       }
       if(now){
          const tip=centerOf(a,5.55).addScaledVector(forward(a.yaw),1.68);
          fx.flares.segment(tip,tip.clone().addScaledVector(q.dir,-9),.108,0xff314f,.92);
          fx.glow(tip,3.14,0xff2448,1.21)
       }
    }
 }
 interdict(s,fx,dt,cam){
    const {odessa:o,t}=s,hq=this.command;
    hq.visible=cam.position.distanceToSquared(s.base.p)>210;
    if(s.base.flash)fx.glow(s.base.p,25,0xff7032,s.base.flash*2.4);
    const air=this.courier,age=s.stage==='trace'?0:t-s.battleAt;
    this.circle.visible=s.stage==='trace';
    air.visible=age<4.4;
    if(air.visible){
       const turn=Math.atan2(4.58*Math.cos(Math.min(1,t/18)*5.5),4.28);
       air.position.copy(o.scout).add(V(age*25,age*3,age*18));
       air.rotation.set(-.066,turn+.32*age,.43*Math.sin(t*.31),'YXZ');
       air.updateMatrixWorld();
       for(const k of [-1,1])afterburner(fx,air,1.68*k,0,-2.3,3.8);
       this.circle.position.copy(o.scout).setY(.165);
       if(this.circle.visible){
          const inside=o.distance<=scanRadius;
          this.circle.material.color.setHex(inside?0x66ffed:0xffdb65);
          const p=air.position;
          fx.flares.segment(p,p.clone().setY(.12),.061,inside?0x62ecd6:0xffbd31,.51);
          fx.glow(p,8,0xffce5d,.44)
       }
    }
    const body=this.case,cap=this.cap,b=o.missile;
    cap.visible=body.visible=!!b;
    if(!b)return;
    if(!o.cut){
       body.position.copy(centerOf(b));cap.position.copy(body.position);
       body.rotation.set(b.pitch,b.yaw,t*1.41,'YXZ');cap.rotation.copy(body.rotation);
       body.updateMatrixWorld();
       const engine=V(0,0,-8.64).applyMatrix4(body.matrixWorld);
       afterburner(fx,body,0,0,-8.6,9.7+Math.sin(41*t),0xff5618,1.27);
       afterburner(fx,body,0,0,-8.6,5.5,0xffd07c,.78);
       fx.glow(engine,12,0xff4e22,.98);
       if(dt>0){
          const v=b.v.clone().multiplyScalar(-.31);
          fx.chunk(engine,v,0xd3c2ac,3.7,2.52,'smoke',-.45);
          fx.chunk(engine,v,0xff972d,1.59,.29,'flame');
          if(o.flight<.09&&Math.random()<dt*15)fx.chunk(V(o.silo,1,98),V(-2,7,0),0x685e55,9,1.61,'smoke')
       }
       return
    }
    // Separate the cap from the motor. Both halves keep their forward
    // momentum while the blade throws them apart. No detonation at the cut.
    const hit=o.cut,u=t-hit.at,d=hit.v.clone().normalize(),lateral=right(hit.yaw);
    const at=hit.point.clone().addScaledVector(hit.v,u*.55);
    at.y-=u*u*2.9;
    cap.position.copy(at).addScaledVector(lateral,u*4.7*hit.side).addScaledVector(d,3.8*u);cap.position.y+=u*5.28;
    body.position.copy(at).addScaledVector(lateral,-u*3.8*hit.side).addScaledVector(d,-4.46*u);body.position.y-=u*2;
    cap.rotation.set(hit.pitch+u*1.96,hit.yaw+u*.59,u*.58,'YXZ');
    body.rotation.set(hit.pitch-u*.74,hit.yaw-u*.43,u*1.48,'YXZ');
    for(const part of [body,cap])fx.glow(part.position,6,0xff9942,1.5*sat(1-u*.62));
    if(!this.separated){
       this.separated=true;
       fx.ring(hit.point,14,0xfff4d7,.43,d);
       fx.ring(hit.point,23,0x62dfff,.61,d);
       fx.shine(hit.point,0xffd181,725);
       for(let j=0;j<68;j++){
          const v=V().randomDirection();v.addScaledVector(d,-v.dot(d)*.81).multiplyScalar(8+Math.random()*24);
          fx.chunk(hit.point,v,j%3?0xffaa47:0xfff7ca,.084,.52+Math.random()*.54,'spark',11)
       }
    }
    if(dt&&u<1.68)fx.chunk(body.position,hit.v.clone().multiplyScalar(.15),0x45434d,2.53,.97,'smoke',-.8);
    if(u<.39){
       const line=lateral.clone().multiplyScalar(19);line.y=10;
       fx.flares.segment(at.clone().sub(line),at.clone().add(line),.3*(1-u/.4),0xffeeaf,1);
       fx.glow(at,21,0xffdfae,sat(1-u/.39))
    }
 }
}
