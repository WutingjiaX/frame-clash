import {depth} from './beamShaders.js';
import {T,V,TAU,clamp} from './common.js';

const white=0xfff9ea,amber=0xffa135,blue=0x69ceff;
function emitter(fx,a,lock,hull){
 const {kind,width,index,color,origin,point}=lock;
 const find=()=>fx.lightPaths.channels.find(r=>r.duel&&r.owner===a&&r.kind===kind&&r.channel===index);
 // Rebuild just the live channel when joining a fight mid-contest.
 if(!find())fx.lightPaths.cast({a,kind,width,index,color,from:a.p.clone().add(origin),
    to:point,duration:.11,clipped:true},hull(a));
 return find()?.color.getHex()??hull(a)
}

// Emit one pair of opposed fans in the contact plane. Ship cameras and
// spectators see the same world-space event, without a full-screen flash.
export function collision(fx,e){
 const {a,b,type,pos,instant}=e;
 const edge=type==='clash'||type==='unbind',out=type==='unbind'||type==='beamBreak';
 const axis=b.p.clone().sub(a.p).normalize(),side=V(-axis.z,0,axis.x).normalize();
 const up=V().crossVectors(axis,side),hue=edge?amber:blue;
 const size=instant?.51:e.heavy||out?1.26:1;
 fx.ring(pos,8*size,white,.23,axis);fx.ring(pos,12*size,hue,.37,up);
 fx.shine(pos,hue,530*size);
 for(let i=0,n=Math.floor(size*37);i<n;i++){
    const angle=Math.random()*TAU;
    const v=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle));
    v.addScaledVector(axis,(Math.random()-.5)*(out?2:.48)).multiplyScalar((19+Math.random()*49)*size);
    fx.chunk(pos,v,i%3?hue:white,.054+Math.random()*.048,.13+Math.random()*.21,'spark',edge?36:0)
 }
}
// A camera-facing plasma surface. Its axis is the projection of the two
// feeds, so the colours follow the weapons when the spectator swaps sides.
function plasma(paths){
 // Participate in the beam pass, after dark cores. Sample the same resolved
 // depth buffer as the two rays so a wall can still occlude the sphere.
 const {sceneDepth,invSize}=paths.rays.mesh.material.uniforms;
 const material=new T.ShaderMaterial({
    uniforms:{sceneDepth,invSize,left:{value:new T.Color()},right:{value:new T.Color()},axis:{value:V()},clock:{value:0}},
    transparent:true,depthWrite:false,blending:T.CustomBlending,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexShader:`
      varying vec2 pos;
      uniform vec3 axis;
      void main(){
        vec2 dir=(viewMatrix*vec4(axis,0.)).xy;
        dir=dot(dir,dir)<.0001?vec2(1.,0.):normalize(dir);
        vec2 p=(uv-.5)*5.;
        pos=vec2(dot(p,dir),dot(p,vec2(-dir.y,dir.x)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:depth+`
      varying vec2 pos;
      uniform float clock;
      uniform vec3 left,right;
      void main(){
        float r=length(pos);
        if(r>2.49||hidden(gl_FragCoord.z))discard;
        float a=atan(pos.y,pos.x+.00001);
        float t=clock;
        float swirl=sin(5.*a-17.*t-4.*r)+.55*sin(13.*a+21.*t+9.*r)+.36*sin(31.*a-32.*t);
        float d=r+.064*swirl;
        float core=1.-smoothstep(.35,1.04,d);
        float edge=1.-smoothstep(.01,.077,abs(d-.98));
        float filaments=pow(max(0.,.5+.5*sin(11.*swirl+21.*r+12.*t)),4.);
        float mantle=(.18+.67*filaments)*exp(-5.2*abs(d-.9));
        float rays=pow(.5+.5*sin(43.*a+12.*swirl+14.*t),9.)*exp(-3.5*max(0.,r-.93));
        float lens=exp(-32.*abs(pos.x+.037*swirl))*(1.-smoothstep(.8,2.35,r));
        vec3 beam=mix(left,right,smoothstep(-.36,.36,pos.x+.11*swirl));
        vec3 heat=mix(beam,vec3(1.,.68,.22),.23);
        vec3 flare=heat*(mantle+rays+.88*core+.51*exp(-r*1.25));
        flare+=vec3(1.,.91,.76)*(core*1.84+edge*.69+lens*.97);
        gl_FragColor=vec4(flare*(1.-smoothstep(2.,2.48,r)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
 });
 const orb=new T.Mesh(new T.PlaneGeometry(1,1),material);
 orb.name='Duel plasma';orb.renderOrder=9;paths.layer.add(orb);
 return orb
}
function lightOrb(fx,p,axis,scale,t,a,b){
 const pool=fx.orbs??=[];
 let orb=pool.find(o=>!o.visible);
 if(!orb){orb=plasma(fx.lightPaths);pool.push(orb)}
 orb.visible=true;
 orb.position.copy(p);orb.quaternion.copy(fx.cameraQ);orb.scale.setScalar(scale*9.28);
 const u=orb.material.uniforms;
 u.left.value.setHex(a);u.right.value.setHex(b);
 u.axis.value.copy(axis);u.clock.value=t
}
function pressure(fx,sim,a,lock,t,hull){
 const b=lock.foe,other=b.beamBind,p=lock.point;
 if(!other)return;
 const axis=b.p.clone().sub(a.p).normalize(),side=V(-axis.z,0,axis.x).normalize(),up=V().crossVectors(axis,side);
 const u=clamp((sim.t-lock.start)/.4,0,1);
 const scale=(.8+.52*u+.08*Math.sin(t*67))*Math.min(1.45,.7+.28*(lock.width+other.width));
 const left=emitter(fx,a,lock,hull),right=emitter(fx,b,other,hull);
 lightOrb(fx,p,axis,scale,t,left,right);
 fx.glow(p,4.2*scale,white,1.26);
 for(const r of [lock,other]){
    const sign=r===lock?-1:1,color=r===lock?left:right;
    const q=p.clone().addScaledVector(axis,sign*1.15*scale);
    fx.glow(q,7*scale,color,.73);
    // Counter-rotating filaments wrap around each feed. Collapse them
    // towards the waist, with short branching discharges around its edge.
    const reach=Math.min(9,q.distanceTo((r===lock?a:b).p)*.61);
    for(let j=0;j<3;j++){
       let prev;
       for(let k=0;k<=9;k++){
          const f=k/9,angle=TAU*(f*.88+j/3)+t*sign*24;
          const d=(.26+Math.sin(f*2.8)*.9+f*1.15)*scale;
          const v=p.clone().addScaledVector(axis,sign*(1-f)*reach)
             .addScaledVector(side,Math.cos(angle)*d).addScaledVector(up,Math.sin(angle)*d);
          if(prev)fx.beam(prev,v,.032+f*.039,color,.94);
          if(k===9){
             fx.glow(v,.93,color,.94);
             const end=v.clone().sub(p).multiplyScalar(1.65+.45*Math.sin(43*t+j)).add(p);
             const joint=v.clone().lerp(end,.46).addScaledVector(axis,sign*.61);
             fx.beam(v,joint,.073,color);fx.beam(joint,end,.041,white)
          }
          prev=v
       }
    }
 }
}
export function duelArt(fx,sim,t,hull){
 if(fx.orbs)for(const o of fx.orbs)o.visible=false;
 for(const a of sim.actors){
    const lock=a.beamBind;
    if(lock&&a.key<lock.foe.key)pressure(fx,sim,a,lock,t,hull);
    const contact=a.bladeBind;
    if(!contact||a.key>contact.foe.key)continue;
    const p=contact.point,axis=contact.foe.p.clone().sub(a.p).normalize();
    const side=V(axis.z,0,-axis.x).normalize(),up=V().crossVectors(axis,side);
    const radius=contact.heavy?1.27:.92;
    fx.glow(p,5.6*radius,amber,.81);fx.glow(p,2.49*radius,white,1.2);
    for(let i=0;i<22;i++){
       const f=(t*6+i*.38197)%1,theta=2.4*i;
       const dir=side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(up,Math.sin(theta));
       dir.addScaledVector(axis,.31*Math.sin(i*3.7));
       const head=p.clone().addScaledVector(dir,f*f*radius*(3+i%4));
       head.y-=.78*f*f;
       fx.beam(head,head.clone().addScaledVector(dir,.9*f+.14),.082*(1-f),i%4?amber:white)
    }
 }
}
