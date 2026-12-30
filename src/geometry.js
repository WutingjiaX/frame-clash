import { stageShader } from './render/stageLight.js';
import {finishFilter,finishLight} from './render/finish.js';
import {T,V,TAU,sides,UP} from './common.js';
// One indexed draw per moving link. Parameters encode gloss, metalness and emission.
const colMap=new Map();
function colorCache(c){
  if(typeof c==='number'){
    if(!colMap.has(c))colMap.set(c,new T.Color(c).toArray());
    return colMap.get(c);
  }
  return c;
}
export function paint(c,r=.48,m=.34,e=0){return {c:colorCache(c),p:[r,m,e]}}
// Shared surface grain, anchored to link coordinates rather than the camera.
let grit;
function grainMap(){
 if(grit)return grit;
 const data=new Uint8Array(256*256);let seed=421;
 for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed>>>24}
 grit=new T.DataTexture(data,256,256,T.RedFormat);
 grit.wrapS=grit.wrapT=T.RepeatWrapping;grit.minFilter=T.LinearMipMapLinearFilter;
 grit.generateMipmaps=true;grit.magFilter=T.LinearFilter;grit.needsUpdate=true;grit.userData.shared=true;return grit
}
let markings;
function stencils(){
 if(markings)return markings;
 const board=document.createElement('canvas');board.width=512;board.height=2048;
 const c=board.getContext('2d');
 c.fillStyle='white';
 for(const [index,number] of ['07','42','31','12','21','09','Δ','!'].entries()){
   c.save();c.translate(0,index*256);
   c.font='900 210px Arial, sans-serif';c.fillText(number,12,203,255);
   c.clearRect(0,119,259,9);
   for(let j=0;j<3;j++)c.fillRect(303,61+18*j,168-j*34,9);
   c.font='bold 41px monospace';c.fillText(index===6?'LIFT':'MS-'+number,302,159);
   for(let j=0;j<12;j++)c.fillRect(305+13*j,174,j%3?6:10,35);
   c.restore()
 }
 markings=new T.CanvasTexture(board);markings.anisotropy=4;markings.userData.shared=true;
 return markings
}
export function hardMaterial(options={}){
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,envMapIntensity:options.env??.85});
 mat.userData.flash={value:0};
 if(options.plating)mat.customProgramCacheKey=()=>options.naval?'naval':options.field?'field-steel':'armor';
 if(options.enamel)mat.customProgramCacheKey=()=>'brushed-enamel';
 mat.onBeforeCompile=shader=>{
   stageShader(shader);
   shader.uniforms.uFlash=mat.userData.flash;
   shader.vertexShader='attribute vec3 finish;varying vec3 vFinish;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFinish=finish;');
   shader.fragmentShader='varying vec3 vFinish; uniform float uFlash;\n'+shader.fragmentShader
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=vFinish.x;')
     .replace('#include <metalnessmap_fragment>','float metalnessFactor=vFinish.y;')
     .replace('#include <emissivemap_fragment>','totalEmissiveRadiance += diffuseColor.rgb*vFinish.z + vec3(uFlash,uFlash*.57,uFlash*.23);');
   if(options.plating||options.enamel){
     shader.fragmentShader=shader.fragmentShader
       .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          ${finishFilter}`)
       .replace('#include <opaque_fragment>',`
          float coatVisibility=${options.naval?'.44':'.74'};
          float surfaceGlow=vFinish.z;
          ${finishLight}
          #include <opaque_fragment>`)
   }
   if(options.enamel){
     shader.uniforms.grit={value:grainMap()};
     shader.vertexShader='varying vec3 armorPoint;\n'+shader.vertexShader.replace('vFinish=finish;','vFinish=finish;armorPoint=position;');
     shader.fragmentShader='uniform sampler2D grit;varying vec3 armorPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
       vec2 sheet=armorPoint.xy+armorPoint.z*vec2(.41,.23);
       float grain=texture2D(grit,sheet*vec2(.31,.107)).r;
       float hairline=texture2D(grit,vec2(dot(sheet,vec2(.58,.81)),dot(sheet,vec2(.81,-.58)))*vec2(.015,.94)).r;
       float polish=clamp((vFinish.y-.39)*3.,0.,1.)*(1.-step(.1,vFinish.z));
       diffuseColor.rgb*=1.+polish*((grain-.5)*.078-.09*smoothstep(.76,.9,hairline));`)
       .replace('float roughnessFactor=vFinish.x;','float roughnessFactor=clamp(vFinish.x+polish*((grain-.5)*.17+(hairline-.5)*.11),.12,1.);');
   }
   if(options.plating){
     shader.uniforms.grit={value:grainMap()};shader.uniforms.markings={value:stencils()};
     // Stencil U = -2 marks a squad stripe. Change colour without cloning the link.
     shader.uniforms.squadColor={value:new T.Color(options.livery??0xffffff)};
     const common='varying vec2 faceUV,vService;varying vec4 vInset;\n';
     shader.vertexShader='uniform vec3 squadColor;attribute vec4 inset;attribute vec2 serviceUV;'+common+shader.vertexShader.replace('vFinish=finish;',`vFinish=finish;
       vService=serviceUV;vInset=inset;
       if(serviceUV.x < -1.5)vColor.rgb=squadColor;
       vec3 n=abs(normal);
       faceUV=n.y>max(n.x,n.z)?position.xz:n.x>n.z?position.zy:position.xy;`);
     shader.fragmentShader='uniform sampler2D grit,markings;'+common+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
       float stain=texture2D(grit,faceUV*.029).r;
       float scratch=texture2D(grit,faceUV*vec2(.396,.035)).r;
       float fleck=texture2D(grit,faceUV*.245).r;
       float mottled=texture2D(grit,faceUV*vec2(.103,.082)).r;
       float edge=min(min(vInset.x,vInset.y),min(vInset.z,vInset.w));
       float pix=max(.001,max(fwidth(faceUV.x),fwidth(faceUV.y)));
       float scuff=smoothstep(.44,.72,.33*mottled+.44*fleck+.23*scratch);
       float wear=(1.-smoothstep(.0,.004+scuff*.014+pix*.38,edge))*min(1.,.009/pix)*(.22+scuff*.6);
       float gasket=smoothstep(.004,.018+pix,edge);
       float recess=1.-.35*(1.-gasket)*min(1.,.018/pix);
       float chips=smoothstep(.773,.918,.52*scratch+.27*fleck+.21*stain);
       vec2 panel=abs(fract(faceUV*vec2(.427,.741)+vec2(.054,.237))-.5);
       float seam=(1.-smoothstep(.002,.005+pix,min(panel.y,panel.x)))*min(1.,.012/pix);
       if(vService.x>=0.){
         float logo=texture2D(markings,vService).a;
         if(logo<.33||fleck<.16)discard;
         diffuseColor.rgb*=.49+logo*.48;
       }else if(vFinish.z<.1){
         diffuseColor.rgb*=(.622+.214*stain+.12*mottled+.146*fleck+.091*scratch)*(1.-seam*.43)*recess;
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.385,.324),min(.75,.57*wear+.37*chips));
       }
     `).replace('float roughnessFactor=vFinish.x;', 'float roughnessFactor=clamp(vFinish.x+.207*(stain-.5)+.078*fleck-.18*wear,.15,.92);');
     if(options.field)shader.fragmentShader=shader.fragmentShader.replace('float gasket=',`
       float coat=(1.-step(.1,vFinish.z))*step(.17,vFinish.y)*step(0.,-vService.x);
       float brushing=smoothstep(.38,.78,scratch*.64+mottled*.36);
       float brokenLip=(1.-smoothstep(.008,.034+.049*brushing+pix*.48,edge))*brushing;
       float panelSize=min(vInset.x+vInset.z,vInset.y+vInset.w);
       float exposed=coat*brokenLip*smoothstep(.07,.35,panelSize)*(1.-smoothstep(.034,.115,pix));
       float gasket=`).replace('min(.75,.57*wear+.37*chips));',`min(.75,.57*wear+.37*chips));
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.405,.35),exposed*.63);
         diffuseColor.rgb*=1.-coat*.15*smoothstep(.50,.86,stain)*(1.-brushing);`)
       .replace('-.18*wear,.15,.92','-.18*wear+coat*(.18*(mottled-.42)+.12*(1.-brushing))-.32*exposed,.15,.96')
       .replace('float metalnessFactor=vFinish.y;','float metalnessFactor=mix(vFinish.y,.9,exposed);');
     if(options.naval)shader.fragmentShader=shader.fragmentShader.replace('float gasket=',`
       // Nested service panels. Fade subpixel gaps to prevent sparkle on distant decks.
       vec2 deck=faceUV*vec2(.46,.72);
       vec2 cell=floor(deck);
       vec2 coord=fract(deck);
       float tile=texture2D(grit,(cell+.5)/256.).r;
       vec2 dist=min(coord,1.-coord)*vec2(2.17,1.39);
       float gap=min(dist.x,dist.y);
       float seamWidth=smoothstep(.012,.046+pix,gap);
       float mask=1.-smoothstep(.18,.61,pix);
       float join=1.-smoothstep(.13,.17+pix,abs(coord.x-.27));
       float vent=1.-smoothstep(.032,.068+pix,abs(coord.y-.79));
       float slots=step(.53,tile)*join*vent;
       if(vFinish.z<.1 && vService.x<0.){
         float plate=.81+.29*tile;
         diffuseColor.rgb*=mix(1.,plate*(.76+.24*seamWidth)*(1.-.7*slots),mask);
         diffuseColor.rgb*=.67+.33*smoothstep(.0,.32,edge);
       }
       float gasket=`);
   }
 };
 return mat;
}
const m4=new T.Matrix4(), q=new T.Quaternion(), scl=V(1,1,1);
const def=[.67,.15,0];
const a=V(),bb=V(),nrm=V(),center=V();
export class Parts{
 constructor(){this.positions=[];this.normals=[];this.colors=[];this.fins=[];this.indices=[];this.mat=new T.Matrix4();this.rev=false}
 at(x,y,z,r,fn,scale=scl){
   const mat=this.mat,rev=this.rev;
   if(r?.isQuaternion) q.copy(r);else q.setFromEuler(new T.Euler(...(r||[])));
   this.mat=mat.clone().multiply(m4.compose(V(x,y,z),q,scale));this.rev=this.mat.determinant()<0;
   fn(this);this.mat=mat;this.rev=rev;return this;
 }
 flip(s,fn){return this.at(0,0,0,null,fn,V(s,1,1))}
 pair(fn){for(const s of sides)this.flip(s,()=>fn(this,s));return this}
 pt(x,y,z){return V(x,y,z).applyMatrix4(this.mat)}
 face(arr,c,inner=null){
    const p=arr[0], count=this.positions.length/3;
    a.subVectors(arr[1],p);bb.subVectors(arr[arr.length-1],p);nrm.crossVectors(a,bb);
    if(nrm.lengthSq()<1e-16)return;
    nrm.normalize();
    const inv=inner?nrm.dot(a.subVectors(p,inner))<0:this.rev;
    if(inv)nrm.negate();
    const co=c.c??colorCache(c),fi=c.p??def;
    for(let i=0;i<arr.length;i++){
       const v=arr[i];this.positions.push(v.x,v.y,v.z);this.normals.push(nrm.x,nrm.y,nrm.z);this.colors.push(co[0],co[1],co[2]);this.fins.push(fi[0],fi[1],fi[2]);
       if(i>=2){if(inv)this.indices.push(count,count+i,count+i-1);else this.indices.push(count,count+i-1,count+i)}
    }return this
 }
 patch(arr,c){this.face(arr.map(p=>this.pt(...p)),c);return this}
 solid(rings,c,caps=true){
    // Rings may taper and shift between sections.
    const k=rings[0].length;
    for(let j=1;j<rings.length;j++){
      const r=rings[j-1],s=rings[j];center.set(0,0,0);
      for(let i=0;i<k;i++){center.add(r[i]);center.add(s[i])}center.multiplyScalar(.5/k);
      for(let i=0;i<k;i++){
         const ii=(i+1)%k;
         this.face([r[i],r[ii],s[ii],s[i]],c,center)
      }
      if(caps){if(j===1)this.face(r,c,center);if(j===rings.length-1)this.face(s,c,center)}
    }return this
 }
 ring(y,x,z,w,d,t){
    const h=w*.5,k=d*.5,l=Math.min(t,h*.87,k*.87);
    const A=x-h,B=x+h,C=z-k,D=z+k;
    if(l<.0001)return [this.pt(A,y,C),this.pt(B,y,C),this.pt(B,y,D),this.pt(A,y,D)];
    return [this.pt(A+l,y,C),this.pt(B-l,y,C),this.pt(B,y,C+l),this.pt(B,y,D-l),this.pt(B-l,y,D),this.pt(A+l,y,D),this.pt(A,y,D-l),this.pt(A,y,C+l)]
 }
 loft(arr,c){return this.solid(arr.map(row=>this.ring(...row)),c)}
 box(x,y,z,w,h,d,c,b=0,r=null){
   if(r)return this.at(x,y,z,r,()=>this.box(0,0,0,w,h,d,c,b));
   b=Math.min(b,w*.37,h*.37,d*.37);
   const t=h/2;
   if(!b)return this.loft([[y-t,x,z,w,d,0],[y+t,x,z,w,d,0]],c);
   return this.loft([[y-t,x,z,w-b*1.5,d-b*1.5,b*.45],[y-t+b*.75,x,z,w,d,b],[y+t-b*.75,x,z,w,d,b],[y+t,x,z,w-b*1.5,d-b*1.5,b*.45]],c);
 }
 cyl(x,y,z,rad,h,c,axis='y',k=12,top=rad,phase=0,cap=true){
   const ring=(p,r)=>Array.from({length:k},(_,i)=>{
      const a=(i+.5)*TAU/k+phase,u=r*Math.cos(a),v=r*Math.sin(a);
      return axis==='y'?this.pt(x+u,y+p,z+v):axis==='z'?this.pt(x+u,y+v,z+p):this.pt(x+p,y+u,z+v)
   });
   return this.solid([ring(-h/2,rad),ring(h/2,top)],c,cap)
 }
 rod(p1,p2,r,c,k=8,r2=r){
    const v=V(...p2).sub(V(...p1)),l=v.length(),m=v.clone().multiplyScalar(.5).add(V(...p1));
    return this.at(m.x,m.y,m.z,new T.Quaternion().setFromUnitVectors(UP,v.normalize()),()=>this.cyl(0,0,0,r,l,c,'y',k,r2))
 }
 // Convex profile in the xy, yz or xz plane, extruded along the missing axis.
 plate(points,pos,d,c,axis='z',bev=0){
    let x=0,y=0;for(const p of points){x+=p[0];y+=p[1]}x/=points.length;y/=points.length;
    const ring=(l,t)=>points.map(([u,v])=>{
      u=u+(x-u)*t;v=v+(y-v)*t;
      return axis==='z'?this.pt(u,v,l):axis==='x'?this.pt(l,v,u):this.pt(u,l,v)
    });
    const r=pos-d/2,s=pos+d/2;
    return this.solid(bev?[ring(r,bev),ring(r+d*.15,0),ring(s-d*.15,0),ring(s,bev)]:[ring(r,0),ring(s,0)],c)
 }
 geo(){
   const ag=new T.BufferGeometry();
   for(const [key,array] of [['position',this.positions],['normal',this.normals],['color',this.colors],['finish',this.fins]]){
      ag.setAttribute(key,new T.Float32BufferAttribute(array,3))
   }
   ag.setIndex(this.indices);ag.computeBoundingSphere();return ag
 }
 finish(g,material,shadow=true,receive=true){
    const mesh=new T.Mesh(this.geo(),material);mesh.castShadow=shadow;mesh.receiveShadow=receive;g.add(mesh);return mesh;
 }
}
export const ink=paint(0x101623,.61,.43),rubber=paint(0x181c25,.8,.06),gun=paint(0x344459,.45,.58),steel=paint(0x70859a,.35,.68),al=paint(0xa4b7cb,.32,.72),chrome=paint(0xe1ebf4,.21,.87),china=paint(0xe5edf1,.36,.27),gray=paint(0xa5b4bf,.5,.27),warn=paint(0xff5e12,.36,.39,.12),gold=paint(0xffad27,.42,.55,.07),whiteglow=paint(0xffffff,.26,.06,2.1);
export const emitter=c=>paint(c,.35,.2,2.8);
export function glowTexture(){
 if(!glowTexture.map){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d');
 const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
 for(const [p,v] of [[0,1],[.1,.89],[.23,.56],[.45,.19],[.76,.04],[1,0]])gradient.addColorStop(p,'rgba(255,255,255,'+v+')');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);glowTexture.map=new T.CanvasTexture(canvas);
 }return glowTexture.map
}
export function sprite(g,x,y,z,c,s,intensity=1,shadow=false){
 const sp=new T.Sprite(new T.SpriteMaterial({map:glowTexture(),color:c,blending:shadow?T.NormalBlending:T.AdditiveBlending,depthWrite:false,opacity:intensity,toneMapped:false}));
 sp.position.set(x,y,z);sp.scale.set(s,s,1);g.add(sp);return sp
}
export function dispose(g,skipShared=true){
 const mats=new Set(),geos=new Set();g.traverse(o=>{
    if(skipShared&&o.userData.shared)return;
    if(o.geometry&&!o.isSprite&&!(skipShared&&o.geometry.userData.shared))geos.add(o.geometry);
    if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])if(!(skipShared&&m.userData.shared))mats.add(m)
 });
 for(const geo of geos)geo.dispose();
 for(const m of mats){if(m.map&&m.map!==glowTexture.map&&!m.map.userData.shared)m.map.dispose();m.dispose()}
 g.removeFromParent();
}
