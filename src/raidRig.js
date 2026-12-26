import {T,V,clamp} from './common.js';
import {drawingScale,discPose,discPivot,shoulderBend,elbowBend} from './raidData.js';
import {psycho} from './raidModels/psycho.js';
import {destroyGundam} from './raidModels/destroyGundam.js';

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
 const rig=(sim.cfg.boss?destroyGundam:psycho)(body);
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
    rig.mask.rotation.x=(t<stagger?.23:.055)+.07*u;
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
