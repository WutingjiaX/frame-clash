import {launcherAge} from './shoulderLauncher.js';
import {swingClip} from './swingMotion.js';
import {T,sat,lerp,clamp,smoothstep,damp} from './common.js';
import {fireAt} from './support.js';

const names=['Hover','Boost','Brake','Settle','Guard','Fire','Siege','Stagger','Release','Cross','Reverse','Breaker','Rising','Pierce','Unfold'];
const q=new T.Quaternion(),tmp=new T.Quaternion();
const idle=new T.Quaternion(),linkMatrix=new T.Matrix4();
const standalone=['tankR','tankL','binderR','binderL','skirtR','skirtL'];
// Convert absolute object-space keys once, relative to each link's real bind
// pose. This lets a clip accent the simulation's IK without replacing its aim.
export function compileClips(source,rests,required=names){
 const clips={};
 for(const clip of source){
   const tracks=[];
   for(const raw of clip.tracks){
      const track=raw.clone();
      const [name,property]=track.name.split('.');
      const rest=rests.get(name);
      if(!rest||!['quaternion','position'].includes(property))throw Error('Invalid joint '+track.name);
      const a=track.values;
      if(property==='quaternion'){
         const inv=rest.quaternion.clone().invert();
         for(let i=0;i<a.length;i+=4){
            q.fromArray(a,i).premultiply(inv).normalize();
            if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
            q.toArray(a,i)
         }
      }else for(let i=0;i<a.length;i+=3){
         a[i]-=rest.position.x;a[i+1]-=rest.position.y;a[i+2]-=rest.position.z
      }
      tracks.push(track)
   }
   clips[clip.name]=new T.AnimationClip(clip.name,clip.duration,tracks,T.AdditiveAnimationBlendMode)
 }
 for(const key of required)if(!(clips[key]?.duration>0))throw Error('Missing clip '+key);
 return clips
}

