import {T,V,PI,UP,smoothstep,lerp} from './common.js';
import {swingProgress} from './swingMotion.js';

const down=V(0,-1,0),w=V(),v=V(),goal=V(),joint=V(),axis=V(),pole=V(),shoulder=V();
const fore=new T.Quaternion(),upper=new T.Quaternion(),align=new T.Quaternion(),q=new T.Quaternion();
const orientation=new T.Quaternion(),rest=new T.Quaternion(),roll=new T.Quaternion();
const local=(r,node,out)=>r.root.worldToLocal(node.getWorldPosition(out));
// Two rigid links; resolve the wrist from a target, keeping the elbow
// outboard of the rib cage. Joint length is unchanged even at full reach.
export function hold(r,i,target,rotation,weight){
   const {arm,elbow,wrist,blade,s}=r.arms[i];
   local(r,arm,shoulder);
   const l=-elbow.position.y,f=-wrist.position.y;
   axis.subVectors(target,shoulder);
   const d=T.MathUtils.clamp(axis.length(),Math.abs(l-f)+.02,l+f-.012);
   const along=(d*d+l*l-f*f)/(2*d);
   axis.normalize();
   pole.set(.96*s,-.46,-.65);
   pole.addScaledVector(axis,-pole.dot(axis)).normalize();
   joint.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
   upper.setFromUnitVectors(down,v.copy(joint).normalize());
   fore.setFromUnitVectors(down,axis.multiplyScalar(d).sub(joint).normalize());
   const inv=arm.parent.getWorldQuaternion(q).invert().multiply(r.root.getWorldQuaternion(align));
   arm.quaternion.slerp(inv.multiply(upper),weight);
   elbow.quaternion.slerp(upper.invert().multiply(fore),weight);
   wrist.quaternion.slerp(fore.invert().multiply(rotation),weight);
   blade.quaternion.slerp(rest,weight)
}
// The carrier is bolted to the forearm. Turn the whole arm toward the
// attacker so that the face of the shield covers the centre of the chest.
const brace=new T.Quaternion().setFromEuler(new T.Euler(0,-PI/2,-.48,'ZYX'));
const reachOut=new T.Quaternion().setFromUnitVectors(down,V(-.32,-.34,1.27).normalize());
export function raiseShield(r){
   const {arm,elbow}=r.arms[1];
   const inv=arm.parent.getWorldQuaternion(q).invert().multiply(r.root.getWorldQuaternion(align));
   arm.quaternion.slerp(inv.multiply(reachOut),r.guard);
   elbow.quaternion.slerp(fore.copy(reachOut).invert().multiply(brace),r.guard)
}
// The steel point extends beyond the beam emitter. This locator also
// drives the collision bake for both the separate and coupled swords.
export function markSword(b){
   b.base.position.set(0,.47,.02);b.base.quaternion.identity();
   b.tip.position.set(-.169,8.54-.47,-.02)
}
function sight(r,a,h,hand,out,weight){
   if(!weight||!h.aimVector)return;
   // aimVector is in world axes relative to this pilot. Player and camera
   // rotation never change which point the server locked for this sweep.
   v.copy(h.aimVector).applyQuaternion(r.root.getWorldQuaternion(q).invert()).sub(hand).normalize();
   out.lerp(v,weight).normalize()
}
function knife(r,a,h,u){
   const {port,hinge,handle}=r.dagger,b=r.blades[0],second=h.step===1;
   if(h.sheathe&&u>h.sheathe){
      const stop=h.sheathe+.19;
      u=lerp(h.sheathe,1,smoothstep(u,h.sheathe,stop))
   }
   const pick=second?1:smoothstep(u,.12,.28);
   const home=second?smoothstep(u,.70,.91):smoothstep(u,.79,1);
   const twist=second?smoothstep(u,.10,.52):smoothstep(u,.465,.795);
   // Peel out to the right, slash across the chest, reverse the wrist
   // and hook back. The blade folds only after it clears the opponent.
   const drawn=pick*(1-home);
   if(second){
      goal.set(lerp(.59,-2.68,twist),5.85-1.46*twist,1.46+1.53*Math.sin(PI*twist));
      w.set(lerp(1.1,-1.45,twist),.51-.92*twist,.81);
   }else{
      goal.set(lerp(-2.93,.59,twist),4.55+1.3*twist,1.49+1.49*Math.sin(PI*twist));
      w.set(lerp(-.82,1.1,twist),.76-.25*twist,1.08)
   }
   const focus=1-smoothstep(Math.abs(u-h.contact),.023,.17);
   // Angle down from the raised fist toward the reactor on contact.
   w.y=lerp(w.y,-.29,focus);w.normalize();
   sight(r,a,h,goal,w,focus);
   orientation.setFromUnitVectors(UP,w).multiply(roll.setFromAxisAngle(UP,-PI*.39));
   local(r,port,v);goal.lerp(v,1-drawn);
   q.copy(r.root.getWorldQuaternion(align)).invert().multiply(port.getWorldQuaternion(align));
   orientation.slerp(q,1-drawn);
   const held=second?u<.91:u>=.12&&u<1;
   const parent=held?b.node:port;
   if(handle.parent!==parent)parent.add(handle);
   handle.position.setScalar(0);handle.quaternion.identity();
   const reach=second?1-smoothstep(u,.91,1):smoothstep(u,0,.12);
   hold(r,0,goal,orientation,reach);
   const open=(second?1:smoothstep(u,.146,.343))*(1-smoothstep(u,second?.66:.77,second?.86:.96));
   hinge.rotation.z=2.91*(1-open);
   // The ribbon and collision bake use the moving blade, not the fist.
   b.base.position.copy(hinge.position);b.base.quaternion.copy(hinge.quaternion);
   b.tip.position.copy(r.dagger.point.position);
   b.node.visible=held
}
function assault(r,a,h,u){
   const scissor=!!h.step;
   const swing=smoothstep(u,.11,.59),pull=smoothstep(u,.43,.80);
   const stab=smoothstep(u,.18,.53);
   for(let i=0;i<2;i++){
      const s=i?1:-1;
      if(!scissor){
         // Shoulder-first lunge. The trailing blade opens into a low V.
         if(!i){
            goal.set(-2+1.48*stab,5.16-.35*stab,.41+2.85*stab);
            w.set(-1.43*(1-stab),-.36,.69)
         }else{
            goal.set(2.82,4.94,.27+1.07*stab);
            w.set(1.42,-.62,-.76+1.08*stab)
         }
      }else{
         // A low backswing passes under the hilt of the leading sword.
         // Offset the planes, so the hands do not pass through one another.
         const spread=smoothstep(u,0,.16),cross=smoothstep(u,.17,.49);
         goal.set(s*(lerp(i?2.82:.52,2.12,spread)-1.56*cross+pull*2),
            (i?4.86:4.81)-.79*spread+2.11*swing+.37*s+pull*.36,lerp(i?1.34:3.26,2.18,spread)+.68*Math.sin(PI*cross)-pull*.9);
         w.set(s*(lerp(i?1.42:0,1.18,spread)-2.43*cross+pull*2.64),-.46-.5*spread+1.98*cross,1.1-.5*pull)
      }
      w.normalize();
      if(scissor||!i)sight(r,a,h,goal,w,1-smoothstep(Math.abs(u-h.contact),.025,.149));
      orientation.setFromUnitVectors(UP,w).multiply(roll.setFromAxisAngle(UP,s*.73));
      hold(r,i,goal,orientation,(scissor?1:smoothstep(u,0,.21))*(1-smoothstep(u,.76,1)))
   }
}
export function impulseArms(r,a,h){
   const {port,hinge,handle}=r.dagger;
   if(h?.knife){knife(r,a,h,swingProgress(h));return}
   if(handle.parent!==port)port.add(handle);
   hinge.rotation.z=2.91;
   if(h?.assault&&!h.form)assault(r,a,h,swingProgress(h))
}
