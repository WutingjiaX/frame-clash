import { finishFilter, finishLight } from './finish.js';
import { stageShader } from './stageLight.js';

// All coordinates are captured before skinning, instancing or the plate
// transform. Detail stays on the part through a turn, a fold and a replay.
const vary = `
 varying vec3 vPanel;
 varying vec4 vStock;
 varying vec4 vChart;
 varying vec4 vStockNormal;
`;

const chart = `
 vPanel=position;
 vStockNormal=vec4(normal,0.);
 #ifdef CUSTOM_STOCK
   vec3 cell=fract(position*.21+vec3(.37,.25,.16));
   vChart=vec4(cell,6.);
   vStock=vec4(.44,.15,0.,1.);
 #else
   vStockNormal.w=plateId;
   vStock=finish;
   vChart=vec4(hullLink.xyz,floor(hullLink.w*255.+.5));
 #endif
`;
const layer = `
 uniform vec4 hotSpots[7];
 uniform vec4 hullSpec, hullInk, hullActive;
 uniform vec4 faultsA, faultsB, glowA, glowB, hullPulse;
 uniform float hullHit, hullGreen;
 uniform sampler2D nuCoat, servicePage;
 float sectionValue(vec4 a, vec4 b, int i) {
    return i<4?a[i]:b[i-4];
 }
`;

