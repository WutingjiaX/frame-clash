import {R} from './rapier.js';
import {T,V,sat} from './common.js';
import {at} from './warfleet.js';

const dt=1/120,limit=36;
// Client-only rigid bodies. The pilot sweeps never see them, and their
// random cosmetic velocities cannot affect a match or a replay.
export class Debris {
   constructor(random=Math.random){
      this.random=random;
      this.pending=[];this.pieces=[];this.fixed=new Map();this.decks=[];this.acc=0
   }
   add(pos,velocity,color,size,life,plate,mesh=null){
      const count=this.pending.length+this.pieces.length;
      if(!mesh&&(count>=(plate?limit-3:limit-12)||size<.135))return false;
      this.pending.push({pos:pos.clone(),velocity:velocity.clone(),color,size,life,plate,mesh,age:0});
      return true
   }
   init(sim){
      const w=this.world=new R.World(V(0,sim.fleet?0:-38,0));
      w.timestep=dt;
      const floor=(x,y,z,hx,hy,hz)=>w.createCollider(R.ColliderDesc.cuboid(hx,hy,hz)
         .setTranslation(x,y,z).setFriction(.79).setCollisionGroups(0x00010002));
      if(!sim.fleet){
         floor(0,-1,0,128,1,128);
         for(const c of sim.cover)if(c.alive){
            const y=(c.h+.183)/2;
            this.fixed.set(c,floor((c.left+c.right)/2,y,(c.near+c.far)/2,(c.right-c.left)/2,y,(c.far-c.near)/2))
         }
      }
      if(sim.armada)for(const u of sim.fleet.ships)if(!u.dead){
         const p=at(u,18.9,5.5,3);
         const deck=w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x,p.y,p.z));
         w.createCollider(R.ColliderDesc.cuboid(6.3*u.size,u.size,20*u.size).setCollisionGroups(0x00010002),deck);
         this.decks.push({deck,u})
      }
   }
   mount(item){
      if(this.pieces.length>=limit)this.drop(0);
      const {pos,velocity:v,size:s,mesh}=item;
      const rand=(lo,hi)=>lo+(hi-lo)*this.random();
      const turn=mesh?mesh.quaternion:new T.Quaternion().setFromEuler(new T.Euler(rand(-1,1),rand(-3,3),rand(-2,2)));
      const half=V(.55*s,.79*s,Math.max(.04,.107*s));
      if(mesh){
         const g=mesh.geometry;
         if(!g.boundingBox)g.computeBoundingBox();
         item.scale=mesh.scale.clone();
         half.copy(g.boundingBox.getSize(V())).multiply(item.scale).multiplyScalar(.5);
         half.set(Math.abs(half.x),Math.abs(half.y),Math.abs(half.z)).max(V(.04,.04,.04));
         item.center=g.boundingBox.getCenter(V()).multiply(item.scale);
         pos.add(item.center.clone().applyQuaternion(turn))
      }
      const spin=mesh?V(5.2,1.7,1.91):V(rand(-11,11),rand(-13,13),rand(-15,15));
      const desc=R.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z).setRotation(turn)
         .setLinvel(v.x,v.y,v.z).setAngvel(spin).setCcdEnabled(true).setAngularDamping(.29);
      const body=item.body=this.world.createRigidBody(desc);
      this.world.createCollider(R.ColliderDesc.cuboid(half.x,half.y,half.z).setCollisionGroups(0x00020001)
         .setFriction(.73).setRestitution(item.plate?.32:.49).setRestitutionCombineRule(R.CoefficientCombineRule.Max),body);
      this.pieces.push(item)
   }
   drop(i){
      const item=this.pieces[i];
      item.mesh?.removeFromParent();
      this.world.removeRigidBody(item.body);this.pieces.splice(i,1)
   }
   update(sim,fx,elapsed){
      if(!this.pending.length&&!this.pieces.length)return;
      if(!this.world)this.init(sim);
      for(const [c,col] of this.fixed)if(!c.alive){
         this.world.removeCollider(col,true);this.fixed.delete(c)
      }
      for(const item of this.pending)this.mount(item);
      this.pending.length=0;
      this.acc+=Math.min(elapsed,.1);
      const ticks=Math.floor(this.acc/dt);
      for(let k=0;k<ticks;k++){
         for(const {u,deck} of this.decks){
            if(u.dead){deck.setEnabled(false);continue}
            deck.setNextKinematicTranslation(at(u,18.9,5.5,3).addScaledVector(u.v,(k+1-ticks)*dt))
         }
         this.world.step()
      }
      this.acc-=ticks*dt;
      const q=new T.Quaternion();
      for(let i=this.pieces.length-1;i>=0;i--){
         const item=this.pieces[i],{body,mesh,life}=item;
         item.age+=elapsed;
         if(item.age>=life){this.drop(i);continue}
         q.copy(body.rotation());
         const p=item.pos.copy(body.translation());
         const fade=sat((life-item.age)/Math.min(.37,life*.38));
         if(mesh){
            mesh.position.copy(p).sub(item.center.clone().applyQuaternion(q));
            mesh.quaternion.copy(q);mesh.scale.copy(item.scale).multiplyScalar(fade)
         }else{
            const s=item.size*fade;
            (item.plate?fx.spalls:fx.fragments).add(p,s,s*1.61,s,item.color,q)
         }
      }
   }
   dispose(){
      for(const p of [...this.pieces,...this.pending])p.mesh?.removeFromParent();
      this.pieces.length=this.pending.length=this.decks.length=0;this.fixed.clear();
      this.world?.free();this.world=null
   }
}