// Animation time comes from simulation state, including per-actor hitstop,
// melee contact, network interpolation and independently delayed fin launches.
export class Motion{
 constructor(nodes,rest,clips,material){
    this.nodes=nodes;this.rest=rest;this.material=material;
    this.driver=new T.Group();this.joints={};this.layers={};
    this.mixer=new T.AnimationMixer(this.driver);this.hinges=[];this.batches=[];
    for(const clip of Object.values(clips)){
       if(clip.name==='Unfold'){
          for(const tr of clip.tracks){
             const name=tr.name.split('.')[0],index=Number(name.at(-1));
             (this.hinges[index]??=[]).push({name,sample:tr.createInterpolant(),len:clip.duration})
          }
          continue
       }
       for(const track of clip.tracks){
          const name=track.name.split('.')[0];
          if(this.joints[name])continue;
          const obj=new T.Object3D();obj.name=name;this.driver.add(obj);this.joints[name]=obj
       }
       const action=this.mixer.clipAction(clip);
       action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
       action.weight=0;action.paused=true;action.play();
       this.layers[clip.name]=action
    }
    this.drive=0;this.brace=0;this.locks=0;this.fan=0;this.last='';this.swingPhase=0;
    this.grip=nodes.rifle.userData.front;
 }
 // Slide the neck spindle only as far as needed to clear the collar.
 // Project the helmet's lower support points into chest space using the
 // Y row of the final rotation. Pure yaw needs no additional lift.
 seatHelmet(){
    const head=this.nodes.head,{x,y,z,w}=head.quaternion;
    const side=Math.abs(2*(x*y+z*w)),up=1-2*(x*x+z*z),aft=2*(y*z-x*w);
    const nape=.18*up+.31*side+.47*aft-.18;
    const jaw=.24*up+.18*side-.30*aft-.24;
    const chin=.24*up+.05*side-.46*aft-.31;
    head.position.y=this.rest.get('head').position.y+Math.max(0,nape,jaw,chin);
    // A sliding socket fills the exposed spindle. Limit its top by the
    // rotated jaw plane, including simultaneous pitch and roll.
    const slope=Math.hypot(side,aft);
    const drop=(.251+.28*slope)/Math.max(.5,up);
    this.collar.position.set(head.position.x,Math.min(1.89,head.position.y-drop),head.position.z-.009);
    this.collar.sleeve.scale.y=Math.max(1,(head.position.y-this.collar.position.y-.115)/.15)
 }
 layer(name,phase,weight=1){
    const action=this.layers[name];
    action.weight=sat(weight);
    action.time=action.getClip().duration*sat(phase)
 }
 sample(a,t,dt,show,ctx){
    const {attacking,impact,phaseHit,dash,block,swing,brake,aim}=ctx;
    for(const name in this.layers)this.layers[name].weight=0;
    const live=!show&&!a.dead;
    const guarding=live&&a.guard;
    const running=live&&(a.sprinting||a.dash>0);
    const fins=live&&a.nodes?.some(n=>n.state!=='dock'&&n.time>=0);
    this.drive=running?Math.min(.3,this.drive+dt):dash>.02?this.drive:0;
    this.brace=guarding?Math.min(.218,this.brace+dt):block>.02?this.brace:0;
    this.locks=fins?Math.min(.3,this.locks+dt):0;
    this.fan=damp(this.fan,fins?1:0,22,dt);
    this.layer('Hover',(t*.42)%1,show?.78:.54*(1-dash)*(1-swing)*(1-aim));
    if(live){
       const deploy=a.act?.support;
       const driving=(1-swing)*(1-block)*(1-aim*.62)*(1-brake)*(deploy?0:1);
       this.layer('Boost',this.drive/.3,dash*driving*(a.retreat?.42:1));
       if(a.brake>0)this.layer('Brake',1-a.brake/.17,1-swing);
       if(a.landing>0)this.layer('Settle',1-a.landing/.205,(a.landPower||1)*(1-swing));
       if(impact)this.layer('Stagger',phaseHit,clamp(impact.power*.84,.22,1));
       if(block>0)this.layer('Guard',this.brace?this.brace/.218:1,block*(1-swing));
       this.layer('Release',this.locks?this.locks/.30:1,this.fan);
       if(deploy&&a.act.t>=fireAt)this.layer('Siege',(a.act.t-fireAt)/.367);
       else if(!deploy&&launcherAge(a)<.37)this.layer('Siege',launcherAge(a)/.37,1-swing);
       if(!deploy&&a.recoil>0&&!attacking)this.layer('Fire',1-a.recoil,(1-block)*(1-swing));
       if(attacking){
          const h=a.act;
          this.last=h.style==='lift'?'Rising':h.kind==='thrust'||h.style==='stab'||h.style==='counter'?'Pierce':h.heavy?'Breaker':h.step%2?'Reverse':'Cross';
          this.swingPhase=swingClip(h)
       }
       if(this.last&&swing>.001)this.layer(this.last,this.swingPhase,swing);
    }
    this.mixer.update(0);
    // Hard-point translation and trim are evaluated from rest every frame.
    const n=this.nodes,j=this.joints;
    n.pelvis.position.add(j.pelvis.position);
    n.chest.quaternion.multiply(j.chest.quaternion);
    n.head.quaternion.multiply(j.head.quaternion);
    for(const name of standalone)n[name].quaternion.copy(this.rest.get(name).quaternion).multiply(j[name].quaternion);
    n.barrel.position.copy(this.rest.get('barrel').position).add(j.barrel.position);
    this.grip.position.z=3.817+j.barrel.position.z;
    this.legBlend=(a.airborne||a.alt>.08?1:dash*.5)*(1-swing)
 }
 arm(link,target){
    return target.multiply(this.joints[link.name].quaternion)
 }
 lower(side,thigh,shin,foot,show){
    const p=this.nodes[side<0?'skirtR':'skirtL'];
    if(this.legBlend>0&&!show){
       for(const part of [thigh,shin,foot]){
          q.identity().slerp(this.joints[part.name].quaternion,this.legBlend);
          part.quaternion.multiply(q)
       }
    }
    const knee=Math.max(0,-thigh.rotation.x-.24);
    if(!show&&knee>0)p.rotateX(-Math.min(.64,knee*.62))
 }
 fin(index,node,glow){
    const docked=!node||node.state==='dock'||node.time<0;
    const returning=node?.state==='back';
    const time=docked?0:node.state==='screen'||node.rejoin?1:returning?1-smoothstep(node.time/node.len,.23,.86):sat((node.time-.05)/.315);
    const open=node?.state==='guard'||node?.state==='screen'?1:node?.flash?.74:node?.aim?.81:.51;
    for(const {name,sample,len} of this.hinges[index]){
       tmp.fromArray(sample.evaluate(time*len));
       q.copy(idle).slerp(tmp,open);
       this.nodes[name].quaternion.copy(this.rest.get(name).quaternion).multiply(q)
    }
    glow.position.y=lerp(-2.21,-.12,smoothstep(time,0,.51));
    glow.scale.setScalar(docked?.71:node.flash?2.12:node.aim?1.52:1.05);
 }
 syncArray(){
    // All satellites are in actor space. Each leaf is parented to its core.
    for(const {mesh,links} of this.batches){
       for(let i=0;i<links.length;i++){
          const link=links[i],parent=link.parent;
          link.updateMatrix();
          if(parent!==this.nodes.Hull){
             parent.updateMatrix();linkMatrix.multiplyMatrices(parent.matrix,link.matrix)
          }else linkMatrix.copy(link.matrix);
          mesh.setMatrixAt(i,linkMatrix)
       }
       mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()
    }
 }
 dispose(){
    for(const {mesh} of this.batches)mesh.dispose();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.driver);
    this.finDepth?.dispose();
    this.fins?.dispose();this.material.dispose()
 }
}
