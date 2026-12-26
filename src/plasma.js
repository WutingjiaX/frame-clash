import {T,rng} from './common.js';
import {ignition} from './fireworks.js';

// Tileable, trilinearly filtered density. The GPU integrates hot gas along
// each camera ray in world space, so the explosion holds up during the orbit.
function field(){
 const size=32,rand=rng(98254),data=new Uint8Array(size**3);
 for(let i=0;i<data.length;i++)data[i]=rand()*256;
 const tex=new T.Data3DTexture(data,size,size,size);
 tex.format=T.RedFormat;tex.type=T.UnsignedByteType;
 tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;tex.minFilter=tex.magFilter=T.LinearFilter;
 tex.unpackAlignment=1;tex.needsUpdate=true;
 return tex
}
const gasVS=`
varying vec2 screen;
varying vec3 rightAxis,upAxis,viewAxis;
void main(){
 screen=uv*2.-1.;
 rightAxis=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
 upAxis=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
 viewAxis=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const gasFS=`
precision highp sampler3D;
uniform sampler3D density;
uniform float clock, lift;
varying vec2 screen;
varying vec3 rightAxis,upAxis,viewAxis;
float noise(vec3 p){return texture(density,p/32.).r;}
void main(){
  float r2=dot(screen,screen);
  if(r2>1.) discard;
  float t=max(0.,clock-IGNITE);
  vec3 axis=rightAxis*screen.x+upAxis*screen.y;
  float span=sqrt(1.-r2);
  float dx=2.*span/float(STEPS);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec3 p=axis+viewAxis*(span-dx*jitter);
  vec3 lit=vec3(0.);
  float through=1.;
  float cool=.32*(1.-exp(-t*6.5))+.68*smoothstep(.35,1.57,t);
  for(int j=0;j<STEPS;j++){
    float r=length(p);
    vec3 q=p*(3.7+1.4*t)-vec3(1.26,t*1.65*lift,2.1);
    q.y+=t*.53*cos(q.x*2.2+q.z);
    q.xz*=1.+.28*sin(p.y*4.+t*3.);
    float swell=noise(q+t*.33);
    float billow=.52*swell+.29*noise(2.45*q+swell*1.42-t*.86)
               +.135*noise(q*5.47+t*.65)+.055*noise(q*13.65);
    float local=.65-r+(billow-.5)*.95;
    float cloud=smoothstep(-.09,.105,local);
    if(cloud>.002){
       float heat=1.02-r+1.05*(billow-.5)+.39*(swell-.49)-cool*.75;
       float opacity=(1.-exp(-dx*cloud*(3.7+3.8*cool)));
       vec3 color=mix(vec3(.019,.023,.04),vec3(.23,.059,.018),smoothstep(-.14,.14,heat));
       color=mix(color,vec3(2.35,.128,.009),smoothstep(.09,.32,heat));
       color=mix(color,vec3(4.45,.96,.014),smoothstep(.29,.56,heat));
       color=mix(color,vec3(5.4,3.48,1.25),smoothstep(.49,.88,heat));
       color+=vec3(1.,.34,.048)*(.44+.56*billow)*exp(-6.*r)*3.2;
       color+=vec3(.056,.071,.112)*max(0.,p.y+.05)*cool;
       lit+=color*through*opacity;
       through*=1.-opacity;
       if(through<.016)break;
    }
    p-=viewAxis*dx;
  }
  float alpha=1.-through;
  gl_FragColor=vec4(lit/max(.001,alpha),alpha*(1.-smoothstep(.95,2.24,t)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function plasma(clock,quality,space){
 const texture=field();
 const material=new T.ShaderMaterial({
    defines:{STEPS:[12,21,30][quality],IGNITE:ignition},
    uniforms:{clock,density:{value:texture},lift:{value:space?.2:1}},
    transparent:true,depthWrite:false,vertexShader:gasVS,fragmentShader:gasFS
 });
 material.addEventListener('dispose',()=>texture.dispose());
 const cloud=new T.Mesh(new T.PlaneGeometry(2,2),material);
 cloud.renderOrder=12;
 return cloud
}

// Let the stage fall into shadow as exposure follows the reactor, then
// reveal the surrounding arena again through the last falling embers.
export function exposure(clock){
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,uniforms:{clock},
    vertexShader:`varying vec2 p;
    void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}`,
    fragmentShader:`varying vec2 p;uniform float clock;
    void main(){
       float vignette=smoothstep(.04,1.4,dot(p,p));
       float eclipse=smoothstep(.08,.47,clock)*(1.-smoothstep(2.08,3.12,clock)*.43);
       float shade=mix(.16+.47*vignette,.93+.063*vignette,eclipse);
       vec3 blue=mix(vec3(.004,.009,.027),vec3(.001,.003,.009),vignette);
       gl_FragColor=vec4(blue,shade);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
    }`
 }));
 mesh.frustumCulled=false;mesh.renderOrder=8;
 return mesh
}

// Tapered shafts radiating from the model-space chest, depth tested against
// the pose so only light leaving the gaps between opaque plates reaches us.
export function vents(clock,rand){
 const p=[],idx=[],uv=[],params=[];
 for(let i=0;i<34;i++){
    const a=i*2.399963,z=rand()*1.34-.39,length=4.9+rand()*10.6;
    const width=i%4===0?.41+rand()*.28:.036+rand()*.188;
    const at=.018+rand()*.305;
    for(const x of [-1,1])for(const y of [0,1]){
       p.push(Math.cos(a),Math.sin(a),z);uv.push(x,y);
       params.push(length,width,at)
    }
    const k=i*4;idx.push(k,k+1,k+2,k+2,k+1,k+3)
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('beam',new T.Float32BufferAttribute(params,3));g.setIndex(idx);
 const m=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`attribute vec3 beam;
    uniform float clock;
    varying vec2 at;
    varying float light;
    void main(){
       at=uv;
       float t=smoothstep(beam.z,beam.z+.17,clock);
       float spread=.92+.08*cos(beam.x+clock*33.);
       light=t*spread;
       vec3 dir=mat3(modelViewMatrix)*normalize(position);
       vec3 eye=modelViewMatrix[3].xyz+dir*uv.y*t*beam.x*spread;
       eye.xy+=normalize(vec2(-dir.y,dir.x))*uv.x*beam.y*(.12+2.55*uv.y);
       gl_Position=projectionMatrix*vec4(eye,1.);
    }`,
    fragmentShader:`varying vec2 at;
    varying float light;
    void main(){
       float d=abs(at.x);
       vec3 heat=vec3(1.3,.28,.027)*exp(-2.98*d*d)+vec3(1.,.65,.23)*2.1*exp(-28.*d*d);
       float fade=(1.-smoothstep(.03,.98,at.y))*light;
       gl_FragColor=vec4(heat*fade*fade,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
    }`
 });
 const ray=new T.Mesh(g,m);ray.frustumCulled=false;ray.renderOrder=11;
 return ray
}
