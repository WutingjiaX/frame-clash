import {prop} from './foundry.js';
import {T,group} from './common.js';
import {loadFieldRig} from './resources/decode.js';
import {nuSurface} from './nuSurface.js';
import {compileClips,Motion} from './nuMotion.js';

let library;
export const readyNu=()=>!!library;

export async function prepareNu(bytes){
 if(library)return;
 const {nodes,animations}=await loadFieldRig('hi-nu',bytes);
 const clips=compileClips(animations,nodes);
 for(const name of ['head','pelvis','chest','barrel','binderL','binderR','tankR','tankL','shield','rifle','leafB5']){
   if(!nodes.get(name)?.geometry)throw Error('Incomplete Hi-ν link '+name)
 }
 library={nodes,clips}
}

export function mountNu(rig){
 const {nodes,clips}=library;
 const anchors={Hull:rig.root,...rig.parts,backpack:rig.pack,rifle:rig.guns[0].node,shield:rig.buckler,
    pauldronR:rig.arms[0].pauldron,pauldronL:rig.arms[1].pauldron,jetR:rig.nozzles[0].jet,jetL:rig.nozzles[1].jet};
 for(let i=0;i<6;i++)anchors['fin'+i]=rig.satellites[i].g;
 const material=nuSurface(rig.mat.userData.flash);
 const repeated=new Map();
 const nodeOf=name=>{
   if(anchors[name])return anchors[name];
   const rest=nodes.get(name),child=group(nodeOf(rest.parent));
   child.position.copy(rest.position);child.quaternion.copy(rest.quaternion);
   return anchors[name]=child
 };
 for(const [name,{geometry}] of nodes){
    if(!geometry)continue;
    const parent=nodeOf(name);
    parent.name=name;
    // In battle, draw the six cores and twelve hinged leaves in two calls.
    // Keep individual meshes in the workshop for object selection and export.
    if(rig.rocketMount&&/^(fin|leaf[AB])\d$/.test(name)){
       if(!repeated.has(geometry))repeated.set(geometry,[]);
       repeated.get(geometry).push(parent);continue
    }
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name+'-plating';
    mesh.receiveShadow=mesh.castShadow=true;
    parent.add(mesh)
 }
 const motion=new Motion(anchors,nodes,clips,material);
 const collar=motion.collar=prop(rig.body,'arsenal','NeckBearing',0,0,0,material);
 collar.sleeve=prop(collar,'arsenal','NeckSleeve',0,0,0,material);
 collar.name='Neck bearing';collar.sleeve.name='Neck sleeve';
 motion.seatHelmet();
 if(repeated.size){
    motion.finDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    const fins=motion.fins=nuSurface(rig.mat.userData.flash);
    fins.userData.patina=material.userData.patina;
    fins.userData.resonance=material.userData.resonance
 }
 for(const [geometry,links] of repeated){
    const mesh=new T.InstancedMesh(geometry,motion.fins,links.length);
    mesh.name='Hi-ν '+geometry.name+' array';
    mesh.customDepthMaterial=motion.finDepth;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.receiveShadow=mesh.castShadow=true;
    rig.root.add(mesh);
    motion.batches.push({mesh,links})
 }
 return motion
}
