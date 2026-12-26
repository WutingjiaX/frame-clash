import {T,PI,smoothstep} from './common.js';
import {nuSurface} from './nuSurface.js';

// Along the actual cannon bore, from the reactor to the front and rear caps.
// Each stage trails the previous one, so a single frame shows adjacent layers.
export function printer(pivot,cannon){
 const progress={value:0};
 cannon.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material=nuSurface({value:0}),coat=m.onBeforeCompile;
    m.userData.shared=false;m.customProgramCacheKey=()=>'photon-plating-v1';
    m.onBeforeCompile=shader=>{
       coat(shader);
       shader.uniforms.printTime=progress;
       shader.uniforms.station={value:o===cannon?0:o.position.z};
       shader.fragmentShader='uniform float printTime,station;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
         if(printTime<1.){
           vec3 q=vPanel+vec3(0.,0.,station);
           float z=abs(q.z)/(q.z>0.?14.2:7.4);
           vec3 cell=floor(q*vec3(5.,5.,3.));
           float salt=fract(sin(dot(cell,vec3(17.,7.,43.)))*714.71);
           float age=printTime-.36*z-.12*min(length(q.xy),1.5)-.046*salt;
           if(age<.158)discard;
           vec3 grid=abs(fract(q*vec3(5.,5.,3.))-.5);
           float line=smoothstep(.429,.497,max(max(grid.x,grid.y),grid.z));
           float scan=1.-smoothstep(.0,.06,abs(age-.47));
           vec3 substrate=vec3(.039,.13,.22)+vec3(.26,.82,1.)*(.14+line+.5*profile);
           vec3 alloy=vec3(.22,.35,.43)*(.54+.66*normal.y+.8*profile)+.41*outgoingLight;
           outgoingLight=mix(mix(substrate,alloy,smoothstep(.2,.31,age)),outgoingLight,smoothstep(.398,.515,age));
           outgoingLight+=vec3(.23,1.16,2.3)*(2.2*(1.-smoothstep(.158,.204,age))+.72*scan);
         }
         #include <opaque_fragment>`)
    }
 });
 const segments=[];
 function line(x,y,z,u,v,w){segments.push(x,y,z,u,v,w)}
 for(let j=0;j<=42;j++){
    const z=j*.5-7,r=z<4?.62:.38;
    for(let k=0;k<12;k++){
       const a=k*PI/6,b=a+PI/6,x=r*Math.cos(a),y=r*Math.sin(a);
       line(x,y,z,r*Math.cos(b),r*Math.sin(b),z);
       if(j&&k%2===0){
          line(x,y,z,x,y,z-.5);
          line(x,y,z,r*Math.cos(b),r*Math.sin(b),z-.5)
       }
    }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(segments,3));
 const lattice=new T.LineSegments(geo,new T.ShaderMaterial({
    uniforms:{u:progress},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying float v;void main(){v=abs(position.z)/(position.z>0.?14.:7.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying float v;uniform float u;void main(){float t=u-v*.31;if(t<0.)discard;gl_FragColor=vec4(.25,.91,1.,1.-smoothstep(.15,.38,t));}'
 }));
 pivot.add(lattice);
 return u=>{
    progress.value=u;lattice.visible=u>0&&u<.71;
    cannon.traverse(o=>{if(o.isMesh)o.castShadow=u>=1});
 }
}
export function scan(fx,origin,axis,t,a){
 const reach=smoothstep(t,0,.32),c=0x5cdeff;
 if(t<.64)fx.lightPaths.guide(origin.clone().addScaledVector(axis,-7*reach),origin.clone().addScaledVector(axis,14*reach),.109,c,1-smoothstep(t,.3,.64));
 const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),axis);
 for(const sign of [-1,1])for(const lag of [0,.21,.46]){
    const f=(t-lag)/.49;if(f<=0||f>=1)continue;
    const p=origin.clone().addScaledVector(axis,(sign>0?14:-7)*f);
    const d=lag===0?1.59:lag<.3?3.34:3.87;
    const alpha=Math.sin(PI*f)**.42;
    fx.wheel.add(p,d,d,1,lag>.4?0xf4ebc2:c,rot,alpha);
    fx.glow(p,d*.77,c,.48*alpha);
    if(lag===.21)fx.lightPaths.guide(a.p.clone().add(new T.Vector3(0,5,0)),p,.022,c,.65*alpha)
 }
}
