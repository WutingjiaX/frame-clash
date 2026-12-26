import {HINU,PT30} from './content/roster.js';
import {bisect} from './cleave.js';
import {T,V,UP,TAU,rand,clamp,sat,damp} from './common.js';
import {awakenings} from './awakening.js';

// A broken ring of ejecta with a dark glass floor. Ground collision stays flat.
function rim(){
 const p=[],colors=[],index=[];
 for(let i=0;i<44;i++){
    const theta=i*TAU/44,r=.89+.17*Math.sin(13*theta)+.08*Math.sin(19*theta),h=.09+.046*Math.sin(7*theta);
    for(const [j,[x,y,k]] of [[0,0,.007],[.59,.012,.016],[.76,h,.086],[1,0,.045]].entries()){
       p.push(x*r*Math.sin(theta),y,x*r*Math.cos(theta));
       colors.push(k*1.16,k,k*.87);
       if(j){const a=i*4+j,b=(a+4)%176;index.push(a-1,a,b-1,a,b,b-1)}
    }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(index);g.computeVertexNormals();
 return g
}

// Cut the actual authored hull in its original coordinates. Draw a glowing
// weld on a surviving surface, or throw the two clipped shells apart.
function split(root,source,e){
 const shell=source?.children[0];
 if(!shell?.isMesh)return;
 const dir=V(Math.cos(e.a.yaw)*e.tilt,1,-Math.sin(e.a.yaw)*e.tilt).normalize();
 const plane=new T.Plane().setFromNormalAndCoplanarPoint(dir,e.pos);
 shell.updateWorldMatrix(true,false);
 const m=shell.matrixWorld,origin=V().setFromMatrixPosition(m);
 const normal=dir.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(m).transpose());
 const pieces=[];
 for(const side of e.lethal?[-1,1]:[0]){
    const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:!!shell.geometry.attributes.color,
       roughness:.73,color:0x697483,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const heat={value:1};
    mat.onBeforeCompile=shader=>{
       shader.uniforms.cutPlane={value:new T.Vector4(...normal.toArray(),plane.distanceToPoint(origin))};
       shader.uniforms.cutHeat=heat;
       shader.vertexShader='uniform vec4 cutPlane; varying float gap;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n gap=dot(cutPlane,vec4(position,1.));');
       shader.fragmentShader='uniform float cutHeat; varying float gap;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          if(${side===0?'abs(gap)>.25':side<0?'gap>0.':'gap<0.'})discard;
          float stripe=exp(-abs(gap)*13.);
          outgoingLight*=smoothstep(.17,.39,abs(gap));
          outgoingLight+=vec3(6.,.82,.08)*cutHeat*(stripe+.11*exp(-abs(gap)*4.));
          #include <opaque_fragment>`)
    };
    mat.customProgramCacheKey=()=> 'slice'+side;
    const part=new T.Mesh(shell.geometry,mat);part.userData.shared=true;
    m.decompose(part.position,part.quaternion,part.scale);root.add(part);
    pieces.push({part,heat,side,dir,start:part.position.clone()})
 }
 return {pieces,age:0,id:e.id,h:e.lethal?1.2:6}
}
function release(cut){for(const o of cut.pieces){o.part.removeFromParent();o.part.material.dispose()}}
export class ImpactArt{
 constructor(pool){
    this.craters=pool(rim(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.93}),20,0);
    this.scars=[];this.halves=[];this.cuts=[];this.delays=[]
 }
 splitVictim(fx,e){
    const halves=bisect(fx.root,fx.rigs.get(e.b.key)?.rig,e.pos,e.a.yaw);
    if(!halves)return false;
    halves.p=e.pos.clone();this.halves.push(halves);
    return true
 }
 event(fx,e){
    const {type,pos,a}=e;
    if(type==='slice'){
       const cut=split(fx.root,fx.land.objects[e.id],e);
       if(cut){
          if(this.cuts.length>=10)release(this.cuts.shift());
          this.cuts.push(cut)
       }
       fx.hit(pos,0xffac38,1.7);fx.shine(pos,0xff842b,390);
       return
    }
    if(type==='awaken'){
       const color=awakenings[a.id][1];
       fx.shine(pos,color,1400,9);
       for(let j=0;j<3;j++)fx.ring(pos,10+5*j,color,.37+j*.09,V(Math.sin(j*2)*.61,1,.48*Math.cos(j*2)));
       for(let i=0;i<54;i++){
          const v=V().randomDirection();
          fx.chunk(pos.clone().addScaledVector(v,2.8),v.multiplyScalar(rand(8,49)),i%4?color:0xffffff,.093,rand(.21,.63),'spark')
       }
    }
    if(type==='nova'||type==='blast'&&e.kind==='collapse'||type==='damage'&&['ult','legion','stamp','artillery','salvo30','overShot','salvo'].includes(e.kind)){
       if(this.delays.length<14&&!this.delays.some(d=>d.a===a)){
          this.delays.push({a,p:pos.clone(),left:.19,large:type!=='damage'})
       }
    }
    if(!fx.land.orbit&&['blast','nova','collapse'].includes(type)&&pos.y<7){
       const p=pos.clone().setY(.061),size=clamp((e.radius||12)*.56,2.7,9);
       if(this.scars.some(s=>s.p.distanceToSquared(p)<4))return;
       if(this.scars.length>=20)this.scars.shift();
       this.scars.push({p,size,age:0,rot:new T.Quaternion().setFromAxisAngle(UP,rand(0,TAU))});
       for(let i=0;i<23;i++){
          const t=i*TAU/23,v=V(Math.sin(t),rand(.12,.53),Math.cos(t));
          fx.chunk(p.clone().addScaledVector(v,size*.39),v.multiplyScalar(rand(6,18)),0x655f55,rand(1.3,3.6),rand(.5,1.14),'smoke',1.6)
       }
    }
 }
 update(fx,sim,dt){
    for(let i=this.halves.length-1;i>=0;i--){
       const h=this.halves[i];h.age+=dt;h.draw(h.age);
       if(h.age>.48){
          fx.shine(h.p,0xff7226,1440,6);fx.boom(h.p,1.45,true);
          h.dispose();this.halves.splice(i,1)
       }
    }
    for(const s of this.scars){
       s.age+=dt;
       this.craters.add(s.p,s.size,s.size,s.size,0xffffff,s.rot);
       if(s.age<3)fx.glow(s.p,s.size,0xff6512,.84*Math.exp(-s.age*1.81))
    }
    for(let i=this.cuts.length-1;i>=0;i--){
       const c=this.cuts[i],u=c.age+=dt;
       if(u>c.h||!c.pieces[0].side&&!sim.cover[c.id]?.alive){
          release(c);this.cuts.splice(i,1);continue
       }
       for(const {part,side,heat,dir,start} of c.pieces){
          heat.value=Math.exp(-u*2.1);
          if(!side)continue;
          part.position.copy(start).addScaledVector(dir,side*5*u);
          part.position.y+=4*u-17*u*u;
          part.rotation.z=side*u*.41;part.rotation.x=u*.13
       }
    }
    for(let i=this.delays.length-1;i>=0;i--){
       const d=this.delays[i];if((d.left-=dt)>0)continue;
       fx.ring(d.p,d.large?23:8,0xffad62,.44);
       fx.boom(d.p,d.large?1.17:.46,d.large);this.delays.splice(i,1)
    }
 }
 destroy(){this.cuts.forEach(release);this.halves.forEach(h=>h.dispose())}
}

