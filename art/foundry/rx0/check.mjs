// Check the shipped GLB through the same loader used by the game.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readRigid} from '../../../src/rigid.js';
import * as T from 'three';

const data=readFileSync(new URL('../../../assets/foundry/unicorn.glb.gz',import.meta.url));
const {nodes,animations}=await readRigid(data);
const clip=T.AnimationClip.findByName(animations,'NT-D');
assert.ok(clip && clip.validate() && Math.abs(clip.duration-1)<1e-4);
const root=new T.Group(),parts=new Map();
for(const [key,n] of nodes){
 const part=new T.Object3D();
 part.name=key;
 part.position.copy(n.position);part.quaternion.copy(n.quaternion);part.scale.copy(n.scale);
 parts.set(key,part);
}
for(const [id,n] of nodes)(n.parent?parts.get(n.parent):root).add(parts.get(id));
assert.equal(parts.get('magnum').parent.name,'handR');
assert.equal(parts.get('shield').parent.name,'forearmL');
const mixer=new T.AnimationMixer(root);
const act=mixer.clipAction(clip);
act.setLoop(T.LoopOnce,1);act.clampWhenFinished=true;act.play();act.paused=true;
const pos=id=>parts.get(id).getWorldPosition(new T.Vector3());
const tips=()=>['antennaL','antennaR'].map(id=>parts.get(id).localToWorld(new T.Vector3(0,1.52,-.08)));
const span=()=>tips()[0].distanceTo(tips()[1]);
root.updateMatrixWorld(true);
const start=pos('footL'),head=pos('head');
const initial=Array.from(parts.values(),p=>p.matrixWorld.clone());
assert.ok(span()<.02);
for(let i=0;i<=60;i++){
 act.time=clip.duration*i/60;mixer.update(0);root.updateMatrixWorld(true);
 for(const part of parts.values()){
   assert.ok(Math.abs(part.matrixWorld.determinant()-1)<1e-4,part.name);
 }
 assert.ok(Math.abs(pos('footL').y-start.y)<.024,'foot slides at frame '+i);
}
assert.ok(span()>2.3,'V-fin failed to open');
assert.ok(pos('head').y-head.y>.4,'torso extension missing');
act.time=0;mixer.update(0);root.updateMatrixWorld(true);
Array.from(parts.values()).forEach((part,i)=>{
  const ref=initial[i].elements;
  assert.ok(part.matrixWorld.elements.every((n,j)=>Math.abs(n-ref[j])<.0001),part.name);
});
console.log(nodes.size+' nodes, 61 frames, all rigid transforms and return pose checked');
