import {T} from './common.js';

// One instanced quad per ray, fleck or optical pulse. The endpoints live in
// world space so reflected cameras get their own perspective and depth.
const attributes=`
attribute vec4 startRadius,endKind,tintPower,timing;
uniform float pixel;
varying vec4 ink,phase;
`;
export const depth=`
uniform sampler2D sceneDepth;
uniform vec2 invSize;
bool hidden(float z){
  if(invSize.x==0.)return false;
  return z>texture2D(sceneDepth,gl_FragCoord.xy*invSize).r+.0000006;
}
`;
const output=`
 #ifdef TONE_MAPPING
   // Direct-to-canvas mode blends in display space, with no HDR resolve.
   float energy=max(rgb.r,max(rgb.g,rgb.b));
   gl_FragColor=vec4(rgb*.56,1.);
 #else
   gl_FragColor=vec4(rgb,heatHaze);
 #endif
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #ifdef TONE_MAPPING
   gl_FragColor.rgb*=smoothstep(0.,.68,energy)*(.64+.36*smoothstep(.55,2.48,energy));
 #endif
`;
const segment=`
varying vec4 origin,span;
varying vec3 sight;
varying float profile;
`;
const beamVS=attributes+segment+`
void main(){
  vec3 a=(viewMatrix*vec4(startRadius.xyz,1.)).xyz;
  vec3 b=(viewMatrix*vec4(endKind.xyz,1.)).xyz;
  origin=vec4(a,startRadius.w);
  vec3 d=b-a;
  float extent=max(length(d),.0001);
  span=vec4(d/extent,extent);
  profile=endKind.w;
  ink=tintPower;phase=timing;
  if(min(a.z,b.z)>-.17){gl_Position=vec4(2.,2.,2.,1.);return;}
  if(a.z>-.17)a=mix(a,b,(-.17-a.z)/(b.z-a.z));
  if(b.z>-.17)b=mix(b,a,(-.17-b.z)/(a.z-b.z));
  vec2 pa=a.xy/-a.z,pb=b.xy/-b.z;
  vec2 dir=(pb-pa);
  dir=length(dir)<.00001?vec2(1.,0.):normalize(dir);
  vec2 side=vec2(-dir.y,dir.x);
  float z=-mix(a.z,b.z,position.x);
  float r=max(3.35*startRadius.w/z,2.7*pixel)+1.3*pixel;
  vec2 p=mix(pa,pb,position.x)+(side*position.y+dir*(position.x*2.-1.))*r;
  sight=vec3(p,-1.);
  vec4 clip=projectionMatrix*vec4(sight,1.);
  gl_Position=vec4(clip.xy,0.,1.);
}`;
const beamFS=segment+depth+`
uniform mat4 projectionMatrix;
uniform float pixel;
varying vec4 ink,phase;
float gauss(float x){return exp2(-1.443*x*x);}
float hash(float v){return fract(sin(mod(v,8192.)*13.751)*813.374);}
float noise(float p){
  float i=floor(p),u=fract(p);
  return mix(hash(i),hash(i+1.),u*u*(3.-2.*u));
}
void main(){
  // Shortest distance between the camera ray and the finite segment.
  // Use full projection for the oblique clipping plane of the wet deck.
  vec3 eye=normalize(sight),n=span.xyz,a=origin.xyz;
  vec3 crossRay=cross(eye,n);
  float s=clamp(dot(cross(a,eye),crossRay)/max(dot(crossRay,crossRay),.00000001),0.,span.w);
  vec3 p=a+n*s;
  float z=-p.z;
  if(z<.17)discard;
  vec3 foot=p-eye*dot(eye,p);
  float px=z*pixel,w=origin.w;
  float y=length(foot);
  if(y>3.3*w+2.4*px)discard;
  vec4 clip=projectionMatrix*vec4(p,1.);
  if(abs(clip.z)>clip.w)discard;
  gl_FragDepth=.5+.5*clip.z/clip.w;
  if(hidden(gl_FragDepth))discard;
  float u=s/span.w,age=phase.x,t=phase.y,seed=phase.z,force=phase.w;
  if(profile>9.5){
    // Calidus (10) has a cold, white-hot spine inside a scarlet envelope.
    // Xiphias (11) uses a pulsing yellow core inside the forked discharge.
    bool plasma=profile<10.5;
    float flow=s*1.3-44.*t+seed;
    float radius=w*(plasma?1.+.044*sin(flow)+.06*noise(flow*.5):.86);
    float r=y/max(radius,px);
    float aa=max(.035,px/max(radius,.001));
    float fill=min(1.,radius/px);
    float body=1.-smoothstep(.81-aa,.91+aa,r);
    float core=gauss(r/(plasma?.197+.24*aa:.28+.25*aa));
    float halo=gauss(r*1.04)+.21*gauss(r*.6);
    vec3 rgb;
    if(plasma){
       float inner=1.-smoothstep(.35-aa*.32,.46+aa*.32,r);
       float edge=gauss((r-.78)*4.8);
       rgb=ink.rgb*(body*(1.-inner)*1.63+halo*.45+edge*.79);
       rgb+=vec3(.015,.43,1.)*inner*1.36+vec3(2.87)*core;
       rgb*=1.+.09*sin(flow)+.14*force;
    }else{
       float flicker=.85+.37*noise(flow*1.83)+.21*sin(flow*1.97);
       rgb=(vec3(1.,.68,.005)*(body*1.71+halo*.85)+vec3(2.,1.84,.38)*core)*flicker;
    }
    rgb*=fill*ink.w*smoothstep(.17,.78,z)*(1.-smoothstep(2.45,3.3,r));
    float heatHaze=plasma?.48*ink.w*gauss((r-1.)*1.9):0.;
    `+output+`
    // Plasma is composited after the other emitters. Attenuate only inside
    // the barrel of the beam, leaving the outer halo additive.
    if(plasma)gl_FragColor.a=body*fill*min(1.,ink.w*1.23)*smoothstep(.17,.78,z);
    return;
  }
  if(profile>8.5){
    // Premultiplied absorption, drawn after the additive shell and sparks.
    // Dark centre survives bright maps as well as overlapping twin beams.
    float flow=s*1.9-25.*t+seed;
    float r=y/max(w,1.25*px);
    float width=.61+.065*sin(flow*.58)+.048*noise(flow*2.);
    float edge=max(.04,px/w);
    float shadow=1.-smoothstep(width-edge,width+edge,r);
    float ring=gauss((r-width-.084)*7.);
    float red=gauss((r-.97)*2.18);
    float opacity=clamp(shadow+.87*ring+.69*red,0.,1.)*ink.a;
    vec3 mantle=vec3(.44,.001,.007)*red+vec3(1.56,.009,.016)*ring;
    float filament=gauss((r-.37-.078*sin(flow*.57))*28.);
    vec3 coreInk=vec3(.002+.023*filament+.011*r,.0001,.0004);
    gl_FragColor=vec4((coreInk+mantle*(1.-shadow))*opacity,opacity);
    #ifndef TONE_MAPPING
      // In the floating-point emission target, negative blue records
      // extinction. Alpha already carries heat distortion.
      gl_FragColor.b=-opacity*shadow;
    #endif
    return;
  }
  float onAxis=length(crossRay);
  float dir=dot(foot,crossRay)<0.?-1.:1.;
  bool bolt=profile<.5,needle=profile>.5&&profile<1.5;
  bool cannon=profile>2.5&&profile<3.5,warp=profile>3.5&&profile<4.5;
  bool tracer=profile>4.5&&profile<5.5;
  bool cord=profile>5.5,wake=profile>6.5&&profile<7.5;
  float center=s/max(.2,w);
  float stream=s-t*(cannon?61.:87.)+seed;
  float swell=1.,crest=0.,skin=0.,braid=0.;
  float k=1.;
  if(bolt||tracer){
    // A sharply tapered jet with the highest density behind the bow.
    k=smoothstep(.0,.49,u)*.75+.25;
    swell=.16+.84*pow(u,.81)+.28*gauss((u-.90)*12.);
    crest=.59*gauss((u-.89)*10.);
  }else if(profile>7.5){
    // Moving sight marks read separately from the instantaneous hit.
    float phaseMark=fract(s*.41-t*2.77);
    k=.18+.82*smoothstep(.2,.47,phaseMark)*(1.-smoothstep(.71,1.,phaseMark));
    swell=.86;
  }else if(wake){
    k=(.16+.84*u)*smoothstep(.0,.09,u);
    swell=.69+.18*sin(s*1.8-t*48.)+.22*u;
  }else if(!cord){
    float speed=cannon?118.:needle?358.:246.;
    float along=stream*(cannon?.66:1.7);
    float rough=noise(along+dir*5.)*.62+noise(along*2.65+seed)*.27+noise(along*7.2)*.11-.5;
    float head=1.-abs(fract((s-t*speed)/(cannon?28.:21.)+.5)-.5)*2.;
    crest=pow(head,5.)*.4+.35*gauss((u-age*1.53)*7.);
    float entrance=exp(-s/max(1.,w*2.5));
    swell=1.+rough*(cannon?.42:.24)+crest*.29+entrance*.19;
    if(!cannon)k*=1.-.36*smoothstep(.22,.94,age)*smoothstep(.55,1.,u);
    if(cannon||warp){
       // Two counter-wound filaments moving in the corona, different pitches.
       float x=dir*y/w;
       float bend=rough*.34*(cannon?1.:.56);
       float p0=s*(warp?.85:.56)-t*19.+seed,p1=-s*.92+t*34.+seed;
       float strand=max(.035,px/w*.66);
       float reach=(cannon?1.06:1.28)+.28*sin(s*.68-t*11.);
       float rim=sin(p0)*reach+bend;
       braid=gauss((x-rim)/strand)*(.36+.28*cos(p0));
       braid+=gauss((x+rim)/strand)*(.36-.28*cos(p0));
       braid+=gauss((x-1.39*sin(p1)-bend)/strand)*.26;
       braid*=smoothstep(.09,.33,onAxis)*smoothstep(.01,.12,u)*(1.-smoothstep(.93,1.,u));
       skin=(.1+.18*rough)*gauss((abs(x)-1.22-bend)*4.);
       swell*=.90+.16*sin(center*.93-t*13.)+.12*force;
    }
  }
  float radius=w*swell;
  float core=radius*(needle?.215:cannon?.175:warp?.131:.175);
  float thick=sqrt(core*core+px*px*.39);
  float fill=min(1.,w/(px*.95));
  float antialias=min(1.,core/(thick*.81));
  float fire=gauss(y/thick);
  float v=y/max(radius,px*.95);
  vec3 hue=ink.rgb;
  vec3 hot=mix(hue,sqrt(hue),.66);
  float veil=gauss(v*.78)*.46+gauss(v*.47)*.09;
  if(cannon||warp){
    float ribbon=dir*y/w;
    float flow=s*(cannon?.48:.92)-t*24.+seed;
    float ripple=.48*noise(flow*1.4+ribbon*3.)+.28*noise(flow*3.+ribbon*9.)+.24*noise(flow*6.+ribbon*23.);
    float flare=gauss((v-.82-.22*sin(flow+.8*ribbon))*3.9);
    float arc=gauss((v-.67-.32*sin(flow+.91*ribbon)-ripple*.26)*17.);
    float eddy=gauss((v-1.43-ripple*.63+.16*sin(flow*1.8+ribbon))*9.);
    veil=veil*(.51+ripple*.79)+flare*ripple*.48;
    skin+=.78*eddy*ripple+arc*.98;
    braid+=.57*arc+.16*eddy;
  }
  float tube=gauss(v*1.57);
  float pulse=1.+crest+.12*force;
  // The hot core is narrow enough that the coloured mantle survives bloom.
  vec3 rgb=hue*((veil+skin)*1.29+tube*.91)*fill;
  rgb+=hot*(.93*tube*fill+braid*.97);
  rgb+=(vec3(1.)*.88+.37*hot)*(fire*antialias*(needle?3.2:2.73)+braid*.32);
  rgb*=ink.w*k*pulse*smoothstep(.17,.78,z);
  rgb*=1.-smoothstep(2.45,3.3,v);
  float heatHaze=(cannon?.84:warp?.56:needle||cord?0.:.17)*ink.a*gauss((v-1.02)*1.67);
  `+output+`
}`;