function shockShell(root){
 const mat=new T.ShaderMaterial({
    uniforms:{clock:{value:0},power:{value:0},color:{value:new T.Color()}},
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 st;varying float rim;
       void main(){
          st=uv;vec4 p=modelViewMatrix*vec4(position,1.);
          rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));
          gl_Position=projectionMatrix*p;
       }`,
    fragmentShader:`uniform vec3 color;uniform float clock,power;varying vec2 st;varying float rim;
       void main(){
          float theta=st.x*6.283185;
          float phase=st.y+.022*sin(9.*theta+clock*13.)+.013*sin(21.*theta+clock*7.);
          float vapor=.56+.31*sin(31.*theta+phase*3.)+.13*sin(73.*theta-phase*5.);
          float band=exp(-abs(phase-.48)*9.)+.4*exp(-abs(phase-.78)*48.);
          float striae=pow(abs(sin(theta*29.+st.y)),19.);
          float k=(.32+rim*rim*1.8)*vapor*band+.12*striae;
          gl_FragColor=vec4(color,power*k*smoothstep(.0,.19,st.y)*(1.-smoothstep(.75,1.,st.y)));
       }`
 });
 const m=new T.Mesh(new T.CylinderGeometry(.29,1,1,72,1,true),mat);
 m.renderOrder=4;root.add(m);return m
}
export function propulsionArt(fx,rec,a,t,dt,inside){
 const {rig}=rec,v=a.motion?.velocity||a.v,speed=v.length();
 const tone=awakenings[a.id]?.[1]||a.st.glow;
 const coat=(rig.motion||rig.studio)?.material?.userData.resonance;
 if(coat){
    const c=rec.lightColor??=new T.Color(tone);
    const pulse=a.awake?sat(a.awake*2)*(.69+.19*Math.sin(t*7)+.52*sat(a.awake-11)):0;
    coat.value.set(c.r,c.g,c.b,pulse)
 }
 const active=!inside&&!a.dead&&!a.down;
 const gain=active&&(a.dash||a.sprinting||a.act?.catch)&&speed>48?sat((speed-48)/45):0;
 rec.vapor=damp(rec.vapor||0,gain,gain?46:18,dt);
 if(rec.cone)rec.cone.visible=false;
 if(active&&rec.vapor>.035&&speed>6){
    const cone=rec.cone??=shockShell(fx.root),u=cone.material.uniforms;
    cone.visible=true;u.clock.value=t;u.power.value=rec.vapor*(fx.land.orbit?.38:.78);
    u.color.value.setHex(fx.land.orbit?tone:0xb4e2ff);
    const dir=v.clone().normalize();
    cone.position.copy(a.p);cone.position.y+=4;cone.position.addScaledVector(dir,-2.1);
    cone.quaternion.setFromUnitVectors(UP,dir);
    cone.scale.set(5.6,7.8+rec.vapor*5,5.6);
    for(const n of rig.nozzles){
       const p=n.thrust.getWorldPosition(V());
       fx.glow(p,3.9,0xd2f7ff,1.4*rec.vapor);
       fx.flares.segment(p,p.clone().addScaledVector(dir,-6*rec.vapor),.22,tone,1.8*rec.vapor)
    }
 }
 if(!active)return;
 const eye=rig.eye||rig.head;
 if(eye&&!a.desk&&(a.awake||rec.focus>0)&&eye.visible){
    const p=eye.getWorldPosition(V()),s=(rec.focus>0?1:.54)+.17*Math.sin(t*16);
    if(a.id===HINU)p.y+=.19;
    const side=V(Math.cos(a.yaw),0,-Math.sin(a.yaw));
    fx.glow(p,.98,tone,1.4*s);
    fx.flares.segment(p.clone().addScaledVector(side,-s),p.addScaledVector(side,s),.027,tone,1.35*s)
 }
 if(!a.awake)return;
 const origin=a.p.clone().add(V(0,4,0)),k=sat(a.awake*2);
 for(const arm of rig.arms)fx.glow((arm.wrist||arm).getWorldPosition(V()),1.45,tone,k*.84);
 for(const n of rig.nozzles)fx.glow(n.thrust.getWorldPosition(V()),3.4,tone,k);
 if(a.st.sf||a.nodes)return;
 // Lines of force curve around the armour and climb out of the wake.
 for(let i=0;i<24;i++){
    const phase=(t*.85+i*.618)%1,theta=i*2.4+phase*2.1,r=2.85+.63*Math.sin(i+phase*3.1);
    const p=origin.clone().add(V(r*Math.sin(theta),phase*10-5,r*Math.cos(theta)));
    const q=p.clone().add(V(.38*Math.cos(theta),.45,-.38*Math.sin(theta)));
    fx.flares.segment(p,q,.032,tone,Math.sin(phase*Math.PI)*k*1.8)
 }
 if(a.id===PT30){
    for(let i=0;i<2;i++){
       const n=V(Math.sin(t+i*3),1.7,Math.cos(t+i*3)).normalize();
       fx.wheel.add(origin,11,11,1,tone,new T.Quaternion().setFromUnitVectors(V(0,0,1),n),.43*k)
    }
 }
}
