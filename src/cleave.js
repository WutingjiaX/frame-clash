import {T,V,group,smoothstep} from './common.js';

// Reuse the rigid armour at the precise lethal pose. The plane travels
// with each half, so opening the gap never erodes either broken surface.
export function bisect(root,rig,center,yaw){
   if(!rig?.root.visible)return;
   const hull=[];
   rig.root.updateWorldMatrix(true,true);
   rig.root.traverseVisible(o=>{
      if(o.isMesh&&!o.isSkinnedMesh&&!o.isInstancedMesh&&o.material?.isMeshStandardMaterial&&
         !o.material.transparent&&o.layers.mask)hull.push(o)
   });
   if(!hull.length)return;
   const axis=V(Math.cos(yaw),0,-Math.sin(yaw)),pivot=V();
   const halves=[-1,1].map(sign=>{
      const node=group(root),plane={value:new T.Vector4()},materials=new Map();
      node.position.copy(center);
      for(const o of hull){
         let m=materials.get(o.material);
         if(!m){
            const source=o.material;
            m=new T.MeshStandardMaterial({color:source.color,roughness:.56,metalness:.34,
               vertexColors:source.vertexColors,side:T.DoubleSide});
            m.onBeforeCompile=shader=>{
               shader.uniforms.seam=plane;
               shader.vertexShader='uniform vec4 seam;varying float cutDist;\n'+shader.vertexShader.replace(
                  '#include <project_vertex>','#include <project_vertex>\ncutDist=dot(seam,modelMatrix*vec4(transformed,1.));');
               shader.fragmentShader='varying float cutDist;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
                  if(cutDist<0.)discard;
                  float glow=exp(-cutDist*10.);
                  outgoingLight+=vec3(3.1,.09,.011)*glow+vec3(2.,1.,.31)*glow*glow;
                  #include <opaque_fragment>`)
            };
            m.customProgramCacheKey=()=> 'red-cleave-v1';
            materials.set(source,m)
         }
         const mesh=new T.Mesh(o.geometry,m);
         mesh.matrixAutoUpdate=false;mesh.matrix.copy(o.matrixWorld);
         mesh.matrix.setPosition(pivot.setFromMatrixPosition(o.matrixWorld).sub(center));
         node.add(mesh)
      }
      return {node,sign,materials,plane}
   });
   const line=V(Math.sin(yaw),0,Math.cos(yaw));
   return {
      age:0,
      draw(t){
         const d=Math.max(0,t-.065),open=smoothstep(t,.065,.49);
         for(const {node,sign,plane} of halves){
            node.position.copy(center).addScaledVector(axis,sign*(d*4.53+open*.84));
            node.position.y+=2.27*d-9*d*d;
            node.quaternion.setFromAxisAngle(line,-sign*open*.43);
            pivot.copy(axis).multiplyScalar(sign).applyQuaternion(node.quaternion);
            plane.value.set(pivot.x,pivot.y,pivot.z,-pivot.dot(node.position))
         }
      },
      dispose(){
         for(const {node,materials} of halves){
            node.removeFromParent();
            for(const m of materials.values())m.dispose()
         }
      }
   }
}
