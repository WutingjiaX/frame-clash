import {T,V,PI,TAU,rng,group,sat,smoothstep} from '../common.js';
import {asset,prop,instances,metal} from '../foundry.js';
import {lightFront} from '../odessaSky.js';
import {atmosphere,DeckMirror} from '../weather.js';

export function model(root,key,x=0,y=0,z=0,size=1,yaw=0,kit='chronicle'){
 const o=prop(root,kit,key,x,y,z,metal(),false);
 o.scale.setScalar(size);o.rotation.y=yaw;return o
}
function batch(root,key,items,kit='chronicle'){
 if(!items.length)return;
 const o=instances(root,asset(kit,key),metal(),items.length);
 const m=new T.Object3D();
 for(let i=0;i<items.length;i++){
    const [x,y,z,k=1,yaw=0,h=k,pitch=0,roll=0]=items[i];
    m.position.set(x,y,z);m.rotation.set(pitch,yaw,roll,'YXZ');m.scale.set(k,h,k);
    m.updateMatrix();o.setMatrixAt(i,m.matrix)
 }
 return o
}

const ground={
 // Sun, upper sky, fog, power, ambient sky, bounce, direction, cloud base,
 // sunset rim, ground, reflection, visibility.
 canopy:[0xfff3cf,0x2f737c,0xaacdc0,3.12,0xc6e6ff,0x8d9869,[-.48,.43,.83],0x446678,0xffe4ac,0x63754d,true,.0049],
 sonar:[0xb1edff,0x101a30,0x246478,1.96,0xa4ddfd,0x388f93,[.18,.37,1],0x1c3345,0x8adeff,0x136269,true,.0069],
 lifeline:[0xffd6a4,0x0b1022,0x534d55,2.66,0x9fb6e7,0x986c61,[-.36,.94,-.34],0x161b26,0xff8746,0x68717b,true,.0045],
 trail:[0x99baff,0x060a25,0x694962,1.95,0xa5c8ff,0xbe6f63,[.33,.29,.94],0x282642,0xe66147,0x924b32,false,.0049],
 dakar:[0xffe0b4,0x116ab0,0xdcdbe0,3.65,0xc0dcff,0xf1ca8e,[.46,.62,.79],0x76899b,0xffefb1,0xcdab7b,false,.0036],
 dublin:[0xff9142,0x563859,0xbb6357,3.15,0xe7c8ff,0xbe654a,[-.47,.205,.91],0x392330,0xff6435,0x6d5255,true,.0042],
 torrington:[0xf4faff,0x1b3a63,0x94bfcd,3.26,0xc2e8ff,0x688ab5,[.66,.43,.73],0x4f677b,0xffede6,0x38647b,true,.0034]
};
function surface(root,g,id,color,wet){
 const water=id==='sonar'||id==='torrington',jungle=id==='canopy',sand=id==='trail';
 const mirror=wet?g.mirror=new DeckMirror():null;
 const m=new T.MeshStandardMaterial({color,roughness:wet?.42:.84,metalness:.08});
 const o=new T.Mesh(new T.PlaneGeometry(1600,1600).rotateX(-PI/2),m);
 o.receiveShadow=true;root.add(o);
 if(mirror)mirror.deck=o;
 m.customProgramCacheKey=()=>'chronicle-ground-'+id;
 m.onBeforeCompile=sh=>{
    sh.uniforms.dirt=g.sky.material.uniforms.uNoise;sh.uniforms.tick=g.clock;
    if(mirror)Object.assign(sh.uniforms,mirror.uniforms);
    sh.vertexShader='varying vec3 yard;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n yard=position;');
    sh.fragmentShader=`varying vec3 yard;
       uniform sampler2D dirt;
       uniform float tick;
       ${mirror?'uniform mat4 deckMatrix;uniform sampler2D deckMirror;uniform float deckWet;':''}
       float grain(vec2 p){
          vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
          return texture2D(dirt,(a+b+.5)/256.).r;
       }
       float seam(float p,float w){
          return 1.-smoothstep(w,w+max(.006,fwidth(p)),abs(p));
       }
       `+sh.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       vec2 p=yard.xz;
       float broad=grain(p*.052)+.45*grain(p*.23)+.14*grain(p*.77);
       float speck=grain(p*5.3)*.69+.31*grain(p*22.2);
       float path=min(abs(p.x+6.),abs(p.y-30.));
       float film=smoothstep(.68,1.17,broad+.193*speck);
       float bump=speck;
       float rim=seam(max(abs(p.x),abs(p.y))-106.,.11)*step(.26,fract((p.x+p.y)*.12));
       vec2 wave;
       ${water?`
        wave=vec2(grain(p*vec2(.18,1.19)+tick*.46),grain(p*vec2(.35,1.69)-tick*.57))-.5;
        bump=grain(p*vec2(.126,.41)+tick*.36+wave*.2)+.115*speck;
        film=.97;
        diffuseColor.rgb*=.52+.43*bump+.16*broad;
        diffuseColor.rgb+=vec3(.34,.53,.62)*smoothstep(1.27,1.47,bump+.4*wave.x+.24*speck);
       `:jungle||sand?`
        wave=vec2(speck-.5,broad-.62)*.31;
        float rut=seam(abs(path-2.78)-.64,.15)*(.7+.3*step(.5,fract((p.y+p.x)*1.78)));
        float road=1.-smoothstep(5.44,8.97,path+broad*1.54);
        float dry=grain(vec2(.1,1.82)*p+.3*broad);
        vec3 mud=mix(diffuseColor.rgb,vec3(.128,.084,.047),${jungle?'road*.83':'road*.43'});
        diffuseColor.rgb=mud*(.32+.29*broad+.61*speck+.214*dry-.27*rut)*(1.-film*.45);
        bump=.41*speck+.13*broad+.26*dry;
       `:`
        vec2 tile=mod(p,vec2(7.2,11.6));
        float slots=max(seam(tile.x-.14,.035),seam(tile.y-.08,.045));
        float lane=seam(abs(p.x)-9.,.185);
        float marking=seam(abs(p.x)-11.,.31)*step(.67,fract((p.y+p.x)*.37));
        wave=vec2(speck-.5,broad-.62)*.44;
        bump=.24*speck+.4*grain(p*.25)+.06*slots;
        diffuseColor.rgb*= (.51+.28*speck+.37*grain(floor(p/vec2(7.2,11.6))))*(1.-slots*.57);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.49,.09),(.61*lane+.81*marking)*(.48+speck*.45));
       `}
       ${mirror?`
        vec4 Q=deckMatrix*vec4(yard,1.);
        vec2 uvw=Q.xy/max(.001,Q.w)*.5+.5+wave*vec2(.018,.062);
        vec3 reflection=texture2D(deckMirror,clamp(uvw,vec2(.002),vec2(.998))).rgb;
        float fres=pow(1.-clamp(normalize(cameraPosition-yard).y,0.,1.),3.);
        totalEmissiveRadiance+=min(reflection,vec3(2.1))*deckWet*film*(.157+.45*fres);
       `:''}
       totalEmissiveRadiance+=vec3(.15,.68,.88)*rim;
    `).replace('#include <roughnessmap_fragment>',`
       float roughnessFactor=clamp(.79+.26*(speck-.45)-${wet?'.51':'.17'}*film,.21,1.);
    `).replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       normal=normalize(normal+vec3(dFdx(bump),dFdy(bump),0.)*.4);
    `)
 }
}
function groundSet(world,root,g,s){
 const id=s.mission.id,rand=rng(id.length*6189);
 const [sun,sky,fog,power,ambient,bounce,light,cloud,rim,earth,wet,density]=ground[id];
 const night=id==='trail'||id==='sonar'||id==='lifeline';
 world.sky=lightFront(root,g,{trio:night},{sun,sky,fog,power,ambient,ground:bounce,light,cloud,rim,earth});
 g.scene.fog.density=density;
 if(id==='sonar'){g.sunDir.set(-.91,.72,-.32).normalize();g.sun.intensity=1.52}
 surface(root,g,id,earth,wet);
 atmosphere(root,id==='canopy'||id==='torrington'?0:id==='sonar'||id==='lifeline'?2:1,g.clock);
 const forest=id==='canopy',river=id==='sonar',dock=id==='lifeline',city=id==='dakar'||id==='dublin';
 const key=city?'Highrise':river||forest?'Sluice':dock?'Gantry':'Sluice';
 g.objects=s.cover.map(c=>{
    const o=model(root,key),bb=o.geometry.boundingBox,size=bb.getSize(V());
    o.scale.set(c.w/size.x,c.h/size.y,c.d/size.z);
    o.position.copy(V(c.x,c.h/2,c.z).sub(bb.getCenter(V()).multiply(o.scale)));
    o.castShadow=true;return o
 });
 const trees=[],palms=[],buildings=[],hills=[],walls=[],arch=[],beacons=[];
 for(let j=0;j<40;j++){
    const a=j*TAU/40,r=(145+rand()*27),x=Math.sin(a)*r,z=Math.cos(a)*r;
    if(forest||river){
       trees.push([x,0,z,1.45+rand(),a]);
       palms.push([x*.88,0,z*.88,1+rand()*.69,a])
    }
    if(city){
       for(let k=0;k<3;k++){
          const f=1+.31*k;
          buildings.push([x*f,0,z*f,1+rand()*.57,a,.54+rand()*1.4*(k+1)])
       }
       if(id==='dakar')palms.push([x*.9,0,z*.9,1.32,a])
    }
    if(dock||river||id==='torrington'&&z<0||id==='trail'&&j%3===1){
       walls.push([x,0,z,1.51,a+PI,dock?3.3:1.74]);
       if(j%3===0)arch.push([x*.86,0,z*.86,1.33,a+PI,1.2+rand()*.55])
    }
    if(id==='torrington'&&z>0)continue;
    if(!city&&j%2===0)hills.push([x*1.79,-16,z*1.79,1.55+rand(),a,.59+rand()*1.09]);
    if(j%3===0)beacons.push([x*.81,0,z*.81,.71,a])
 }
 batch(root,'Forest',trees);batch(root,'Palm',palms);
 batch(root,'Highrise',buildings);batch(root,'Sluice',walls);batch(root,'Gantry',arch);
 batch(root,'Signal',beacons);
 batch(root,river||dock?'Fjord':forest?'IceRange':'Mesa',hills,'terrain');
 if(city||forest||s.story.asset)model(root,id==='dakar'?'Assembly':'Sluice',0,0,-109,id==='dakar'?1.35:1.96);
 if(id==='dakar'){
    model(root,'Assembly',35,0,128,2.38,PI);
    model(root,'Aerial',0,0,-91,1.14);
    model(root,'Aerial',-77,0,126,.66);
    model(root,'Aerial',98,0,78,.58)
 }
 if(id==='dublin'||dock||id==='trail'){
    const runway=[];
    for(let j=-2;j<=2;j++)for(const k of [-1,1])runway.push([k*(dock?36:58),-.59,j*38,.99,0,1.57]);
    batch(root,'Rails',runway)
 }
 if(river||dock){
    const roof=new T.Mesh(new T.PlaneGeometry(512,512).rotateX(PI/2),new T.MeshStandardMaterial({color:0x121d26}));
    roof.position.y=101;root.add(roof);
    const ribs=[],belts=[];
    for(let i=-5;i<=5;i++){
       ribs.push([0,96,23*i,.96,0,.61,0,PI/2]);
       belts.push([0,85,23*i,2.74,0,1.21,0,PI])
    }
    batch(root,'Highrise',ribs);batch(root,'Gantry',belts);
    model(root,'Gantry',0,0,124,2.65,PI);
    model(root,'Sluice',0,0,140,3,PI);
    for(const k of [-1,1]){
       const light=new T.PointLight(river?0x19deff:0xff702f,4500,124,1.95);
       light.position.set(42*k,29,15*k);root.add(light)
    }
 }
 if(id==='dublin'){
    world.habitat=model(root,'Habitat',-78,255,231,3.46);
    g.scene.fog.density=.00335
 }
 if(id==='trail'||forest||id==='torrington'){
    world.flight=Array.from({length:forest?6:3},(_,i)=>model(root,forest?'Freighter':'Skyship',0,0,0,forest?1.42:1.3,0,forest?'odessa':'reentry'))
 }
 if(id==='torrington'){
    for(const k of [-1,1])model(root,'Bastion',129*k,2,48,.86,k*2.1,'fleet')
 }
}

