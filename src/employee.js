import { beginPerformance, finishPerformance } from './rig/performance.js';
import {shotMotion} from './shotMotion.js';
import {contactPhase} from './melee.js';
import {SwingBlend,swingClip,swingProgress,aimLimb} from './swingMotion.js';
import {T,V,PI,sides,group,sat,damp,smoothstep} from './common.js';
import {dispose} from './geometry.js';
import {mountBranch,prop,library} from './foundry.js';
import {curves} from './studioRig.js';
import {installCradle,poseRecovery,settleRecovery} from './recoveryMotion.js';

function sign(parent,x,y,z,w,h,bg,fg,text){
 const c=document.createElement('canvas');c.width=512;c.height=192;
 const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,512,192);ctx.fillStyle=fg;
 ctx.font='900 130px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,105,476);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}));
 panel.position.set(x,y,z);parent.add(panel);return panel
}

const sampleQ=new T.Quaternion(),identity=new T.Quaternion(),sampleV=new T.Vector3();
let stationery;
function paperMaterial(){
 return stationery??=Object.assign(new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.063,side:T.DoubleSide}),{userData:{shared:true}})
}

export class Employee{
 constructor(parent,id,team){
    this.id=id;this.team=team;this.root=group(parent);this.nozzles=[];this.blades=[];
    this.mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.632,metalness:.03,envMapIntensity:.359});
    this.mat.customProgramCacheKey=()=>team?'clerk-warm':'clerk-cool';
    this.mat.onBeforeCompile=sh=>{
       sh.vertexShader='attribute vec4 finish;varying float recess;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrecess=finish.w;');
       sh.fragmentShader='varying float recess;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          ${team?'if(diffuseColor.g>diffuseColor.r*3.&&diffuseColor.g>diffuseColor.b*1.14)diffuseColor.rgb=vec3(.817,.058,.093);':''}
          diffuseColor.rgb*=.63+.37*recess;`)
    };
    const body=mountBranch(this.root,'clerk','Office',this.mat);
    installCradle(this,body);
    const lib=library('clerk'),refs=this.links={};
    this.clips=curves(lib,['Sip','Roll','Smack','Shock','Approve']);
    this.bones=[];
    body.traverse(o=>{if(o.isMesh){refs[o.name]=o;this.bones.push(o)}});
    this.reset=this.bones.map(o=>[o,lib.nodes.get(o.name)]);
    this.base=refs.Casters;this.seat=refs.Seat;this.body=refs.Hoodie;this.head=refs.Head;
    this.legs=[{ankle:refs.SneakerR,s:-1},{ankle:refs.SneakerL,s:1}];
    this.arms=[refs.SleeveR,refs.SleeveL];this.keys=refs.Keyboard;this.coffee=refs.Coffee;
    const sticker=sign(this.seat,0,1.631,-1.79,1.93,.738,'#fff5d8','#252542','在开会');
    sticker.rotation.set(-.074,PI,0);
    this.blades.push({node:this.keys,s:-1,base:group(this.keys,0,-1.81,0),tip:group(this.keys,0,1.94,0)});
    this.nozzles=sides.map(s=>({thrust:group(this.seat,s*1.31,-.34,-1.14)}));
    this.carry=new SwingBlend(this.bones);this.lean=0;this.drive=0
 }
 layer(key,phase,weight=1,otherSide=false){
    for(const {id,field,fn,len} of this.clips[key]){
       const node=this.links[id],raw=fn.evaluate(len*sat(phase));
       if(field==='position')node.position.addScaledVector(sampleV.fromArray(raw),weight);
       else{
           sampleQ.fromArray(raw);
           if(otherSide&&id==='Hoodie'){sampleQ.y*=-1;sampleQ.z*=-1}
           node.quaternion.multiply(sampleQ.slerp(identity,1-weight))
       }
    }
 }
 pose(a,t,dt,showcase=false){
    beginPerformance(this, a, dt, showcase);
   this.carry.begin(a,a.act?.kind==='slash'?a.act:null,dt);
   for(const [o,r] of this.reset){o.position.copy(r.position);o.quaternion.copy(r.quaternion)}
   const act=a.act,hit=a.reaction||0,slash=act?.kind==='slash',u=act?sat(act.t/act.len):0;
   const pace=showcase?0:a.sprinting||a.dash?1:sat((a.speed||0)/38);
   this.lean=damp(this.lean,pace,14,dt);this.drive=pace>.1?Math.min(.28,this.drive+dt):this.lean>.03?this.drive:0;
   const run=this.lean,roll=(a.strafe||0)*.24,spin=a.tech?1-a.tech/a.techDuration:0;
   const wobble=Math.sin(PI*spin)*a.techSide||0;
   this.base.rotation.y=t*.13+(a.speed||0)*.004;
   this.seat.rotation.set(0,2*PI*spin,-roll*.66+.48*wobble);
   this.seat.position.y+=Math.sin(t*10)*run*.08;
   this.body.rotation.z+=roll*.49;
   if(!showcase&&a.motion&&!a.down){
      const v=a.motion.tilt,k=slash?.23:1;
      this.seat.rotation.z+=v.z*k;this.seat.rotation.x+=v.x*k*.48;
      this.seat.position.y-=a.motion.compression*.83;
      this.body.rotation.x+=v.x*k*.77;this.body.rotation.y+=v.y*k
   }
   this.body.position.y+=.046*Math.sin(t*3.2);
   this.head.rotation.set(.061*Math.sin(t*2.67)-.125*run,showcase?.18*Math.sin(t*1.69):0,-.08+.06*Math.sin(t*2));
   this.arms[0].rotation.set(-.63*(a.recoil||0)+.14*Math.sin(t*2.4),a.guard?.73:0,0);
   this.keys.rotation.z-=a.guard?1.83:0;
   this.arms[1].rotation.x+=.058*Math.sin(t*2.25);
   this.coffee.rotation.x-=.37*wobble;
   for(const {ankle,s} of this.legs)ankle.rotation.x+=.11+.16*Math.sin(t*(3+run*9)+s*1.6);
   if(showcase&&t%5.4<1.94)this.layer('Sip',t%5.4/1.94);
   if(act?.kind==='sign')this.layer('Approve',u);
   if(slash)this.layer('Smack',swingClip(act,10/22),1,act.step===1);
   if(run>.001)this.layer('Roll',this.drive/.28,run);
   if(hit&&a.impact){
      const phase=1-hit/a.impact.duration;
      this.layer('Shock',phase,sat(a.impact.power));
      if(a.impact.cut)this.seat.rotation.z+=.34*a.impact.side*Math.sin(phase*PI*2)*(1-phase)
   }
   const shot=shotMotion(this,a,dt,showcase||slash||act?.kind==='sign');
   this.seat.position.z-=shot.pull*.62;
   this.seat.position.y-=shot.sink*.41;
   this.seat.rotation.y+=shot.turn*.86;
   this.body.rotation.x+=.31*run-shot.rock*1.46;
   this.body.rotation.y+=.58*shot.turn;
   this.head.rotation.x+=shot.rock-.12*run;
   this.arms[0].rotation.x-=.51*shot.pull+.25*shot.brace;
   this.arms[1].rotation.z+=.74*shot.brace;
   this.coffee.rotation.x-=.24*shot.brace;
   if(!showcase&&!slash&&!a.down&&a.motion){
      // Rigid sleeves have no elbow. Pivot at the shoulder and keep the
      // cup level as the seat takes the initial roll.
      const lean=this.cupLean=damp(this.cupLean||0,a.motion.tilt.z,11,dt);
      this.seat.position.x+=lean*.86;this.head.rotation.z-=lean*.8;
      this.arms[0].rotation.x-=(a.pitch||0)*shot.hold;
      this.coffee.rotation.z-=lean*1.27
   }
   if(hit&&a.impact)this.seat.rotation.z+=.26*a.impact.side*Math.sin(PI*hit/a.impact.duration);
   if(slash){
      const phase=swingProgress(act)-contactPhase(act);
      const tail=smoothstep(phase,.21,.33)*(1-smoothstep(phase,.34,.56));
      this.seat.rotation.y+=(act.step===1?-1:1)*tail*.89;
      this.body.rotation.x+=.41*tail;
      const swing=smoothstep(phase,-.21,.17)*2-1;
      if(act.style==='dive'||act.style==='lift'){
         const sign=act.style==='dive'?1:-1;
         this.arms[0].rotation.x+=sign*swing*.98;
         this.body.rotation.x+=sign*swing*.36
      }else if(act.style==='flank')this.seat.rotation.y+=swing*.62*(act.side||1);
      else if(act.style==='stab'||act.style==='counter')this.body.position.z+=.42*(1-swing*swing)
   }
   if(this.carry.fade)for(const node of this.bones)this.carry.mix(node);
   if(slash){
      const phase=swingProgress(act)-contactPhase(act),edge=this.blades[0];
      aimLimb(this.root,this.arms[0],act.step===1?edge.tip:edge.base,1-smoothstep(Math.abs(phase),.028,.174))
   }
    finishPerformance(this, a, dt, showcase);
   poseRecovery(this,a);settleRecovery(this,a);
   this.mat.emissive.setRGB(hit*.72,hit*.14,hit*.04)
 }
 destroy(){dispose(this.root)}
}

function paper(parent){return prop(parent,'clerk','AirMail',0,0,0,paperMaterial())}
function stampModel(parent){
 const root=prop(parent,'clerk','Seal',0,0,0,paperMaterial());
 sign(root,0,1.33,4.56,5,1.52,'#b40e1d','#ffedc3','通过');
 return root
}
const teal=0x35f1d7;

const notes={pink:[0xff599c,'设计'],blue:[0x40bfff,'研发'],gold:[0xffcc34,'产品']};
export function officeProps(fx,sim,cam,t){
 const cache=fx.officeCache??=new Map();
 for(const list of cache.values()){for(const m of list)m.visible=false;list.used=0}
 function get(type,build){
    if(!cache.has(type))cache.set(type,Object.assign([],{used:0}));
    const list=cache.get(type),i=list.used++;
    const m=list[i]??=build();m.visible=true;return m
 }
 for(const z of sim.zones)if(z.kind==='stamp'){
    const m=get('stamp',()=>stampModel(fx.root)),u=sat(1-z.left/.45);
    m.position.copy(z.p);m.position.y+=8.2-12.15*u*u*u+Math.sin(z.left*14)*.32;
    m.rotation.y=Math.atan2(cam.position.x-z.p.x,cam.position.z-z.p.z);
    m.rotation.z=.15*Math.sin(13*z.left)*(1-u);m.scale.setScalar(.65+.35*sat((1.1-z.left)*4))
 }
 for(const s of sim.shots)if(s.a.desk&&s.port==null){
    const dir=s.v.clone().normalize(),note=notes[s.type];
    const m=get(s.type,()=>note?sign(fx.root,0,0,0,4.5,2.75,'#'+note[0].toString(16),'#131832',note[1]):paper(fx.root));
    m.position.copy(s.p);
    if(note){m.quaternion.copy(cam.quaternion);m.rotateZ(.26*Math.sin(t*14+s.key))}
    else{m.quaternion.setFromUnitVectors(V(0,0,1),dir);m.rotateZ(.47*Math.sin(t*16+s.key))}
    fx.lightPaths.tracer(s,dir,note?note[0]:teal,.24,13,.29);
    fx.glow(s.p,2,note?note[0]:teal,.48)
 }
}
