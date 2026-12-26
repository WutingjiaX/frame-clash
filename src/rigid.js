import {T} from './common.js';
import {gunzipSync} from 'fflate';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Collapse the GLB material primitives of one rigid link, never its child links.
// All instances (including all six fins) share the resulting indexed geometry.
function surface(geometry,material){
 const {position,normal,color}=geometry.attributes;
 const n=position.count;
 const c=material.color;
 const colors=new Float32Array(n*3),finish=new Float32Array(n*4);
 const glow=material.emissiveIntensity*Math.max(...material.emissive.toArray());
 for(let i=0;i<n;i++){
   const ao=color?color.getY(i):1;
   colors[3*i]=c.r;colors[3*i+1]=c.g;colors[3*i+2]=c.b;
   finish[i*4]=material.roughness;finish[i*4+1]=material.metalness;
   finish[i*4+2]=glow;finish[i*4+3]=ao
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',position);g.setAttribute('normal',normal);
 if(geometry.attributes.uv)g.setAttribute('uv',geometry.attributes.uv);
 g.setAttribute('color',new T.BufferAttribute(colors,3));
 g.setAttribute('finish',new T.BufferAttribute(finish,4));
 g.setIndex(geometry.index);
 return g
}
export async function readRigid(bytes){
 const raw=gunzipSync(bytes);
 const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer,'');
 const nodes=new Map(),geometries=new Map(),lookup=new Map();
 gltf.scene.traverse(o=>{if(o.name)lookup.set(o.name,o)});
 for(const {name,mesh} of gltf.parser.json.nodes){
    const ob=lookup.get(name);
    if(!ob)throw Error('Missing GLB node '+name);
    if(mesh!=null&&!geometries.has(mesh)){
       const draw=ob.isMesh?[ob]:ob.children.filter(o=>o.isMesh);
       const geo=mergeGeometries(draw.map(m=>surface(m.geometry,m.material)));
       if(!geo?.index)throw Error('Invalid rigid link '+name);
       geo.userData.shared=true;geo.name=name;
       geo.computeBoundingSphere();geometries.set(mesh,geo)
    }
    nodes.set(name,{name,parent:ob.parent===gltf.scene?'':ob.parent.name,scale:ob.scale.clone(),position:ob.position.clone(),quaternion:ob.quaternion.clone(),geometry:geometries.get(mesh)})
 }
 return {nodes,animations:gltf.animations}
}
