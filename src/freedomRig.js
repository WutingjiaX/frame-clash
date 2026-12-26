import {contourFreedom} from './freedomContour.js';
import {sfLight} from './freedomLight.js';
import {T,V,PI,sides,sat,smoothstep,group,UP} from './common.js';
import {library} from './foundry.js';
import {sprite} from './geometry.js';
const q=()=>new T.Quaternion();
const label=s=>s<0?'R':'L';
function sail(parent,s){
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute([0,-.11,0,s*1.41,-.52,-1.09,s*4.8,.02,-4.76,s*1.84,.42,-1.47,0,.11,0],3));
   geo.setAttribute('uv',new T.Float32BufferAttribute([0,0,.29,0,1,.5,.36,1,0,1],2));
   geo.setIndex([0,1,3,0,3,4,1,2,3]);
   const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{t:{value:0},power:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 v; uniform float t,power;
      void main(){float f=abs(v.y-.5)*2.;float spark=pow(.5+.5*cos(v.y*52.+v.x*8.-t*13.),6.);
      vec3 c=mix(vec3(.04,.11,1.),vec3(.15,.98,1.),1.-f)+spark*.56;
      gl_FragColor=vec4(c,power*(1.-smoothstep(.16,1.,v.x))*(1.-smoothstep(.39,1.,f))*(.65+spark));}`});
   const m=new T.Mesh(geo,mat);parent.add(m);m.visible=false;return m
}
// Blender stores all eight leaves folded. Rotate in the backpack plane
// before applying the individual sweep, so each glides in its own plane.
export const helmetLift=.088;
const openAngles=[.827,.339,-.108,-.917];
export function fan(wing,s,i,amount){
   const folded=[-.915,-1.032,-1.263,-1.411][i];
   wing.rotation.set(0,s*(.081+.019*i),s*(folded+(openAngles[i]-folded)*amount),'ZYX')
}
export function fit(r){
   const links=r.studio.links;
   r.emitters=r.guns.map(g=>g.front);
   for(const gun of r.guns)gun.flash.material.color.setHex(sfLight.rifle);
   r.feathers=[];r.shields=[];r.rest=library('freedom').nodes;
   contourFreedom(r.rest);
   for(const s of sides){
      const l=label(s);
      r.emitters[s<0?2:3]=group(links['extension'+l],0,.07,3.84);
      for(let i=0;i<4;i++){
         const wing=links['wing'+l+i],pod=links['dragoon'+l+i];
         const jet=sail(wing,s);
         const flare=sprite(pod,s*3.45,0,0,sfLight.rifle,.78,0);
         r.emitters[5+2*i+(s>0?1:0)]=flare;
         r.feathers.push({s,i,wing,pod,jet,flare})
      }
      const shield=new T.Mesh(new T.CircleGeometry(1,10),new T.MeshBasicMaterial({color:0x38dfff,transparent:true,opacity:.29,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false}));
      const border=new T.Mesh(new T.RingGeometry(.95,1,10),shield.material.clone());
      border.material.opacity=.84;shield.add(border);
      links['forearm'+l].add(shield);shield.position.set(.57*s,-.92,0);
      shield.visible=false;r.shields.push(shield)
   }
   r.emitters[4]=r.iris=sprite(r.body,0,.51,1,sfLight.plasma,2.36,0)
}
export function park(r,t){
   for(const [name,entry] of r.rest){
      const obj=r.studio.links[name];if(!obj||obj===r.root)continue;
      obj.position.copy(entry.position);obj.quaternion.copy(entry.quaternion)
   }
   r.cradle.position.setScalar(0);r.cradle.quaternion.identity();
   r.head.rotateY(Math.sin(t*.82)*.042);
   seatHelmet(r);
   for(const {arm,gunRoot,blade,s} of r.arms){
      arm.rotateZ(.046*s);gunRoot.visible=false;blade.visible=false
   }
   for(const {jet,flare} of r.feathers){jet.visible=false;flare.material.opacity=0}
   for(const shield of r.shields)shield.visible=false;
   for(const {exhaust,halo} of r.nozzles){exhaust.visible=false;halo.material.opacity=.11}
   for(const {contact,ankle} of r.legs)if(contact){
      contact.visible=true;r.root.worldToLocal(ankle.getWorldPosition(contact.position));contact.position.y=.025
   }
   r.iris.material.opacity=r.mat.userData.flash.value=0
}
// Two hands stay on the grips as the forward receiver takes the rear muzzle.
// Solve shoulder and elbow in chest space without stretching either bone.
function couple(r,{arm,elbow,gunRoot,s},pitch,w){
   if(!w)return;
   const dir=V(0,0,1).applyAxisAngle(V(1,0,0),-pitch);
   const local=r.body.getWorldQuaternion(q()).invert().multiply(r.root.getWorldQuaternion(q()));
   const target=V(0,.22,1.12).addScaledVector(dir.applyQuaternion(local),s<0?-1.04:1.04);
   const axis=target.sub(arm.position);
   const d=Math.min(2.839,axis.length()),u=1.361,v=1.487,proj=(d*d+u*u-v*v)/(2*d);
   axis.normalize();
   const pole=V(s,-1,-.25);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
   const hinge=axis.clone().multiplyScalar(proj).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-proj*proj)));
   const shoulder=q().setFromUnitVectors(V(0,-1,0),hinge.clone().normalize());
   const lower=q().setFromUnitVectors(V(0,-1,0),axis.multiplyScalar(d).sub(hinge).normalize());
   arm.quaternion.slerp(shoulder,w);
   elbow.quaternion.slerp(shoulder.invert().multiply(lower),w);
   gunRoot.quaternion.slerp(lower.invert().multiply(local).multiply(q().setFromAxisAngle(V(1,0,0),-pitch)),w)
}
// Use the authored neck pivot in battle as in the hangar. Project the
// lower corners of the nape, side pods and chin onto the collar's up axis.
function seatHelmet(r){
   const rot=r.head.rotation;
   rot.x=Math.max(-.46,Math.min(.46,rot.x));
   rot.z=Math.max(-.24,Math.min(.24,rot.z));
   const {x,y,z,w}=r.head.quaternion;
   const side=Math.abs(2*(x*y+z*w)),up=1-2*(x*x+z*z),fore=2*(y*z-x*w);
   const nape=.194*up+.313*side+.408*fore;
   const ear=.218*up+.31*side-.012*fore;
   const cheek=.26*up+.301*side+Math.max(-.391*fore,-.126*fore);
   // At high yaw the red chin sweeps across the raised side vents.
   const chin=.298*up+.07*side-.622*fore-.105*(1-smoothstep(Math.abs(rot.y),.25,.6));
   // The gold collar rises to 1.799 in torso space. Keep the cheek
   // blades clear at both ends of their swept lower edge.
   r.head.position.y=Math.max(r.rest.get('head').position.y+helmetLift,1.812+Math.max(nape,ear,cheek,chin))
}
export function pose(r,a,t,dt){
   seatHelmet(r);
   const links=r.studio.links,h=a.act,full=h?.kind==='ult',shoot=h?.kind==='calidus',force=a.awake||a.wings||full;
   const rail=full?smoothstep(h.t,0,.7)*(1-smoothstep(h.t,3.52,4)):sat(Math.min((.86-(a.railPose||0))/.26,(a.railPose||0)/.28));
   const join=Math.max(smoothstep(a.join||0,.17,.655),sat((a.sniper||0)/.18));
   r.iris.material.opacity=shoot||full?.4+.45*Math.pow(Math.cos(t*13),2):0;
   for(const [j,arm] of r.arms.entries()){
      const {s}=arm,l=label(s),pivot=links['rail'+l];
      pivot.rotation.set((PI*.5)*(1-rail)-rail*(a.pitch||0),0,0);
      links['extension'+l].position.z=-1.91*(1-rail)-((full?a.recoil:a.mountKick)||0)*rail*.154;
      const shield=r.shields[j];shield.visible=!!a.guard&&(s>0||!a.aim);
      if(shield.visible){
         shield.quaternion.copy(shield.parent.getWorldQuaternion(q()).invert()).multiply(r.root.getWorldQuaternion(q()));
         shield.scale.set(1.43,2.16,1)
      }
      if(s<0){
         // Telescope the rear barrel into the receiver before the grips meet.
         links.slideR.position.z-=join*1.42;
         arm.gunRoot.userData.front.position.z-=join*1.42
      }
      couple(r,arm,a.pitch||0,join);
      if(full){
         // Raise both wrists and drive the rifles from the shoulders. Remove
         // chest, elbow and wrist roll before aligning the barrel with the lock.
         const w=smoothstep(h.t,.29,.98)*(1-smoothstep(h.t,3.56,4));
         const kick=(a.recoil||0)*.105;
         const rot=q().setFromEuler(new T.Euler(-1.03-(a.pitch||0)*.56+kick,0,s*.26,'ZXY'));
         arm.arm.quaternion.slerp(rot,w);
         arm.elbow.quaternion.slerp(rot.setFromAxisAngle(V(1,0,0),-.54-(a.pitch||0)*.44-kick*1.33),w);
         const local=arm.gunRoot.parent.getWorldQuaternion(q()).invert().multiply(r.root.getWorldQuaternion(q()));
         local.multiply(rot.setFromEuler(new T.Euler(-(a.pitch||0)-kick*.24,-s*.028,0,'YXZ')));
         arm.gunRoot.quaternion.slerp(local,w);
         arm.gunRoot.visible=true;arm.blade.visible=false
      }
   }
   const target=force?1:(a.sprinting||a.dash) ? .64 : a.airborne ? .84 : .73;
   r.spread=(r.spread??target)+(target-(r.spread??target))*(1-Math.exp(-dt*10));
   for(const {s,i,wing,pod,jet,flare} of r.feathers){
      fan(wing,s,i,r.spread);
      const p=a.pods?.[2*i+(s>0?1:0)];
      wing.rotateZ(s*(.047*Math.sin(t*2.4+i)+(!force&&a.sprinting?-.28:0)));
      jet.visible=!a.awake&&!!(force||a.sprinting||a.dash);
      if(jet.visible){
         jet.material.uniforms.t.value=t+i*.26;jet.material.uniforms.power.value=full?1.23:.76;
         jet.scale.setScalar(a.sprinting?1.1:.61)
      }
      flare.material.opacity=(p?.flash||0)*4;
      if(!p)continue;
      const k=Math.min(sat(p.age/.29),full?1:sat(a.wings/.42));
      const dir=(p.b?.p||a.p).clone().addScaledVector(UP,4.2).sub(p.p).normalize();
      const point=p.p.clone().addScaledVector(dir,-3.38);
      pod.position.lerp(wing.worldToLocal(point),k);
      pod.quaternion.slerp(wing.getWorldQuaternion(q()).invert().multiply(q().setFromUnitVectors(V(s,0,0),dir)),k)
   }
}
export function dispose(r){
   for(const {jet} of r.feathers){jet.geometry.dispose();jet.material.dispose()}
   for(const shield of r.shields)shield.traverse(m=>{m.geometry.dispose();m.material.dispose()})
}
