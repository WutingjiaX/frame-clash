import {T,V,PI,UP,group,lerp,rand,smoothstep} from './common.js';
import {carriage,launcherAge,boreLength} from './shoulderLauncher.js';
import {prop,asset} from './foundry.js';

const orange=0xff620d,gold=0xffbc3e,white=0xfff7d6;

// Jet is the lathed Blender exhaust profile. Wind an incandescent core
// around the bore and let the cooler edge break away down its length.
function exhaust(vent){
 const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{age:{value:0}},
    vertexShader:`
    varying vec3 flow,eye,n;
    uniform float age;
    void main(){
       float t=uv.y;
       vec3 p=position;
       float cell=sin(24.*t-3.8*age);
       p.xz*=1.+t*(1.32+.42*cell);
       p.xz+=t*t*.145*vec2(sin(23.*t-47.*age),cos(14.*t-41.*age));
       flow=vec3(normalize(position.xz),t);
       vec4 q=modelViewMatrix*vec4(p,1.);
       n=normalMatrix*normal;eye=-q.xyz;
       gl_Position=projectionMatrix*q;
    }`,
    fragmentShader:`
    varying vec3 flow,eye,n;
    uniform float age;
    void main(){
       float t=flow.z;
       float core=abs(dot(normalize(n),normalize(eye)));
       float phase=24.*t-3.8*age;
       float gas=sin(flow.x*8.+t*44.-age*68.)*sin(flow.y*11.-t*30.+age*53.);
       float tail=1.-smoothstep(.28,.99,t+.15*gas);
       float hot=clamp(.48+.65*core+.16*cos(phase)-.82*t-.52*age+.21*gas,0.,1.);
       vec3 tint=mix(vec3(1.86,.082,.006),vec3(3.46,1.62,.18),smoothstep(.14,.68,hot));
       tint=mix(tint,vec3(3.95,3.02,1.93),smoothstep(.62,1.,hot));
       gl_FragColor=vec4(tint,(1.-age)*tail*(.085+.62*core+.115*gas));
       #include <colorspace_fragment>
    }`
 });
 const jet=prop(vent,'salvage','Jet',0,0,0,material,false);
 jet.rotation.x=-PI/2;jet.visible=false;jet.renderOrder=4;
 return jet
}

// The damper connects the backpack bearing to the journal baked into
// arsenal/Launcher. Both endpoints keep following the articulated hull.
export function installBazooka(rig){
 const pivot=group(rig.root),slide=group(pivot);
 prop(pivot,'arsenal','Launcher');
 prop(slide,'arsenal','LaunchSleeve');
 const hinge=prop(rig.pack,'hardware','Clevis',-.58,.44,-2.14);
 hinge.scale.setScalar(1.72);
 const ram=prop(rig.pack,'hardware','Damper');
 const vent=group(pivot,0,0,-2.31);
 rig.rocketMount={pivot,slide,ram,hinge,vent,jet:exhaust(vent),travel:0}
}
const mate=new T.Quaternion(),socket=V(),pin=V(),zero=new T.Quaternion();
export function poseBazooka(rig,a){
 const mount=rig.rocketMount,{pivot,slide,ram,hinge}=mount,pack=rig.pack;
 pivot.visible=hinge.visible=ram.visible=!a.act?.support;
 if(!pivot.visible){mount.travel=0;return}
 const age=launcherAge(a);
 const kick=smoothstep(age,0,.046)*(1-smoothstep(age,.046,.295));
 const lift=mount.travel;
 const sweep=smoothstep(lift,.031,.854),swing=Math.sin(PI*sweep);
 const rise=smoothstep(lift,0,.68),seat=smoothstep(lift,.354,.83);
 const pitch=a.rocketPitch||0;
 socket.set(0,-.46,-3.92).applyQuaternion(pack.quaternion).add(pack.position);
 const at=carriage(pitch);
 pivot.position.set(
    lerp(socket.x,at.x,rise)-.82*swing,
    lerp(socket.y,at.y,rise)+1.20*swing,
    lerp(socket.z,at.z,seat)-1.07*swing);
 // Interpolate the hinges, not the single shortest rotation, so tracking
 // an overhead target never causes a backwards flip through the torso.
 mate.copy(pack.quaternion).slerp(zero,rise);
 pivot.quaternion.copy(mate);
 pivot.rotateY((a.rocketYaw||0)*sweep);
 pivot.rotateX(lerp(1.925,-pitch,sweep)-.102*kick);
 pivot.rotateY(-.41*swing);
 pivot.rotateZ(-.31*swing);
 pivot.translateZ(-.21*kick);
 slide.position.z=-1.669*(1-smoothstep(lift,.438,.932))-.51*kick;
 pin.set(1.147,-.821,-.311).applyQuaternion(pivot.quaternion).add(pivot.position)
    .sub(pack.position).applyQuaternion(mate.copy(pack.quaternion).invert()).sub(hinge.position);
 ram.position.copy(hinge.position);
 ram.scale.set(1.12,pin.length(),1.12);
 ram.quaternion.setFromUnitVectors(UP,pin.normalize())
}

