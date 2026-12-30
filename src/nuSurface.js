import { stageShader } from './render/stageLight.js';
import {finishFilter,finishLight} from './render/finish.js';
import {T} from './common.js';
import {gunzipSync} from 'fflate';
import {bytes} from './resources/bytes.js';
import source from '../assets/foundry/coating.rgba.gz';

// The coating is a Cycles bake. RG store the signed slopes, B is surface
// roughness and A marks exposed substrate on the painted material.
let coating,packed=source;
export async function prepareCoating(){
 if(!coating&&typeof packed==='string')packed=await bytes(source)
}
export function microSurface(){
 if(coating)return coating;
 const w=512,d=gunzipSync(packed);
 if(d.length!==w*w*4)throw Error('Incomplete coating bake');
 coating=new T.DataTexture(d,w,w,T.RGBAFormat);
 coating.wrapS=coating.wrapT=T.RepeatWrapping;
 coating.generateMipmaps=true;coating.minFilter=T.LinearMipmapLinearFilter;coating.magFilter=T.LinearFilter;
 coating.anisotropy=4;coating.needsUpdate=true;coating.userData.shared=true;
 return coating
}

// Use one physical surface shader per pilot. AO and the Blender material
// parameters are baked into the vertices when the GLB is read.
export function nuSurface(flash,enemy=false){
 const m=new T.MeshStandardMaterial({vertexColors:true,metalness:1,roughness:1,envMapIntensity:1.07});
 m.name='RX-93 / ceramic and titanium';
 m.customProgramCacheKey=()=>'Foundry-coat-3';
 m.userData.shared=true;
 m.userData.patina={value:1};m.userData.resonance={value:new T.Vector4(0,0,0,0)};
 m.onBeforeCompile=sh=>{
   stageShader(sh);
   sh.uniforms.nuPatina=m.userData.patina;sh.uniforms.nuResonance=m.userData.resonance;
   sh.uniforms.nuCoat={value:microSurface()};sh.uniforms.nuHit=flash;sh.uniforms.foe={value:enemy?1:0};
   const common='varying vec4 vMetal;varying vec3 vPanel;\n';
   sh.vertexShader='attribute vec4 finish;'+common+sh.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvMetal=finish; vPanel=position;');
   sh.fragmentShader='uniform vec4 nuResonance; uniform float nuPatina; uniform sampler2D nuCoat; uniform float nuHit; uniform float foe;'+common+sh.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
       vec2 uvNu=vPanel.xy+vPanel.z*vec2(.524,.813);
       vec4 coat=texture2D(nuCoat,uvNu*.378);
       vec4 flakes=texture2D(nuCoat,vec2(uvNu.y,-uvNu.x)*vec2(.119,.142)+.77);
       float aoNu=clamp(vMetal.w,.105,1.);
       float clearFinish=(1.-smoothstep(.45,.84,vMetal.y))*(1.-step(.16,vMetal.z));
       // Oriented polish marks move with the armour. Mipmaps carry the
       // average into the distance, including in reflection cameras.
       vec2 grainUv=vec2(uvNu.x-.18*uvNu.y,uvNu.y+.18*uvNu.x)*vec2(.084,1.45);
       float brushed=texture2D(nuCoat,grainUv).b-.5;
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.064,.031),foe*step(.59,vMetal.z)*.94);
       float paintNu=(1.-step(.1,vMetal.z))*(1.-smoothstep(.53,.85,vMetal.y));
       float weather=((.52*flakes.b+.48*coat.b)-.5)*nuPatina;
       float loss=(coat.a*.46+flakes.a*.37)*(.67+.86*(1.-aoNu));
       float distress=paintNu*clamp(loss,0.,.62)*nuPatina;
       diffuseColor.rgb=mix(diffuseColor.rgb*(.978+weather*.288),vec3(.41,.451,.51),distress);
       diffuseColor.rgb*=mix(vec3(.82,.91,1.02),vec3(1.),aoNu)*(.31+.69*aoNu);
       diffuseColor.rgb*=1.+brushed*.085*vMetal.y;
     `)
     .replace('#include <roughnessmap_fragment>',`float roughnessFactor=clamp(vMetal.x+weather*.30+brushed*.18*vMetal.y+distress*.21+(1.-aoNu)*.185-.048*clearFinish,.155,.84);`)
     .replace('#include <metalnessmap_fragment>',`float metalnessFactor=clamp(vMetal.y+distress*.47,0.,1.);`)
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
       // Transform the baked slopes into the surface plane, keeping the
       // reflection anchored to a moving limb instead of the camera.
       vec2 scores=(coat.rg*2.-1.)*.292+(flakes.gr*vec2(-2.,2.)+vec2(1.,-1.))*.21;
       vec3 dpdxNu=dFdx(-vViewPosition),dpdyNu=dFdy(-vViewPosition);
       vec2 dtxNu=dFdx(uvNu),dtyNu=dFdy(uvNu);
       vec3 aNu=cross(dpdyNu,normal),bNu=cross(normal,dpdxNu);
       vec3 tNu=aNu*dtxNu.x+bNu*dtyNu.x, b2Nu=aNu*dtxNu.y+bNu*dtyNu.y;
       float normNu=inversesqrt(max(1e-13,max(dot(tNu,tNu),dot(b2Nu,b2Nu))));
       normal=normalize(normal+(scores.x*tNu+scores.y*b2Nu)*normNu*nuPatina*(1.-step(.1,vMetal.z)));
       ${finishFilter}
     `)
     .replace('#include <emissivemap_fragment>',`
        totalEmissiveRadiance+=diffuseColor.rgb*vMetal.z*1.2+vec3(1.,.6,.28)*nuHit;
     `)
     .replace('#include <opaque_fragment>',`
       // Soft strip-light reflections hold up when flying out of the sun.
       vec3 incident=normalize(vViewPosition);
       vec3 reflNu=reflect(-incident,normal);
       float ridge=pow(max(0.,1.-abs(reflNu.y-.33)),22.);
       float profile=pow(1.-clamp(dot(normal,incident),0.,1.),3.4);
       outgoingLight*=.61+.39*aoNu;
       if(nuResonance.a>.001){
          float seam=smoothstep(.28,.64,vMetal.y)*(1.-smoothstep(.41,.87,aoNu));
          float core=max(1.72*seam,min(1.,vMetal.z)*1.8);
          float light=.26*ridge+.72*profile+core;
          outgoingLight+=vec3(.05,.53,1.)*core*core*nuResonance.a;
          outgoingLight+=nuResonance.rgb*nuResonance.a*light;
       }
       float coatVisibility=aoNu*(.67+.33*nuPatina);
       float surfaceGlow=vMetal.z;
       ${finishLight}
       outgoingLight+=vec3(.575,.783,1.)*(ridge*.074+profile*.154)*(.42+vMetal.y)*aoNu;
       #include <opaque_fragment>`);
 };
 return m
}