const paint = `
 // Read only the local finish and the original palette. Team indicators and
 // lights are separated before any service markings or erosion are applied.
 float code=floor(vChart.w+.5);
 int zone=int(mod(code,8.));
 float family=mod(floor(code*.125),8.);
 float layoutNo=floor(code/64.);
 float cloth=float(family==3.);
 float rubber=float(family==4.);
 float face=float(family==5.);
 float engine=float(family==1.);
 float headpiece=float(family==2.);
 float uncoated=max(face,max(cloth,rubber));
 // Decorative brass in the painted kits has a small baked glow. Preserve
 // actual sensors and NT-D seams while letting the stamped gold reflect.
 float gilt=step(.4,diffuseColor.r)*step(.14,diffuseColor.g)*step(diffuseColor.b*4.,diffuseColor.g)
             *(1.-smoothstep(.47,.69,vStock.z))*(1.-uncoated);
 float litLayer=smoothstep(.035,.28,vStock.z)*(1.-gilt);
 float enamel=(1.-litLayer)*(1.-uncoated);
 float hardPart=max(gilt,smoothstep(.46,.77,vStock.y))*(1.-uncoated);
 float fogAO=clamp(vStock.w,.12,1.);
 float wearLocal=sectionValue(faultsA,faultsB,zone);
 float heatLocal=sectionValue(glowA,glowB,zone);
 float impactAmt=wearLocal*(1.-litLayer)*(1.-face);
 vec3 fresh=diffuseColor.rgb;
 #ifdef AUTHORED_STOCK
   fresh=mix(fresh,vec3(1.,.064,.031),hullActive.x*step(.59,vStock.z)*.94);
   if(hullActive.y>.5 && fresh.g>fresh.r*3.&&fresh.g>fresh.b*1.14)fresh=vec3(.817,.058,.093);
   if(hullGreen>.001 && vStock.z>.05 && fresh.r>fresh.g*1.55)fresh=mix(fresh,vec3(.015,1.,.45),hullGreen);
   roughnessFactor=vStock.x;
   metalnessFactor=vStock.y;
 #endif
 vec3 surfAxis=abs(vStockNormal.xyz);
 vec2 faceCell=surfAxis.y>max(surfAxis.x,surfAxis.z)?vChart.xz:surfAxis.x>surfAxis.z?vChart.zy:vChart.xy;
 if(layoutNo==1.)faceCell.x=1.-faceCell.x;
 if(layoutNo==2.)faceCell=faceCell.yx;
 if(layoutNo==3.)faceCell.y=1.-faceCell.y;
 vec2 atlasUV=(hullSpec.xy+faceCell*.96875+.015625)*.25;
 vec2 microUV=(vPanel.xy+vPanel.z*vec2(.524,.813))*hullActive.z;
 float nearDetail=(1.-smoothstep(24.,74.,vViewPosition.z))*(surfaceTier>.5?1.:.58);
 float readable=1.-smoothstep(.014,.07,max(fwidth(faceCell.x),fwidth(faceCell.y)));
 vec4 transfer=texture2D(servicePage,atlasUV);
 #if defined(USE_SHADOWMAP) || defined(CUSTOM_STOCK)
   vec4 grain=texture2D(nuCoat,microUV*.376);
 #else
   // One filtered sample carries the paint, abrasion and brush tracks
   // on the light path. Avoid high-frequency subpixel normal slopes.
   vec4 grain=vec4(.5,.5,.26+.48*transfer.g,.49*transfer.a);
 #endif
 float variation=grain.b-.5;
 float satin=transfer.g-.5;
 float detail=nearDetail*readable*(1.-litLayer);
 float stamp=detail*enamel*(1.-headpiece)*hullInk.a;
 float relief=(transfer.r-.502)*stamp;
 float cut=max(0.,-relief*2.);
 float lip=max(0.,relief*3.);
 float abrasion=clamp((transfer.a*.8+grain.a*.32)*hullSpec.w*(.52+1.12*(1.-fogAO)),0.,.86)*enamel*detail;
 float hullExposed=abrasion;
 float charred=0.;
 float furnace=0.;
 float gouge=0.;
 vec4 spot=hotSpots[min(6,zone)];
 float serial=floor(vStockNormal.w+.5);
 float impactSize=floor(spot.w)==serial+1.?fract(spot.w):0.;
 if(impactAmt>.005 || impactSize>0.){
   // Broken lacquer, heat oxide and a dark centre. The radial score is
   // irregular at both scales, so the burn does not read as a round decal.
   vec2 offset=faceCell-mix(vec2(.28,.67),vec2(.69,.31),fract(code*.391+serial*.277));
   offset.x+=offset.y*.38;
   float arc=abs(offset.x*.84-offset.y*.47+variation*.105);
   float dist=min(length(offset),length((offset-vec2(.22,-.16))*1.85));
   float dent=dist+.22*variation+transfer.a*.09+.05*satin;
   float spread=.01+(.148+.096*fract(serial*.613))*impactAmt;
   float crater=1.-smoothstep(spread*.13,spread,dent);
   float crack=(1.-smoothstep(.004,.022,arc))*(1.-smoothstep(spread,.48+spread*.3,dist));
   float bare=smoothstep(.48,.83,transfer.a+grain.a+.53*impactAmt+variation*.36);
   float ash=(1.-smoothstep(-.065,.095,dent-spread))*impactAmt;
   charred=clamp(ash*1.05+.47*bare*impactAmt+.44*crack*impactAmt,0.,1.);
   hullExposed=max(hullExposed,clamp(bare*impactAmt+(crater*.91+crack*.82)*smoothstep(.03,.4,impactAmt),0.,1.)*enamel);
   gouge=crater*smoothstep(0.,.34,impactAmt);
   furnace=(.65*crack+2.3*crater*(1.-crater)+.18*gouge)*heatLocal*impactAmt;
   if(impactSize>0.){
      float depth=length(vPanel-spot.xyz)*hullActive.z/(.17+impactSize*.74);
      depth+=.33*variation+.095*satin;
      float powder=1.-smoothstep(.36,1.23,depth);
      float bore=1.-smoothstep(.18,.43,depth);
      float lipMetal=1.-smoothstep(.012,.15,abs(depth-.48));
      hullExposed=max(hullExposed,lipMetal*enamel);
      gouge=max(gouge,bore);
      charred=max(charred,(.68*powder+.32*bore)*(1.-lipMetal*.81));
      furnace+=heatLocal*(1.34*lipMetal+.44*bore);
   }
 }
 float polish=(1.-smoothstep(.22,.78,metalnessFactor))*enamel;
 #ifndef CUSTOM_STOCK
   // Painted metal retains a dielectric top layer. Bare bearings and gold
   // inserts tint their reflection. Rubber and weave have very broad lobes.
   roughnessFactor=mix(roughnessFactor,hullSpec.z,polish*.67);
   roughnessFactor=mix(roughnessFactor,clamp(.075+vStock.x*.66,.20,.46),hardPart);
   metalnessFactor=mix(.035,clamp(.52+.5*vStock.y,0.,.98),hardPart)*enamel+metalnessFactor*litLayer;
   roughnessFactor=mix(roughnessFactor,.269,gilt);
   metalnessFactor=mix(metalnessFactor,.84,gilt);
   roughnessFactor=mix(roughnessFactor,.785,cloth);
   roughnessFactor=mix(roughnessFactor,.865,rubber);
   roughnessFactor=mix(roughnessFactor,.65,face);
 #endif
 float weave=(satin*.13+variation*.2)*detail*cloth;
 float temper=smoothstep(.28,.93,1.-faceCell.y+.07*variation)*engine;
 float ivory=smoothstep(.37,.88,min(fresh.r,min(fresh.g,fresh.b)));
 vec3 basePigment=fresh*(1.-.145*ivory*enamel)*(1.+weave+variation*.27*enamel*hullSpec.w+satin*.097*hardPart);
 basePigment*=mix(vec3(1.),vec3(.74,.7,.91),temper);
 basePigment*=1.-cut*.67+lip*.24;
 basePigment=mix(basePigment,hullInk.rgb,transfer.b*stamp*.89);
 basePigment=mix(basePigment,vec3(.32,.356,.396)*(1.+variation*.61),hullExposed*.93);
 basePigment=mix(basePigment,mix(vec3(.051,.024,.012),vec3(.008,.011,.014),gouge),charred*.91);
 basePigment*=1.-.125*impactAmt-.27*gouge-.08*faultsB.w*enamel;
 float shade=mix(1.,fogAO,(1.-litLayer)*(1.-.49*face-.19*cloth));
 diffuseColor.rgb=basePigment*mix(vec3(.24,.277,.327),vec3(1.),shade);
 roughnessFactor=clamp(roughnessFactor+(variation*.21+satin*(.09+.21*hardPart))*detail*(1.-face)
                  +.108*(1.-shade)+.095*cut-.16*hullExposed+.26*charred,.17,.95);
 metalnessFactor=clamp(mix(metalnessFactor,.87,hullExposed)*(1.-.65*charred),0.,1.);
`;

