import {dragonArt} from './dragonArt.js';
import {footContact} from './keelArt.js';
import {rearEdge,spinWindow} from './impulseForm.js';
import {signature} from './awakeningArt.js';
import {ImpactArt,propulsionArt} from './impactArt.js';
import {Salvage} from './salvage.js';
import {sfBeam,sfLight} from './freedomLight.js';
import {BeamFX} from './beamFx.js';
import {drawWheel} from './thirtyRig.js';
import {brace} from './chronicle/brace.js';
import {officeProps} from './employee.js';
import * as rocket from './bazooka.js';
import {T,V,TAU,PI,sides,lerp,clamp,sat,rand,UP,group,units,MARK42,rng} from './common.js';
import {broken,SHIELD} from './wear.js';
import {Debris} from './debris.js';
import {rupture,drawWear,releaseWear} from './wreckage.js';
import {glowTexture,dispose} from './geometry.js';
import {arrayVFX} from './halo.js';
import {Frame} from './frame.js';
import {metal,asset} from './foundry.js';
import {right,forward,centerOf,contactPhase} from './battle.js';
import {swingProgress} from './swingMotion.js';
import {skid} from './knockdown.js';

const white=0xfaffff,hot=0xff8b16,enemy=0xff3828,blue=0x3be5ff;
const colorOf=a=>a.tint?parseInt(a.tint.slice(1),16):a.team?enemy:a.isPlayer?units[a.id].glow:0x42d7ff;
const q=new T.Quaternion(),tmp=new T.Object3D(),v=V(),w=V(),zero=V(),col=new T.Color();
const plain=(c,opacity=1,add=false)=>new T.MeshBasicMaterial({color:c,transparent:opacity<1||add,opacity,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending,toneMapped:false,side:T.DoubleSide});
// Cloud density and burnt debris share a seeded, mipmapped noise field.
const sprites=new Map();
function dustMap(burnt=false){
 if(sprites.has(burnt))return sprites.get(burnt);
 const n=192,rand=rng(4189),f=new Float32Array(n*n);
 for(const size of [4,9,19,39,80]){
   const grid=Float32Array.from({length:size*size},()=>rand()-.5);
   const read=(x,y)=>grid[(y%size)*size+x%size];
   for(let i=0;i<n*n;i++){
      const u=(i%n)*size/n,v=Math.floor(i/n)*size/n,x=Math.floor(u),y=Math.floor(v);
      f[i]+=lerp(lerp(read(x,y),read(x+1,y),u-x),lerp(read(x,y+1),read(x+1,y+1),u-x),v-y)*Math.pow(4/size,.46)
   }
 }
 const bytes=new Uint8Array(n*n*4);
 for(let i=0;i<n*n;i++){
   const x=i%n/n*2-1,y=Math.floor(i/n)/n*2-1,r=Math.hypot(x,y),density=sat((.83-r+.49*f[i])*1.95)*sat((1-r)*6);
   const lit=burnt?255:clamp(156+99*f[i]-69*y,38,255);
   bytes.set([lit,lit,lit,255*density*(burnt?.62+.38*rand():1)],4*i)
 }
 const t=new T.DataTexture(bytes,n,n);t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;
 t.generateMipmaps=true;t.needsUpdate=true;t.userData.shared=true;sprites.set(burnt,t);return t
}
class Pool{
 constructor(parent,geo,material,count,order){
   const mesh=this.mesh=new T.InstancedMesh(geo,material,count);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.frustumCulled=false;mesh.renderOrder=order;mesh.count=0;this.size=count;this.count=0;parent.add(mesh)
 }
 add(pos,sx,sy,sz,c,rotation=null,alpha=1){
   let i=this.count;if(i>=this.size||alpha<=0)return;
   tmp.position.copy(pos);tmp.quaternion.copy(rotation||q.identity());tmp.scale.set(sx,sy,sz);tmp.updateMatrix();
   this.mesh.setMatrixAt(i,tmp.matrix);this.mesh.setColorAt(i,col.set(c).multiplyScalar(alpha));this.count++
 }
 segment(p,to,r,c,gain=1){
   v.subVectors(to,p);const l=v.length();if(l<.001)return;
   w.copy(p).lerp(to,.5);this.add(w,r,l,r,c,q.setFromUnitVectors(UP,v.normalize()),gain)
 }
 flush(){
   const m=this.mesh;m.count=this.count;m.visible=this.count>0;
   if(this.count){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
   this.count=0
 }
}
class Ribbon{
 constructor(root,base,tip,color,len,alpha=.74,life=.117,curve=false){
   this.life=life;this.curve=curve;
   this.base=base;this.tip=tip;this.nodes=[];this.len=len;
   const g=new T.BufferGeometry(),p=new Float32Array(len*6),c=new Float32Array(len*8),idx=[];
   for(let i=0;i<len-1;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
   this.P=p;this.C=c;
   g.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));
   g.setAttribute('color',new T.BufferAttribute(c,4).setUsage(T.DynamicDrawUsage));g.setIndex(idx);
   const m=plain(0xffffff,alpha,true);m.vertexColors=true;
   this.mesh=new T.Mesh(g,m);this.mesh.renderOrder=5;this.mesh.frustumCulled=false;root.add(this.mesh);
   this.color=new T.Color(color)
 }
 update(on,dt){
   const nodes=this.nodes,m=this.mesh,g=m.geometry;
   if(on){
     const from=this.base.getWorldPosition(V()),to=this.tip.getWorldPosition(V());
     if(nodes.length&&to.distanceToSquared(nodes[0].to)>144)nodes.length=0;
     if(this.curve&&nodes.length){
        // A fast cut may span several metres in a single rendered frame.
        // Rotate the blade direction around the interpolated grip to preserve
        // its length, including when the browser is running below 60 FPS.
        const prev=nodes[0];
        if(prev.t>.066)nodes.length=0;
        else{
           const d0=prev.to.clone().sub(prev.from),d1=to.clone().sub(from);
           const length=d0.length(),angle=d0.angleTo(d1);
           if(angle>.203&&angle<3.06){
              const axis=d0.clone().cross(d1).normalize(),segments=Math.ceil(angle/.195);
              for(let j=1;j<segments;j++){
                 const u=j/segments,p=prev.from.clone().lerp(from,u);
                 const tip=d0.clone().applyAxisAngle(axis,angle*u).setLength(length).add(p);
                 nodes.unshift({from:p,to:tip,t:(1-u)*prev.t})
              }
           }
        }
     }
     if(!nodes.length||to.distanceToSquared(nodes[0].to)>.00025)nodes.unshift({from,to,t:0})
   }
   for(const p of nodes)p.t+=dt;
   if(nodes.length>this.len)nodes.length=this.len;
   while(nodes.length&&nodes.at(-1).t>this.life)nodes.pop();
   m.visible=nodes.length>=2;if(!m.visible)return;
   let i=0;for(const p of nodes){
      const alpha=Math.max(0,1-p.t/this.life);p.from.toArray(this.P,6*i);p.to.toArray(this.P,6*i+3);
      this.color.toArray(this.C,8*i);this.C[8*i+3]=alpha*.23;
      this.color.toArray(this.C,8*i+4);this.C[8*i+7]=alpha*.65;i++
   }
   g.setDrawRange(0,6*(nodes.length-1));g.attributes.position.needsUpdate=true;g.attributes.color.needsUpdate=true
 }
}
function shield(root,color){
 const mat=new T.ShaderMaterial({uniforms:{uColor:{value:new T.Color(color)},uTime:{value:0}},
   vertexShader:`varying vec3 normalV;varying vec3 pos;varying vec2 vUv;void main(){vec4 p=modelViewMatrix*vec4(position,1.);normalV=normalMatrix*normal;pos=-p.xyz;vUv=uv;gl_Position=projectionMatrix*p;}`,
   fragmentShader:`uniform vec3 uColor;uniform float uTime;varying vec3 normalV;varying vec3 pos;varying vec2 vUv;
    void main(){
      float fres=pow(1.-abs(dot(normalize(pos),normalize(normalV))),2.);
      vec2 p=vUv*vec2(42.,24.)+uTime*.23;
      vec2 h=vec2(1.0,1.732);vec2 p1=mod(p,h)-h*.5,p2=mod(p-h*.5,h)-h*.5;
      vec2 v=abs(dot(p1,p1)<dot(p2,p2)?p1:p2);float a=max(dot(v,vec2(.5,.866)),v.x);
      float grid=smoothstep(.445,.491,a);
      float wave=pow(.5+.5*sin(vUv.y*19.+uTime*4.3),9.);
      gl_FragColor=vec4(uColor,.072+.5*fres+.15*grid+.146*wave+.1*step(.98,vUv.x));
      #include <colorspace_fragment>
    }`,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide});
 const m=new T.Mesh(asset('salvage','Aegis'),mat);m.renderOrder=3;m.position.set(0,4.24,.44);root.add(m);return m
}
import {drawModules,drawMarkers} from './moduleFx.js';
import {Afterimages} from './afterimage.js';
export class FX{
 constructor(land,bindings={}){
    this.land=land;this.scene=land.scene;this.bindings=bindings;this.root=group(this.scene);
    this.lights=Array.from({length:3},()=>{
       const light=new T.PointLight(0xffffff,0,20,2);this.root.add(light);return light
    });
    this.pool=[];this.rigs=new Map();this.bits=new Map();this.particles=[];this.waves=[];this.rays=[];this.impacts=[];this.t=0;
    const pool=(g,m,n,order)=>{const p=new Pool(this.root,g,m,n,order);this.pool.push(p);return p};
    this.echoes=new Afterimages(this.root);
    this.lightPaths=new BeamFX(this.root);
    this.rocketAge=new Map();this.bursts=[];this.debris=new Debris();this.cutQueue=[];
    this.rockets=pool(rocket.warhead(),metal(),8,0);
    this.grenades=pool(asset('arsenal','Grenade'),metal(),52,0);
    this.missiles=pool(asset('arsenal','Missile'),metal(),72,0);
    this.fireballs=pool(new T.PlaneGeometry(),rocket.fireball(),8,6);
    this.cores=pool(asset('salvage','Beam'),plain(white,1),356,3);
    if(land.orbit){
       const geo=asset('salvage','Wake').clone(),rgb=[];
       for(let i=0;i<geo.attributes.position.count;i++){
          const f=.5-geo.attributes.position.getY(i),gain=f*f*(1.3+.33*Math.cos(f*19.));
          rgb.push(gain,gain,gain)
       }
       geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
       geo.userData.shared=false;
       const mat=plain(white,.63,true);mat.vertexColors=true;
       this.plumes=pool(geo,mat,432,4)
    }
    this.flares=pool(asset('salvage','Beam'),plain(white,.48,true),612,4);
    this.sparks=pool(asset('salvage','Ember'),plain(white,.819,true),1220,5);
    this.glints=pool(new T.PlaneGeometry(),new T.MeshBasicMaterial({color:white,map:glowTexture(),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),800,7);
    this.dust=pool(new T.PlaneGeometry(),new T.MeshBasicMaterial({color:white,map:dustMap(),transparent:true,opacity:.46,depthWrite:false,toneMapped:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,premultipliedAlpha:true}),500,2);
    const dust=this.dust.mesh;
    dust.geometry.setAttribute('fade',new T.InstancedBufferAttribute(new Float32Array(500),1));
    dust.material.onBeforeCompile=sh=>{
       sh.vertexShader='attribute float fade; varying float opacityScale;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nopacityScale=fade;');
       sh.fragmentShader='varying float opacityScale;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=opacityScale;')
    };
    this.burns=[];
    this.scars=pool(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:dustMap(true),transparent:true,color:0x161311,opacity:.87,depthWrite:false}),48,1);
    this.spalls=pool(asset('armada','Spall'),metal(),56,0);
    this.fragments=pool(asset('salvage','Shard'),metal(),272,0);
    this.mxEvents=[];this.mxMarkers=[];
    this.mines=pool(asset('modules','MXESlide'),metal(),8,0);
    this.beacons=pool(asset('modules','MXJSlide'),metal(),8,0);
    this.tickets=pool(asset('salvage','Ticket'),metal(),72,0);
    this.cells=pool(asset('salvage','Cell'),metal(),36,0);
    this.impacts3D=new ImpactArt(pool);
    this.salvage=new Salvage(pool);
    this.wheel=pool(asset('salvage','Wave'),plain(white,.844,true),72,4);
    this.cameraQ=new T.Quaternion()
 }
 bind(a){
    let rec=this.rigs.get(a.key);if(rec)return rec;
    const col=colorOf(a),rig=new Frame(this.root,a.id,a.tint?0:a.team,this.bindings[a.id],{livery:col});
    const shieldMesh=shield(rig.root,col);
    const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:footContact(),color:0x090e14,transparent:true,opacity:.71,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
    shadow.rotation.x=-PI/2;this.root.add(shadow);
    let trails=rig.blades.map(b=>rig.motion||rig.studio?new Ribbon(this.root,b.base,b.tip,b.edgeColor,80,.84,.278,true):new Ribbon(this.root,b.base,b.tip,a.st.pt30?0xff46bf:col,44,.76,.245));
    let jets=rig.nozzles.map(({thrust})=>{
      const p=group(thrust,-.112,0,-.439),q=group(thrust,.112,0,-.439);
      return new Ribbon(this.root,p,q,col,22,.83,.148)
    });
    const heels=rig.legs.map(({ankle})=>new Ribbon(this.root,group(ankle,0,-.21,-.54),group(ankle,0,.016,-.54),col,20,.72,.101));
    rec={rig,shield:shieldMesh,shadow,trails,jets,heels,wasAlive:false};this.rigs.set(a.key,rec);return rec
 }
 glow(p,s,c,alpha=1){this.glints.add(p,s,s,1,c,this.cameraQ,alpha)}
 beam(a,b,r,color,fade=1){
    this.cores.segment(a,b,r*.47*fade,white);
    this.flares.segment(a,b,r*.98*fade,color,1.4);
    this.flares.segment(a,b,r*1.72*fade,color,.26)
 }
 ring(pos,r,c,d=.386,dir=UP){
    this.waves.push({pos:pos.clone(),r,c,t:0,d,rot:new T.Quaternion().setFromUnitVectors(V(0,0,1),dir.clone().normalize())})
 }
 chunk(pos,vel,c,s,life,kind='spark',g=0){
    if((kind==='plate'||kind==='metal')&&this.debris.add(pos,vel,c,s,life,kind==='plate'))return;
    if(this.particles.length>1300)this.particles.shift();
    this.particles.push({p:pos.clone(),v:vel,c,s,life,t:0,kind,g,rot:rand(0,6.28)})
 }
 boom(pos,power=1,metal=false){
    const k=power;
    for(let i=0;i<15*k;i++){
       const v=V().randomDirection().multiplyScalar(rand(3,17)*k);v.y+=4.74;
       this.chunk(pos,v,Math.random()>.45?0xff6419:0xffca36,rand(2,6)*k,rand(.29,.87),'flame',-5);
       this.chunk(pos,v.clone().multiplyScalar(.72),[0x1a2030,0x393f49,0x45424b][i%3],rand(3,6)*k,rand(.71,1.83),'smoke',-6)
    }
    if(metal)for(let i=0;i<24*k;i++){
       const v=V().randomDirection().multiplyScalar(rand(12,27)*k);v.y+=8;
       this.chunk(pos,v,[0x738291,0x182f41,0xb4bcc2,0xe66c24][i%4],rand(.17,.761)*k,rand(.5,1.64),'metal',51)
    }
    this.hit(pos,0xff8d21,1.64*k);this.ring(pos,k*13,0xffbe68,.59);this.ring(pos,k*8,0xff5722,.431,V(0,.52,.68));
    this.chunk(pos,V(),0xff7f1e,k*27,.53,'flash')
 }
 hit(pos,color,power=1,dir=null){
    for(let i=0;i<16*power;i++){
       const vel=V().randomDirection().multiplyScalar(rand(12,53)*power);
       if(dir)vel.addScaledVector(dir,rand(5,19));
       this.chunk(pos,vel,Math.random()>.38?color:0xffeb92,rand(.031,.113),rand(.133,.387),'spark',23)
    }
    this.chunk(pos,V(),color,power*8.3,.22,'flash');
    this.chunk(pos,V(),white,power*3.42,.135,'flash')
 }
 shine(pos,color,intensity,fade=21){
    const l=this.lights[0].intensity<=this.lights[1].intensity?this.lights[0]:this.lights[1];
    if(l.intensity>intensity)return;
    l.position.copy(pos);l.color.setHex(color);l.intensity=intensity;l.userData.fade=fade
 }
 // The server owns the contact. Project its flash onto the visible edge
 // after IK so a bent wrist or a low render rate cannot leave sparks in air.
 cutPoint(e){
    const {a,stage,pos}=e,rig=this.rigs.get(a.key)?.rig;
    if(!rig||a.dead||a.act?.step!==stage)return pos;
    const s=e.form?rearEdge(e)?1:-1:e.knife?-1:((a.st.sf||a.st.sword||a.id===2||a.id===4)&&stage%2||a.id===6&&!stage)?1:-1;
    const edge=rig.blades.find(b=>b.s===s),palm=a.id===4&&rig.guns?.find(g=>g.s===s);
    if(!edge&&!palm)return pos;
    const start=(palm?palm.node:edge.base).getWorldPosition(V());
    const end=(palm?palm.front:edge.tip).getWorldPosition(V());
    const p=new T.Line3(start,end).closestPointToPoint(pos,true,V());
    return p.distanceToSquared(pos)<3.1**2?p:pos
 }
 event(e,posed=false){
   const {type,a,b,pos}=e,c=a?colorOf(a):blue;
   if(!posed)this.impacts3D.event(this,e);
   if(type==='ult'&&this.rigs.has(a.key))this.rigs.get(a.key).focus=.52;
   if(!this.land.orbit&&(type==='blast'||type==='kill'||type==='collapse')&&pos.y<8.6){
      this.burns.push({pos:V(pos.x,.055,pos.z),rot:new T.Quaternion().setFromEuler(new T.Euler(-PI/2,0,rand(0,TAU))),size:(e.radius||14)*1.33});
      if(this.burns.length>48)this.burns.shift()
   }
   switch(type){
     case 'fracture':rupture(this,e);break;
     case 'shipRefit':this.ring(pos,11,0x79ffcb,.59);this.shine(pos,0x54ffcd,482,5);break;
     case 'boarding':this.ring(pos,8,0xffd970,.35);break;
     case 'navalHit':
        if(e.sweep)return this.event({...e,type:'damage'});
        this.lightPaths.impact(e,c);
        this.hit(pos,e.screen?0x60eaff:hot,e.amount>300?1.724:.712);break;
     case 'flagExposed':this.ring(pos,34,blue,.78);this.shine(pos,blue,1300,11);break;
     case 'systemDown':this.boom(pos,1.54,true);this.ring(pos,18,hot,.61);break;
     case 'sunk':this.boom(pos,2.39,true);this.ring(pos,38,hot,.96);this.shine(pos,hot,4800,24);break;
     case 'aux':this.mxEvents.push(e);break;
     case 'rage':this.ring(pos,19,enemy,.46);this.shine(pos,enemy,700,5);break;
     case 'coreHit':this.hit(pos,0x43ffda,1.3);this.ring(pos,8,0xff6943,.45);break;
     case 'coreLost':this.salvage.collapse(pos,{w:14,d:14,h:16,kind:3});this.boom(pos,2,true);this.ring(pos,20,0x43ffda,.6);break;
     case 'shoot':case 'beamStart':{
        const tint=a.st?.sf ? sfBeam(type==='shoot'?'bolt':e.kind)??sfLight.plasma : e.charged?blue:a.id===1?hot:c;
        if(type==='shoot')this.lightPaths.flash(e,tint);
        this.shine(pos,tint,e.charged||type==='beamStart'?330:a.id===1?245:121,27);
        this.chunk(pos,V(),tint,e.charged?4.7:2.45,.14,'flash');
        break
     }
     case 'pressureWave':this.ring(pos,7.4,0xc8eeff,.27,e.dir);break;
     case 'plunge':
        this.ring(pos,6.8,0xffba65,.22);this.shine(pos,hot,430);break;
     case 'pursue':
        this.ring(pos,5.7,blue,.24);this.shine(pos,blue,280);break;
     case 'cross':
        for(const p of [a,b]){
           this.echoes.stamp(this.rigs.get(p.key)?.rig,p,centerOf(p),.22);
           this.ring(centerOf(p),4.9,blue,.21,forward(p.crossHeading))
        }
        break;
     case 'evade':{
        const rig=this.rigs.get(a.key)?.rig;
        this.echoes.stamp(rig,a,pos,.29);
        if(e.to.distanceTo(pos)>4)this.echoes.stamp(rig,a,pos.clone().lerp(e.to,.55),.19);
        this.shine(e.to,blue,225);
        this.ring(pos,5.4,blue,.24,a.ddir);this.ring(e.to,4.1,white,.16,a.ddir);
        for(let i=0;i<17;i++)this.chunk(pos.clone().lerp(e.to,Math.random()).addScaledVector(V().randomDirection(),2.1),a.ddir.clone().multiplyScalar(rand(-44,-18)),blue,.052,rand(.126,.28),'spark');
        break
     }
     case 'storyHit':
        this.hit(pos,e.guard?blue:hot,e.power);
        this.shine(pos,e.guard?blue:hot,e.power*940);break;
     case 'linkUp':this.ring(pos,12,0x75ffcb,.42);break;
     case 'surge':this.ring(pos,34,e.perfect?0x6bf7ff:hot,.64);this.shine(pos,blue,2300);break;
     case 'hullHit':this.hit(pos,hot,2);this.chunk(pos,V(),hot,26,.31,'flash');break;
     case 'fleetKill':{
        this.salvage.drift(pos,e.velocity,e.ship);
        const s=e.ship?3.7:1;
        this.hit(pos,hot,1.1*s);
        this.ring(pos,8*s,0xffcf6a,.37,e.velocity.clone().normalize());
        for(let i=0;i<11*s;i++){
           const v=V().randomDirection().multiplyScalar(rand(3,19)*s).addScaledVector(e.velocity,.37);
           this.chunk(pos,v,i%3?0xff6018:0xffdda1,rand(1.5,4.1)*s,rand(.22,.56),'flame');
           if(i%2===0)this.chunk(pos,v.clone().multiplyScalar(1.31),0x526478,.42*s,1.6,'metal')
        }
        break
     }
     case 'supplyImpact':{
        this.ring(pos,35,c,.42);this.ring(pos,18,white,.23);this.ring(pos,26,c,.53);
        this.shine(pos,c,635,12);this.hit(pos,c,1.34);
        for(let i=0;i<38;i++){
           const dir=forward(i*2.4);dir.y=rand(.03,.22);
           this.chunk(pos,dir.clone().multiplyScalar(rand(23,51)),0x9cacc7,rand(2,4.7),rand(.25,.55),'smoke',8);
           this.chunk(pos,dir.multiplyScalar(rand(34,78)),i%3?c:white,.091,rand(.19,.42),'spark',19)
        }
        break
     }
     case 'repulse':this.hit(pos,c,.95,e.dir);this.ring(pos,6,c,.25,e.dir);break;
     case 'nova':{
        if(e.contact){
           this.hit(pos,c,1.94);
           this.shine(pos,c,1130,10);
           for(let i=0;i<30;i++){
              const v=V().randomDirection().multiplyScalar(rand(16,58));
              this.chunk(pos,v,i%2?c:white,rand(.05,.136),rand(.216,.533),'spark',17)
           }
        }
        break
     }
     case 'intercept':
        this.lightPaths.burst(pos,e.dir, new T.Color(c),.94,'guard',36);
        this.ring(pos,5,c,.3,e.dir);this.ring(pos,2.9,white,.19,e.dir);
        this.hit(pos,c,.79,e.dir);this.shine(pos,c,154);break;
     case 'unfold':this.ring(pos,10,c,.39);this.ring(pos,8,c,.28,forward(a.yaw));break;
     case 'auxShot':if(e.heavy)rocket.launch(this,e);else this.hit(pos,0xffcc66,.22);break;
     case 'salute':this.ring(pos,e.final?3:1.4,c,.24,forward(a.yaw));break;
     case 'clash':
        this.ring(pos,9.7,white,.32,forward(a.yaw));this.shine(pos,0xffd175,860);
        for(let i=0;i<23;i++)this.chunk(pos,V().randomDirection().multiplyScalar(rand(18,57)),i%3?0xffbb56:white,.075,rand(.14,.32),'spark');
        this.hit(pos,0xffbf43,1.47);break;
     case 'growth':
        for(let j=0;j<4;j++)this.ring(pos.clone().add(V(0,1+j*1.5,0)),5+j*.42,0x6affac,.42+j*.12);
        this.shine(pos,0x63ff94,313);break;
     case 'blast':
        if(e.kind==='stamp'){
           this.ring(pos,23,0xff253a,.43);this.ring(pos,16,0xffc13e,.35);
           for(let i=0;i<33;i++)this.chunk(pos,V(rand(-21,21),rand(5,34),rand(-21,21)),i%2?0xff3452:0xffdc61,rand(.2,.67),.69,'paper',27)
        }
        if(e.kind==='collapse'){
           this.shine(pos,0xffe4fe,4200,5);this.boom(pos,2.43,true);
           this.ring(pos,22,0xbe54ff,.48);this.ring(pos,18,white,.3,V(.38,1,-.16));break
        }
        if(e.kind==='shell'&&a.id===3){rocket.detonate(this,pos,e.radius);break}
        this.shine(pos,hot,575,10);this.boom(pos,e.radius*.059);this.ring(pos,e.radius,0xff8d29,.285);break;
     case 'kill':if(e.cleaved&&this.impacts3D.splitVictim(this,e))break;
        this.shine(pos,hot,1400,6);this.boom(pos,1.45,true);break;
     case 'collapse':this.salvage.collapse(pos,e.c);this.shine(pos,hot,1700,5);this.boom(pos,1.67,true);break;
     case 'impact':this.lightPaths.impact(e,c);e.kind==='missile'?this.boom(pos,.34):this.hit(pos,a?.st?.sf?sfBeam(e.kind)??c:c,.53);break;
     case 'damage':{
        const cut=e.kind==='slash'||e.kind==='thrust',normal=e.dir;
        if(cut&&!posed&&!e.guard&&!a.breed&&e.stage!=null&&this.cutQueue.length<32){
           this.cutQueue.push(e);break
        }
        // Each of the thirteen emitters already draws its own contact flare.
        // Keep the common heavy hit flash for the finisher only.
        if(a.st?.sf&&e.kind==='ult'&&!e.guard&&!e.finish)break;
        if(!cut)this.lightPaths.impact(e,c);
        const weapon=a.st?.sf?sfBeam(e.kind):undefined;
        const tint=e.guard?blue:weapon??(e.heavy?0xff8132:cut?0xffb441:c);
        const power=e.power;
        this.shine(pos.clone().addScaledVector(normal,-2.3),tint,cut?109*power:e.heavy?440:78+power*104,cut?20:e.heavy?14:24);
        const across=right(a.yaw).multiplyScalar(-e.sweep);
        const blow=cut&&(a.id===1||a.id===MARK42||e.kind==='thrust'||e.style==='stab'||e.style==='counter');
        if(cut){
           // The return cut sheds sparks the other way. Breakers bite down,
           // uppercuts kick up and a ram sheds armour along the thrust axis.
           across.y=e.style==='lift'?1.79:e.finish?-2.3:-.83*e.sweep;
           across.addScaledVector(normal,blow?2.47:.32);
           if(blow)across.y=e.finish?-.79:.27
        }
        across.normalize();
        // A narrow fan of white-hot sparks carries the direction of the swing.
        for(let i=0;i<5+power*17;i++){
           const vel=V().randomDirection().multiplyScalar(rand(5,18+power*7));
           vel.addScaledVector(normal,rand(-20,7));
           if(cut)vel.addScaledVector(across,rand(-18,48));
           this.chunk(pos,vel,i%3?tint:0xfff5c1,rand(.027,.082),rand(.135,.391),'spark',40)
        }
        this.chunk(pos,V(),tint,cut?2.9+power:3.8+power*2.3,.127,'flash');
        this.chunk(pos,V(),white,cut?1.06+power*.61:1.32+power,.074,'flash');
        if(!e.guard&&e.assault&&!e.form){
           if(e.stage){
              // The two edges open away from the reactor on the upstroke.
              for(const side of [-1,1]){
                 const axis=right(a.yaw).multiplyScalar(side*4.24);axis.y=3.5;
                 this.rays.push({from:pos.clone().addScaledVector(axis,-.85),to:pos.clone().add(axis),t:0,d:.265,w:.32,c:0xff174c})
              }
              this.ring(pos,8.3,0xff2554,.29,UP)
           }else this.ring(pos,6.7,0xff3851,.184,normal)
        }
        if(!e.guard&&e.knife){
           const stab=e.stage===3;
           const axis=stab?forward(a.yaw).multiplyScalar(3.4):right(a.yaw).multiplyScalar(e.stage===1?-2.6:2.11);
           axis.y=[1.67,-.35,-2.03,-.22][e.stage];
           this.rays.push({from:pos.clone().sub(axis),to:pos.clone().add(axis),t:0,d:stab?.215:.15,w:stab?.24:.145,c:0xffbd51});
           if(stab)this.ring(pos,4.5,0xffbe54,.18,normal);
           if(e.stage)for(let j=0;j<(stab?14:6);j++){
              const v=axis.clone().multiplyScalar(rand(-5,6)).addScaledVector(normal,-rand(4,14));v.y+=rand(3,12);
              this.chunk(pos,v,j%2?0x8997a8:0xffb14b,rand(.063,.16),rand(.23,.41),'metal',39)
           }
        }
        if(e.form==='cleave'&&!e.guard){
           const p=centerOf(b,4.29);
           this.rays.push({from:p.clone().addScaledVector(UP,8.7),to:p.clone().addScaledVector(UP,-4.88),t:0,d:.34,w:.48,c:0xff113c});
           const foot=p.clone().addScaledVector(UP,-3.93);
           this.ring(foot,13.2,0xff1743,.43,UP);
           const v=forward(a.yaw);
           for(let i=0;i<19;i++){
              const x=foot.clone().addScaledVector(v,(i-7)*.61);
              this.chunk(x,V(rand(-4,4),rand(4,21),rand(-4,4)),i%3?0xff2949:white,.09,.45,'spark',32)
           }
        }else if(a.act?.over&&e.finish){
           const v=right(a.yaw).multiplyScalar(9);v.y=6;
           this.rays.push({from:pos.clone().sub(v),to:pos.clone().add(v),t:0,d:.39,w:.69,c:0xff4288})
        }
        if(cut&&!e.guard&&power>.4){
           const edge=this.rigs.get(a.key)?.rig.blades?.[0]?.edgeColor;
           // Hot shear at entry, then a second spray on the actual release
           // of the frozen pair. No damage or collision is simulated here.
           this.impacts.push({p:pos.clone(),n:normal.clone(),axis:across,age:0,release:e.pause||.025,
              color:blow?0xff922c:edge||c,power,blow,finish:e.finish,desk:!!a.desk});
        }
        if(cut||e.guard||e.heavy)this.ring(pos,e.heavy?7:3.9,tint,.21,normal);
        if(e.heavy&&!e.guard){
           for(let i=0;i<9;i++){
              const vel=V().randomDirection().multiplyScalar(rand(6,22)).addScaledVector(normal,6).addScaledVector(across,cut?12:0);vel.y+=6;
              this.chunk(pos,vel,i%2?0x2d3440:0x697780,rand(.07,.20),rand(.24,.68),'metal',52)
           }
           this.ring(pos,5.6,0xffdb87,.305,UP);
        }
        break
     }
     case 'parry':this.ring(pos,10,blue,.352,forward(b.yaw));this.hit(pos,blue,1.42);break;
     case 'dash':case 'rush':{
        if(e.tech){
           this.ring(pos,5.8,blue,.16,e.dir);this.shine(pos,blue,174,17)
        }else if(e.retreat){
           this.ring(pos,7.6,c,.22,e.dir);
           this.shine(pos,c,212,19);
           if(e.emergency){
              this.ring(pos,9.7,white,.31,UP);
              this.chunk(pos,V(),blue,6.7,.109,'flash')
           }
        }else this.ring(pos,4.94,c,.302,e.dir||forward(a.yaw));
        for(let i=0;i<24;i++)this.chunk(pos.clone().addScaledVector(V().randomDirection(),rand(.6,2.99)),(e.dir||forward(a.yaw)).clone().multiplyScalar(rand(-34,-1)),c,.049,rand(.12,.3),'spark');
        break
     }
     case 'warp':{
        this.ring(pos,6,c,.28);this.hit(e.to,c,1.12);this.rays.push({from:pos,to:e.to,t:0,d:.273,w:.729,c});break
     }
     case 'slam':{
        const floor=pos.clone().add(V(0,.13,0)),strength=clamp(e.speed/16,.8,1.5);
        this.ring(floor,8.6*strength,0xffdfab,.305,UP);
        this.shine(floor,hot,108*strength,9);
        for(let i=0;i<34;i++){
           const side=i%2?1:-1,smoke=i%4<2;
           const p=floor.clone().addScaledVector(right(a.yaw),side*rand(.55,1.86));
           const v=e.dir.clone().multiplyScalar(rand(-18,5)).addScaledVector(right(a.yaw),side*rand(2,16));
           v.y=smoke?rand(.5,3):rand(1,7);
           this.chunk(p,v,smoke?0x9d9991:i%3?0xffb146:white,smoke?rand(1.5,3):rand(.05,.13),rand(.15,.39),smoke?'smoke':'spark',smoke?-.7:19)
        }
        break
     }
     case 'wake':{
        if(e.move==='stand'&&!e.space)break;
        const lift=e.move==='lift';
        if(!e.space)this.ring(pos.clone().add(V(0,.18,0)),lift?6.4:4.2,c,.23,UP);
        for(let i=0;i<10;i++){
           const p=pos.clone().add(V(rand(-1.6,1.6),e.space?3.4:.29,rand(-1.3,1.3)));
           const v=lift?V(rand(-12,12),-.8,rand(-12,12)):e.dir.clone().multiplyScalar(-rand(3,19));
           v.y+=rand(0,3);this.chunk(p,v,c,.063,rand(.12,.24),'spark')
        }
        break
     }
     case 'brake':{
        for(let i=0;i<14;i++){
           const p=pos.clone().addScaledVector(right(a.yaw),i%2?1:-1);p.y+=.16;
           const v=e.dir.clone().multiplyScalar(rand(-14,3));v.y=rand(1,4);
           this.chunk(p,v,i%3?0xffab52:0x938983,i%3?.046:1.8,rand(.16,.33),i%3?'spark':'smoke',9)
        }
        break
     }
     case 'raidStep':{
        for(let i=0;i<9;i++){
           const dir=V(Math.sin(i*2.4),0,Math.cos(i*2.4));
           const dust=pos.clone().addScaledVector(dir,2.5);
           this.chunk(dust,dir.multiplyScalar(rand(4,9)).setY(rand(1,3)),0x98a4b9,rand(1.4,2.8),rand(.28,.5),'smoke',-.1)
        }
        break
     }
     case 'landing':case 'launch':{
        this.ring(pos.clone().add(V(0,.17,0)),5.5*(type==="landing"?a.landPower:1),0xadbdcd,.43);
        if(a.deck>=0&&type==='landing'){
           for(const side of sides){
              const at=pos.clone().addScaledVector(right(a.yaw),side*.86);at.y+=.14;
              for(let i=0;i<9;i++)this.chunk(at,V(side*rand(3,9),rand(.4,2),rand(-8,8)).add(a.motion.support),i%3?0x84edff:white,.051,rand(.1,.25),'spark')
           }
        }else for(let i=0;i<15;i++)this.chunk(pos,V(rand(-8,8),rand(1,4),rand(-8,8)),0xa3adb0,rand(2,4),rand(.25,.54),'smoke',-.1);
        break
     }
     case 'beam':{
        if(e.kind==='facts'){
           const dir=e.to.clone().sub(e.from).normalize();
           for(let i=1;i<=6;i++)this.ring(e.from.clone().lerp(e.to,i/7),i*.51,0x56ffb2,.2+i*.025,dir)
        }
        const tint=({pierce:0x62ffff,orbitals:0xffbc3d,afterimage:0xff8428,discharge:0x76aaff,photon:0xff46d2,nucleus:0xac37ff,gravity:0xff203f,singularity:0xff2444,overShot:0xff1661})[e.kind]||c;
        if(e.kind==='gravity'||e.kind==='overShot'||e.kind==='singularity'){
           const dir=e.to.clone().sub(e.from).normalize();
           for(const f of [.12,.38,.72])this.ring(e.from.clone().lerp(e.to,f),e.width*2.1,tint,.181,dir)
        }
        this.lightPaths.cast(e,tint);break
     }
     case 'ult':this.ring(pos,13,c,.64);this.ring(pos,11,white,.427,forward(a.yaw));break;
     case 'respawn':this.ring(pos,9,c,.51);break
   }
 }
 update(sim,cam,dt,visualTime,poseDT=dt,deck=null){
   for(let i=0;i<2;i++){const l=this.lights[i];l.intensity*=Math.exp(-dt*(l.userData.fade||20))}
   const jet=this.lights[2],pilot=sim.player;
   jet.position.copy(pilot.p).addScaledVector(pilot.retreat?pilot.ddir:forward(pilot.yaw),-3.2);jet.position.y+=3.56;
   jet.color.setHex(colorOf(pilot));
   jet.intensity=pilot.dead?0:pilot.dash||pilot.act?.kind==='orbit'?137:pilot.sprinting?94:sim.fleet?9:pilot.airborne?37:pilot.speed*1.02;
   this.cameraQ.copy(cam.quaternion);
   this.impacts3D.update(this,sim,dt);
   this.echoes.update(dt,deck?pilot.key:null);
   this.lightPaths.begin(dt,cam);
   this.t+=dt;const t=visualTime??this.t;
   for(const c of sim.cover)this.land.objects[c.id].visible=c.alive;
   for(const scar of this.burns)this.scars.add(scar.pos,scar.size,scar.size,1,white,scar.rot);
   for(const a of sim.actors){
     if(a.breed)continue;
     const rec=this.bind(a),{rig,shield,shadow,trails,jets}=rec;
     rig.root.visible=shadow.visible=!a.dead;
     if(a.dead){signature(this,rec,a,t,0,true);if(rec.cone)rec.cone.visible=false;for(const trail of [...trails,...jets,...rec.heels])trail.update(false,dt);continue}
     if(a.hp<.34*a.max&&poseDT>0&&Math.random()<poseDT*23){
        const p=centerOf(a,5.7).addScaledVector(forward(a.yaw),-1.7);
        this.chunk(p,V(rand(-2,2),rand(3,7),-1.3),0x252934,rand(1.53,2.67),rand(.51,1.21),'smoke',-3);
        if(a.hp<.17*a.max)this.chunk(p,V(0,3,0),hot,1.72,.184,'flame')
     }
     rig.root.position.copy(a.p);rig.root.rotation.y=a.yaw;
     if(a===pilot&&sim.entry?.solo){
        const air=sim.entry;
        const f=sat((sim.t-air.soloAt)/1.54)*(air.ground?1-sat((sim.t-sim.stageAt)/.74):1);
        rig.root.rotation.set(-.31*f,a.yaw,air.cross*.25*f,'YXZ');
        rig.root.position.add(V(0,4,0)).sub(V(0,4,0).applyQuaternion(rig.root.quaternion))
     }
     if(rig.pt?.away){
        for(const socket of rig.pt.away)socket.visible=true;
        rig.pt.away=null
     }
     if(rig.studio)rig.studio.deployed=sim.drones.some(d=>d.a===a&&d.age>=0&&!d.back);
     if(!a.hitStop||!rec.inContact)rig.pose(a,t,rec.wasAlive?poseDT:.38);
     if(rig.impulse){
        rig.setDetailDistance(this.quality===0?Infinity:cam.position.distanceToSquared(a.p));
        for(const wing of [-1,1]){
           rig.studio.links[wing<0?'boomerangR':'boomerangL'].visible=
             !sim.drones.some(d=>d.a===a&&d.wing===wing&&d.kind==='wheel')
        }
        const lock=rig.pole.locked;
        if(lock){
           const pin=rig.pole.collar.getWorldPosition(V());
           if(!rec.latched){
              this.ring(pin,2.6,0xff334c,.19,forward(a.yaw));
              this.hit(pin,0xffba7d,.28);this.shine(pin,0xff3d2e,64)
           }
           this.glow(pin,.85,0xff224c,.8);
           const h=a.act;
           if(h?.form==='cleave'&&h.t<h.contact*h.len){
              const charge=sat(h.t/(h.contact*h.len));
              const tip=rig.blades[0].tip.getWorldPosition(V());
              this.flares.segment(pin,tip,.21*charge,0xff133d,1.25);
              this.glow(tip,1.73*charge,0xff405d,1.36);
              if(poseDT>0&&Math.random()<poseDT*72){
                 const out=tip.clone().lerp(pin,Math.random()*.85);
                 this.chunk(out,V(rand(-3,3),rand(3,9),rand(-3,3)),0xff3751,.058,.21,'spark')
              }
           }
        }
        rec.latched=lock;
        if(a.awake&&!a.hitStop&&(!deck||pilot!==a)&&
           (a.sprinting||a.dash||a.act||a.v.lengthSq()>75)&&t>=(rec.nextEcho||0)){
           this.echoes.stamp(rig,a,centerOf(a),.26);
           rec.nextEcho=t+.065
        }
     }
     if(a===pilot&&sim.story)brace(this,rig,sim.story,t,poseDT);
     drawWear(this,rec,a,t,poseDT);
     if(rec.focus)rec.focus=Math.max(0,rec.focus-dt);
     propulsionArt(this,rec,a,t,poseDT,!!deck&&a===pilot);
     signature(this,rec,a,t,poseDT,!!deck&&a===pilot);
     if(a.st.dragon)dragonArt(this,rec,a,t,poseDT,!!deck&&a===pilot);
     if(a.rack)drawModules(this,rec,sim,a,t,rec.wasAlive?poseDT:.38);
     if(deck&&a===pilot)deck.arms.pose(rig,deck);
     rec.inContact=a.hitStop>0;rec.wasAlive=true;
     const c=colorOf(a),h=a.alt,k=1+sat(h*.048);
     shadow.visible=!sim.fleet;shadow.position.set(a.p.x,a.p.y-h+.062,a.p.z);shadow.material.opacity=.85/(k*k);shadow.scale.set(5.6*k,4.2*k,1);shadow.rotation.z=a.yaw;
     if(a.nodes){arrayVFX(this,rec,a,c,t);rocket.backblast(this,rig,a)}
     shield.visible=a.act?.dragon!==4&&!a.down&&!a.act?.support&&!a.field&&(a.guard||a.inv>.29||a.brace>.1&&a.act?.kind!=='collapse'&&!(a.st.sword&&a.act?.over));shield.material.uniforms.uTime.value=t;
     shield.material.uniforms.uColor.value.set(a.guard?c:0x4d99ff);
     shield.scale.setScalar(a.guard?1:.92);
     if(a.guard&&broken(a,SHIELD)){shield.scale.multiplyScalar(.61);shield.material.uniforms.uColor.value.set(0xff9744)}
     for(let i=0;i<trails.length;i++){
        const b=rig.blades[i],h=a.act;
        const phase=h?swingProgress(h)-contactPhase(h):1;
        const live=h?.spin?phase>=spinWindow.start&&phase<=spinWindow.end:phase>(h?.knife?-.148:-.235)&&phase<(h?.knife?.27:.335);
        const on=!!h&&(a.id!==1||h.style==='dive'||h.style==='lift'||h.style==='flank')&&b.node.visible&&live&&(h.form||(h.knife?i===0:h.assault||h.over||h.spin||b.s===(a.st.pt30&&h.step===0||(a.id===2||a.st.sword)&&h.step%2?1:-1)));
        // Freeze the cut ribbon with the grip, without joining two swings.
        if(rig.impulse&&on){
           trails[i].color.setHex(h.form?(i?0xff365d:0xf60934):h.knife?0xffcb78:h.assault?0xff164c:b.edgeColor);
           trails[i].life=h.form?(h.form==='cleave'?.21:.138):h.knife?.115:h.assault?.175:.278
        }
        if(on&&trails[i].swing!==a.attackNum){trails[i].nodes.length=0;trails[i].swing=a.attackNum}
        trails[i].update(on,a.hitStop&&on?dt*.23:dt);
        if(on){
           const tip=b.tip.getWorldPosition(V());
           const hue=h.form?0xff2442:h.knife?0xffc868:h.assault?0xff1741:rig.motion?b.edgeColor:c;
           this.glow(tip,h.knife?.88:1.92,hue,h.knife?.46:.68);
           if(h.assault&&!h.step&&phase<0&&a.v.lengthSq()>400){
              const from=b.base.getWorldPosition(V()),tail=from.clone().addScaledVector(a.v,-.063);
              this.flares.segment(from,tail,.19,hue,.9);this.cores.segment(from,tail,.042,white,.96)
           }
           if(rig.motion||h.knife||h.assault||h.form){
              // A white-hot rim follows the path of the real tip. Split at
              // the next attack so the blade never draws between two cuts.
              const history=trails[i].nodes;
              for(let j=1;j<history.length;j++){
                 const cur=history[j],prev=history[j-1];
                 if(cur.t-prev.t>.047)break;
                 const light=1-cur.t/trails[i].life;
                 this.flares.segment(prev.to,cur.to,(h.knife?.056:.111)*light,hue,1.24*light);
                 this.cores.segment(prev.to,cur.to,(h.knife?.021:.039)*light,0xffdff9,light)
              }
           }
        }
     }
     if(a.down){
        const d=a.down,age=d.groundAt-a.fall;
        if(d.groundAt&&age<skid&&dt>0){
           const p=a.p.clone().addScaledVector(right(a.yaw),rand(-1.65,1.65));p.y+=.13;
           const v=a.impact.dir.clone().multiplyScalar(rand(-26,-9)*(1-age/skid));v.y=rand(.35,2.4);
           this.chunk(p,v,0xffab3a,rand(.035,.09),rand(.08,.21),'spark',12)
        }
        // Two independent attitude jets are attached to the live nozzle bones.
        if(rig.jetPulse>.025){
           for(const {thrust,s} of rig.nozzles){
              const p=thrust.getWorldPosition(V()),side=s||1;
              const dir=d.dir&&d.move!=='lift'&&d.move!=='stand'?d.dir.clone().negate():right(a.yaw).multiplyScalar(side*.48);
              dir.y=d.space&&!d.move?side:-1;
              const power=rig.jetPulse*(.92+.08*Math.sin(84*t+side));
              const end=p.clone().addScaledVector(dir,2.55*power);if(!d.space)end.y=Math.max(a.ground+.07,end.y);
              this.beam(p,end,.15*power,c);this.glow(p,1.56*power,c)
           }
        }
     }
     if(a.tech){
        const power=Math.sin(Math.PI*a.tech/a.techDuration);
        for(const side of sides){
           const p=centerOf(a,1.55).addScaledVector(right(a.yaw),side*.95);
           const end=p.clone().addScaledVector(a.ddir,-2.7*power);end.y-=1.7*power;
           this.beam(p,end,.19,c);this.glow(p,1.34*power,c)
        }
     }
     // Nose and hip verniers cover the reverse and lateral hemispheres.
     // A short afterglow keeps the braking burst readable at 30 Hz.
     const accel=a.motion?.thrust;
     if(accel&&!a.down&&!a.retreat&&!a.tech&&!a.desk&&!a.hitStop){
        const f=forward(a.yaw),r=right(a.yaw);
        const ax=accel.dot(r),az=accel.dot(f);
        const burn=sat(Math.max(-az,Math.abs(ax)*.82)/490);
        if(burn>.11){
           rec.counterJet=accel.clone().normalize().negate();
           rec.flare=Math.max(rec.flare||0,burn)
        }
        if(rec.flare>.051){
           const n=rec.counterJet,side=n.dot(r),power=rec.flare*(a.act?.knife?.33:1);
           for(const s of sides){
              if(side*s<-.31)continue;
              const start=centerOf(a,3.57).addScaledVector(r,s*1.20).addScaledVector(f,.85);
              const out=n.clone().addScaledVector(r,.33*s);out.y-=.23;
              this.beam(start,start.clone().addScaledVector(out,power*(2.65+.21*Math.sin(t*91+s))),.128*power,c);
              this.glow(start,power*1.84,c,.94)
           }
        }
     }
     if(rec.flare)rec.flare*=Math.exp(-dt*22);
     if(a.retreat>0){
        // Two hip verniers fire against the withdrawal vector, leaving the sights clear.
        for(const s of sides){
           const p=centerOf(a,3.63).addScaledVector(right(a.yaw),s*1.17).addScaledVector(a.ddir,-.69);
           const exhaust=a.ddir.clone().negate().addScaledVector(right(a.yaw),s*.32);exhaust.y=-.25;
           const end=p.clone().addScaledVector(exhaust,(3.1+a.retreat*15)*(1+.12*Math.sin(t*117+s)));
           this.beam(p,end,.26,c);this.glow(p,2.36,c);
           if(dt>0)this.chunk(p,exhaust.multiplyScalar(32),c,.074,.124,'spark')
        }
     }
     const boost=a.dash>0||a.speed>a.st.speed*1.38||a.v.y>24;
     for(let i=0;i<jets.length;i++){
        jets[i].update(boost,dt);
        rec.heels[i].update(boost||!a.airborne&&a.speed>.83*a.st.speed,dt)
     }
     if(!a.airborne&&a.speed>a.st.speed*.86&&poseDT>0&&this.particles.length<550&&Math.random()<poseDT*(boost?60:22)){
        const skid=a.p.clone().addScaledVector(right(a.yaw),Math.random()<.5?-1.12:1.12);
        skid.y+=.14;
        this.chunk(skid,a.v.clone().multiplyScalar(-.26).add(V(0,rand(1,4),0)),0xffc977,.039,rand(.089,.176),'spark',21);
        if(boost)this.chunk(skid,V(0,.9,0),0xaaa9a6,1.75,.24,'smoke',-.2)
     }
     if((boost||a.rising)&&poseDT>0&&this.particles.length<620){
        const v=(accel?.lengthSq()>100?accel:a.v).clone().normalize();
        for(const nozzle of rig.nozzles){
           const p=nozzle.thrust.getWorldPosition(V());
           this.chunk(p.addScaledVector(V().randomDirection(),rand(0,.58)),v.clone().multiplyScalar(rand(-11,-2.4)),c,rand(.02,.117),rand(.16,.46),'spark')
        }
     }
     if(a.overdrive>0)for(const n of rig.nozzles)this.glow(n.thrust.getWorldPosition(V()),4.3,c,.88);
     if(rig.pt&&a.act?.kind==='gravity'){
        const time=a.act.t;
        for(const gun of rig.pt.guns){
           const when=gun.s<0?.29:.479;
           const shot=time<when?when:1.016;
           const power=sat(1-(shot-time)/(shot>1?.32:.16));
           if(time>shot||!power)continue;
           const pos=gun.tip.getWorldPosition(V());
           const axis=V(0,1,0).applyQuaternion(gun.barrelRoot.getWorldQuaternion(q));
           this.lightPaths.charge(pos,axis,0xbd0015,power,shot>1?2.46:1.65,true,a.key+gun.s);
           this.lightPaths.umbra.put(pos,pos.clone().addScaledVector(axis,.08),power*(shot>1?1.21:.83),9,new T.Color(0x920008),power,0,time,a.key)
        }
     }
     if(rig.pt&&a.act?.kind==='collapse'&&a.act.t>=.82&&a.act.tick<=10){
        const muzzle=rig.pt.main.tip.getWorldPosition(V());
        const dir=V(0,1,0).applyQuaternion(rig.pt.cannon.getWorldQuaternion(q));
        this.lightPaths.charge(muzzle,dir,0xae47ff,sat((a.act.t-.82)/.3),3.97,true,a.key)
     }
     if(a.act?.kind==='unibeam'){
        const origin=rig.reactor.getWorldPosition(V()),amount=sat(a.act.t/.45);
        if(!a.act.tick)this.lightPaths.charge(origin,forward(a.yaw),c,amount,3.94,true,a.key);
        if(a.act.tick===0)this.wheel.add(origin,.6+.65*(1-amount),.6+.65*(1-amount),1,c,rig.body.getWorldQuaternion(q),1);
     }
     if(a.act?.kind==='cannon'&&!a.act.tick){
        const from=sim.muzzle(a),axis=a.act.lock.clone().sub(from).normalize();
        const end=from.clone().addScaledVector(axis,218),block=sim.coverHit(from,end);
        if(block.cover)end.lerpVectors(from,end,block.t);
        this.lightPaths.guide(from,end,a.act.t<.405?.049:.116,a.act.t<.405?c:0xff4420,.83,true)
     }
     if(a.act&&!a.st.dragon&&!a.act.support&&!a.act.tick&&(a.act.kind==='ult'&&a.id!==1||a.act.kind==='cannon')){
        const h=a.act,rail=h.kind==='cannon';
        if(a.st?.sf&&h.kind==='ult'){
           const origin=rig.emitters?.[4]?.getWorldPosition(V())||centerOf(a,5.66);
           this.lightPaths.gunCharge(this,a,'calidus',origin,h.lock,sfLight.plasma,h.t/1.46,2.51)
        }else this.lightPaths.gunCharge(this,a,rail?'rail':'ult',sim.muzzle(a),h.lock,c,h.t/(rail?.735:.561),rail?3.8:4.69)
     }
   }
   for(const hit of this.cutQueue)this.event({...hit,pos:this.cutPoint(hit)},true);
   this.cutQueue.length=0;
   this.mxEvents.length=0;
   if(this.mxMarkers.length)drawMarkers(this,sim,t);
   officeProps(this,sim,cam,t);
   let wellCount=0;
   this.wells??=[];
   for(const z of sim.zones){
      if(z.kind==='well'){
         let core=this.wells[wellCount++];
         if(!core){
            core=new T.Mesh(new T.SphereGeometry(1,44,26),new T.MeshBasicMaterial({color:0x070310}));
            this.root.add(core);this.wells.push(core)
         }
         const age=.85-z.left,size=7.82*sat(age/.215)*sat(z.left/.247)**1.68;
         core.visible=true;core.position.copy(z.p);core.scale.setScalar(size);
         for(let j=0;j<7;j++){
           const r=size*(1.014+j*.032);
           this.wheel.add(z.p,r,r,r,j<3?0xffffff:0x8533ff,this.cameraQ,1.43-j*.14)
         }
         for(let j=0;j<4;j++){
           const r=size*(1.4+j*.18),axis=V(.32+.17*Math.sin(t*7+j),1,.26).normalize();
           this.wheel.add(z.p,r,r,r,j%2?0xce28ff:0x8152ff,q.setFromUnitVectors(V(0,0,1),axis),1.28)
         }
         for(let j=0;j<34;j++){
            const ang=j*2.39+t*6,rad=size*(1+(1-(age*2+j*.134)%1)*1.49);
            const p=z.p.clone().add(V(Math.cos(ang),.39*Math.sin(ang*3+j),Math.sin(ang)).multiplyScalar(rad));
            const end=p.clone().lerp(z.p,.28).add(V(-Math.sin(ang),0,Math.cos(ang)).multiplyScalar(size*.18));
            this.beam(p,end,.069,0x982bff)
         }
         if(z.left<.102)this.glow(z.p,11,white);continue
      }
      if(z.left>1.05)continue;
      const p=z.p.clone();if(!sim.fleet)p.y=.26;
      const up=q.setFromUnitVectors(V(0,0,1),UP);
      const color=z.a.team?enemy:0xff9239;
      this.wheel.add(p,z.r,z.r,z.r,color,up,1.31);
      const radius=z.r*sat(z.left);
      this.wheel.add(p,radius,radius,radius,white,up,1.36);
      if(z.left<.23){
        const top=p.clone();top.y+=z.left*290;
        this.beam(top,top.clone().add(V(0,12,0)),.64,color);
        this.glow(top,5,color)
      }
   }
   for(let i=wellCount;i<this.wells.length;i++)this.wells[i].visible=false;
   const keep=new Set();
   for(const d of sim.drones){
      if(d.age<0)continue;
      const c=colorOf(d.a);keep.add(d.key);let m=this.bits.get(d.key);
      if(d.kind==='wheel'&&d.a.st.sword){
         if(!m){
            const blade=this.rigs.get(d.a.key)?.rig.studio?.links[d.wing<0?'boomerangR':'boomerangL'];
            if(!blade)continue;
            m=new T.Group();
            const part=blade.clone();part.visible=true;part.rotation.set(0,0,0);part.position.set(-1.58*d.wing,-1.28,0);
            m.add(part);this.root.add(m);this.bits.set(d.key,m)
         }
         m.position.copy(d.p);m.rotation.set(1.34,0,d.age*27*d.wing);
         this.beam(m.localToWorld(V(-1.25*d.wing,-1,0)),m.localToWorld(V(1.93*d.wing,1.51,0)),.19,0xff42b1);
         continue
      }
      if(!m){
         const geo=d.kind==='legion'?asset('pilot_comet','Outrider'):asset('arsenal',d.kind==='wheel'?'GravityWheel':'Escort');
         m=new T.Mesh(geo,metal());
         if(d.kind==='wheel'){
            const wheel=new T.Group();
            wheel.add(m);m=wheel
         }
         this.root.add(m);this.bits.set(d.key,m)
      }
      if(d.kind==='wheel'){drawWheel(this,d,m,t);continue}
      if(d.kind==='legion'){
         m.position.copy(d.p);m.lookAt(d.axis?d.p.clone().add(d.axis):centerOf(d.b));
         m.rotateX(d.axis?1.14:d.age<.78?.59:.13);m.rotateZ(.12*Math.sin(t*4+d.i));m.scale.setScalar(.86);
         for(const side of sides){
            const boot=m.localToWorld(V(side*.653,-1.422,-1.317));
            const trail=V(0,-1.43,-.34).applyQuaternion(m.quaternion).add(boot);
            this.beam(boot,trail,.17,c);this.glow(boot,1.28,c);
         }
         if(d.time>0)this.glow(d.p,2.1,c);continue
      }
      m.position.copy(d.p);m.lookAt(centerOf(d.back?d.a:d.b));m.rotateZ(d.theta+t*.48);m.scale.setScalar(d.big?1.48:1.076);
      const jet=d.p.clone().add(V(0,0,-1.14).applyQuaternion(m.quaternion));
      this.glow(jet,1.91,c,1.22);
      if(d.time>0)this.glow(d.p,4.2,c);
      if(dt>0&&d.age<.73)this.chunk(jet,V(),c,.521,.21,'flash')
   }
   for(const [id,mesh] of this.bits)if(!keep.has(id)){mesh.removeFromParent();this.bits.delete(id)}
   for(const key of this.rocketAge.keys())if(!sim.shots.some(s=>s.key===key))this.rocketAge.delete(key);
   rocket.updateBursts(this,dt);
   for(const s of sim.shots){
       if(s.a.desk&&s.port==null)continue;
       const dir=s.v.clone().normalize(),missile=s.type==='missile',r=missile?.308:s.a.id===1?.356:.241;
       const c=missile?0xff9038:colorOf(s.a);
       if(s.type==='shell'&&s.a.id===3){rocket.fly(this,s,dir,poseDT);continue}
       if(s.gravity||s.type==='shell'&&s.a.id===1){
          this.grenades.add(s.p,.92,1.11,.92,0xffffff,q.setFromUnitVectors(UP,dir));
          this.lightPaths.tracer(s,dir,0xff7526,.32,15,.38);
          this.glow(s.p,3.45,0xff922c);
          if(dt>0)this.chunk(s.p,V(),0xb9afa7,1.05,.53,'smoke',-.46);
          continue
       }
       if(s.type==='pellet'){
          if(s.a.id===2)this.lightPaths.tracer(s,dir,0xffae39,.15,9,.215);
          else this.beam(s.p,s.p.clone().addScaledVector(dir,-Math.min(3,s.age*s.v.length())),.116,0xffae39);
          this.glow(s.p,.84,0xffc035);continue
       }
       if(s.type==='bolt'){
          this.lightPaths.bolt(this,s,dir,c);continue
       }
       let spot=s.p;
       if(missile){
          q.setFromUnitVectors(UP,dir);
          const pods=s.port!=null&&this.rigs.get(s.a.key)?.pods;
          if(pods)spot=pods.missile(s,dir,q,this.missiles.mesh.geometry,sim);
          this.missiles.add(spot,.706,.714,.706,0xffffff,q)
       }
       const tail=missile?spot.clone().addScaledVector(dir,-.77):s.p;
       this.beam(tail,tail.clone().addScaledVector(dir,-Math.min(s.age*s.v.length(),missile?6.4:12.6)),missile?.155:r,c);
       this.glow(spot,r*9.24,c,1.14);
       if(missile&&dt>0)this.chunk(spot,V(),0xc5cbd2,.673,.35,'smoke',-.3)
   }
   this.drawImpacts(dt);
   for(let i=this.rays.length-1;i>=0;i--){
      const r=this.rays[i];r.t+=dt;if(r.t>=r.d){this.rays.splice(i,1);continue}
      const gain=1-(r.t/r.d)**2;
      this.lightPaths.guide(r.from,r.to,r.w,r.c,gain*.93);
      if(r.w>.26){this.glow(r.from,r.w*4.46,r.c,gain);this.glow(r.to,r.w*4.92,r.c,gain)}
   }
   for(let i=this.waves.length-1;i>=0;i--){
      const a=this.waves[i];a.t+=dt;if(a.t>a.d){this.waves.splice(i,1);continue}
      const f=a.t/a.d,r=a.r*(1-(1-f)**2);this.wheel.add(a.pos,r,r,r,a.c,a.rot,(1-f)*1.5)
   }
   for(let i=this.particles.length-1;i>=0;i--){
      const a=this.particles[i];a.t+=dt;if(a.t>a.life){this.particles[i]=this.particles.at(-1);this.particles.pop();continue}
      const age=a.t/a.life,k=1-age,s=a.s,p=a.p;
      if(!sim.fleet)a.v.y-=a.g*dt;p.addScaledVector(a.v,dt);
      if(!sim.fleet&&p.y<0&&a.g>0){p.y=.02;a.v.y*=-.32}
      if(a.kind==='spark'){
         const l=Math.min(2.8,a.v.length()*.049)*k;
         this.sparks.add(p,s*k,l,s*k,a.c,q.setFromUnitVectors(UP,w.copy(a.v).normalize()),1.48*k);
      }else if(a.kind==='flame'){
         this.glow(p,s*(1+age*2.71),a.c,k*1.775);
         if(age<.48)this.glow(p,s*.62,white,k)
      }else if(a.kind==='flash'){
         this.glow(p,s*(.79+age*.65),a.c,k*1.702)
      }else if(a.kind==='smoke'){
         const turn=q.setFromAxisAngle(v.set(0,0,1),a.rot+age*.72).premultiply(this.cameraQ);
         if(this.dust.count<this.dust.size)this.dust.mesh.geometry.attributes.fade.setX(this.dust.count,k);
         this.dust.add(p,s*(1+age*1.72),s*(1+age*1.421),1,a.c,turn);
         a.v.multiplyScalar(Math.exp(-dt*1.98));
      }else{
         const z=a.rot+a.t*9,paper=a.kind==='paper';
         (paper?this.tickets:a.kind==='plate'?this.spalls:this.fragments).add(p,s*k,s*k*1.61,s*k,paper?white:a.c,q.setFromEuler(new T.Euler(z*.44,z,a.rot)))
      }
   }
   this.debris.update(sim,this,dt);
   this.salvage.draw(this,dt);
   this.lightPaths.draw(this,sim);
   this.land.orbit?.draw(this,sim,cam);
   this.lightPaths.finish();
   for(const pool of this.pool)pool.flush()
 }
 drawImpacts(dt){
   for(let i=this.impacts.length-1;i>=0;i--){
      const hit=this.impacts[i],{p,n,axis,finish,blow,color,power,release}=hit;
      const old=hit.age;hit.age+=dt;
      if(old<release&&hit.age>=release){
         for(let j=0;j<(finish?22:13);j++){
            const vel=V().randomDirection().multiplyScalar(rand(6,blow?30:17));
            vel.addScaledVector(axis,rand(13,finish?61:43)).addScaledVector(n,rand(-12,7));
            if(j%5===0){
               vel.multiplyScalar(.58);vel.y+=5;
               this.chunk(p,vel,0x57657b,hit.desk?.4:rand(.08,.15),.45,hit.desk?'paper':'metal',43)
            }else this.chunk(p,vel,j%3?0xffc157:0xfff8e2,rand(.05,.103),rand(.11,.29),'spark',32)
         }
         if(blow||finish)this.ring(p,finish?8.6:5.2,0xffce81,.22,n)
      }
      const age=sat((hit.age-release)/(finish?.185:.135));
      if(age>=1){this.impacts.splice(i,1);continue}
      const gain=(1-age)**2,r=power*(.74+.46*sat(hit.age/.043))*(blow?1.64:2.67);
      // Tapered core with a short, travelling glint on the cutting edge.
      const tail=p.clone().addScaledVector(axis,-r*(.91-age));
      const lead=p.clone().addScaledVector(axis,r*(.82+age*.68));
      this.flares.segment(tail,lead,.24*gain,color,1.32*gain);
      this.cores.segment(tail,lead,.076*gain,white,1.8*gain);
      this.glow(lead,1.94*power,color,gain);
      this.glow(p,2.1*power,color,gain)
   }
 }
 destroy(){
    this.impacts3D.destroy();this.echoes.destroy();this.debris.dispose();
    if(this.rgBatches)for(const m of this.rgBatches.values())m.dispose();
    for(const rec of this.rigs.values()){releaseWear(rec);rec.pods?.destroy();rec.rig.destroy()}
    for(const pool of this.pool)pool.mesh.dispose();
    dispose(this.root)
 }
}