// Short streaks use a cheaper path. Width stays sub-pixel filtered at range,
// and the head remains defined when looking straight down the particle path.
const sparkVS=attributes+`
varying vec2 cell;
varying float aspect;
void main(){
  vec3 a=(viewMatrix*vec4(startRadius.xyz,1.)).xyz;
  vec3 b=(viewMatrix*vec4(endKind.xyz,1.)).xyz;
  if(min(a.z,b.z)>-.17){gl_Position=vec4(2.,2.,2.,1.);return;}
  if(a.z>-.17)a=mix(a,b,(-.17-a.z)/(b.z-a.z));
  if(b.z>-.17)b=mix(b,a,(-.17-b.z)/(a.z-b.z));
  vec2 delta=b.xy/-b.z-a.xy/-a.z;
  float d=length(delta);
  vec2 n=d>.00001?delta/d:vec2(1.,0.);
  vec3 p=mix(a,b,position.x);
  float px=max(.00001,-p.z*pixel);
  float w=max(startRadius.w,.52*px);
  aspect=clamp(d*(-p.z)/w,.01,500.);
  float cap=(position.x*2.-1.)*2.8;
  cell=vec2(position.x*aspect+cap,position.y*2.8);
  p.xy+=w*(n*cap+vec2(-n.y,n.x)*cell.y);
  gl_Position=projectionMatrix*vec4(p,1.);
  ink=tintPower;
  ink.w*=min(1.,startRadius.w/(px*.57));
  phase=vec4(endKind.w,0.,0.,0.);
}`;
const sparkFS=depth+`
varying vec2 cell;
varying vec4 ink,phase;
varying float aspect;
void main(){
  if(hidden(gl_FragCoord.z))discard;
  float heatHaze=0.;
  float t=clamp(cell.x/aspect,0.,1.);
  float tail=mix(.19+.81*t,1.,phase.x);
  vec2 r=vec2(cell.x-clamp(cell.x,0.,aspect),cell.y);
  float d=dot(r,r);
  float core=exp2(-2.22*d/(.45+.55*tail));
  float glow=exp2(-.69*d);
  vec3 rgb=(ink.rgb*(glow+core*1.77)+core*core*.51)*ink.a*tail;
  `+output+`
}`;