const emboss = `
 // Surface-gradient perturbation uses the actual normal after the skin or
 // articulated-plate transform. No tangent buffer or new material batches.
 #ifdef USE_SHADOWMAP
 vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
 vec3 perpX=cross(dy,normal), perpY=cross(normal,dx);
 float detSign=sign(dot(dx,perpX));
 vec2 texX=dFdx(microUV),texY=dFdy(microUV);
 vec3 axisS=perpX*texX.x+perpY*texY.x;
 vec3 axisT=perpX*texX.y+perpY*texY.y;
 float invAxis=inversesqrt(max(1.e-13,max(dot(axisS,axisS),dot(axisT,axisT))));
 vec2 slope=(grain.rg*2.-1.)*(.185+.32*hullSpec.w)*enamel;
 float height=.0036*relief+.00068*weave-.006*gouge;
 vec3 stampSlope=(perpX*dFdx(height)+perpY*dFdy(height))*detSign/max(.00000001,abs(dot(dx,perpX)));
 normal=normalize(normal+(axisS*slope.x+axisT*slope.y)*invAxis*nearDetail-stampSlope);
 #endif
`;
const glow = `
 totalEmissiveRadiance+=vec3(1.,.205,.035)*furnace;
 #ifdef AUTHORED_STOCK
   totalEmissiveRadiance+=fresh*vStock.z*(1.23-gilt)+vec3(1.,.59,.24)*hullHit;
 #endif
`;
const finish = `
 float coatVisibility=shade*(1.-uncoated)*(1.-charred*.9)*(.95-.32*roughnessFactor);
 float surfaceGlow=vStock.z*(1.-gilt);
 outgoingLight*=.72+.28*shade;
 ${finishLight}
 if(hullPulse.a>.001){
   float seam=smoothstep(.28,.64,vStock.y)*(1.-smoothstep(.41,.87,shade));
   float core=max(1.72*seam,min(1.,vStock.z)*1.8);
   outgoingLight+=vec3(.05,.53,1.)*core*core*hullPulse.a;
   outgoingLight+=hullPulse.rgb*hullPulse.a*(.65*grazing+core+.23*horizontal);
 }
 // Cloth fibres catch grazing light but never inherit a polished metal edge.
 outgoingLight+=skyBank.rgb*cloth*grazing*.082+diffuseColor.rgb*face*.116;
`;

export function plateShader(sh, mode) {
  const full = mode === 'stock';
  const custom = mode === 'import';
  const tag = full ? '#define AUTHORED_STOCK\n' : custom ? '#define CUSTOM_STOCK\n' : '';
  // Local imports keep their own PBR maps and skin attributes. X retains
  // authored team masks, service UVs and the existing painted markings.
  if (mode === 'livery') {
    sh.vertexShader = sh.vertexShader
      .replace('attribute vec3 finish;', 'attribute vec4 finish;')
      .replace('vFinish=finish;', 'vFinish=finish.xyz;');
  } else {
    stageShader(sh);
  }
  const header =
    (full ? 'attribute vec4 finish;\n' : '') +
    (custom
      ? ''
      : `
    attribute vec4 hullLink;
    #ifndef FC_PLATE_PASS
      attribute float plateId;
    #endif
  `);
  sh.vertexShader =
    tag + header + vary + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + chart);
  sh.fragmentShader =
    tag +
    vary +
    layer +
    sh.fragmentShader
      .replace('#include <normal_fragment_begin>', paint + '\n#include <normal_fragment_begin>')
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n' + emboss + (mode === 'livery' ? '' : finishFilter)
      )
      .replace('#include <lights_physical_fragment>', glow + '\n#include <lights_physical_fragment>');
  if (mode !== 'livery') {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      finish + '\n#include <opaque_fragment>'
    );
  }
}
