import {T,V,clamp} from './common.js';
import {drawingScale,discPose,discPivot,shoulderBend,elbowBend} from './raidData.js';
import {raidKit} from './raidKits.js';

// Rigid links are named in Blender. Only the shared pose graph lives in
// simulation. Each consumer binds plates to those joints independently.
// Visual impact marks and Rapier hits follow the same joint ancestry, even
// when a folded cannon overlaps an arm or a leg crosses the torso.
export function raidSection(rig,node){
 let ancestor=node;
 while(ancestor!==rig.hoist&&!rig.parts.includes(ancestor))ancestor=ancestor.parent;
 return ancestor===rig.hoist?3:rig.parts.indexOf(ancestor)
}

function chassis(body,sim) {
 const nodes=raidKit(sim.cfg.boss), joints=new Map([['',body]]), plates=[];
 body.userData.at=[0,sim.spec.floor,0];
 function bind(name){
   if(joints.has(name))return joints.get(name);
   const link=nodes.get(name);
   if(!link || link.surface)throw Error('Missing raid joint '+name);
   const parent=bind(link.parent), [a,b,c]=parent.userData.at, [x,y,z]=link.offset;
   const child=new T.Group();
   child.name=name;child.position.set(x,y,z);
   child.userData.at=[a+x,b-y,c+z];
   parent.add(child);joints.set(name,child);
   return child
 }
 for(const {name,parent,surface,offset} of nodes.values()){
   if(!surface)continue;
   if(offset.some(Boolean))throw Error('Apply plate transforms before exporting '+name);
   plates.push({name,node:bind(parent),surface})
 }
 const parts=['chassis','armR','armL','pack','belt'].map(bind);
 const sides=['R','L'];
 const legs=sides.map(s=>({hip:bind('hip'+s),knee:bind('knee'+s),ankle:bind('ankle'+s)}));
 return {body:parts[0],parts,legs,elbows:sides.map(s=>bind('elbow'+s)),mask:bind('head'),
    hoist:joints.get('hoist'),guns:joints.get('guns'),plates}
}

// Solve in the hip parent's frame. Preserve the
// reference knee's sideways cant, bringing the knee forward on the lift.
function legSolver({hip,knee,ankle}){
 const thigh=knee.position.clone(),shin=ankle.position.clone();
 const a=thigh.length(),b=shin.length(),axis=thigh.clone().add(shin);
 axis.normalize();
 const rest=thigh.clone().addScaledVector(axis,-thigh.dot(axis));
 const upperAxis=thigh.normalize(),lowerAxis=shin.clone().normalize();
 const upper=V(),lower=V(),target=V(),pole=V(),rot=new T.Quaternion();
 const height=hip.parent.userData.at[1]-ankle.userData.at[1];
 return (foot,heading,scale,dip)=>{
    if(!foot){
       hip.quaternion.identity();knee.quaternion.identity();ankle.quaternion.identity();
       ankle.position.copy(shin);return
    }
    target.copy(foot.p);target.y+=height*scale;
    hip.parent.worldToLocal(target).sub(hip.position);
    // Ease into the ankle piston's extension before the knee locks.
    const load=foot.p.y+dip;
    const band=clamp(load*20,0,7),length=target.length(),excess=length-a-b;
    const extension=excess>=band?excess:excess<=-band?0:(excess+band)**2/(4*band);
    const reach=b+extension,d=Math.max(length,Math.abs(reach-a)+.01);
    axis.copy(target).divideScalar(length||1);
    const along=(a*a+d*d-reach*reach)/(2*d);
    pole.copy(rest);pole.z+=load*42;
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    upper.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    lower.subVectors(target,upper);
    hip.quaternion.setFromUnitVectors(upperAxis,upper.normalize());
    rot.setFromUnitVectors(lowerAxis,lower.normalize());
    knee.quaternion.copy(hip.quaternion).invert().multiply(rot);
    ankle.quaternion.copy(rot).invert();ankle.rotateY(foot.yaw-heading);
    ankle.position.copy(shin).multiplyScalar(reach/b)
 }
}

// Rendering and collision use the same articulated frame, including foot IK.
export function raidRig(body,sim){
 const rig=chassis(body,sim);
 const solveLeg=rig.legs.map(legSolver);
 rig.pose=sim=>{
    const {t,origin,heading,parts,stagger}=sim;
    body.scale.setScalar(sim.spec.scale*drawingScale);
    body.position.copy(origin);body.rotation.y=heading;
    body.visible=!sim.boss.dead;
    const u=sim.deployed,disc=rig.parts[3],siege=!!sim.cfg.boss;
    rig.parts.forEach((p,i)=>{
       p.visible=!parts[i].dead;
       if(i===1||i===2){
          const pitch=sim.pitch(i);
          p.rotation.x=shoulderBend*pitch;
          rig.elbows[i-1].rotation.x=elbowBend*pitch
       }
    });
    solveLeg.forEach((solve,i)=>solve(t>0?sim.feet[i]:null,heading,body.scale.y,-origin.y));
    // Follow the outgoing salvo with the sensor head. Fixed hull guns
    // keep their authoritative muzzle and damage volumes.
    let brace=0,recoil=0;
    for(const cue of sim.pattern){
       const age=t-cue.fire;
       if(age<0)brace=Math.max(brace,clamp((t-cue.start)/.42,0,1)*clamp(-age/.08,0,1));
       else recoil=Math.max(recoil,Math.sin(Math.PI*clamp(age/.3,0,1))*(cue.kind==='lance'?1:.48))
    }
    rig.mask.rotation.x=(t<stagger?.23:.055)+.07*u+.085*brace-.115*recoil;
    rig.mask.rotation.y=.086*Math.sin(t*1.3)*(1-u);
    if(siege){
       const [angle,lift,travel]=discPose(u);
       disc.rotation.x=angle;
       disc.position.y=sim.spec.floor-discPivot[1]+lift;
       disc.position.z=discPivot[2]+travel;
       rig.hoist.visible=disc.visible&&lift>2;
       rig.hoist.scale.y=Math.max(.01,lift*.01)
    }
 };
 return rig
}