const flareVS=attributes+`
varying vec2 cell;
void main(){
  vec3 p=(viewMatrix*vec4(startRadius.xyz,1.)).xyz;
  cell=vec2(position.x*2.-1.,position.y);
  ink=tintPower;phase=vec4(timing.xyz,endKind.w);
  if(endKind.w>2.5){
     // Real expanding annulus perpendicular to the weapon axis.
     vec3 n=endKind.xyz;
     vec3 x=normalize(cross(n,abs(n.y)>.93?vec3(1.,0.,0.):vec3(0.,1.,0.)));
     vec3 y=cross(n,x);
     p+=(viewMatrix*vec4((x*cell.x+y*cell.y)*startRadius.w,0.)).xyz;
  }else{
     p.xy+=cell*startRadius.w;
     ink.w*=smoothstep(.44,2.8,-p.z);
  }
  gl_Position=projectionMatrix*vec4(p,1.);
}`;
const flareFS=depth+`
varying vec2 cell;
varying vec4 ink,phase;
void main(){
  if(hidden(gl_FragCoord.z))discard;
  float heatHaze=0.;
  vec2 q=cell;
  float r=length(q);
  if(r>=1.)discard;
  float ang=atan(q.y,q.x+.00001);
  float age=phase.x,seed=phase.z;
  vec3 rgb;
  if(phase.w>3.5){
    // The leading edge refracts the background. An imperfect secondary
    // crest breaks up into a few glowing segments as the wave dissipates.
    float wave=sin(ang*7.+seed+age*2.);
    float folds=sin(ang*13.-seed+age*6.)+.61*cos(ang*23.+seed-age*9.);
    float dr=r-.78-(.012*wave+.007*folds)*(.66+age);
    float aa=max(.009,fwidth(r));
    float front=exp2(-abs(dr)/aa);
    float wisp=exp2(-abs(dr+.081+wave*.04+folds*.011)/(aa*1.74));
    float cloud=exp2(-abs(dr+.03)*16.);
    float gain=.56+.22*wave+.26*folds;
    rgb=ink.rgb*(front*1.36+wisp*.45+cloud*.28)+vec3(front*.38);
    rgb*=max(0.,gain);
    heatHaze=ink.a*(cloud+.5*front);
  }else if(phase.w>2.5){
    float radius=.78+.008*sin(ang*8.+phase.y*5.);
    float aa=max(.003,fwidth(r));
    float variation=.535+.29*sin(ang*5.+seed)+.15*sin(ang*12.-phase.y*5.);
    float x=(r-radius)/max(.014,aa);
    float front=exp2(-x*x);
    float edge=exp2(-abs(x)*.23);
    rgb=(ink.rgb*(.38*edge+front*1.37)+vec3(.35*front))*variation;
    heatHaze=edge*ink.a;
  }else{
    float contact=step(.5,phase.w);
    float heat=exp2(-r*r*138.);
    float cloud=exp2(-r*r*11.)*.35+exp2(-r*13.);
    float spikes=0.;
    for(int i=0;i<4;i++){
       float k=float(i);
       float az=ang-(.81*k+seed*.29);
       float d=abs(sin(az))*r;
       spikes+=exp2(-d*(196.+k*42.))*exp2(-r*(3.+k))*(.65+.4*sin(az+seed));
    }
    float line=exp2(-abs(q.y)*137.-abs(q.x)*3.1);
    float ring=exp2(-abs(r-.31)*65.);
    float lens=phase.w>1.5?.3:1.;
    rgb=ink.rgb*(cloud+.46*ring*(1.-age)*lens+spikes*lens+line*.85);
    rgb+=mix(ink.rgb,vec3(1.),.56)*(heat*2.7+line*.84+spikes*.66*lens);
    rgb+=vec3(1.,.89,.74)*heat*heat*1.61*contact;
    heatHaze=(cloud+ring)*ink.a*lens;
  }
  rgb*=ink.a*(1.-smoothstep(.7,1.,r));
  `+output+`
}`;

