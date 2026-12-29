import {SIEGE} from './content/roster.js';
import {T,V,PI,smoothstep,clamp} from './common.js';

import {mount,release,muzzleReach} from './support.js';

// Work in the chassis display frame, before independent head look and seat
// vibration. Pose only the local rig, for FX sampling and for the world pass.
const grip=V(),p=V(),delta=V(),dir=V(),target=V(),offset=V();
const frame=new T.Quaternion(),inverse=new T.Quaternion(),rotation=new T.Quaternion(),hand=new T.Quaternion();
const angles=new T.Euler();
const origin=V(),shoulder=V(),axis=V(),bend=V(),joint=V(),end=V();
function pointBone(bone,child,direction){
    bone.getWorldQuaternion(rotation);
    dir.copy(child.position).normalize().applyQuaternion(rotation);
    bone.parent.getWorldQuaternion(inverse).invert();
    bone.quaternion.setFromUnitVectors(dir,direction.normalize()).multiply(rotation).premultiply(inverse)
}

export class CockpitArms{
 constructor(){this.saved=[];this.count=0}
 save(node,root=true){
    const entry=this.saved[this.count++]??={position:V(),scale:V(),rotation:new T.Quaternion()};
    entry.node=node;entry.root=root;entry.visible=node.visible;entry.scale.copy(node.scale);entry.position.copy(node.position);entry.rotation.copy(node.quaternion)
 }
 restore(){
    const n=this.count;
    for(let i=0;i<n;i++){
       const {node,position,rotation,visible,scale}=this.saved[i];
       node.visible=visible;node.scale.copy(scale);
       node.position.copy(position);node.quaternion.copy(rotation)
    }
    // Consumers such as launcher clearance read cached world matrices
    // directly, even when the rifle was hidden during the render.
    while(this.count){
       const entry=this.saved[--this.count];
       if(entry.root)entry.node.updateWorldMatrix(true,true);
       entry.node=null
    }
 }
 // Redirect the elbow out of the sight line, keeping both the wrist pose
 // and the length of the forearm. Weapons attached to the palm follow it.
 place({s,arm,elbow,wrist},goal){
    this.save(arm);this.save(elbow,false);this.save(wrist,false);
    wrist.getWorldQuaternion(hand);
    // Two rigid links. Keep the shoulder at the cockpit rim, allowing
    // scapular travel only when the weapon would overextend the chain.
    end.copy(goal);
    const upper=arm.getWorldPosition(p).distanceTo(elbow.getWorldPosition(dir));
    const lower=dir.distanceTo(wrist.getWorldPosition(p));
    shoulder.set(-s*1.73,-1.29,-1.17).applyQuaternion(frame).add(origin);
    axis.subVectors(end,shoulder);
    const reach=clamp(axis.length(),Math.sqrt(upper*upper+lower*lower-.93*upper*lower),.943*(upper+lower));
    if(axis.lengthSq()<1e-8)axis.set(0,0,-1).applyQuaternion(frame);
    axis.normalize();
    shoulder.copy(end).addScaledVector(axis,-reach);
    const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
    bend.set(-s*.74,-1,.18).applyQuaternion(frame);
    bend.addScaledVector(axis,-bend.dot(axis));
    if(bend.lengthSq()<1e-6)bend.set(0,0,1).applyQuaternion(frame).cross(axis);
    joint.copy(shoulder).addScaledVector(axis,along)
       .addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,upper*upper-along*along)));
    arm.position.copy(arm.parent.worldToLocal(p.copy(shoulder)));
    pointBone(arm,elbow,target.subVectors(joint,shoulder));
    pointBone(elbow,wrist,target.subVectors(end,joint));
    wrist.quaternion.copy(elbow.getWorldQuaternion(inverse).invert()).multiply(hand)
 }
 pose(rig,deck){
    const a=deck.pilot;
    if(!rig||rig.custom||a.down||deck.ventral>0)return;
    const cell=deck.cell;
    cell.getWorldQuaternion(frame);cell.getWorldPosition(origin);
    // Let the elbow brace under lateral G without disturbing the sights.
    origin.add(p.set(-.11*clamp(a.strafe||0,-1,1),-.09*(rig.shotMotion?.pull||0),.11*clamp(a.forward||0,-1,1)).applyQuaternion(frame))
    // RX-0 has Y-axis barrels and a shield fixed to its forearm. The
    // generic Z-axis rifle correction would rotate both off their targets.
    if(rig.sockets&&a.st?.unicorn){
       for(const l of rig.arms){
          if(l.s>0&&(a.act?.rx===2||a.act?.rx===3||a.guard))continue;
          if(l.blade.visible||a.act?.rx===4)continue;
          const at=cell.worldToLocal(l.wrist.getWorldPosition(grip));
          at.y=clamp(at.y,-1.85,-.48);
          at.z=Math.min(-1.54,at.z);
          this.place(l,cell.localToWorld(at))
       }
       return
    }
    if(a.act?.support&&rig.launcher){
       // Shorten the breech towards the fixed muzzle, with the grip and
       // cannon in the same space throughout the support animation.
       const weight=mount(a.act.t)*(1-release(a.act.t)),o=rig.launcher;
       if(weight){
          this.save(o);
          o.translateZ(.32*weight*muzzleReach);
          o.scale.setScalar(1-.32*weight);
          const l=rig.arms[0];
          this.place(l,l.wrist.getWorldPosition(grip).lerp(rig.grip.localToWorld(offset.set(1.13,-.38,-3.27)),weight))
       }
       return
    }
    // Translate the entire two-hand grip into the canopy. Independent
    // shoulder offsets would separate the palms from the shared shaft.
    if(rig.pole?.locked&&!a.act?.knife&&(!a.aim||a.act?.form)){
       const latch=cell.worldToLocal(rig.pole.collar.getWorldPosition(offset));
       offset.set(-latch.x*.42,-.89-latch.y*.68,-2.84-latch.z*.77).applyQuaternion(frame);
       for(const l of rig.arms)this.place(l,l.wrist.getWorldPosition(grip).add(offset));
       return
    }
    const pt=rig.pt,main=pt?.main.travel>0,dual=pt?.guns[0].travel>0&&!pt.guns[0].overhead;
    if(main||dual){
       // Both receivers and their grips move by one common displacement.
       const guns=main?[pt.main]:pt.guns;
       const w=smoothstep(guns[0].travel,.45,.97);
       // A recoil can carry one grip behind the sensor. Use the nearer
       // hand as the depth limit without separating the locked barrels.
       const right=cell.worldToLocal(rig.arms[0].wrist.getWorldPosition(p));
       const left=cell.worldToLocal(rig.arms[1].wrist.getWorldPosition(dir));
       const depth=Math.min(main?-1.61:-1.26,-2.94-Math.max(right.z,left.z));
       const height=(main?-.52:-.39)+Math.max(0,-.49-Math.min(right.y,left.y));
       offset.set(0,height,depth).multiplyScalar(w).applyQuaternion(frame);
       for(const {barrelRoot:o} of guns){
          this.save(o);
          o.position.add(delta.copy(offset).applyQuaternion(o.parent.getWorldQuaternion(inverse).invert()))
       }
       for(const l of rig.arms){
          const goal=l.wrist.getWorldPosition(grip).add(offset);
          if(w>0)this.place(l,goal)
       }
       return
    }
    const shot=rig.shotMotion,fire=rig.firing||shot?.hold||0;
    if(rig.keys){
       // The chair rig has a single cuff with the props parented to it.
       for(const sleeve of rig.arms){
          const right=sleeve===rig.arms[0],prop=right?rig.keys:rig.coffee;
          const slash=right&&a.act?.kind==='slash';
          const goal=cell.worldToLocal(prop.getWorldPosition(offset));
          this.save(sleeve);
          if(!slash){
             sleeve.parent.getWorldQuaternion(inverse).invert();
             sleeve.quaternion.copy(inverse).multiply(frame).multiply(rotation.setFromEuler(
                angles.set(right?-.09-.09*fire:-.44,PI+(right?.36:-.68),right?-.72:.16,'YXZ')))
          }
          goal.set(slash?.97+goal.x*.52:right?2.11:-1.91,(right&&!slash?-.46:-1.12)+.63*fire+goal.y*.11,-3.94+.17*shot.pull);
          delta.subVectors(cell.localToWorld(goal),prop.getWorldPosition(p)).applyQuaternion(sleeve.parent.getWorldQuaternion(inverse).invert());
          sleeve.position.add(delta)
       }
       return
    }
    for(const l of rig.arms){
       const {s,wrist,gunRoot,blade}=l;
       const cut=blade?.visible||rig.reactor&&rig.swing>.1;
       if(s<0&&!cut&&rig.rocketMount?.travel>.46){
          // Support the deployed tube from underneath, including recoil.
          const m=rig.rocketMount;
          this.save(gunRoot,false);gunRoot.visible=false;
          const goal=m.pivot.localToWorld(offset.set(.41,-.81,2.51));
          this.place(l,wrist.getWorldPosition(grip).lerp(goal,smoothstep(m.travel,.46,.93)));
          continue
       }
       const gun=gunRoot?.visible,palm=rig.reactor;
       if(!cut&&!gun&&!palm){
          if(!a.guard&&!rig.rocketMount?.travel&&!a.act?.kind){
             const goal=cell.localToWorld(offset.set(-s*2,-1.93,-1.64));
             this.place(l,goal)
          }
          continue
       }
       const goal=cell.worldToLocal(wrist.getWorldPosition(offset));
       const kick=shot?.side===s?shot.pull:0;
       if(cut){
          goal.set(-s*1.07+goal.x*.28,clamp(goal.y*.29-.32,-.64,.14),-2.51+goal.z*.18)
       }else{
          const w=palm&&a.gunSide!==s?0:fire,heavy=rig.id===SIEGE;
          goal.set(-s*(1.84-.46*w+(heavy?.52:0))+goal.x*.055,-1.41+1.04*w+.03*goal.y+.105*kick,
             -2.25-.81*w+.34*kick+.045*goal.z-(heavy?1.01:0));
          if(gun){
             this.save(gunRoot,false);
             if(heavy){
                gunRoot.scale.multiplyScalar(.78);
                gunRoot.position.copy(target.set(0,.29,0).applyQuaternion(frame).applyQuaternion(wrist.getWorldQuaternion(inverse).invert()))
             }
             rotation.copy(frame).multiply(hand.setFromEuler(angles.set(.068-(shot?.rise||0)*.33,PI-s*.105,0,'YXZ')));
             wrist.getWorldQuaternion(inverse).invert();
             gunRoot.quaternion.slerp(rotation.premultiply(inverse),fire)
          }
       }
       this.place(l,cell.localToWorld(goal))
    }
 }
}
