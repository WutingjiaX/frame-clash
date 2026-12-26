import { cloudLayer } from './clouds.js';
import { T, PI, rng, arenas } from '../common.js';
import { orbitSky } from './orbitSky.js';

let noise;
export function getNoise() {
  if (noise) return noise;
  const rand = rng(7352),
    d = new Uint8Array(256 * 256);
  for (let i = 0; i < d.length; i++) d[i] = rand() * 256;
  noise = new T.DataTexture(d, 256, 256, T.RedFormat);
  noise.magFilter = noise.minFilter = T.LinearFilter;
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.needsUpdate = true;
  noise.userData.shared = true;
  return noise;
}
const noiseShader = `
uniform sampler2D uNoise;
uniform float uTime;
float n(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);return texture2D(uNoise,(i+f+.5)/256.).r;}
float fb(vec2 p){
 const mat2 m=mat2(1.61,1.28,-1.28,1.61);
 float f=.51*n(p);p=m*p;f+=.257*n(p);p=m*p;f+=.132*n(p);p=m*p;f+=.067*n(p);p=m*p;f+=.032*n(p);
 return f;
}
`;
export function skyMesh(idx, clock) {
  const cfg = arenas[idx];
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uTime: clock,
      uLean: { value: false },
      uVolume: { value: false },
      uEarthOrbit: { value: false },
      uNoise: { value: getNoise() },
      sunDir: { value: cfg.dir },
      horizon: { value: new T.Color(cfg.horizon) },
      zenith: { value: new T.Color(cfg.sky) },
      sunTint: { value: new T.Color(cfg.sun) }
    },
    defines: { STAGE: idx },
    vertexShader: `varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}`,
    fragmentShader:
      noiseShader +
      `
 uniform bool uLean;
 varying vec3 vDir;uniform vec3 sunDir,zenith,horizon,sunTint;
 #if STAGE==3
 ${orbitSky}
 #elif STAGE<2
 ${cloudLayer}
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
   if(uLean){
     vec2 uv=rd.xz*1.68/(elev+.08)+vec2(uTime*.012,0.);
     float h=fb(uv+vec2(4.,9.));
     float density=fb(uv*2.5+vec2(h*1.36,h*.8));
     float cover=smoothstep(.435,.665,.53*h+.47*density+(1.-elev)*.028);
     vec3 light=mix(horizon*.31,sunTint*.85,smoothstep(.24,.82,h+.27*density-.135*cover));
     col=mix(col,light,smoothstep(-.01,.15,rd.y)*cover);
   }else col=cloudLight(col,rd,mu);
  #endif
  col+=sunTint*(pow(mu,58.)*.31+pow(mu,410.)*.33+3.*smoothstep(.99934,.99957,mu));
  col=mix(horizon*.83,col,smoothstep(-.055,.06,rd.y));
  #endif
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`
  });
  // Late opaque pass. Opaque geometry can reject expensive sky fragments in
  // early depth testing. Transparent smoke and additive beams draw afterward.
  const sky = new T.Mesh(new T.SphereGeometry(1120, 40, 24), material);
  sky.frustumCulled = false;
  sky.renderOrder = 900;
  return sky;
}
export function oceanMesh(clock) {
  const mat = new T.ShaderMaterial({
    uniforms: { uTime: clock, uNoise: { value: getNoise() } },
    vertexShader: `varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
    fragmentShader:
      noiseShader +
      `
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
 }`
  });
  const m = new T.Mesh(new T.PlaneGeometry(2500, 2500), mat);
  m.rotation.x = -PI / 2;
  m.position.y = -6;
  return m;
}
