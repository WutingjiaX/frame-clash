import {broken,MOUNT} from './wear.js';
import {supportFX} from './supportRig.js';
import {launcherAge} from './shoulderLauncher.js';
import {T,V,PI,UP,group,sides,smoothstep,lerp} from './common.js';
import {sprite} from './geometry.js';
import {dock,dockAngle,faces,triangle,screenReady,rake} from './axiom.js';
import {backpack,funnel} from './hinu.js';
const down=V(0,-1,0);
export function arrayRig(rig,built){
 const col=rig.color;
 rig.pack=group(rig.root,0,6,0);
 if(!rig.authored)built('binders11',rig.pack,rig.mat,b=>b.at(0,-6,0,null,()=>backpack(b)));
 rig.satellites=Array.from({length:6},(_,i)=>{
   const g=group(rig.root);
   if(!rig.authored)built('fin11',g,rig.mat,b=>b.at(0,0,0,null,()=>funnel(b),V(.944,.865,.958)));
   const glow=sprite(g,0,-2.223,0,col,1.12,.72);
   const home=new T.Quaternion().setFromEuler(new T.Euler(rake(i),0,dockAngle(i)));
   return {g,glow,home}
 })
}
const axes=new T.Matrix4(),aimQ=new T.Quaternion(),nX=V(),nY=V(),nZ=V();
function pointFin(n,actor){
 const v=nY.copy(n.axis);
 if(n.aim)v.copy(n.aim).sub(n.p);
 if(n.state==='guard'){
    // Swing the leaves in the tangent plane. Lower vertices of the field are
    // only 0.55 units off the deck and must not point the barrels into it.
    if(n.p.y<2.78)v.y=0;
    v.applyAxisAngle(UP,-actor.yaw).normalize().negate();
    nZ.crossVectors(UP,v).normalize();
    nX.crossVectors(v,nZ);
    return aimQ.setFromRotationMatrix(axes.makeBasis(nX,v,nZ))
 }
 return aimQ.setFromUnitVectors(down,v.applyAxisAngle(UP,-actor.yaw).normalize())
}
export function poseArray(rig,a,t,dt=1/60){
 // Carry the pack on the spine but keep the lower tank tips clear of the floor.
 const pack=rig.pack,h=rig.hip,body=rig.body;
 const posed=!!a.nodes;
 if(posed){
   const height=h.position.y-rig.baseH+.24;
   pack.position.set(h.position.x,6+Math.max(-.225,height),h.position.z);
   pack.rotation.set(Math.max(-.044,Math.min(.72,body.rotation.x*.68+.29*Math.max(0,-height))),body.rotation.y*.54+h.rotation.y,body.rotation.z*.57+h.rotation.z,'YXZ')
   const mount=rig.rocketMount;
   if(mount){
      // Level the binders under the live rail. Otherwise torso roll and
      // slash follow-through swing a docked fin into the exhaust bell.
      const h=a.act;
      mount.travel=h?.kind==='bazooka'?(h.poseT??h.t)/h.len:
         a.rocketTime>0?1-smoothstep(launcherAge(a),.44,1.17):Math.max(0,mount.travel-3.35*dt);
      const k=smoothstep(mount.travel,.09,.62);
      pack.rotation.x=lerp(pack.rotation.x,-.032,k);
      pack.rotation.y=lerp(pack.rotation.y,-.087,k);
      pack.rotation.z=lerp(pack.rotation.z,.079,k);
      pack.position.x*=1-.84*k;
      pack.position.y=lerp(pack.position.y,5.80,k);
      pack.position.z=lerp(pack.position.z,-.14,k)
   }
 }else{pack.position.set(0,6,0);pack.rotation.set(0,0,0)}

 for(const [i,{g,glow,home}] of rig.satellites.entries()){
   const n=a.nodes?.[i];
   rig.motion?.fin(i,n,glow);
   // Isolate the damaged launch contacts. The reserve barrier circuit can
   // still power the full defensive formation, but cannot launch a salvo.
   const disabled=broken(a,MOUNT)&&(i===0||i===5)&&n?.state==='dock';
   g.scale.setScalar(disabled?.001:1);glow.visible=!disabled;
   const atRest=dock(i);atRest.y-=6;atRest.applyQuaternion(pack.quaternion).add(pack.position);
   const orientation=pack.quaternion.clone().multiply(home);
   if(a.down||a.techDown){
      atRest.applyQuaternion(rig.cradle.quaternion).add(rig.cradle.position);
      orientation.premultiply(rig.cradle.quaternion)
   }
   if(!n||n.state==='dock'||n.time<0){
      g.position.copy(atRest);g.quaternion.copy(orientation);glow.material.opacity=.066
   }else{
      g.position.copy(n.p).sub(a.p).applyAxisAngle(UP,-a.yaw);
      if(n.state==='back')g.position.lerp(atRest,Math.max(0,n.time/n.len*3-2));
      else if(n.state!=='screen'&&!n.rejoin&&n.time<.09)g.position.lerp(atRest,1-n.time/.09);
      if(n.axis.lengthSq()>.1){
         const q=pointFin(n,a);
         if(n.state==='back')q.slerp(orientation,Math.min(1,n.time/n.len)**2);
         const seating=n.state==='back'&&n.time>n.len-.045;
         g.quaternion.rotateTowards(q,seating?PI:(n.state==='screen'?49:n.state==='guard'?24:n.aim?33:20)*dt)
      }
      glow.material.opacity=n.flash?1:.438
   }
 }
 rig.motion?.syncArray()
}
function membrane(parent,c){
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(new Float32Array(72),3));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
 uniforms:{hue:{value:new T.Color(c)},time:{value:0},tri:{value:0},strike:{value:V()},age:{value:10}},
 vertexShader:`varying vec3 p;
 void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
 fragmentShader:`uniform mat4 modelMatrix;uniform vec3 hue,strike;uniform float age,time,tri; varying vec3 p;
 void main(){
   vec3 n=normalize(cross(dFdx(p),dFdy(p)));
   vec2 uv=abs(n.y)>.9?p.xz:vec2(dot(p.xz,normalize(vec2(n.z,-n.x))),p.y);
   vec2 s=vec2(1.,1.732);
   vec2 a=mod(uv,s)-s*.5,b=mod(uv+s*.5,s)-s*.5;
   vec2 d=abs(dot(a,a)<dot(b,b)?a:b);
   float edge=smoothstep(.455,.5,max(d.x,dot(d,vec2(.5,.866))));
   float dist=length(p-strike);
   float hit=exp(-age*4.)*(exp(-abs(dist-age*24.)*1.55)+exp(-dist*.46));
   float scan=pow(.5+.5*cos(p.y*1.32-time*5.),9.);
   float fres=pow(1.-abs(dot(n,normalize(cameraPosition-(modelMatrix*vec4(p,1.)).xyz))),2.);
   float front=pow(max(0.,cos(dist*1.3-age*24.)),7.)*exp(-max(0.,age)*4.);
   vec3 rgb=mix(hue,vec3(.71,.96,1.),min(1.,hit*2.+front*.33));
   gl_FragColor=vec4(rgb,tri*(.21+edge*.29+scan*.13)+.014+(.064+scan*.11+front*.27)*edge+.145*fres+scan*.04+hit*(.5+edge));
   #include <colorspace_fragment>
 }`});
 const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;mesh.renderOrder=4;parent.add(mesh);return mesh
}
const port=V(),flame=V(),tint=0xc9fbff,normal=V(0,0,1),ringQ=new T.Quaternion();
function vectorThrust(fx,rig,a,c,t){
 const power=a.retreat?0:a.dash>0?1.2:a.sprinting?.76:a.rising?.61:a.brake>0?.47*Math.sin(PI*a.brake/.17):0;
 if(power<=.035)return;
 const dir=nY.set(a.v.x,a.v.y*.34,a.v.z).normalize().negate();
 // A light reverse burn during braking, with the vents anchored to the calves.
 if(a.brake>0)dir.negate();
 for(const {s,knee} of rig.legs){
    knee.localToWorld(port.set(0,-.966,-.853));
    flame.copy(port).addScaledVector(dir,(1.64+.26*Math.sin(t*85+s))*power);
    flame.y-=.34*power;
    fx.flares.segment(port,flame,.128*power,c,1.16);
    fx.cores.segment(port,flame,.054*power,tint,1);
    fx.glow(port,1.78*power,c,.84)
 }
}
function flux(fx,rig,n,color,t){
 const gate=n.state==='guard',shot=!!n.flash;
 if(!gate&&!n.aim&&!shot)return;
 const joint=rig.satellites[n.i].g;
 if(!joint||n.time<.1)return;
 const energy=gate?.5:shot?1.3:.86;
 for(const wing of ['leafA','leafB']){
    const leaf=rig.motion.nodes[wing+n.i];
    leaf.localToWorld(port.set(0,-2.77,0));
    leaf.localToWorld(flame.set(0,-.74,0));
    fx.flares.segment(port,flame,.062*energy,color,1.55);
    fx.glow(port,(.66+.17*Math.sin(t*35+n.i))*energy,color,.82)
 }
 if(!gate||n.time<n.len+.27){
    const d=nX.copy(n.axis).normalize();
    ringQ.setFromUnitVectors(normal,d);
    port.copy(n.p).addScaledVector(d,.76);
    const r=gate?.94:shot?.53+n.flash*5:.72+.19*Math.cos(t*29);
    fx.wheel.add(port,r,r,1,color,ringQ,energy);
    if(shot)fx.wheel.add(port,r*.76,r*.76,1,tint,ringQ,.72)
 }
}
export function arrayVFX(fx,rec,a,c,t){
 const rig=rec.rig;
 if(rig.motion)vectorThrust(fx,rig,a,c,t);
 if(rec.surface)rec.surface.visible=false;
 if(a.act?.support)supportFX(fx,a,c);
 else if(a.charge){
    const tip=rig.guns[0].front.getWorldPosition(V()),axis=V(0,0,1).applyAxisAngle(UP,a.yaw);
    fx.lightPaths.charge(tip,axis,c,a.charge/.7,2.82,false,a.key)
 }
 for(const n of a.nodes){
    if(n.state==='dock'||n.time<0)continue;
    if(rig.motion)flux(fx,rig,n,c,t);
    const g=n.p, k=n.state==='guard'?.05:n.state==='screen'?.075:.13;
    for(let j=0;j<n.path.length;j++){
       const prev=j?n.path[j-1]:g;
       fx.flares.segment(prev,n.path[j],k*(1-j/17),n.state==='screen'?0x2e68ff:c,1.17-j*.068)
    }
    fx.glow(g,n.flash?4.1:n.aim?3.1:1.78,c,.92);
    if(n.aim)fx.lightPaths.guide(g,n.aim,n.volley?.055:.036,c,.58,true)
 }
 const screen=screenReady(a);
 if(!a.field&&!screen)return;
 const mesh=rec.surface??=membrane(rig.root,c),buf=mesh.geometry.attributes.position;
 mesh.visible=true;mesh.rotation.y=-a.yaw;
 mesh.geometry.setDrawRange(0,screen?3:24);
 const u=mesh.material.uniforms;u.tri.value=screen?1:0;u.hue.value.setHex(screen?0x2e87ff:c);u.time.value=t;u.age.value=a.ripple?.t??10;
 if(a.ripple)u.strike.value.copy(a.ripple.p);
 let j=0;
 for(const face of screen?[triangle]:faces)for(const i of face){
   const p=a.nodes[i].p;buf.setXYZ(j++,p.x-a.p.x,p.y-a.p.y,p.z-a.p.z)
 }
 buf.needsUpdate=true;
 if(screen){
    const p=triangle.map(i=>a.nodes[i].p);
    for(let i=0;i<3;i++){
       const start=p[i],end=p[(i+1)%3];
       fx.lightPaths.guide(start,end,.145,0x296eff,1.32);
       fx.flares.segment(start,end,.05,0xabeaff,1.66);
       fx.glow(start,2.65,0x277aff,1.23);
       fx.glow(start.clone().lerp(end,(t*3+i*.26)%1),1.35,0x96ffff,1.45)
    }
    return
 }
 for(const n of a.nodes){
   for(const d of [1,2]){
      const end=a.nodes[(n.i+d)%6].p;
      fx.lightPaths.guide(n.p,end,.062,c,.56);
      const v=(t*1.8+n.i*.333)%1;
      fx.glow(n.p.clone().lerp(end,v),1.22,c,.9)
   }
 }
}