// A single dynamic interleaved buffer per pass. setDrawRange on a shared
// mesh would affect other cameras, so only the instance count is changed.
class LightBatch{
 constructor(root,count,order,vertexShader,fragmentShader,name){
    this.count=0;this.dropped=0;this.capacity=count;
    const geo=new T.InstancedBufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3));
    geo.setIndex([0,1,2,0,2,3]);
    this.data=new Float32Array(16*count);
    this.instances=new T.InstancedInterleavedBuffer(this.data,16,1).setUsage(T.DynamicDrawUsage);
    ['startRadius','endKind','tintPower','timing'].forEach((key,i)=>geo.setAttribute(key,new T.InterleavedBufferAttribute(this.instances,4,4*i)));
    const uniforms={pixel:{value:.001},sceneDepth:{value:null},invSize:{value:new T.Vector2()}};
    const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,blending:T.CustomBlending,
       blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
       transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,forceSinglePass:true});
    const m=this.mesh=new T.Mesh(geo,mat);
    m.name=name;m.frustumCulled=false;m.renderOrder=order;m.visible=false;
    m.onBeforeRender=(renderer,scene,camera)=>{
       const height=renderer.getRenderTarget()?.height||renderer.domElement.height;
       uniforms.pixel.value=2/(height*camera.projectionMatrix.elements[5])
    };
    root.add(m)
 }
 depth(target){
    const uniforms=this.mesh.material.uniforms;
    uniforms.sceneDepth.value=target?.depthTexture||null;
    if(target)uniforms.invSize.value.set(1/target.width,1/target.height);
    else uniforms.invSize.value.set(0,0)
 }
 put(a,b,radius,kind,tint,gain,age=0,time=0,seed=0,power=0){
    if(gain<.002||radius<=0)return false;
    if(this.count===this.capacity){this.dropped++;return false}
    const i=this.count++*16,d=this.data;
    d[i]=a.x;d[i+1]=a.y;d[i+2]=a.z;d[i+3]=radius;
    d[i+4]=b.x;d[i+5]=b.y;d[i+6]=b.z;d[i+7]=kind;
    d[i+8]=tint.r;d[i+9]=tint.g;d[i+10]=tint.b;d[i+11]=gain;
    d[i+12]=age;d[i+13]=time;d[i+14]=seed;d[i+15]=power;
    return true
 }
 flush(){
    const m=this.mesh,s=this.instances,n=this.count;
    m.geometry.instanceCount=n;
    m.visible=n>0;
    if(m.visible){
       s.clearUpdateRanges();s.addUpdateRange(0,n*16);s.needsUpdate=true
    }
    this.count=0;this.dropped=0;return n
 }
}

export function batches(root){
 const umbra=new LightBatch(root,80,8,beamVS,beamFS,'Energy · absorption');
 umbra.mesh.material.blendDst=T.OneMinusSrcAlphaFactor;
 umbra.mesh.material.blendSrcAlpha=T.ZeroFactor;
 umbra.mesh.material.blendDstAlpha=T.OneFactor;
 return {umbra,
   rays:new LightBatch(root,384,5,beamVS,beamFS,'Energy · channels'),
   sparks:new LightBatch(root,4096,6,sparkVS,sparkFS,'Energy · ions'),
   flares:new LightBatch(root,256,7,flareVS,flareFS,'Energy · pulses')
 }
}
