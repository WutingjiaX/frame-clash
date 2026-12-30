import {GroundContacts} from './render/contacts.js';
import {selectStage} from './render/stageLight.js';
import {aimSun} from './render/sun.js';
import {serviceTruss} from './render/bay.js';
import {siteFor,stageGeometry,stageLight} from './sites.js';
import {prop,mountBranch,metal,asset} from './foundry.js';
import {getNoise,skyMesh,oceanMesh} from './render/sky.js';
import {orbitScene} from './orbit.js';
import {DeckMirror,atmosphere} from './weather.js';
import {towerFacade} from './render/facade.js';
import {textureSurface,contact} from './surfaces.js';
import {T,V,rng,PI,TAU,sides,group,arenas} from './common.js';
import {slipway,dockApron,dockLift} from './eclipseArt.js';
import {keelYards,serviceBay,weatherDeck,repairPatches} from './keelArt.js';
import {Parts,hardMaterial,sprite,dispose,glowTexture} from './geometry.js';
import {nuSurface} from './nuSurface.js';
import {makeCover} from './layout.js';
import {probeFor} from './resources/probes.js';
import {reflectEnv,orbitalEnv} from './reflections.js';

const orbitalKey=V(-.58,.44,-.60).normalize();
const canvas=(n,m=n)=>{const c=document.createElement('canvas');c.width=n;c.height=m;return c.getContext('2d')};
function tex(ctx,repeat=1){
 const t=new T.CanvasTexture(ctx.canvas);t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(repeat);t.anisotropy=8;return t
}
function deckMap(i,weathered=false){
 const c=canvas(1536),random=rng(i+614);
 const rect=(x,y,w,h,e)=>{c.fillStyle=e;c.fillRect(x,y,w,h)};
 rect(0,0,1536,1536,['#7f909e','#a48371','#77839b'][i]);
 if(i!==1){
 for(let y=0;y<1536;y+=192)for(let x=0;x<1536;x+=384){
   const v=random();
   rect(x,y,384,192,v<.42?'rgba(20,33,48,'+(.21*v)+')':'rgba(210,232,245,'+(.122*v)+')');
   rect(x,y,384,2,'#4a5c69');rect(x,y,2,192,'#526470');rect(x+1,y+2,383,1,'#b6c2cc');rect(x+2,y+3,1,189,'#adbdcb');
   for(const dx of [7,376])for(const dy of [8,184]){
     rect(x+dx,y+dy,3,3,'#374956');rect(x+dx,y+dy+3,3,1,'#ced7de')
   }
   if(v<.17){rect(x+22,y+158,41,6,'#69757c');rect(x+65,y+158,17,6,'#485567');rect(x+22,y+167,59,2,'#b4c1c9')}
   if(v>.86)for(let j=0;j<11;j++)rect(x+42+j*4,y+38,2,12,'#596a77')
 }
 for(let x=0;x<1536;x+=768){
   rect(x,0,28,1536,'#455663');rect(x+6,0,16,1536,'#536576');rect(x+10,0,8,1536,'#323f4e');
   for(let y=0;y<1536;y+=48){rect(x+5,y,18,6,'#788790');rect(x+5,y+3,18,2,'#a0aab1')}
   rect(x+38,0,2,1536,'#aab7bb');rect(x+43,0,2,1536,'#65727f');
   for(let y=0;y<1536;y+=384)rect(x+58,y+31,8,89,'rgba(239,241,218,.56)');
 }
 }
 for(let j=0;j<(i===1?31200:4900);j++){
    const sz=random();rect(random()*1536,random()*1536,random()*3+1,sz**4*(i===1?15:249)+2,'rgba(38,38,42,'+(random()*(i===1?.1:.032))+')');
 }
 if(weathered){dockApron(c,i);weatherDeck(c,i)}
 const img=c.getImageData(0,0,1536,1536),d=img.data;
 for(let n=0;n<d.length;n+=4){const z=(random()-.5)*(i===1?37:14);d[n]+=z;d[n+1]+=z;d[n+2]+=z}
 c.putImageData(img,0,0);return tex(c,5)
}
function padMap(){
 const c=canvas(1024);c.translate(512,512);
 const ring=(radius,width,col,steps=1,portion=1)=>{
  c.strokeStyle=col;c.lineWidth=width;
  for(let i=0;i<steps;i++){c.beginPath();c.arc(0,0,radius,i/steps*TAU,(i+portion)/steps*TAU);c.stroke()}
 };
 const white='#dee5e5',dark='#293646',y='#febb45';
 c.fillStyle='#25344668';c.beginPath();c.arc(0,0,475,0,TAU);c.fill();
 ring(497,6,white,8,.81);ring(473,34,dark);ring(473,26,y,99,.5);
 ring(452,3,white);ring(402,2,dark);ring(413,7,white,4,.81);ring(337,4,y,12,.8);ring(237,1,white);ring(210,29,dark,12,.92);ring(184,3,white);ring(143,2,white,50,.56);
 for(let j=0;j<8;j++){
   c.rotate(TAU/8);c.fillStyle=white;c.fillRect(-13,345,26,51);c.fillRect(-2,246,4,78);
   c.fillStyle=dark;c.fillRect(-22,359,44,3);c.fillRect(-22,379,44,3);
   if(j%2===0){c.fillStyle=white;c.textAlign='center';c.font='bold 37px sans-serif';c.fillText('0'+(j/2+1),0,295)}
 }
 c.fillStyle=white;c.font='bold 166px sans-serif';c.fillText('01',0,61);return tex(c)
}
function flat(parent,texture,w,d,x,z,y=.026,alpha=1){
 const p=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:texture,transparent:true,opacity:alpha,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false}));
 p.position.set(x,y,z);p.rotation.x=-PI/2;parent.add(p);return p
}
const sized=new T.Vector3(),centered=new T.Vector3();
function installCover(root,idx,c,rockMat,mat,field){
 const g=group(root,c.x,0,c.z);
 const [kit,key]=siteFor(idx).cover[c.id];
 const shell=prop(g,kit,key,0,0,0,c.kind===2?rockMat:mat);
 // The simulator owns the exact AABB, including on a remote client.
 const box=shell.geometry.boundingBox;
 box.getSize(sized);box.getCenter(centered);
 shell.scale.set(c.w/sized.x,c.h/sized.y,c.d/sized.z);
 shell.position.set(-centered.x,-box.min.y,-centered.z).multiply(shell.scale);
 if(c.kind===2){
    const talus=prop(g,'terrain','Talus',0,0,0,rockMat,false);
    talus.scale.set(c.w/19,Math.min(1,c.h/18),c.d/19)
 }
 if(c.kind===0){
    const bays=new Parts();
    for(const angle of [0,PI])bays.at(0,0,0,[0,angle,0],()=>serviceBay(bays,c.w,c.d,c.h));
    bays.finish(g,field)
 }
 g.name='Cover '+c.id+' / '+key;
 contact(g,c);
 return g
}

