import {SIEGE} from './content/roster.js';
import {T,V,UP,clamp,sat,smoothstep,damp} from './common.js';
import {contactPhase} from './melee.js';

// Resolve both links against a planted sole while the shoulders swing.
// Work in chassis space, but remember world position (or deck-local on a
// moving flagship). At boost speed let the animated legs take off normally.
const down=V(0,-1,0),xAxis=V(1,0,0),target=V(),socket=V();
const hipInv=new T.Quaternion(),thigh=new T.Quaternion(),shin=new T.Quaternion(),feet=new T.Quaternion();
export function plantFoot(rig,a,limb,stance,dt){
   const {s,leg,knee,ankle}=limb;
   if(!stance&&!limb.planted)return;
   if(a.down||a.airborne||!a.v||!a.kick){limb.planted=limb.stepTime=0;limb.pinned=false;return}
   const speed=Math.hypot(a.v.x+a.kick.x,a.v.z+a.kick.z);
   const weight=stance*(1-smoothstep(speed,9,39));
   limb.planted=damp(limb.planted||0,weight,weight>.5?41:23,dt);
   if(limb.planted<.002){limb.planted=limb.stepTime=0;limb.pinned=false;return}
   const anchor=limb.anchor??=V();
   const ox=a.p.x-(a.deck>=0&&a.target?.port?a.target.p.x:0);
   const oz=a.p.z-(a.deck>=0&&a.target?.port?a.target.p.z:0);
   const lateral=leg.position.x+s*(rig.id===SIEGE?.63:.48);
   const stride=s*(rig.id===SIEGE?.78:.98);
   const c=Math.cos(a.yaw),t=Math.sin(a.yaw);
   const x=ox+lateral*c+stride*t,z=oz-lateral*t+stride*c;
   // Take a short step when the planted sole falls behind, rather than
   // teleporting both ankles when the chassis crosses the old threshold.
   const drift=Math.hypot(x-anchor.x,z-anchor.z);
   let rise=0;
   if(!limb.pinned||drift>3.8||dt>.2){
      anchor.set(x,0,z);
      limb.stepTime=0
   }else{
      if(!limb.stepTime&&drift>(s<0?.82:1.12)&&!rig.legs.some(other=>other!==limb&&other.stepTime)){
         (limb.departure??=V()).copy(anchor);
         limb.stepTime=.105
      }
      if(limb.stepTime){
         limb.stepTime=Math.max(0,limb.stepTime-dt);
         const u=1-limb.stepTime/.105;
         anchor.set(x,0,z).lerp(limb.departure,1-smoothstep(u,0,1));
         rise=.29*Math.sin(Math.PI*u)
      }
   }
   limb.pinned=weight>.6;
   if(!limb.pinned)limb.stepTime=0;
   target.set((anchor.x-ox)*c-(anchor.z-oz)*t,(rig.nu?.614:.544)+rise,(anchor.x-ox)*t+(anchor.z-oz)*c);
   const hip=rig.hip;
   socket.copy(leg.position).applyQuaternion(hip.quaternion).add(hip.position);
   target.sub(socket);
   const upper=-knee.position.y,lower=-ankle.position.y;
   const dist=clamp(target.length(),Math.abs(upper-lower)+.01,upper+lower-.002);
   const bend=Math.acos(clamp((dist*dist-upper*upper-lower*lower)/(2*upper*lower),-1,1));
   const fold=Math.atan2(lower*Math.sin(bend),upper+lower*Math.cos(bend));
   thigh.setFromUnitVectors(down,target.normalize()).multiply(shin.setFromAxisAngle(xAxis,-fold));
   shin.setFromAxisAngle(xAxis,bend);
   feet.copy(thigh).multiply(shin).invert().multiply(hipInv.setFromAxisAngle(UP,s*.106));
   thigh.premultiply(hipInv.copy(hip.quaternion).invert());
   leg.quaternion.slerp(thigh,limb.planted);
   knee.quaternion.slerp(shin,limb.planted);
   ankle.quaternion.slerp(feet,limb.planted)
}

