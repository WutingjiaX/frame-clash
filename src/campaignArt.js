import {T,V,PI,group,smoothstep,sat} from './common.js';
import {dispose} from './geometry.js';
import {prop} from './foundry.js';
import {hullPaint,turrets} from './capital.js';
import {hardpoint} from './campaign.js';
import {centerOf} from './simulation/rules.js';
import {entrySky} from './entrySky.js';
import {ChronicleArt} from './chronicle/visuals.js';
import {OdessaArt} from './odessaArt.js';
import {EntryWake} from './entryWake.js';

// Keep palette changes on materials owned by this mission. The hangar, user
// imports and ordinary arena opponents retain their original finishes.
function livery(mat,scheme){
 const compile=mat.onBeforeCompile,base=mat.customProgramCacheKey();
 mat.customProgramCacheKey=()=>base+'-uc-'+scheme;
 mat.onBeforeCompile=shader=>{
    compile(shader);
    const armor=scheme==='ship'?`
       vec3 stripe=mix(vec3(.45,.03,.024),vec3(.83,.904,.97),smoothstep(-1.4,-1.21,vPanel.y));
       float mask=smoothstep(.012,.097,bright)*(1.-smoothstep(.13,.56,vMetal.z));
       diffuseColor.rgb=mix(diffuseColor.rgb,stripe*(.54+.46*smoothstep(.051,.44,bright)),mask*.89);
    `:scheme==='elite'?`
       vec3 shell=mix(vec3(.025,.018,.049),vec3(.184,.083,.319),smoothstep(.043,.631,bright));
       diffuseColor.rgb=mix(diffuseColor.rgb,shell,.96*paintNu);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.97,.065,.163),smoothstep(.67,.83,vMetal.z)*.98);
    `:`
       vec3 coatColor=${scheme==='leader'?'vec3(.77,.078,.052)':'vec3(.215,.304,.149)'};
       float mask=paintNu*smoothstep(.053,.26,bright);
       diffuseColor.rgb=mix(diffuseColor.rgb,coatColor*(.51+.49*bright),mask*.94);
    `;
    shader.fragmentShader=shader.fragmentShader.replace('float weather=',`
       float bright=dot(diffuseColor.rgb,vec3(.33,.47,.2));
       ${armor}
       float weather=`)
 }
}
function cruiser(parent,disabled=false){
 const root=group(parent),mat=hullPaint();
 if(!disabled)livery(mat,'ship');
 prop(root,'fleet',disabled?'Petrel':'Bastion',0,0,0,mat,false);
 for(const [z,y] of turrets){
    const gun=prop(root,'fleet','TwinMount',0,y,z,mat,false);
    gun.rotation.x=disabled?.24:-.08
 }
 return root
}
function recoverZone(parent,e){
 const root=group(parent,e.center.x,.15,e.center.z);
 const beam=new T.Mesh(new T.CylinderGeometry(e.radius,e.radius,8,72,1,true),
    new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
     vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
     fragmentShader:`varying vec2 v;void main(){
       float pulse=step(.97,fract(v.x*42.));
       gl_FragColor=vec4(.09,.83,1.,(1.-v.y)*(.17+pulse*.45));
     }`}));
 beam.position.y=4;root.add(beam);
 for(const r of [e.radius,e.radius-.84]){
    const ring=new T.Mesh(new T.RingGeometry(r-.36,r,96),new T.MeshBasicMaterial({color:0x6dfbff,side:T.DoubleSide}));
    ring.rotation.x=-PI/2;root.add(ring)
 }
 return root
}
export class CampaignArt{
 constructor(land,s){
    this.land=land;this.root=group(land.scene);
    this.base=cruiser(this.root);
    if(s.story)this.front=new ChronicleArt(this.root,land,s);
    if(s.odessa)this.front=new OdessaArt(this.root,land,s);
    this.vehicles=new Map();this.painted=new Set();
    if(s.parts)this.wreck=cruiser(this.root,true);
    if(s.front)this.carrier=prop(this.root,'reentry','Skyship',0,0,0,hullPaint(),false);
    if(s.entry){
       const noise=land.sky.material.uniforms.uNoise.value;
       this.sky=entrySky(noise);this.root.add(this.sky);
       this.wake=new EntryWake(this.root,noise);
       this.ring=recoverZone(this.root,s.entry);
       // Fog on the outside feed leaves cabin instrumentation legible.
       const mist=new T.MeshBasicMaterial({color:0xe3eef6,side:T.BackSide,transparent:true,depthTest:false,depthWrite:false,
          blending:T.NormalBlending,toneMapped:false,fog:false});
       this.mist=new T.Mesh(new T.SphereGeometry(50,16,10),mist);
       this.root.add(this.mist);this.mist.renderOrder=103;
       this.fog=land.scene.fog.clone();
       this.sun=land.sun.color.clone();
       this.strength=land.sun.intensity;
       this.hemi=land.scene.children.find(o=>o.isHemisphereLight);
       this.ambient=this.hemi.color.clone()
    }
 }
 entry(app,s,dt){
    const e=s.entry,g=this.land,air=!e.ground;
    g.root.visible=g.sky.visible=this.ring.visible=!air;
    this.sky.visible=air;
    this.sky.position.copy(app.camera.position);
    const u=this.sky.material.uniforms;
    u.alt.value=e.altitude;u.clock.value=s.t;u.flow.value=e.hotTime;
    const fog=g.scene.fog;
    if(air){
       const blend=1-smoothstep(e.altitude,12,88);
       fog.density=.0013+.003*blend;
       fog.color.setHex(0x1f3455).lerp(this.fog.color,blend);
       g.sun.color.setHex(0xffdfb7).lerp(this.sun,blend);
       g.sun.intensity=this.strength*(1.15-blend*.15);
       this.hemi.color.setHex(0x91beff).lerp(this.ambient,blend);
       if(e.solo){
          const fade=smoothstep(e.hotTime,0,6);
          this.base.position.y-=fade*47;this.base.position.z+=fade*230;
          this.base.rotation.x=fade*.43;this.base.rotation.z=fade*.26;
          this.base.visible=e.altitude>70&&fade<1
       }
    }else{
       const mist=1-smoothstep(s.t-s.stageAt,0,2.18);
       fog.density=this.fog.density+mist*.023;
       fog.color.copy(this.fog.color).lerp(new T.Color(0xe1e7eb),mist);
       this.base.rotation.set(.058,.39,.025);
       this.ring.rotation.y=s.t*.23
    }
    this.mist.position.copy(app.camera.position);
    this.mist.material.opacity=air?.93*smoothstep(11-e.altitude,0,7.5):.93*(1-smoothstep(s.t-s.stageAt,0,1.14));
    this.mist.visible=this.mist.material.opacity>.001;
    this.wake.draw(app,s,dt)
 }
 update(app,dt){
    const s=app.sim,fx=app.fx,t=s.t,ship=s.base,b=this.base;
    fx.cameraQ.copy(app.camera.quaternion);
    b.position.copy(ship.p);
    b.position.y+=Math.sin(t*.82)*.47;
    b.rotation.set(.026*Math.sin(t*.41),s.parts?-.147:s.front?.47:-.97,.045*Math.sin(t*.32));
    b.scale.setScalar(s.entry?.solo&&s.entry.ground?.64:.56);
    if(s.odessa?.convoy)b.position.set(-8,11,-130);
    b.visible=!s.odessa?.final&&app.camera.position.distanceTo(b.position)>19;
    if(s.story)b.visible=b.visible&&this.front.showShip;
    if(this.sky)this.entry(app,s,dt);
    if(this.front)this.front.draw(app,dt);
    if(b.visible){
       b.updateMatrixWorld();
       for(const side of [-1,1]){
          const from=V(side*6,0,-42).applyMatrix4(b.matrixWorld);
          fx.glow(from,9,0x52ceff,1.14);
          if(ship.hp<ship.max*.54&&dt>0&&Math.random()<dt*12){
             fx.chunk(from,V(side,5,-2),0x423633,7,1.3,'smoke')
          }
       }
       if(ship.flash)fx.glow(b.position,38,0xff944c,ship.flash*3)
    }
    if(this.wreck){
       const age=s.stage==='gate'?0:t-s.stageAt,f=smoothstep(age,0,4.3);
       const wreck=this.wreck;wreck.visible=f<1;
       wreck.position.set(0,33-f*74,49+f*46);
       wreck.rotation.set(.024+f*.57,PI*.5+f*.63,.153+f*.28,'YXZ');
       wreck.scale.setScalar(.91);
       if(age>0&&age<=dt+.011)fx.boom(V(0,33,36),2,true);
       if(wreck.visible&&dt>0&&Math.random()<dt*21){
          const p=wreck.position.clone();p.x+=Math.sin(t*16)*22;
          fx.chunk(p,V(-1,6,0),0x282731,9,2.5,'smoke');
          fx.chunk(p,V(-1,6,-1),0xff6732,3.2,.46,'flame')
       }
    }
    if(this.carrier){
       const tau=t*.089,z=Math.cos(tau)*112,x=Math.sin(tau)*142;
       this.carrier.position.set(x,65+Math.sin(t*.3)*7,z);
       this.carrier.scale.setScalar(1.56);
       this.carrier.rotation.set(.01,PI*.5+tau,-.174,'YXZ')
    }
    for(const a of s.bots){
       if(a.breed==='warhead')continue;
       if(a.breed&&!a.model)this.vehicle(a,fx,t,dt);
       else if(!a.breed&&!a.dead&&!this.painted.has(a)){
          const rig=fx.bind(a).rig;
          if(rig.studio&&!rig.custom)livery(rig.studio.material,a.elite?'elite':a.ace?'leader':'formation');
          this.painted.add(a)
       }
       if(a.dead||!a.windup)continue;
       const src=a.breed&&!a.model?hardpoint(a).from:centerOf(a),k=1-a.windup/2.8;
       fx.flares.segment(src,a.mark?.p||ship.p,.048+k*.097,0xff453c,.77);
       fx.glow(src,4+6*k,0xff5125,1.37)
    }
    for(const salvo of s.salvos){
       const u=sat((t-salvo.t)/salvo.duration);
       const dest=salvo.target?.p||ship.p,head=salvo.from.clone().lerp(dest,u);
       fx.beam(salvo.from.clone().lerp(dest,Math.max(0,u-.15)),head,.4,0xff7423);
       fx.glow(head,4,0xff5a16,2.1)
    }
 }
 vehicle(a,fx,t,dt){
    let rec=this.vehicles.get(a);
    const jet=a.breed==='jet',tank=a.breed==='tank';
    if(!rec){
       const root=group(this.root);
       const hull=prop(root,'reentry',jet?'Interceptor':tank?'Crawler':'Breakaway');
       const gun=tank?prop(root,'reentry','Turret',0,2.42,0):null;
       rec={root,hull,gun};this.vehicles.set(a,rec)
    }
    const {root,gun,hull}=rec;
    root.visible=!a.dead;
    if(!root.visible)return;
    root.position.copy(a.p);
    if(!tank)root.position.y+=4.1;
    if(tank){
       hull.rotation.y=PI-Math.atan2(a.v.x,Math.max(1,-a.v.z));
       gun.rotation.set(a.pitch,a.yaw,0,'YXZ');
       const recoil=.42*sat(a.recoilTime/.24)**2;
       gun.position.set(-Math.sin(a.yaw)*recoil,2.42,-Math.cos(a.yaw)*recoil);
       if(dt>0&&a.v.lengthSq()>2&&Math.random()<13*dt)fx.chunk(a.p.clone(),V(0,2,2),0x985931,2.47,.74,'smoke')
    }else if(jet){
       root.rotation.set(a.pitch,a.yaw,a.roll||0,'YXZ');
       root.updateMatrixWorld();
       for(const side of [-1,1]){
          const q=V(side*1.75,0,-3.7).applyMatrix4(root.matrixWorld);
          const tail=V(side*1.75,0,-8.1).applyMatrix4(root.matrixWorld);
          fx.beam(q,tail,.37,0xff8447);fx.glow(q,2.8,0xffb76b,1.36)
       }
    }else{
       root.rotation.y=PI;
       fx.glow(centerOf(a),8.3,0xff6629,.84+.28*Math.sin(t*13))
    }
    if(a.flashTime>0)fx.glow(centerOf(a),9,0xff8752,a.flashTime*15)
 }
 destroy(){
    this.root.traverse(o=>{if(o.isInstancedMesh)o.dispose()});
    this.root.removeFromParent();dispose(this.root)
 }
}
