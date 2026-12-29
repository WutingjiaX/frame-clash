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
   // A reach through the pole can flip the elbow by half a turn. Transport
   // the previous bend plane about the shoulder-to-grip line. Only the
   // swivel changes, preserving reach and blade orientation at contact.
   const prev=r.performancePose?.poles[i];
   if(prev&&weight>.95){
      if(prev.lengthSq()>.5){
         prev.addScaledVector(axis,-prev.dot(axis));
         if(prev.lengthSq()>.0001){
            prev.normalize();
            const turn=Math.atan2(v.crossVectors(prev,pole).dot(axis),prev.dot(pole));
            const max=r.performancePose.dt*17;
            pole.copy(prev).applyAxisAngle(axis,T.MathUtils.clamp(turn,-max,max))
         }
      }
      prev.copy(pole)
   }else prev?.setScalar(0);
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
// Wrist waypoints and blade directions. End one sweep at the start
// of the next so the same physical knife stays open through all four.
const cuts=[
   [-3.44,3.89,.96,-1,.58,.58],
   [1.16,6.05,1.93,1.15,.8,.65],
   [-3.28,5.85,1.48,-1.27,-.34,.73],
   [.94,3.64,1.74,.96,-.86,.72],
   [-.25,4.69,3.96,.05,-.15,1]
];
function knife(r,a,h,u){
   const {port,hinge,handle}=r.dagger,b=r.blades[0],n=h.step;
   const first=n===0,last=n===cuts.length-2;
   if(h.sheathe&&u>h.sheathe)u=lerp(h.sheathe,1,smoothstep(u,h.sheathe,h.sheathe+.19));
   const pick=first?smoothstep(u,.12,.31):1;
   const home=last||!h.connected||h.blocked?smoothstep(u,Math.max(.68,h.contact+.18),.93):0;
   const drawn=pick*(1-home);
   const swing=smoothstep(u,h.contact-(last?.26:.20),h.contact+.18);
   const arc=Math.sin(PI*swing),start=cuts[n],end=cuts[n+1];
   if(last){
      // Wind the forearm past the hip, then drive the point straight in.
      const cock=smoothstep(u,0,.13),drive=smoothstep(u,.12,h.contact);
      goal.set(lerp(lerp(start[0],-2.16,cock),end[0],drive),lerp(start[1],end[1],drive),
         lerp(lerp(start[2],.56,cock),end[2],drive));
      w.set(lerp(start[3],end[3],cock),lerp(start[4],end[4],cock),1)
   }else{
      goal.set(lerp(start[0],end[0],swing),lerp(start[1],end[1],swing)-(n===1?.65:0)*arc,
         lerp(start[2],end[2],swing)+2.26*arc);
      w.set(lerp(start[3],end[3],swing),lerp(start[4],end[4],swing),lerp(start[5],end[5],swing)+arc)
   }
   const focus=1-smoothstep(Math.abs(u-h.contact),.025,.164);
   w.y=lerp(w.y,-.28,focus);w.normalize();
   sight(r,a,h,goal,w,focus);
   orientation.setFromUnitVectors(UP,w).multiply(roll.setFromAxisAngle(UP,-PI*.39+(n===1?.81:-.32)*arc));
   local(r,port,v);goal.lerp(v,1-drawn);
   q.copy(r.root.getWorldQuaternion(align)).invert().multiply(port.getWorldQuaternion(align));
   orientation.slerp(q,1-drawn);
   const held=(!first||u>=.12)&&home<1;
   const parent=held?b.node:port;
   if(handle.parent!==parent)parent.add(handle);
   handle.position.setScalar(0);handle.quaternion.identity();
   const reach=(first?smoothstep(u,0,.12):1)*(1-smoothstep(u,.93,1));
   hold(r,0,goal,orientation,reach);
   const open=(first?smoothstep(u,.146,.343):1)*(1-home);
   hinge.rotation.z=2.91*(1-open);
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