// World-space exhaust, shock cones and incandescent particles.
export function launch(fx,e){
 const {pos,dir}=e;
 const vent=pos.clone().addScaledVector(dir,-boreLength-2.31);
 for(let i=0;i<16;i++){
    const v=V().randomDirection().multiplyScalar(rand(1.2,6)).addScaledVector(dir,-rand(11,37));
    fx.chunk(vent,v,i%3?orange:gold,rand(.027,.067),rand(.083,.225),'spark',7);
    if(i%2===0)fx.chunk(vent,v.clone().multiplyScalar(.68),i%4?0x686a78:0xc5b7a1,
       rand(1.36,2.82),rand(.24,.57),'smoke',-2.1)
 }
 fx.shine(pos,0xff8b29,920,17);
 fx.ring(pos,4.3,gold,.18,dir);
 fx.ring(pos.clone().addScaledVector(dir,2.1),2.7,white,.137,dir);
 fx.chunk(pos,V(),gold,9,.125,'flash');
 for(let i=0;i<26;i++){
    const v=V().randomDirection().multiplyScalar(rand(4,22)).addScaledVector(dir,rand(13,49));
    fx.chunk(pos,v,i%2?gold:white,rand(.045,.093),rand(.082,.23),'spark',13)
 }
 for(let i=0;i<8;i++){
    const v=V().randomDirection().multiplyScalar(rand(3,11)).addScaledVector(dir,8);
    fx.chunk(pos,v,0xb7aea2,rand(1.1,2.2),rand(.2,.42),'smoke')
 }
}
export function backblast(fx,rig,a){
 const mount=rig.rocketMount;
 if(!mount)return;
 const {jet,vent}=mount,t=launcherAge(a);
 jet.visible=t>=0&&t<.214&&mount.pivot.visible;
 if(!jet.visible)return;
 const p=vent.getWorldPosition(V()),age=t/.214,k=1-age;
 const length=(2.1+2.65*smoothstep(t,0,.029))*(1-smoothstep(t,.041,.214));
 jet.material.uniforms.age.value=age;
 jet.position.z=-length*.5;jet.scale.set(.48+.58*k,length/3.38,.48+.58*k);
 fx.glow(p,5.8*k,orange,1.8*k);fx.glow(p,2.7*k,white,k)
}
export const warhead=()=>asset('arsenal','Warhead');
const flight=new T.Quaternion(),up=V(0,1,0);
export function fly(fx,s,dir,dt){
 const base=s.p.clone().addScaledVector(dir,-1);
 fx.rockets.add(s.p,1,1,1,0xffffff,flight.setFromUnitVectors(up,dir));
 const speed=s.v.length(),length=Math.min(18,s.age*speed);
 const hot=base.clone().addScaledVector(dir,-length*.41);
 const end=base.clone().addScaledVector(dir,-length);
 fx.beam(base,hot,.42,gold);
 fx.flares.segment(hot,end,.24,orange,1.48);
 fx.glow(base,4.9,orange,1.37);fx.glow(hot,3.25,orange,.9);
 fx.glow(base,2.1,white,1.26);
 // Tapered orange filament along the actual curved path, independent of refresh rate.
 let prevPoint=hot;
 for(let i=1;i<=13;i++){
    const f=i/13,age=Math.min(s.age,.41);
    const t=length*.41/speed+(age-length*.41/speed)*f;
    const pt=base.clone().addScaledVector(s.v,-t);
    pt.y-=.5*s.gravity*t*t;
    fx.flares.segment(prevPoint,pt,.34*(1-f*.76),orange,2.7*(1-f*.95));
    fx.glow(pt,2.04-f,orange,.31*(1-f));
    prevPoint=pt
 }
 // Sample the ballistic path by distance, including the first frame received after network jitter.
 const prev=fx.rocketAge.get(s.key)??Math.max(0,s.age-.15);
 const elapsed=Math.min(.16,s.age-prev);
 if(dt<=0||elapsed<=0)return;
 fx.rocketAge.set(s.key,s.age);
 const n=Math.ceil(elapsed*speed/1.34);
 for(let i=0;i<n;i++){
    const t=elapsed*i/n,pt=base.clone().addScaledVector(s.v,-t);
    pt.y-=.5*s.gravity*t*t;
    const wind=V().randomDirection().multiplyScalar(rand(.44,1.6));
    fx.chunk(pt,wind,i%2?0x2a2725:0xb7a99c,rand(1.76,2.76),rand(.41,.65)-t,'smoke',-1.4);
    fx.chunk(pt,wind.clone().multiplyScalar(2.1),i%2?orange:gold,rand(.51,.89),Math.max(.03,.216-t),'flame');
    if(i%2===0)fx.chunk(pt,wind.clone().multiplyScalar(4).addScaledVector(dir,-15),gold,.057,.27,'spark')
 }
}

