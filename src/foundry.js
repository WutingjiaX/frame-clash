import {T,group} from './common.js';
import {readRigid} from './rigid.js';
import {nuSurface} from './nuSurface.js';
import chronicle from '../assets/foundry/chronicle.glb.gz';
import odessa from '../assets/foundry/odessa.glb.gz';
import reentry from '../assets/foundry/reentry.glb.gz';
import cockpit from '../assets/foundry/cockpit.glb.gz';
import modules from '../assets/foundry/modules.glb.gz';
import dock from '../assets/foundry/dock.glb.gz';
import port from '../assets/foundry/port.glb.gz';
import terrain from '../assets/foundry/terrain.glb.gz';
import armada from '../assets/foundry/armada.glb.gz';
import fleet from '../assets/foundry/fleet.glb.gz';
import pilot_ranger from '../assets/foundry/pilot_ranger.glb.gz';
import pilot_siege from '../assets/foundry/pilot_siege.glb.gz';
import pilot_raptor from '../assets/foundry/pilot_raptor.glb.gz';
import pilot_30th from '../assets/foundry/pilot_30th.glb.gz';
import pilot_comet from '../assets/foundry/pilot_comet.glb.gz';
import clerk from '../assets/foundry/clerk.glb.gz';
import arsenal from '../assets/foundry/arsenal.glb.gz';
import salvage from '../assets/foundry/salvage.glb.gz';

import freedom from '../assets/foundry/freedom.glb.gz';
import impulse from '../assets/foundry/impulse.glb.gz';
const sources={impulse,freedom,reentry,odessa,chronicle,cockpit,armada,modules,salvage,arsenal,clerk,dock,port,terrain,fleet,pilot_ranger,pilot_siege,pilot_raptor,pilot_30th,pilot_comet};
const kits=new Map();
let alloy;
export async function prepareFoundry(){
 for(const [name,bytes] of Object.entries(sources)){
    if(kits.has(name))continue;
    const lib=await readRigid(bytes);
    for(const node of lib.nodes.values()){
       if(!node.geometry)continue;
       node.geometry.userData.foundry=name;
       if(!node.geometry.boundingBox)node.geometry.computeBoundingBox()
    }
    kits.set(name,lib);
    delete sources[name]
 }
}
export function library(name){
 const kit=kits.get(name);
 if(!kit)throw Error('Unloaded Blender scene '+name);
 return kit
}
export function asset(kit,key){
 const geo=library(kit).nodes.get(key)?.geometry;
 if(!geo)throw Error('Missing Blender mesh '+kit+'/'+key);
 return geo
}
export function metal(){
 if(!alloy){
   alloy=nuSurface({value:0});
   alloy.name='Foundry / deck and hull';
   alloy.envMapIntensity=.55
 }
 return alloy
}
export function prop(parent,kit,key,x=0,y=0,z=0,mat=metal(),cast=true){
 const mesh=new T.Mesh(asset(kit,key),mat);
 mesh.name=kit+' / '+key;
 mesh.castShadow=cast;mesh.receiveShadow=true;
 mesh.position.set(x,y,z);parent.add(mesh);
 return mesh
}
export function instances(parent,geometry,mat,count,cast=false){
 const obj=new T.InstancedMesh(geometry,mat,count);
 obj.name=geometry.name+' × '+count;
 obj.receiveShadow=true;obj.castShadow=cast;
 parent.add(obj);
 return obj
}
// Bind only the requested hierarchy. Library scenes can contain separate props.
export function mountBranch(parent,kit,key,mat=metal(),cast=true){
 const {nodes}=library(kit);
 const build=(base,name)=>{
   const info=nodes.get(name);
   const child=info.geometry?prop(base,kit,name,0,0,0,mat,cast):group(base);
   child.name=name;
   child.position.copy(info.position);child.quaternion.copy(info.quaternion);child.scale.copy(info.scale);
   for(const [id,r] of nodes)if(r.parent===name)build(child,id);
   return child
 };
 return build(parent,key)
}
