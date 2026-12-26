import {T,group} from './common.js';
import {asset,instances,metal,prop} from './foundry.js';
import worlds from '../assets/foundry/sites.json';

const stages=[worlds.tidal,worlds.ember,worlds.relay,worlds.orbital];
export const siteFor=(index,sector=false)=>sector?worlds.defense:stages[index];
const transform=(o,pose)=>{
 o.position.fromArray(pose);
 o.quaternion.fromArray(pose,3).normalize();
 o.scale.fromArray(pose,7);
 o.updateMatrix();return o
};
export function stageLight(site,key){
 const row=site.lights[key],lamp=new T.DirectionalLight(new T.Color().fromArray(row,3),row[6]);
 lamp.position.fromArray(row);
 return lamp
}
export function stageGeometry(root,site,materials={}){
 const dummy=new T.Object3D(),pivots={},meshes={},wheels=[],batches=[];
 for(const [name,pose] of Object.entries(site.pivots)){
    const g=pivots[name]=transform(group(root),pose);g.name=name;
    g.userData.initial=g.quaternion.clone()
 }
 for(const [kit,key,pivot,material,poses] of site.batches){
    const parent=pivot?pivots[pivot]:root;
    const city=key==='Habitat'||key==='Spire'||key==='Office';
    const mat=materials[city?'city':material]||metal();
    if(key==='Buckets'){
       for(const pose of poses){
          const wheel=transform(prop(parent,kit,key,0,0,0,mat,false),pose);
          wheel.userData.initial=wheel.quaternion.clone();wheels.push(wheel)
       }
       continue
    }
    const batch=instances(parent,asset(kit,key),mat,poses.length);
    poses.forEach((pose,i)=>batch.setMatrixAt(i,transform(dummy,pose).matrix));
    meshes[key]=batch;batches.push(batch)
 }
 return {wheels,pivots,meshes,batches}
}