// Camera-facing turbulent flame front. The shell breaks up from the inside out,
// leaving the reticle clear while fragments and smoke continue to travel.
export function fireball(){
 const mat=new T.ShaderMaterial({
   depthWrite:false,transparent:true,
   vertexShader:`varying vec2 v;varying float age;
   void main(){
     v=uv*2.-1.;age=instanceColor.x;
     gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
   fragmentShader:`varying vec2 v;varying float age;
   float hash(vec2 p){
     vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);
     return fract((a.x+a.y)*a.z);
   }
   float n(vec2 p){
     vec2 b=floor(p),d=fract(p);d*=d*(3.-2.*d);
     return mix(mix(hash(b),hash(b+vec2(1.,0.)),d.x),mix(hash(b+vec2(0.,1.)),hash(b+vec2(1.)),d.x),d.y);
   }
   void main(){
     float r=length(v);if(r>1.)discard;
     vec2 p=v*(3.+age*1.7)-vec2(0.,age*1.6);
     p+=vec2(n(p+age),n(p-4.3))*1.23;
     float noise=.57*n(p)+.26*n(p*2.37)+.12*n(p*5.9)+.05*n(p*13.);
     float feather=1.-smoothstep(.71,.98,r+.76*(.54-noise));
     float f=1.22-r*.84+1.26*(noise-.5)-age*.96;
     vec3 fire=mix(vec3(.046,.033,.032),vec3(1.65,.105,.009),smoothstep(.16,.48,f));
     fire=mix(fire,vec3(3.7,1.24,.053),smoothstep(.42,.76,f));
     fire=mix(fire,vec3(4.2,3.5,2.15),smoothstep(.72,1.03,f));
     float alpha=feather*(1.-smoothstep(.2,.96,age))*(1.-smoothstep(.16,.49,age)*(1.-smoothstep(.03,.52,r)));
     gl_FragColor=vec4(fire,alpha*.95);
     #include <colorspace_fragment>
   }`
 });
 return mat
}
export function detonate(fx,pos,radius){
 fx.shine(pos,0xff7119,1460,8.8);
 fx.bursts.push({pos:pos.clone(),t:0,radius});
 fx.ring(pos,2.16*radius,0xff902a,.4,V(0,0,1).applyQuaternion(fx.cameraQ));
 fx.ring(pos,2.49*radius,0xffc26f,.48,up);
 fx.chunk(pos,V(),gold,radius*3.6,.21,'flash');
 for(let i=0;i<37;i++){
    const dir=V().randomDirection(),speed=rand(21,54);
    fx.chunk(pos,dir.clone().multiplyScalar(speed),i%3?gold:white,rand(.068,.135),rand(.22,.55),'spark',26);
    if(i%3===0){
       const fragment=dir.clone().multiplyScalar(speed*.38);
       fx.chunk(pos,fragment,0x4a3c34,rand(.16,.47),rand(.41,.87),'metal',24);
       fx.chunk(pos,fragment.clone(),orange,rand(1.64,3.62),rand(.28,.48),'flame',6);
       fx.chunk(pos,fragment.clone().multiplyScalar(.71),0x392f2c,rand(2.9,4.9),rand(.58,1.1),'smoke',-3)
    }
 }
}
export function updateBursts(fx,dt){
 for(let i=fx.bursts.length-1;i>=0;i--){
    const b=fx.bursts[i];b.t+=dt;
    const t=b.t/.69;
    if(t>=1){fx.bursts.splice(i,1);continue}
    const size=b.radius*(.64+1.74*(1-Math.exp(-t*5.7)));
    fx.fireballs.add(b.pos,size,size,1,new T.Color(t,0,0),fx.cameraQ)
 }
}