function industrialMaterial(noise,mode,idx,lean){
 const m=nuSurface({value:0});
 m.name='Foundry / '+mode;m.userData.shared=false;m.envMapIntensity=mode==='stone'?.19:.365;
 return mode==='city'?towerFacade(m,noise,idx,lean):textureSurface(m,noise,mode,idx)
}
function industrialHorizon(land,stone){
 const city=industrialMaterial(getNoise(),'city',land.idx,land.sky.material.uniforms.uLean);
 const {pivots,wheels}=stageGeometry(land.root,land.site,{stone,city});
 land.ring=pivots.Transit;land.bucketWheels=wheels
}
function platform(root,mat,idx,mirror){
 const deck=asset('terrain','Deck');
 if(!deck.attributes.uv){
    const pos=deck.attributes.position,uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
    for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/222+.5,.5-pos.getZ(i)/222);
    deck.setAttribute('uv',uv)
 }
 const floor=prop(root,'terrain','Deck',0,0,0,new T.MeshStandardMaterial({map:deckMap(idx,true),roughness:.78,metalness:.117}),false);
 if(mirror)mirror.deck=floor;
 textureSurface(floor.material,getNoise(),'ground',idx,mirror);
 if(idx!==1)flat(root,padMap(),32,32,0,0,.033,.54);
 if(idx!==0){
    const g=prop(root,'terrain','Deck',0,-.8,0,new T.MeshLambertMaterial({color:idx===1?0xb47859:0x626782}),false);
    g.scale.set(7.44,1,7.44)
 }else{
    const lift=new Parts();dockLift(lift);lift.finish(root,mat,false,true)
 }
 return repairPatches(root,idx)
}

