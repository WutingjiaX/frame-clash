import {streaming} from './resources/bytes.js';
import {T,group} from './common.js';
import {prepareShape,masterKits} from './resources/fit.js';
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
const sources={impulse,freedom,reentry,odessa,chronicle,cockpit,armada,modules,salvage,arsenal,clerk,dock,port,terrain,fleet,pilot_ranger,pilot_siege,pilot_raptor,pilot_30th,pilot_comet};
const inspect=name=>streaming&&masterKits.includes(name);
const kits=new Map();
const alloys=new Map();
const pending=new Map();
// A loaded workshop already contains the stock props. Portable builds only
// need this one scene. Reuse it when opening a match from the workshop.
const resolveKit=key=>key==='hardware' && kits.has('modules')?'modules':key;
export const foundryReady=key=>kits.has(resolveKit(key));
export const foundryNames=Object.keys(sources);
function load(name){
 if(foundryReady(name))return;
 if(pending.has(name))return pending.get(name);
 const source=name==='hardware'?sources.modules:sources[name];
 if(!source)throw Error('Unknown scene '+name);
 const task=loadFieldRig(name,source).then(lib=>{
    prepareShape(name,lib);
    for(const node of lib.nodes.values()){
       if(!node.geometry)continue;
       node.geometry.userData.foundry=name;
       if(!node.geometry.boundingBox)node.geometry.computeBoundingBox()
    }
    kits.set(name,lib);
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
 const {nodes}=prepareShape(name,await inspecting.get(name));
 if(!active())return;
 for(const [id,{geometry}] of nodes){
    if(!geometry)continue;
    const mesh=rig.studio.links[id]?.children.find(o=>o.name===id+'-plating');
    if(mesh){
       geometry.userData.shared=false;mesh.geometry=geometry
    }
 }
}
export async function prepareFoundry(names=foundryNames){
 // The portable build already contains every file. Decode it sequentially to
 // avoid holding dozens of uncompressed GLBs at once.
 for(const name of names)await load(name)
}
export function library(name){
 const kit=kits.get(resolveKit(name));
 if(!kit)throw Error('Unloaded Blender scene '+name);
 return kit
}
export function asset(kit,key){
 const geo=library(kit).nodes.get(key)?.geometry;
 if(!geo)throw Error('Missing Blender mesh '+kit+'/'+key);
 return geo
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
