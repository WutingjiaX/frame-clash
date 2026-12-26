import {T,V,PI} from './common.js';
import {mountBranch,asset,instances,metal} from './foundry.js';

const flat=new T.Quaternion().setFromAxisAngle(V(1,0,0),-PI/2);
export function foundry(root){
 const core=mountBranch(root,'siegeworks','Heart');
 core.userData.rotor=core.getObjectByName('Dynamo');
 return core
}

export class InvasionArt{
 constructor(fx){
   this.swarms={};this.pose=new T.Object3D();this.pivot=new T.Object3D();this.local=new T.Matrix4();
   for(const key of ['runner','bomb','heavy','brood','Sickle','Fuse','Rams','Crown']){
     const mesh=instances(fx.root,asset('siegeworks',key),metal(),key==='Sickle'?16:8,true);
     mesh.frustumCulled=false;mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
     this.swarms[key]=mesh
   }
 }
 joint(part,x,y,z,pitch,yaw,roll){
    const pivot=this.pivot,mesh=this.swarms[part];
    pivot.position.set(x,y,z);pivot.rotation.set(pitch,yaw,roll,'YXZ');pivot.updateMatrix();
    mesh.setMatrixAt(mesh.count++,this.local.multiplyMatrices(this.pose.matrix,pivot.matrix));
    mesh.instanceMatrix.needsUpdate=true
 }
 update(fx,sim,victim=null){
   const pose=this.pose,time=sim.t;
   const rotor=fx.land.objects[0].userData.rotor;
   rotor.rotation.y=time*(sim.core.hp<630?2.44:1.11);
   rotor.position.y=4.422+.216*Math.sin(time*2.42);
   for(const mesh of Object.values(this.swarms))mesh.count=0;
   for(const enemy of sim.actors){
     if(!enemy.breed||(victim?enemy!==victim:enemy.dead))continue;
     const mesh=this.swarms[enemy.breed],stride=Math.sin(time*(enemy.breed==='heavy'?6:12)+enemy.key);
     const walk=enemy.v.lengthSq()>.2?1:.094;
     pose.position.copy(enemy.p);pose.position.y+=.15+.13*stride;
     pose.rotation.set(enemy.windup?-.179:enemy.rush>0?.223:0,enemy.yaw,.04*stride,'YXZ');
     const pulse=Math.min(1,(enemy.reaction||0)*7);
     pose.rotation.x-=pulse*.16;pose.updateMatrix();
     mesh.setMatrixAt(mesh.count++,pose.matrix);mesh.instanceMatrix.needsUpdate=true;
     if(enemy.breed==='runner'){
        for(const s of [-1,1])this.joint('Sickle',s*.966,3.177,-.456,s*stride*.539*walk,s*.17,s*.069)
     }else if(enemy.breed==='bomb'){
        this.joint('Fuse',0,2.693,0,0,time*(enemy.fuse?10:1.8),0)
     }else if(enemy.breed==='heavy'){
        this.joint('Rams',0,2.813,-.32*pulse,-.03*stride,.08*Math.sin(time*1.627),0)
     }else this.joint('Crown',0,5.546+(enemy.pulse?.69:.13)*Math.sin(time*5.8),0,0,time*(enemy.pulse?5.2:.72),0)

     if(enemy.fuse){
       const point=V(enemy.p.x,.25,enemy.p.z),pulse=1+.55*Math.sin(time*22);
       fx.wheel.add(point,17,17,1,0xff3426,flat,pulse);const inner=17*(1-enemy.fuse/1.8);
       fx.wheel.add(point,inner,inner,1,0xffb638,flat);fx.glow(point.setY(4.2),7,0xff501c,pulse)
     }else if(enemy.pulse){
       const radius=22*(1-enemy.pulse/1.15),point=enemy.p.clone().setY(.24);
       fx.wheel.add(point,22,22,1,0xbf3cff,flat);fx.wheel.add(point,radius,radius,1,0xe89bff,flat)
     }else if(enemy.windup){
       const start=enemy.p.clone().setY(.27);fx.beam(start,start.clone().addScaledVector(enemy.ddir,25),.28,0xff3855)
     }
   }
   for(const drop of sim.drops){
     const spin=new T.Quaternion().setFromAxisAngle(V(0,1,0),time*4);
     fx.cells.add(drop.p,1.21,1.21,1.21,0xffffff,spin);fx.glow(drop.p,3.3,0xffc440,.75)
   }
   if(!sim.core.hp)return;
   const color=sim.core.hp/sim.core.max<.35?0xff5e42:0x29ffdd;
   fx.wheel.add(V(0,.19,0),7.7,7.7,1,color,flat);fx.glow(V(0,4.5,0),7+Math.sin(time*4),color,.74)
 }
 destroy(){for(const mesh of Object.values(this.swarms))mesh.dispose()}
}
