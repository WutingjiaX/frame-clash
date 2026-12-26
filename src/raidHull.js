import {T,V} from './common.js';
import {R} from './rapier.js';
import {raidRig} from './raidRig.js';

// Build one immutable triangle index per rigid piece, in joint coordinates.
// No WebGL scene, shadows or effects on the server. Only the joint transforms
// change during a fight, so rooms can reuse the same two Rapier worlds.
const models=[],zero=V(),identity=new T.Quaternion();
function build(sim){
 const body=new T.Group(),rig=raidRig(body,sim),world=new R.World(zero),pieces=[];
 const visit=(node,section)=>{
    const index=rig.parts.indexOf(node);
    if(index>=0)section=index;
    if(node===rig.hoist)section=3;
    if(node.isMesh){
       const g=node.geometry;
       g.computeBoundingBox();
       const {position}=g.attributes;
       const indices=g.index?.array??Uint32Array.from({length:position.count},(_,i)=>i);
       const collider=world.createCollider(R.ColliderDesc.trimesh(position.array,indices));
       pieces.push({node:node.parent,section,collider,local:g.boundingBox,box:new T.Box3(),inverse:new T.Matrix4()});
       node.removeFromParent();g.dispose();node.material.dispose();
       return
    }
    for(const child of [...node.children])visit(child,section)
 };
 visit(body,0);
 return {body,rig,world,pieces}
}

export class RaidHull {
 constructor(sim){
    // Prepare the index during sortie setup, never on the first trigger pull.
    models[sim.cfg.boss]??=build(sim)
 }
 pose(sim){
    const model=models[sim.cfg.boss];
    if(model.owner!==this||this.dirty){
       model.rig.pose(sim);
       model.body.updateMatrixWorld(true);
       for(const p of model.pieces){
          p.box.copy(p.local).applyMatrix4(p.node.matrixWorld);
          p.inverse.copy(p.node.matrixWorld).invert()
       }
       this.dirty=false;model.owner=this
    }
    return model
 }
 // The nearest surface wins, including when another part was locked.
 trace(sim,from,to,r=0,limit=Infinity){
    if(sim.boss.dead)return null;
    const {pieces,body}=this.pose(sim);
    const area=new T.Box3().expandByPoint(from).expandByPoint(to).expandByScalar(r);
    const start=V(),delta=V(),ray=new R.Ray(start,delta);
    const ball=r?new R.Ball(r/body.scale.x):null;
    let target=null,t=limit;
    for(const p of pieces){
       const part=sim.parts[p.section];
       if(part.dead||!p.node.visible||!area.intersectsBox(p.box))continue;
       start.copy(from).applyMatrix4(p.inverse);
       delta.copy(to).applyMatrix4(p.inverse).sub(start);
       const max=Math.min(t,1);
       const u=ball?p.collider.castShape(zero,ball,start,identity,delta,0,max,true)?.time_of_impact:
          p.collider.castRay(ray,max,true);
       if(u>=0&&u<=1&&u<t){
          target=part;t=u;
          if(!t)break
       }
    }
    return target?{target,t,point:from.clone().lerp(to,t),cover:null}:null
 }
 // An explosion deals damage once, at the closest intact armour surface.
 closest(sim,pos,radius){
    if(sim.boss.dead)return null;
    let contact=null,distance=radius;
    const point=V();
    for(const p of this.pose(sim).pieces){
       const target=sim.parts[p.section];
       if(target.dead||!p.node.visible||p.box.distanceToPoint(pos)>distance)continue;
       const hit=p.collider.projectPoint(point.copy(pos).applyMatrix4(p.inverse),false);
       if(!hit)continue;
       point.copy(hit.point).applyMatrix4(p.node.matrixWorld);
       const d=point.distanceTo(pos);
       if(d<=distance&&!sim.coverHit(pos,point).cover){
          distance=d;contact={target,point:point.clone(),distance}
       }
    }
    return contact
 }
}
