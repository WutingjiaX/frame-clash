import {describePlate} from './render/partLayout.js';
import {streaming} from './resources/bytes.js';
import {T,group} from './common.js';
import {masterKits} from './resources/masters.js';
import {installRig,library,asset,foundryReady} from './resources/library.js';
import {bindRaidKit,raidKits} from './raidKits.js';
export {library,asset,foundryReady};
import {loadRig,loadFieldRig} from './resources/decode.js';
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
import nu_reserve from '../assets/foundry/nu_reserve.glb.gz';
import unicorn from '../assets/foundry/unicorn.glb.gz';
import dragon from '../assets/foundry/dragon.glb.gz';
import viewfinder from '../assets/foundry/viewfinder.glb.gz';
import raid_psycho from '../assets/foundry/raid_psycho.glb.gz';
import raid_destroy from '../assets/foundry/raid_destroy.glb.gz';
import zeta from "../assets/foundry/zeta.glb.gz";
const sources={zeta,nu_reserve,unicorn,dragon,viewfinder,raid_psycho,raid_destroy,impulse,freedom,reentry,odessa,chronicle,cockpit,armada,modules,salvage,arsenal,clerk,dock,port,terrain,fleet,pilot_ranger,pilot_siege,pilot_raptor,pilot_30th,pilot_comet};
const inspect=name=>streaming&&masterKits.includes(name);
const alloys=new Map();
const pending=new Map();
export const foundryNames=Object.keys(sources).filter(name=>name!=='nu_reserve');
function load(name){
 if(foundryReady(name))return;
 if(pending.has(name))return pending.get(name);
 const source=name==='hardware'?sources.modules:sources[name];
 if(!source)throw Error('Unknown scene '+name);
 const task=loadFieldRig(name,source).then(lib=>{
    if(raidKits.includes(name))bindRaidKit(name,lib.nodes);
    installRig(name,lib);
    if(!inspect(name))delete sources[name]
 }).finally(()=>pending.delete(name));
 pending.set(name,task);return task
}
// The studio can swap in the full, unmodified model without replacing the
// skeleton or mutating the shared battle library of the same unit.
// Keep only in-flight requests. The inspector owns the expanded geometry
// and releases its GPU buffers with the inspected frame on close.
const inspecting=new Map();
export async function inspectRig(rig,name,active){
 if(!inspect(name)||!rig?.studio)return;
 if(!inspecting.has(name))inspecting.set(name,loadRig(sources[name]).finally(()=>inspecting.delete(name)));
 const {nodes}=await inspecting.get(name);
 if(!active())return;
 for(const [id,{geometry}] of nodes){
    if(!geometry)continue;
    const mesh=rig.studio.links[id]?.children.find(o=>o.name===id+'-plating');
    if(mesh){
       rig.inspectionMaster=true;
       describePlate(geometry);geometry.userData.shared=false;mesh.geometry=geometry
    }
 }
}
export async function prepareFoundry(names=foundryNames){
 // The portable build already contains every file. Decode it sequentially to
 // avoid holding dozens of uncompressed GLBs at once.
 for(const name of names)await load(name)
}
// Three tracks the last program on each material. Keep ordinary draws,
// instanced hulls and individually tinted debris on their own variants.
export function metal(layout='solid'){
 if(!alloys.has(layout)){
   const alloy=nuSurface({value:0});
   alloy.name='Foundry / '+layout;
   alloy.envMapIntensity=.55;
   alloys.set(layout,alloy)
 }
 return alloys.get(layout)
}
export function prop(parent,kit,key,x=0,y=0,z=0,mat=metal(),cast=true){
 const mesh=new T.Mesh(asset(kit,key),mat);
 mesh.name=kit+' / '+key;
 mesh.castShadow=cast;mesh.receiveShadow=true;
 mesh.position.set(x,y,z);parent.add(mesh);
 return mesh
}
export function instances(parent,geometry,mat,count,cast=false){
 if(mat===alloys.get('solid'))mat=metal('instances');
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