// Visual time can interpolate between two network samples. Damage, cancels
// and the lock target always use the original simulation action.
export const swingProgress=h=>sat((h.poseT??h.t)/h.len);
export function swingClip(h,strike=10/24){
   const u=swingProgress(h),contact=contactPhase(h);
   return u<contact?strike*u/contact:strike+(1-strike)*(u-contact)/(1-contact)
}

// Store the real outgoing pose once per cut, including the last frame's IK.
// Resolve torso first, then limbs, then blade aim in the new grip's space.
// A packet may replace h on every sync, so object identity isn't a cut ID.
export class SwingBlend{
   constructor(parts){
      this.parts=new Map();
      for(const node of parts)if(node)this.parts.set(node,{q:node.quaternion.clone(),p:node.position.clone()});
      this.step=-1;this.fade=0
   }
   begin(a,h,dt,blendInitial=true){
      if(!h||h.over||dt>.2){this.step=-1;this.fade=0;return}
      if(this.step!==h.step||this.number!==a.attackNum||this.kind!==h.kind){
         const linked=this.step!==-1;
         this.number=a.attackNum;this.step=h.step;this.kind=h.kind;
         for(const [node,s] of this.parts){s.q.copy(node.quaternion);s.p.copy(node.position)}
         // A switch can happen between render frames. Only use the new
         // clip's sample on the switch frame, not the full previous frame.
         this.elapsed=linked?0:blendInitial?dt:Infinity;
         this.len=clamp(h.len*contactPhase(h)*.78,.07,.151)
      }else this.elapsed+=dt;
      // Late samples and low frame rates must still arrive exactly at contact.
      this.fade=1-smoothstep(Math.max(this.elapsed,h.poseT??h.t),0,this.len)
   }
   mix(node,rotation=node?.quaternion){
      if(!this.fade||!node)return;
      const s=this.parts.get(node);
      rotation.slerp(s.q,this.fade);
      node.position.lerp(s.p,this.fade)
   }
}

// Rotate about the shoulder. Keep the elbow bend, grip and forearm length
// from the authored clip. This correction is included in the baked path.
export function aimLimb(root,shoulder,tip,weight){
   if(weight<=0)return;
   const space=shoulder.parent;
   const now=space.worldToLocal(tip.getWorldPosition(V())).sub(shoulder.position);
   const dst=space.worldToLocal(root.localToWorld(V(0,4.28,5.15))).sub(shoulder.position);
   const q=new T.Quaternion().setFromUnitVectors(now.normalize(),dst.normalize());
   shoulder.quaternion.premultiply(new T.Quaternion().slerp(q,weight))
}

// Stabilise the grip in the chassis frame even as the chest rolls. Solve
// the two real links in shoulder space, keeping the elbow outside the ribs.
const downArm=V(0,-1,0),grip=V(),pole=V(),chestInv=new T.Quaternion();
const axisQ=new T.Quaternion(),foldQ=new T.Quaternion(),angles=new T.Euler();
export function braceArm(hip,body,arm,elbow,wrist,s,pitch,pull,weight){
   const upper=-elbow.position.y,lower=-wrist.position.y;
   if(upper<=0||lower<=0||weight<=.001)return;
   chestInv.copy(hip.quaternion).multiply(body.quaternion).invert();
   grip.set(-s*.11,Math.sin(pitch)-.13,Math.cos(pitch)).normalize().applyQuaternion(chestInv);
   const reach=clamp((upper+lower)*(.945-.17*pull),Math.abs(upper-lower)+.001,upper+lower-.001);
   const bend=Math.acos(clamp((reach*reach-upper*upper-lower*lower)/(2*upper*lower),-1,1));
   const fold=Math.atan2(lower*Math.sin(bend),upper+lower*Math.cos(bend));
   axisQ.setFromUnitVectors(downArm,grip);
   pole.set(s*.67,-1,-.21).applyQuaternion(chestInv).applyQuaternion(foldQ.copy(axisQ).invert());
   foldQ.setFromEuler(angles.set(fold,Math.atan2(-pole.x,-pole.z),0,'YXZ'));
   arm.quaternion.slerp(axisQ.multiply(foldQ),weight);
   elbow.quaternion.slerp(foldQ.setFromEuler(angles.set(-bend,0,0)),weight)
}
