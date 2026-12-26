import {T,V,rng,TAU,lerp} from './common.js';

// Seconds since the lethal hit, independent of simulation speed or replay FPS.
export const ignition=.48, curtain=2.82;
const champagne=0xffae38,ember=0xff480b,ivory=0xffedb4;
const travel=(age,drag)=>(1-Math.exp(-age*drag))/drag;

// All positions are in metres in the shot's local frame. A star and its trail
// evaluate the same ballistic curve. No per-frame spawns or particle updates.
export function launchPlan(space,quality,seed){
 const random=rng(seed),r=(a,b)=>lerp(a,b,random());
 const count=n=>Math.round(n*[.53,1,1.26][quality]);
 const stars=[],shells=[],zero=V();
 const star=(p,v,when,life,drag,tail,width,color,tint,gravity=10,glitter=0,light=1)=>{
    stars.push({p,v,when,life,drag,tail,width,color,tint,gravity:space?0:gravity,glitter,light,seed:random()*200})
 };
 const direction=(i,n,jitter=.5)=>{
    const y=1-2*(i+r(.08,.92))/n,a=i*2.399963+r(-jitter,jitter),s=Math.sqrt(1-y*y);
    return V(Math.cos(a)*s,y,Math.sin(a)*s)
 };
 // Metal sparks before the core ruptures.
 for(let i=0,n=count(126);i<n;i++){
    const d=direction(i,n);d.z=Math.abs(d.z)*.7;
    star(d.clone().multiplyScalar(1.1),d.multiplyScalar(r(7,31)),r(.01,.4),r(.11,.42),1.23,r(.04,.16),r(.016,.053),ivory,ember,18,0,2.7)
 }
 // Short, hot jets and longer willow branches. The near-horizontal jets
 // skim the ground. In orbit a second hemisphere opens under the reactor.
 for(let i=0,n=count(420);i<n;i++){
    const d=direction(i,n);
    if(!space&&d.y<0)d.y*=-.58;
    const hot=i%4===0;
    if(i%5===1)d.y*=.14;
    d.z*=.66;
    const life=hot?r(1.07,1.81):r(.33,1.16);
    star(zero,d.multiplyScalar(r(21,57)),ignition+r(-.01,.098),life,r(1.35,2.35),
        hot?r(.32,.75):r(.06,.38),hot?r(.051,.103):r(.012,.042),
        hot?0xffab2b:0xff7615,i%4===3?0xff2404:ember,r(9,22),hot?.25:.54,hot?2.36:1.37)
 }
 // Staggered shells in cyan, rose, violet, amber and a gold crown. Each
 // one is carried from the wreck to its burst centre by a visible comet.
 const bouquets=space?[
    [-14,6,-3,.39,7.4,0x08e8ff], [13,-4,2,.54,7.7,0xff1266],
    [11,8,-4,.72,8.2,0x7452ff], [-9,-7,2,.85,6,0xff6220],
    [.1,4,-2,1.06,10.4,0xffbc40]
 ]:[
    [-14.1,10,-3,.39,7.5,0x08f6ed], [15.4,7.25,1,.56,8.4,0xff0962],
    [8,14.2,-4,.76,7.1,0x8851ff], [-18,4,1,.9,6.4,0xff5e17],
    [-3,12,-2,1.04,10.3,0xffbd3e]
 ];
 for(const [index,[x,y,z,flight,radius,color]] of bouquets.entries()){
    const p=V(x,y,z),at=ignition+flight,flightTime=.78*flight,start=at-flightTime;
    const speed=p.clone();if(!space)speed.y+=.5*10*flightTime*flightTime;
    star(zero,speed.divideScalar(travel(flightTime,.69)),start,flightTime+.034,.69,.29,.138,ivory,color,10,0,3.5);
    const carrier=stars.at(-1);
    const last=index===bouquets.length-1;
    shells.push({p,at,color,radius,carrier});
    for(let i=0,n=count(last?205:125);i<n;i++){
       const inner=i%5===0;
       const dir=direction(i,n,.13);
       // A band of stars sits in a tilted equatorial plane.
       if(i%6===1){
          const a=TAU*i/n;
          dir.set(Math.cos(a),Math.sin(a),.16*Math.sin(a*2)).normalize();
       }else dir.z*=.87;
       const drag=r(1.55,2.14),life=r(.93,1.37)+(last?.39:0);
       const v=dir.multiplyScalar((inner?.48:1)*r(.88,1.12)*radius/travel(.8,drag));
       const c=inner?ivory:color;
       star(p,v,at+r(0,.036),life,drag,r(.26,.635),r(.029,.074),c,
           inner?champagne:last?0xff5616:index===0?0x3092ff:index===1?0xfe279f:color,5.95,.32,r(1.6,3.7));
       // A few stars crack into clusters of independent sparks in flight.
       if(i%3===0){
          const split=r(.26,.46),tip=p.clone().addScaledVector(v,travel(split,drag));
          if(!space)tip.y-=3.35*split*split;
          for(let j=0;j<5;j++){
             const drift=v.clone().multiplyScalar(Math.exp(-drag*split)*.63);
             if(!space)drift.y-=6.7*split;
             drift.addScaledVector(direction(j,5,2),r(1.4,5.42));
             star(tip,drift,at+split,r(.39,.87)+(last?.42:0),1.8,.081,r(.015,.052),j%2?ivory:c,c,8,1,r(1.57,4.11))
          }
       }
    }
 }
 return {stars,shells}
}


