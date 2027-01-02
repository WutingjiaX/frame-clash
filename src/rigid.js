import * as T from 'three';
import {gunzipSync} from 'fflate';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Collapse the GLB material primitives of one rigid link, never its child links.
// All instances (including all six fins) share the resulting indexed geometry.
function surface(geometry,material){
 const {position,normal,color,_fc_ao}=geometry.attributes;
 const n=position.count;
 const c=material.color;
 const colors=new Float32Array(n*3),finish=new Float32Array(n*4);
 const glow=material.emissiveIntensity*Math.max(...material.emissive.toArray());
 for(let i=0;i<n;i++){
   const ao=_fc_ao?_fc_ao.getX(i):color?color.getY(i):1;
   colors[3*i]=c.r;colors[3*i+1]=c.g;colors[3*i+2]=c.b;
   finish[i*4]=material.roughness;finish[i*4+1]=material.metalness;
   finish[i*4+2]=glow;finish[i*4+3]=ao
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',position);g.setAttribute('normal',normal);
 const {uv,uv1,uv2}=geometry.attributes;
 if(uv1&&uv2){
    // Three UV maps store decals and per-edge bevel distances for
    // plated links. Negative U selects unmarked armour or a squad stripe.
    const inset=new Float32Array(n*4),service=new Float32Array(n*2);
    for(let i=0;i<n;i++){
       service[i*2]=uv.getX(i);service[i*2+1]=1-uv.getY(i);
       inset[i*4]=uv1.getX(i);inset[i*4+1]=1-uv1.getY(i);
       inset[i*4+2]=uv2.getX(i);inset[i*4+3]=1-uv2.getY(i)
    }
    g.setAttribute('inset',new T.BufferAttribute(inset,4));
    g.setAttribute('serviceUV',new T.BufferAttribute(service,2))
 }else if(uv)g.setAttribute('uv',uv);
 g.setAttribute('color',new T.BufferAttribute(colors,3));
 g.setAttribute('finish',new T.BufferAttribute(finish,4));
 g.setIndex(geometry.index);
 return g
}
export async function readRigid(bytes){
 const raw=gunzipSync(bytes);
 const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer,'');
 const nodes=new Map(),geometries=new Map(),lookup=new Map();
 gltf.scene.traverse(o=>{if(o.name)lookup.set(o.userData.name || o.name,o)});
 for(const {name,mesh} of gltf.parser.json.nodes){
    const ob=lookup.get(name);
    if(!ob)throw Error('Missing GLB node '+name);
    if(mesh!=null&&!geometries.has(mesh)){
       // A multi-material group can also parent single-material joint meshes.
       // Only primitives owned by this GLB mesh belong in its rigid draw.
       const draw=ob.isMesh?[ob]:ob.children.filter(o=>o.isMesh&&gltf.parser.associations.get(o)?.meshes===mesh);
       const geo=mergeGeometries(draw.map(m=>surface(m.geometry,m.material)));
       if(!geo?.index)throw Error('Invalid rigid link '+name);
       geo.userData.shared=true;geo.name=name;
       geo.computeBoundingSphere();geometries.set(mesh,geo)
    }
    nodes.set(name,{name,parent:ob.parent===gltf.scene?'':(ob.parent.userData.name || ob.parent.name),scale:ob.scale.clone(),position:ob.position.clone(),quaternion:ob.quaternion.clone(),geometry:geometries.get(mesh)})
 }
 return {nodes,animations:gltf.animations}
}