function lights(scene,idx,lobby,site){
 const cfg=arenas[idx];
 const hemi=new T.HemisphereLight(lobby?0xc6dfff:cfg.ambient,[0x819cb6,0xf4a172,0x514971,0x516da7][idx],lobby?.345:[.56,.73,.46,.36][idx]);scene.add(hemi);
 const sun=lobby?new T.DirectionalLight(0xffedda,3.55):stageLight(site,'Sun');
 if(!lobby){
    sun.color.set([0xffdfb9,0xffb967,0xbedbff,0xffdfb2][idx]);
    sun.intensity=[4.42,4.21,2.62,4.66][idx]
 }
 sun.castShadow=true;scene.add(sun,sun.target);
 const frustum=lobby?9:idx===3?23:41;
 Object.assign(sun.shadow.camera,{left:-frustum,right:frustum,top:frustum,bottom:-frustum,near:1,far:281});
 sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=lobby?-.00004:-.000092;sun.shadow.normalBias=lobby?.008:idx===3?.022:.03;sun.shadow.radius=lobby?3:2;
 const rim=lobby?new T.DirectionalLight(0xc2dfff,3.78):stageLight(site,'Rim');
 const fill=lobby?new T.DirectionalLight(0xd0e0ff,.18):stageLight(site,'Fill');
 if(lobby){
    rim.position.set(.61,.37,-.82);fill.position.set(.78,.08,.31)
 }else{
    // Reflected seawater, skylight on the canyon wall, sodium service
    // lights and hard sunlight at the planet's terminator.
    rim.color.set([0x91cfff,0x93bafe,0xff9956,0x95cfff][idx]);
    rim.intensity=[1.26,1.14,1.75,2.24][idx];
    if(idx===1)rim.position.set(-.68,.44,.58);
    if(idx===2)rim.position.set(.89,.105,-.48);
    fill.color.set([0xc8defc,0x94b4ff,0x6eb2ff,0x739fff][idx]);
    fill.intensity=[.22,.36,.58,.29][idx]
 }
 scene.add(rim,fill);
 return sun
}
export class Terrain{
 constructor(renderer,idx=0,lobby=false,sector=null,customGround=false){
   this.idx=idx;this.lobby=lobby;this.sector=sector;
   this.scene=new T.Scene();const scene=this.scene;
   this.clock={value:0};this.mat=hardMaterial({env:.33});
   scene.background=new T.Color(arenas[idx].horizon);
   scene.fog=new T.FogExp2(arenas[idx].fog,[.00351,.00364,.00346,.00185][idx]);
   this.renderer=renderer;
   scene.environmentIntensity=lobby?.53:[.56,.51,.48,.84][idx];
   this.sky=skyMesh(idx,this.clock);scene.add(this.sky);
   this.site=siteFor(idx,sector);
   this.sun=lights(scene,idx,lobby,this.site);
   this.sunDir=lobby?V(-.83,.96,.32).normalize():idx===3?orbitalKey:this.sun.position.clone().normalize();
   if(!lobby)this.sky.material.uniforms.sunDir.value=this.sunDir;
   this.refreshEnvironment();
   if(lobby){
      this.sky.visible=false;scene.background=new T.Color(0x091320);
      scene.fog=new T.FogExp2(0x0e1923,.012);
      const bg=hangar(scene);serviceTruss(bg.root,this.mat);this.root=bg.root;this.motes=bg.motes;
      const back=new T.DirectionalLight(0x74beff,2.72);back.position.set(-.72,.14,-.81);scene.add(back);
      this.setupPad();return
   }
   if(customGround){
      this.root=group(scene);this.objects=[];
      if(idx===3)this.orbit=orbitScene(this.root,true);
      return
   }
   if(idx===3){
      this.root=group(scene);this.objects=[];this.orbit=orbitScene(this.root);keelYards(this.root,this.mat);this.transfers=slipway(this.root,this.mat);return
   }
   const worldMat=sector?null:industrialMaterial(getNoise(),'industrial',idx);
   const rockMat=industrialMaterial(getNoise(),'stone',idx);
   this.root=group(scene);
   this.mirror=idx===0?new DeckMirror():null;atmosphere(this.root,idx,this.clock);
   if(idx===0)this.root.add(oceanMesh(this.clock));
   industrialHorizon(this,rockMat);
   this.repairs=platform(this.root,this.mat,idx,this.mirror);
   this.objects=sector?[sector(this.root,this.mat)]:[];
   for(const cover of sector?[]:makeCover(idx))this.objects.push(installCover(this.root,idx,cover,rockMat,worldMat,this.mat));
   this.setupPad();
 }
 setupPad(){
   this.pad=group(this.root);
   const pad=this.pad;
   prop(pad,'dock','Turntable');
   flat(pad,padMap(),10.8,10.8,0,0,.508,.613);
   if(this.lobby){
     this.contacts=new GroundContacts(pad,1);
   }
   this.pad.visible=this.lobby;
 }
 refreshEnvironment(){
    // PMREM draws into a floating-point framebuffer even when post is off.
    // Keep direct and hemisphere lighting on devices with no such target.
    const caps=this.renderer.extensions;
    if(!caps.has('EXT_color_buffer_float')&&!caps.has('EXT_color_buffer_half_float')){
       this.scene.environment=null;
       return
    }
    this.scene.environment=this.idx===3?orbitalEnv(this.renderer,this.sky)
       :reflectEnv(this.renderer,probeFor(this.idx,this.lobby,this.sector))
 }
 setEarthOrbit(enabled=false){
   const uniforms=this.sky.material.uniforms;
   if(uniforms.uEarthOrbit.value===enabled)return;
   uniforms.uEarthOrbit.value=enabled;
   this.sunDir=enabled?arenas[3].dir:orbitalKey;
   this.sun.color.set(enabled?0xfff5dd:0xffdbab);
   this.scene.environmentIntensity=enabled?.71:.84;
   uniforms.sunDir.value=this.sunDir;
   this.refreshEnvironment()
 }
 update(cam,focus,t){
   if(this.bucketWheels)for(const wheel of this.bucketWheels){wheel.quaternion.copy(wheel.userData.initial);wheel.rotateX(-.147*t)}
   this.clock.value=t;this.sky.position.copy(cam.position);if(this.ring){this.ring.quaternion.copy(this.ring.userData.initial);this.ring.rotateY(t*.003)}if(this.motes){this.motes.rotation.y=t*.023;this.motes.position.y=Math.sin(t*.41)*.44}
   selectStage(this);aimSun(this.sun,this.sunDir,focus)
 }
 destroy(){this.contacts?.dispose();this.transfers?.dispose();this.repairs?.dispose();this.root.traverse(o=>{if(o.isInstancedMesh&&!this.orbit)o.dispose()});this.mat.dispose();this.orbit?.dispose();this.mirror?.dispose();this.sun.shadow.dispose();dispose(this.root);dispose(this.sky)}
}
function hangar(scene){
 const root=group(scene),rand=rng(2403);
 const bay=mountBranch(root,'dock','Hangar',metal(),false);
 const floor=bay.getObjectByName('Slipway');
 const deck=nuSurface({value:0});
 deck.userData.shared=false;deck.envMapIntensity=.226;
 deck.name='Foundry / slipway';
 floor.material=deck;
 for(const s of sides){
    const contact=flat(root,glowTexture(),9.8,8.21,s*10.67,-6.21,.047,1);
    contact.material.color.set(0x020613);
    const falloff=flat(root,glowTexture(),4.9,5.87,s*10.67,-6.21,.056,.987);
    falloff.material.color.set(0x020311);
    const stripe=flat(root,glowTexture(),2.61,10.82,s*5.28,-8.74,.048,.522);
    stripe.material.color.set(0x48c4ff);stripe.material.blending=T.AdditiveBlending
 }
 const padShade=flat(root,glowTexture(),23.4,20,0,0,.061,1);
 padShade.material.color.set(0x040915);
 for(const s of sides){
    const sp=sprite(root,s*5.28,4.78,-12.214,0x72caff,5.9,.55);sp.scale.set(4.21,14.8,1)
 }
 const locs=[[0,5,-8,0x2999fd,15,.9],[-2,12,-9,0xcdf9ff,26,.75],[9,6,-11,0x74bdff,10,.425],[6,2,-8,0x56d4ff,7,.27],[-7,2,-8,0x2fb5ff,7,.26]];
 for(const a of locs)sprite(root,...a);
 for(const s of sides)for(const x of [2,5.66,8.68]){
   const sp=sprite(root,s*x,.285,-6.87,x>5?0xff9f48:0x7be9ff,1.8,.76);sp.scale.set(3.67,1.35,1)
 }
 const floorGlow=new T.Mesh(new T.PlaneGeometry(15,14),new T.MeshBasicMaterial({map:glowTexture(),color:0x389fff,transparent:true,blending:T.AdditiveBlending,opacity:.53,depthWrite:false}));
 floorGlow.rotation.x=-PI/2;floorGlow.position.y=.032;root.add(floorGlow);
 const points=[];for(let i=0;i<438;i++)points.push(rand()*38-19,rand()*15-1,rand()*21-14);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));const motes=new T.Points(g,new T.PointsMaterial({color:0xbbe9ff,size:.033,map:glowTexture(),opacity:.77,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
 root.add(motes);
 return {root,motes}
}