// One instanced draw for thousands of ribbons and their scintillating heads.
// Strip width is measured perpendicular to its tangent in camera space.
const starVS=`
attribute vec3 launch, velocity, startColor, endColor;
attribute vec4 clockData, shape;
attribute float jitter;
uniform float clock, floorY;
varying vec3 light;
varying vec2 uv0;
varying float isHead, sparkle;
void main(){
  float t=clock-clockData.x;
  if(t<0. || t>clockData.y){
    gl_Position=vec4(3.,3.,3.,1.);
    return;
  }
  float age=t/clockData.y;
  isHead=position.z;
  uv0=position.xy;
  float tail=isHead>.5?0.:uv0.y;
  float a=t-min(t,clockData.w)*tail;
  float k=clockData.z, decay=exp(-k*a);
  vec3 p=launch+velocity*((1.-decay)/k);
  p.y-=.5*shape.y*a*a;
  vec3 tangent=velocity*decay-vec3(0.,shape.y*a,0.);
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vec3 d=mat3(modelViewMatrix)*tangent;
  vec2 slope=d.xy*eye.z-eye.xy*d.z;
  vec2 across=normalize(vec2(-slope.y,slope.x)+vec2(.00001,0.));
  float fade=(1.-smoothstep(.53,1.,age))*smoothstep(floorY-.17,floorY+.2,p.y);
  float width=max(shape.x*(1.-.58*age),-.00064*eye.z);
  float noise=sin(37.*t+jitter)*sin(24.9*t+11.*jitter);
  sparkle=mix(1.,.22+2.5*pow(max(0.,noise),2.),shape.z);
  if(isHead>.5){
     eye.xy+=uv0*max(width*5.3,-eye.z*.00345);
  }else{
     eye.xy+=across*uv0.x*width*1.67*(1.-.69*tail);
  }
  vec3 color=mix(startColor,endColor,smoothstep(.08,.95,age+.41*tail));
  light=color*shape.w*fade*mix(1.,sparkle,shape.z);
  gl_Position=projectionMatrix*eye;
}`;
const starFS=`
varying vec3 light;
varying vec2 uv0;
varying float isHead, sparkle;
void main(){
  vec3 color;
  if(isHead>.5){
    float d=dot(uv0,uv0);
    float rays=max(0.,1.-sqrt(d))*exp(-37.*min(abs(uv0.x),abs(uv0.y)));
    color=light*(.54*exp(-4.8*d)+2.14*exp(-44.*d)+rays*.34*sparkle);
    color+=vec3(1.,.91,.68)*dot(light,vec3(.425))*exp(-84.*d);
  }else{
    float x=abs(uv0.x),fade=1.-uv0.y;
    float fibre=.98+.20*sin(uv0.y*36.)*uv0.y;
    color=light*fade*fade*(.38*exp(-3.2*x*x)+2.*exp(-27.*x*x))*fibre;
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function fireworks(plan,clock,floorY,quality){
 const g=new T.InstancedBufferGeometry(),pos=[],idx=[];
 const sections=quality===0?8:16;
 for(let j=0;j<=sections;j++){
    pos.push(-1,j/sections,0,1,j/sections,0);
    if(j)idx.push(j*2-2,j*2-1,j*2,j*2,j*2-1,j*2+1)
 }
 const head=pos.length/3;
 pos.push(-1,-1,1,1,-1,1,-1,1,1,1,1,1);
 idx.push(head,head+1,head+2,head+2,head+1,head+3);
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
 const {stars}=plan;
 g.instanceCount=stars.length;
 function attr(name,n,read){
    const arr=new Float32Array(stars.length*n);
    stars.forEach((s,i)=>arr.set(read(s),n*i));
    g.setAttribute(name,new T.InstancedBufferAttribute(arr,n))
 }
 const color=new T.Color();
 attr('launch',3,s=>s.p.toArray());attr('velocity',3,s=>s.v.toArray());
 attr('startColor',3,s=>color.setHex(s.color).toArray());attr('endColor',3,s=>color.setHex(s.tint).toArray());
 attr('jitter',1,s=>[s.seed]);
 attr('clockData',4,s=>[s.when,s.life,s.drag,s.tail]);
 attr('shape',4,s=>[s.width,s.gravity,s.glitter,s.light]);
 const mesh=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
    uniforms:{clock,floorY:{value:floorY}},vertexShader:starVS,fragmentShader:starFS
 }));
 mesh.frustumCulled=false;mesh.renderOrder=14;
 return mesh
}
