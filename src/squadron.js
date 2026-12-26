import {T,sides,sat} from './common.js';
import {asset} from './foundry.js';

const build=(team,far,part)=>asset('fleet',(team?'Red':'Blue')+(far?'Far':'Close')+part);
const pivot=new T.Object3D(),aim=new T.Object3D(),pose=new T.Matrix4();
export function squadron(mesh,n,mat){
 const batches=[0,1].map(team=>[false,true].map(far=>Array.from({length:5},(_,i)=>mesh(build(team,far,i),n,mat))));
 return (u,base,dist,time)=>{
   const group=batches[u.team][dist>67?1:0],cycle=Math.sin(time*3+u.phase+u.j);
   const lift=u.aim?sat(1-u.cool/.54):u.lastAim?sat(u.fire*6):0;
   if(lift){
      aim.position.copy(u.p);aim.lookAt(u.aim?.p||u.lastAim);
      base.quaternion.slerp(aim.quaternion,lift)
   }
   const level=Math.max(lift,sat(u.fire*4));
   base.scale.multiplyScalar(.62);
   base.rotateX(.54-.46*level+.09*cycle);base.updateMatrix();
   const emit=(part,x,y,z,rx,ry,rz)=>{
     pivot.position.set(x,y,z);pivot.rotation.set(rx,ry,rz,'YXZ');pivot.updateMatrix();
     pose.multiplyMatrices(base.matrix,pivot.matrix);
     const m=group[part];m.setMatrixAt(m.count++,pose)
   };
   emit(0,0,0,0,0,0,0);
   for(const s of sides){
      const gun=s<0;
      emit(gun?1:2,s*(u.team?1.61:1.68),1.376,-.05,gun?-.29-.12*level+.07*cycle:.28+.13*cycle,s*.13,s*(.18-.14*level));
      emit(gun?3:4,s*.685,-.675,0,gun?-.84+.21*cycle:-.15-.18*cycle,s*.14,s*(.26+.07*cycle))
   }
 }
}
