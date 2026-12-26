import {siteFor,stageGeometry,stageLight} from './sites.js';
import {prop,mountBranch,metal,asset} from './foundry.js';
import {orbitScene,orbitSky} from './orbit.js';
import {DeckMirror,atmosphere} from './weather.js';
import {textureSurface,contact} from './surfaces.js';
import {T,V,rng,PI,TAU,sides,group,arenas} from './common.js';
import {slipway,dockApron,dockLift} from './eclipseArt.js';
import {keelYards,serviceBay,weatherDeck,repairPatches} from './keelArt.js';
import {Parts,hardMaterial,sprite,dispose,glowTexture} from './geometry.js';
import {nuSurface} from './nuSurface.js';
import {makeCover} from './layout.js';
import {reflectEnv} from './reflections.js';

const orbitalKey=V(-.58,.44,-.60).normalize();
const canvas=(n,m=n)=>{const c=document.createElement('canvas');c.width=n;c.height=m;return c.getContext('2d')};
function tex(ctx,repeat=1){
 const t=new T.CanvasTexture(ctx.canvas);t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(repeat);t.anisotropy=8;return t
}
let noise;
function getNoise(){
 if(noise)return noise;
 const rand=rng(7352),d=new Uint8Array(256*256);
 for(let i=0;i<d.length;i++)d[i]=rand()*256;
 noise=new T.DataTexture(d,256,256,T.RedFormat);noise.magFilter=noise.minFilter=T.LinearFilter;
 noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.needsUpdate=true;noise.userData.shared=true;return noise
}
const noiseShader=`
uniform sampler2D uNoise;
uniform float uTime;
float n(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);return texture2D(uNoise,(i+f+.5)/256.).r;}
float fb(vec2 p){
 const mat2 m=mat2(1.61,1.28,-1.28,1.61);
 float f=.51*n(p);p=m*p;f+=.257*n(p);p=m*p;f+=.132*n(p);p=m*p;f+=.067*n(p);p=m*p;f+=.032*n(p);
 return f;
}
`;
function skyMesh(idx,clock){
 const cfg=arenas[idx];
 const material=new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,toneMapped:false,
 uniforms:{uTime:clock,uLean:{value:false},uEarthOrbit:{value:false},uNoise:{value:getNoise()},sunDir:{value:cfg.dir},horizon:{value:new T.Color(cfg.horizon)},zenith:{value:new T.Color(cfg.sky)},sunTint:{value:new T.Color(cfg.sun)}},
 defines:{STAGE:idx},
 vertexShader:`varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}`,
 fragmentShader:noiseShader+`
 varying vec3 vDir;uniform vec3 sunDir,zenith,horizon,sunTint;
 #if STAGE==3
 ${orbitSky}
 #endif
 void main(){
  vec3 rd=normalize(vDir);
  #if STAGE==3
   vec3 col=space(rd);
  #else
  float mu=max(0.,dot(rd,sunDir));float elev=max(.001,rd.y);
  vec3 col=mix(horizon,zenith,1.-exp(-elev*4.7));
  col*=1.-.47*smoothstep(.27,1.,elev);
  #if STAGE==2
   vec2 st=vec2(atan(rd.x,rd.z),asin(rd.y));
   float mist=fb(st*vec2(4.,12.)+3.);
   col+=.07*smoothstep(.38,.88,mist)*vec3(.42,.43,1.);
   vec2 sp=st*305.;
   float star=texture2D(uNoise,(floor(sp)+.5)/256.).r;
   col+=pow(star,230.)*pow(max(0.,1.-length(fract(sp)-.5)*1.9),3.)*min(elev*6.,1.)*2.;
   vec3 planet=normalize(vec3(-.48,.365,1.));float r=.262;
   vec3 right=normalize(cross(vec3(0,1,0),planet));vec3 up=cross(planet,right);
   vec2 coord=vec2(dot(rd,right),dot(rd,up))/r;float k=dot(coord,coord);
   if(dot(planet,rd)>.6){
    col+=vec3(.08,.28,.75)*exp(-abs(1.-sqrt(k))*32.);
    if(k<1.){
     vec3 pn=vec3(coord,sqrt(1.-k));
     float ld=dot(pn,normalize(vec3(.85,.52,-.245)));
     vec2 uv=vec2(atan(pn.x,pn.z),asin(pn.y));
     float cont=fb(7.*uv+.52);float cl=fb(uv*vec2(7.,21.)+cont*2.);
     vec3 ocean=mix(vec3(.014,.128,.46),vec3(.089,.246,.212),smoothstep(.49,.61,cont));
     ocean=mix(ocean,vec3(.91,.93,.98),smoothstep(.47,.68,cl));
     col=mix(vec3(.007,.012,.046),ocean,smoothstep(-.04,.6,ld))+vec3(.13,.38,.91)*pow(k,6.)*(.19+max(0.,ld));
     col+=vec3(.31,.71,1.)*pow(k,38.)*.55;
    }
   }
  #else
   col+=sunTint*pow(mu,8.)*.24;
   vec2 uv=(rd.xz/(elev+.08))*1.68;
   uv.x+=uTime*.012;
   float mask=smoothstep(-.01,.15,rd.y)*(1.-smoothstep(.62,1.,rd.y)*.4);
   float h=fb(uv+vec2(4.,9.));
   float density=fb(uv*2.5+vec2(h*1.36,h*.8));
   float cover=smoothstep(.435,.665,.53*h+.47*density+(1.-elev)*.028);
   float detail=fb(uv*8.+density*2.);
   float heightLight=smoothstep(.24,.82,h+.27*detail-.135*cover);
   vec3 cc=mix(horizon*.31,sunTint*.85,heightLight);
   cc+=.23*sunTint*(1.-cover)*smoothstep(.39,.63,detail);
   col=mix(col,cc,mask*cover);
   col+=.05*smoothstep(.47,.7,fb(uv*vec2(1.,7.)+.43))*mask;
  #endif
  col+=sunTint*(pow(mu,58.)*.31+pow(mu,410.)*.33+3.*smoothstep(.99934,.99957,mu));
  col=mix(horizon*.83,col,smoothstep(-.055,.06,rd.y));
  #endif
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`});
 const sky=new T.Mesh(new T.SphereGeometry(1120,40,24),material);sky.frustumCulled=false;sky.renderOrder=-12;return sky
}
function oceanMesh(clock){
 const mat=new T.ShaderMaterial({uniforms:{uTime:clock,uNoise:{value:getNoise()}},
 vertexShader:`varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
 fragmentShader:noiseShader+`
 varying vec3 vP;
 void main(){
 vec3 rd=normalize(cameraPosition-vP);
 float dist=distance(vP,cameraPosition);
 vec2 p=vP.xz*.15;
 float h1=fb(p*vec2(1.,3.)+uTime*.5);
 float h2=fb(p*vec2(1.3,4.)-.6*uTime+vec2(.21,1.));
 float r=pow(max(0.,1.-rd.y),4.);
 float spec=pow(max(0.,dot(reflect(-rd,normalize(vec3((h1-.5)*.77,1.,(h2-.5)*1.1))),normalize(vec3(-.62,.78,.45)))),48.);
 vec3 c=mix(vec3(.014,.18,.248),vec3(.345,.61,.88),r*.77+.36*(h1-.51))+.038*(h2-.45)+vec3(1.,.88,.69)*spec;
 c=mix(c,vec3(.5,.681,.819),smoothstep(76.,850.,dist));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const m=new T.Mesh(new T.PlaneGeometry(2500,2500),mat);m.rotation.x=-PI/2;m.position.y=-6;return m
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

function industrialMaterial(noise,mode,idx){
 const m=nuSurface({value:0});
 m.name='Foundry / '+mode;m.userData.shared=false;m.envMapIntensity=mode==='stone'?.19:.365;
 return textureSurface(m,noise,mode,idx)
}
function industrialHorizon(land,stone){
 const city=industrialMaterial(getNoise(),'city',land.idx);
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
 const hemi=new T.HemisphereLight(cfg.ambient,[0x9ba7be,0xf0a78e,0x63678d,0x6987ce][idx],lobby?1.57:[.86,1.15,.92,.52][idx]);scene.add(hemi);
 const sun=lobby?new T.DirectionalLight(0xffebd8,3.66):stageLight(site,'Sun');
 if(idx===3){sun.color.set(0xffd4a1);sun.intensity=4.2}
 sun.castShadow=true;scene.add(sun,sun.target);
 const frustum=lobby?15:idx===3?20:45;
 Object.assign(sun.shadow.camera,{left:-frustum,right:frustum,top:frustum,bottom:-frustum,near:1,far:281});
 sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00024;sun.shadow.normalBias=lobby?.012:.034;sun.shadow.radius=2.5;
 const rim=lobby?new T.DirectionalLight(0xe6f0ff,3.12):stageLight(site,'Rim');
 const fill=lobby?new T.DirectionalLight(0xc3e2ff,.36):stageLight(site,'Fill');
 if(lobby){rim.position.set(.78,.49,-.68);fill.position.set(-.18,.28,1)}
 if(!lobby){if(idx!==1)rim.color.set(0xb7cde4);rim.intensity=idx===3?1.72:.92}
 scene.add(rim,fill);
 return sun
}
const envMaps=[];
function previewProbe(renderer,orbital){
 const key=orbital?1:0;if(envMaps[key])return envMaps[key];
 const c=canvas(512,256),g=c.createLinearGradient(0,0,0,256);
 for(const [p,v] of [[0,'#b8cef5'],[.31,'#ddefff'],[.45,'#eff6ff'],[.465,'#4d5973'],[.51,'#272e40'],[.69,'#7e8b9b'],[1,'#273044']])g.addColorStop(p,v);
 c.fillStyle=g;c.fillRect(0,0,512,256);
 for(let j=0;j<12;j++){c.fillStyle=j%3?'#3d4a62':'white';c.fillRect(j*44,106-j%4*9,18,39+j%4*7)}
 if(orbital){
   c.fillStyle='#223349';c.fillRect(0,0,512,76);c.fillStyle='#101a26';c.fillRect(0,87,512,60);
   c.fillStyle='#bdd8f4';c.fillRect(0,149,512,18);c.fillStyle='#ffe3b9';c.fillRect(179,52,92,49);
   c.fillStyle='#9da5a9';c.fillRect(316,103,58,21);c.fillStyle='#4e637b';c.fillRect(0,191,512,65)
 }
 const t=tex(c);t.mapping=T.EquirectangularReflectionMapping;
 const pm=new T.PMREMGenerator(renderer);envMaps[key]=pm.fromEquirectangular(t).texture;pm.dispose();t.dispose();return envMaps[key]
}
export class Terrain{
 constructor(renderer,idx=0,lobby=false,sector=null,customGround=false){
   this.idx=idx;this.lobby=lobby;this.sector=sector;
   this.scene=new T.Scene();const scene=this.scene;
   this.clock={value:0};this.mat=hardMaterial({env:.33});
   scene.background=new T.Color(arenas[idx].horizon);
   scene.fog=new T.FogExp2(arenas[idx].fog,[.00351,.00364,.00346,.00185][idx]);
   scene.environment=idx===3?previewProbe(renderer,true):reflectEnv(renderer,lobby?0:sector?5:idx+1);
   scene.environmentIntensity=lobby?.965:idx===3?.89:.726;
   this.sky=skyMesh(idx,this.clock);scene.add(this.sky);
   this.site=siteFor(idx,sector);
   this.sun=lights(scene,idx,lobby,this.site);
   this.sunDir=lobby?V(-.624,.745,.402):idx===3?orbitalKey:this.sun.position.clone().normalize();
   if(!lobby)this.sky.material.uniforms.sunDir.value=this.sunDir;
   if(lobby){
      this.sky.visible=false;scene.background=new T.Color(0x091320);
      scene.fog=new T.FogExp2(0x0e1923,.012);
      const bg=hangar(scene);this.root=bg.root;this.motes=bg.motes;
      scene.children.find(o=>o.isHemisphereLight).intensity=.72;
      const back=new T.DirectionalLight(0x8adaff,2.764);back.position.set(-.78,.35,-.59);scene.add(back);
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
     const ao=flat(pad,glowTexture(),9.21,5.94,0,0,.514,.855);
     ao.material.color.set(0x060911);ao.renderOrder=2;
   }
   this.pad.visible=this.lobby;
 }
 setEarthOrbit(enabled=false){
   const uniforms=this.sky.material.uniforms;
   if(uniforms.uEarthOrbit.value===enabled)return;
   uniforms.uEarthOrbit.value=enabled;
   this.sunDir=enabled?arenas[3].dir:orbitalKey;
   uniforms.sunDir.value=this.sunDir
 }
 update(cam,focus,t){
   if(this.bucketWheels)for(const wheel of this.bucketWheels){wheel.quaternion.copy(wheel.userData.initial);wheel.rotateX(-.147*t)}
   this.clock.value=t;this.sky.position.copy(cam.position);if(this.ring){this.ring.quaternion.copy(this.ring.userData.initial);this.ring.rotateY(t*.003)}if(this.motes){this.motes.rotation.y=t*.023;this.motes.position.y=Math.sin(t*.41)*.44}
   const sn=this.sun,m=this.lobby?.01:.096;
   sn.target.position.set(Math.round(focus.x/m)*m,Math.round(focus.y/m)*m,Math.round(focus.z/m)*m);
   sn.position.copy(sn.target.position).addScaledVector(this.sunDir,123)
 }
 destroy(){this.transfers?.dispose();this.repairs?.dispose();this.root.traverse(o=>{if(o.isInstancedMesh&&!this.orbit)o.dispose()});this.mat.dispose();this.orbit?.dispose();this.mirror?.dispose();this.sun.shadow.dispose();dispose(this.root);dispose(this.sky)}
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