const climates={
 solomon:[0xffe7c0,0x267eb4,0x122342,.00097,-.16],
 abaoa:[0xffbc8c,0x9169ee,0x241531,.00112,.64],
 stardust:[0x9cc9ff,0xff6e35,0x152c49,.00107,.17],
 gryps:[0x8cf3ff,0xa866e5,0x0c223a,.00136,-.49],
 neozeon:[0xffb9f1,0x7a8ef4,0x291c42,.00121,.75],
 axis:[0xffdea1,0x10ebd8,0x102437,.00107,.12],
 laplace:[0xe5ffff,0x68b4ff,0x101831,.00128,.01]
};
const cavern=new Set(['escape','detonation','industrial']);
function spaceSet(w,root,g,s){
 const id=s.mission.id,chapter=s.story.chapter.id;
 const [sun,rim,fog,density,angle]=climates[chapter],rand=rng(53987+id.length*81);
 const mix=s.story.chapter.missions.indexOf(s.mission)-1;
 const heading=angle+mix*.31;
 const key=g.sun,hemi=g.scene.children.find(a=>a.isHemisphereLight);
 const [back,fill]=g.scene.children.filter(a=>a.isDirectionalLight&&a!==key);
 g.scene.fog.color.setHex(fog);g.scene.fog.density=density;
 key.color.setHex(sun);key.intensity=3.21;
 g.sunDir.set(-.65+mix*.21,.21+rand()*.3,1).normalize();
 back.color.setHex(rim);back.intensity=2.45;back.position.set(.59,.36,-.83);
 fill.color.setHex(0xffe1c9);fill.intensity=.76;
 hemi.intensity=.69;
 g.scene.environmentIntensity=.85;
 const base=g.sky.material;
 const axis=new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationZ(heading));
 base.uniforms.frame={value:axis};base.uniforms.lightColor={value:new T.Color(sun)};
 base.fragmentShader='uniform mat3 frame;uniform vec3 lightColor;\n'+base.fragmentShader.replace(
    'vec3 col=space(rd);','vec3 col=space(frame*rd)*(.42+.72*lightColor);');
 const debris=[];
 for(let i=0;i<131;i++){
    const a=TAU*rand(),r=195+rand()*251;
    debris.push([Math.sin(a)*r,(rand()-.5)*273,Math.cos(a)*r,.09+rand()**2*1.76,a,.24+rand()*.64,rand()*6])
 }
 batch(root,'Shrapnel',debris);
 if(cavern.has(id)){
    const civil=id==='industrial',mines=id==='detonation',walls=[],arches=[],strips=[],track=[],debris=[];
    g.scene.fog.density=civil?.00295:.00326;
    for(let j=-4;j<=4;j++)for(const k of [-1,1]){
       const depth=2.18+rand()*.52;
       walls.push([k*161,-32,j*41,depth,-k*PI/2,civil?2.8+rand()*1.71:6.7]);
       walls.push([j*41,-35,k*161,depth,k<0?0:PI,civil?3.5+rand():6.9]);
       if(mines||j%2===0)arches.push([k*137,-24,j*32,2.1,-k*PI/2,2.87]);
       if(civil?j%3===0:!mines&&Math.abs(j)===2)strips.push([j*36,37,k*132,.85,k>0?PI:0]);
       for(let i=0;i<3;i++)track.push([k*(i*42+21),-24,j*38,1,0,2.36]);
       if(!civil){
          debris.push([j*38,24+rand()*31,k*149,2.29+rand()*.8,rand()*3,2.4+rand()]);
          if(mines)debris.push([k*152,39,j*39,2.41,rand()*3,4.78])
       }
    }
    batch(root,civil?'Highrise':'Sluice',walls);
    batch(root,'Gantry',arches);batch(root,'Emitter',strips);
    const deck=model(root,'Deck',0,-26,0,2.51,0,'terrain');
    deck.scale.y=1;
    batch(root,'Rails',track);batch(root,'Mantle',debris);
    if(civil){
       model(root,'Gantry',0,-24,119,2.44,PI);
       model(root,'Sluice',0,7,128,2.56,PI);
       for(const k of [-1,1]){
          model(root,'Petrel',k*71,76,108,.69,-1.77,'fleet');
          model(root,'Aerial',k*112,-26,-96,1.87)
       }
    }else if(mines){
       model(root,'Bulkhead',10,31,117,4.56,PI);
       model(root,'Gantry',11,-23,-123,2.62,0);
    }else{
       model(root,'Emitter',-13,40,-148,2.26,.05);
       model(root,'Gantry',-16,-25,-114,2.31,0)
    }
    if(!civil){
       const tunnel=[];
       for(let j=0;j<14;j++){
          const a=j*TAU/14;tunnel.push([Math.sin(a)*192,124+rand()*42,Math.cos(a)*192,5.86,a,5.1,a])
       }
       batch(root,'Mantle',tunnel)
    }else{
       model(root,'Habitat',-97,184,365,4,PI/2).rotation.z=1.31
    }
    for(const k of [-1,1]){
       const light=new T.PointLight(civil?0x48c4ff:0xff541f,6500,148,1.87);
       light.position.set(41*k,52,-44*k);root.add(light)
    }
    return
 }
 if(chapter==='solomon'||id==='nightmare'||id==='breach'){
    w.fortress=group(root,mix*69,10,396);
    const flank=group(w.fortress);
    for(let i=0;i<6;i++){
       const a=i*TAU/6;
       model(flank,'Mantle',Math.sin(a)*83,0,Math.cos(a)*81,5.81,1.2*a).scale.y=6.56
    }
    model(flank,'Mantle',0,70,0,6.44,2.43);
    const ports=[];
    for(let j=0;j<32;j++){
       const a=TAU*j/32;
       ports.push([154*Math.sin(a),29+Math.cos(4*a)*37,154*Math.cos(a),1.78,a,1.36])
    }
    batch(flank,'Sluice',ports);
    model(flank,'Emitter',0,0,-149,2.23,PI);
    flank.rotation.set(.13,.24,id==='breach'?.95:-.19);
    if(id==='breach'){
       w.carrier=model(root,'Petrel',2,25,98,1.06,-1.53,'fleet');
       w.carrier.rotation.z=.18
    }
    if(id==='vanguard'||id==='sunpoint'){
       const cells=[];
       for(let j=-5;j<=5;j++)for(let i=-10;i<=10;i++){
          cells.push([i*11.37,j*7.163,Math.hypot(i*1.65,j)*.69,.766,0,.7,PI*.5])
       }
       w.array=group(root,141,99,202);batch(w.array,'Mirror',cells);
       w.array.rotation.set(.27,-.54,.28)
    }
    if(id==='nightmare')model(root,'Petrel',62,34,78,.74,1.78,'fleet').rotation.z=.37
 }
 if(id==='sparks'){
    w.orbitals=[-1,1].map(k=>model(root,'Habitat',k*230,95*k,397,2.78,k*1.45))
 }
 if(id==='tempest'||id==='dublin'||chapter==='laplace'){
    w.habitat=model(root,'Habitat',-95,124,373,4.57,1.21);
    w.habitat.rotation.x=-.32
 }
 if(chapter==='gryps'||id==='rainbow'){
    const close=id==='crossfire';
    w.beacon=group(root,close?0:104,close?43:98,close?-240:375);
    w.beacon.rotation.set(.065,close?-.04:PI+.39,0,'YXZ');
    model(w.beacon,'Emitter',0,0,0,5);
    model(w.beacon,'Habitat',0,0,-198,3.76).rotation.z=.45
 }
 if(chapter==='neozeon'||chapter==='axis'){
    w.rock=group(root,id==='miracle'?10:-118,143,369);
    model(w.rock,'Mantle',0,0,0,10.2,3.1);
    const colony=chapter==='neozeon';
    for(let i=0;i<5;i++){
       const a=i*1.26;
       model(w.rock,'Gantry',105*Math.sin(a),-16,123*Math.cos(a),2.05,a)
    }
    const ports=[];
    for(let i=0;i<10;i++)ports.push([(i-5)*30,6*Math.sin(i),-121,.96,PI]);
    batch(w.rock,'Sluice',ports);
    if(colony)w.habitat=model(root,'Habitat',163,84,368,3.44,2.01);
    if(id==='miracle'){
       w.edge=group(root,0,218,166);
       model(w.edge,'Bulkhead',0,0,0,1,PI);
       // The load plate is the nearest point of the outcrop. Set rock
       // behind the contact plane, with a ragged edge below the hull.
       const rockFace=[];
       for(let i=-4;i<=4;i++)for(let j=0;j<3;j++){
          const k=1.02+rand()*.41;
          rockFace.push([i*17,7+j*21-rand()*6,26+j*6+rand()*8,k,i*1.21,1.1+rand()*.44])
       }
       batch(w.edge,'Mantle',rockFace);
       for(const k of [-1,1]){
          model(w.edge,'Gantry',k*40,-11,13,.89,PI+k*.2).rotation.z=k*.26;
          model(w.edge,'Sluice',k*19,1,14,.88,PI)
       }
       w.convoy=[-1,1].flatMap(k=>[0,1,2].map(j=>model(root,'Petrel',k*(60+j*28),-40,45+j*17,.43+j*.042,-k*.43,'fleet')))
    }
 }
}
export class Scenery{
 constructor(root,g,s){
    if(s.story.orbit)spaceSet(this,root,g,s);
    else groundSet(this,root,g,s)
 }
 draw(app,dt){
    const {sim:s,fx}=app,d=s.story,t=s.t,id=d.id;
    const age=d.scene?t-d.scene.t:0;
    const exit=smoothstep(age,.01,d.scene?.duration||2);
    if(this.sky){
       this.sky.position.copy(app.camera.position);
       this.sky.material.uniforms.uTime.value=t
    }
    if(this.flight)for(const [i,c] of this.flight.entries()){
       const a=i*1.08+t*.083;c.position.set(147*Math.sin(a),73+i*6,135*Math.cos(a));
       c.rotation.set(.015,a+PI/2,-.14,'YXZ');
       fx.glow(c.position,6,0xffac60,.61)
    }
    if(this.array){
       const f=d.mirrors??1;
       this.array.rotation.x=1.46-1.24*f;
       this.array.rotation.z=.28+t*.005;
       fx.glow(this.array.position,37+31*f,0xffe1a2,1.5);
       if(d.scene)fx.beam(this.array.position,V(0,67,271),.31+exit*12,0xffb54a)
    }
    if(this.habitat){
       const a=this.habitat;a.rotation.order='YXZ';
       a.rotation.z=t*.038;
       if(id==='dublin'||id==='tempest'){
          a.rotation.y=id==='dublin'?-.82:1.24;
          a.rotation.x=-.8+.083*Math.sin(t*.05);
          const h=id==='dublin'?244:181;
          a.position.y=h-Math.min(h*.56,t*2.15)-exit*85;
          a.updateMatrixWorld();
          for(let j=0;j<4;j++){
             const q=V((j-1.5)*8,-12,-31+j*3).applyMatrix4(a.matrixWorld);
             fx.glow(q,48,0xff7027,.74);
             if(dt&&Math.random()<dt*8)fx.chunk(q,V(-4,31,-6),0xf84819,24,1.3,'flame')
          }
       }
    }
    if(this.orbitals)for(const o of this.orbitals)o.rotation.z=t*.025;
    if(this.fortress)this.fortress.rotation.y=t*.005;
    if(this.rock){
       this.rock.rotation.set(.11,t*.006,-.37);
       if(id==='moussa')this.rock.position.x=-118+180*exit;
       if(id==='fifth')this.rock.position.y=143-Math.min(82,t)-exit*130
    }
    if(this.edge){
       const f=d.field||d.scene;
       const origin=f?.origin||d.nav?.at||V(0,74,95);
       const join=d.field?1-smoothstep(d.field.elapsed,0,1.01):d.scene?0:1;
       const far=d.nav?smoothstep(d.age,0,1.45):0;
       const y=d.nav?148-130*far:d.field?join*13:0;
       this.edge.position.copy(origin).add(V(0,5.36+y+exit*57,5.11+join*13+exit*70));
       this.edge.rotation.z=.028*Math.sin(t*1.57)+exit*.18;
       for(const [i,c] of this.convoy.entries()){
          const a=d.field?smoothstep(d.field.thrust,.125+.205*(i%3),.32+.205*(i%3)):d.scene?1:0;
          const k=i<3?-1:1,j=i%3;
          c.position.set(k*(42+23*j-26*a),-64+a*(origin.y+55-j*4)-38*exit,20+j*12+a*(origin.z-42));
          c.rotation.set(-.19*a,-k*.24,.16*k);
          fx.glow(c.position,7,0x78edff,a);
          if(a>.82&&!exit){
             const q=this.edge.position.clone().add(V(k*(16+j*16),2,14));
             fx.flares.segment(c.position,q,.34,0x79ffda,a*.81)
          }
       }
    }
    if(this.beacon){
       this.beacon.rotation.z=.019*t;
       const start=id==='crossfire';
       const q=this.beacon.position.clone();q.z+=start?86:-75;
       fx.glow(q,37,0x40eeff,1.34);
       if(start&&age)fx.beam(q,V(0,43,620),Math.min(age*24,10),0x43d4ff)
    }
    if(this.carrier)this.carrier.position.y=25-exit*26
 }
}
