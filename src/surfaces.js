import {T,PI} from './common.js';

const noiseCode=`
 varying vec3 sPosition;
 varying vec3 sNormal;
 uniform sampler2D sNoise;
 float gridNoise(vec2 uv){vec2 i=floor(uv),f=fract(uv);f=f*f*(3.-2.*f);return texture2D(sNoise,(i+f+.5)/256.).r;}
 float ridged(vec2 uv){
    mat2 rot=mat2(1.67,1.16,-1.16,1.67);
    float h=.54*gridNoise(uv);
    uv=rot*uv+11.46;h+=.257*gridNoise(uv);
    uv=rot*uv;h+=.131*gridNoise(uv);
    uv=rot*uv;h+=.071*gridNoise(uv);
    return h;
 }
 float hash1(vec2 p){return texture2D(sNoise,(mod(p,256.)+.5)/256.).r;}
 float seam(float x,float lineW){
    float v=abs(fract(x+.5)-.5);float d=fwidth(x);
    return (1.-smoothstep(lineW,lineW+max(.001,d)*.88,v))*min(1.,lineW/max(d,.0001));
 }
`;
// Screen-space derivatives convert the existing procedural height field into
// a view-space normal. No tangent attribute, extra textures or tessellation.
// Fade out before a texel becomes smaller than the pixel footprint.
const relief=`
  vec3 dsX=dFdx(-vViewPosition),dsY=dFdy(-vViewPosition);
  vec3 dsU=cross(dsY,normal),dsV=cross(normal,dsX);
  float dsDet=dot(dsX,dsU);
  float dsNear=1.-smoothstep(.068,.53,max(length(dsX),length(dsY)));
  vec3 dsGradient=(dFdx(dsHeight)*dsU+dFdy(dsHeight)*dsV)*sign(dsDet);
  dsGradient/=max(max(abs(dsDet),1.e-7),1.66*length(dsGradient));
  normal=normalize(normal-dsNear*dsGradient);
`;
export function textureSurface(m,noise,mode,stage,mirror){
 const parent=m.onBeforeCompile;
 const id=mode+'-'+stage;
 m.customProgramCacheKey=()=>id;
 m.onBeforeCompile=(sh,renderer)=>{
   parent.call(m,sh,renderer);sh.uniforms.sNoise={value:noise};
   sh.vertexShader='varying vec3 sPosition;varying vec3 sNormal;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    mat4 objectMatrix=modelMatrix;
    #ifdef USE_INSTANCING
      objectMatrix*=instanceMatrix;
    #endif
    sPosition=(objectMatrix*vec4(position,1.)).xyz;sNormal=normalize(mat3(objectMatrix)*normal);`);
   let code='';
   if(mode==='stone'||mode==='hills'){
      code=`
       vec3 S=sPosition,N=normalize(sNormal);
       vec2 uv=vec2(S.x*.79+S.z*.72,S.y);
       float bulk=ridged(S.xz*.104+S.y*.079);
       float stone=ridged(uv*vec2(.38,.92)+bulk*.37);
       float cracks=ridged(uv*vec2(1.82,.483));
       float layers=S.y*.943+stone*.217+bulk*.645+.15*sin(uv.x*.47);
       float bed=fract(layers);
       float fracture=abs(fract(.263*uv.x+bulk*1.83+cracks*.24)-.5);
       float veins=1.-smoothstep(.002,.027,fracture);
       float shale=abs(stone-.48);
       float dsHeight=.24*stone+.12*cracks+.18*bulk-.039*veins-.049*smoothstep(.69,.97,bed);
       float strata=.813+.21*hash1(vec2(53.,floor(layers)))+.05*sin(layers*19.21);
       float warm=smoothstep(.21,.81,bulk*.8+stone*.51-.107);
       vec3 lit=diffuseColor.rgb*(.64+stone*.617+.21*bulk)*strata;
       lit*=.786+.25*cracks;
       lit*=1.-.245*smoothstep(.79,.97,bed)*(1.-abs(N.y));
       lit+=.025*vec3(.87,.56,.37)*smoothstep(.89,1.,bed);
       lit*=.72+.314*smoothstep(-.26,5.,S.y);
       diffuseColor.rgb=mix(lit,lit*vec3(1.36,1.24,1.15),warm*.763);
       diffuseColor.rgb*=.77+shale*1.08-veins*.34;
       diffuseColor.rgb*=mix(vec3(.78,.63,.56),vec3(1.),smoothstep(.03,3.8,S.y));
       ${mode==='hills'?'diffuseColor.rgb*=.756+.56*smoothstep(-10.,95.,S.y);':''}
      `
   }else if(mode==='ground'&&stage===1){
      code=`
        vec2 uv=sPosition.xz;
        float slope=ridged(uv*.061);
        float grain=ridged(uv*.524+slope);
        float wave=sin(.847*uv.x+uv.y*2.421+slope*6.84+grain);
        float dunes=pow(max(0.,wave),3.);
        vec2 scar=mat2(.897,.44,-.44,.897)*uv;
        float axle=abs(abs(scar.y-13.*sin(.042*scar.x)-4.)-2.36);
        float wheel=1.-smoothstep(.401,.92,axle+grain*.35);
        float tread=smoothstep(.144,.3,abs(fract(scar.x*2.64+axle*.51)-.5));
        float track=wheel*(.08+.45*tread)*(1.-smoothstep(.37,.72,grain));
        vec2 marks=mat2(.79,-.63,.63,.79)*uv;
        float hollow=abs(abs(marks.x-7.5*sin(.055*marks.y)+23.)-3.69);
        track+=.25*(1.-smoothstep(.53,1.13,hollow+grain*.38))*smoothstep(.33,.61,slope);
        float chips=step(.93,hash1(floor(uv*3.62)))*smoothstep(.33,.5,grain);
        float ripples=sin(uv.x*3.24+uv.y*10.85+slope*8.5+grain*3.71);
        float dsHeight=.19*slope+.105*grain+.051*dunes-.127*track+.027*chips+.008*ripples;
        float shade=.49+.67*slope+.32*grain+.12*dunes-track-chips*.14+.039*ripples;
        diffuseColor.rgb*=mix(vec3(1.07,.796,.62),vec3(1.43,1.125,.856),smoothstep(.34,.68,slope))*shade;
        float micro=1.-smoothstep(.027,.083,max(length(dFdx(uv)),length(dFdy(uv))));
        diffuseColor.rgb*=.958+.068*micro*(hash1(floor(uv*12.))-.5);
      `
   }else if(mode==='ground'){
      code=`
       vec2 uv=sPosition.xz;
       float grime=ridged(uv*.097+.17);
       float marks=ridged(uv*vec2(2.,.312));
       float pin=max(seam((uv.x-1.67)*.21,.005),seam(uv.y*.21,.005));
       float dsHeight=.009*marks+.007*grime-.018*pin;
       diffuseColor.rgb*=1.-.26*pin;
       diffuseColor.rgb*=.779+.285*grime+.138*marks;
       diffuseColor.rgb*=1.-.152*(1.-smoothstep(.0,.126,abs(uv.x-3.937)))*(1.-smoothstep(.35,.83,marks));
       ${stage===2?'diffuseColor.rgb*=vec3(.51,.601,.722);totalEmissiveRadiance+=vec3(.016,.041,.082)*pin*marks;':''}
      `
   }else{
      code=`
       vec3 S=sPosition,N=abs(sNormal);
       vec2 uv=N.y>.69?S.xz:vec2(N.x>.64?S.z:S.x,S.y);
       vec2 tile=uv/vec2(2.94,1.817);
       float panels=hash1(floor(tile));
       float detail=gridNoise(uv*vec2(1.9,.42));
       float edges=max(seam(tile.x,.006),seam(tile.y,.012));
       float grime=gridNoise(uv*.23);
       float dsHeight=.017*grime-.021*edges+.006*detail;
       float heightAO=smoothstep(-1.,2.,S.y);
       diffuseColor.rgb*=.687+.163*panels+.096*detail+.177*grime;
       diffuseColor.rgb*=1.-edges*.41;
       diffuseColor.rgb*=.64+.36*heightAO;
       if(N.y>.8)diffuseColor.rgb*=.886+.11*gridNoise(uv*.226);
      `
   }
   if(mode==='ground'&&stage===2){
     // Different anti-slip panels catch the floodlights at different angles.
     // Reuse the dirt and score fields, including on integrated GPUs.
     code+=`
       float plate=hash1(floor((uv-vec2(1.67,0.))*.21));
       float sheen=smoothstep(.27,.68,marks*.57+grime*.43+plate*.079);
       dsHeight*=.78-.45*sheen;
       diffuseColor.rgb*=(.95+.085*plate)*(1.-.22*sheen);
     `;
     sh.fragmentShader=sh.fragmentShader
       .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=.691-.276*sheen+.09*pin;')
       .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=.148+.11*sheen;')
       .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.directSpecular*=.46;');
   }else if(mode==='ground'&&stage===1){
     sh.fragmentShader=sh.fragmentShader
       .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=.88+.09*grain-.27*track;')
       .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=.015;');
   }
   if(mirror){
     Object.assign(sh.uniforms,mirror.uniforms);
     sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.directSpecular*=.17;');
     sh.fragmentShader='uniform mat4 deckMatrix;uniform sampler2D deckMirror;uniform float deckWet;\n'+sh.fragmentShader;
     code+=`
       float film=smoothstep(.30,.67,grime*.78+marks*.22);
       dsHeight*=1.-.72*film;
       diffuseColor.rgb*=.62-.36*film;
       vec4 Q=deckMatrix*vec4(sPosition,1.);
       vec2 puddle=Q.xy/max(.001,Q.w)*.5+.5;
       puddle+=vec2(marks-.5,gridNoise(uv*vec2(1.43,6.4))-.5)*vec2(.014,.039)*(1.3-film);
       vec3 ref=texture2D(deckMirror,clamp(puddle,vec2(.001),vec2(.999))).rgb;
       float fres=pow(1.-clamp(normalize(cameraPosition-sPosition).y,0.,1.),3.);
       totalEmissiveRadiance+=min(ref,vec3(4.))*deckWet*(.14+.51*fres)*(.19+.81*film);
     `;
     sh.fragmentShader=sh.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=.74-.37*film;');
   }
   sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief);
   sh.fragmentShader=noiseCode+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+code);
 };
 return m
}
const ao=new Map();
export function contact(mesh,cover){
  const margin=cover.kind===1?1.85:4.73;
  const w=cover.w+2*margin,d=cover.d+2*margin;
  const key=[w,d,cover.kind].join('-');
  let map=ao.get(key);
  if(!map){
     const cv=document.createElement('canvas');cv.width=cv.height=256;
     const c=cv.getContext('2d'),mx=margin/w*256,my=margin/d*256;
     for(let i=0;i<2;i++){
       c.shadowColor='rgba(4,13,26,.88)';c.shadowBlur=i?12:28;
       c.fillStyle=i?'#0d1116d4':'#14192298';
       c.fillRect(mx,my,256-2*mx,256-2*my)
     }
     map=new T.CanvasTexture(cv);map.userData.shared=true;ao.set(key,map)
  }
  const surface=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({color:0x121923,transparent:true,opacity:cover.kind===2?.52:.73,map,depthWrite:false,toneMapped:false}));
  surface.rotation.x=-PI/2;surface.position.y=.058;surface.renderOrder=1;mesh.add(surface)
}
