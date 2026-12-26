import {start} from './base.mjs';
import {build} from 'esbuild';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {browser,page,path}=await start(900,900);
try{
 const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`
 import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
 import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
 import {MeshStandardMaterial,Box3,Vector3} from 'three';
 window.exportNu=async()=>{
   const rig=game.rig,root=rig.root;
   rig.pose({},0,1,true);
   root.rotation.set(0,0,0);root.position.set(0,0,0);root.name='Hi-Nu';
   rig.pack.name='Backpack';rig.buckler.name='Shield';rig.guns[0].node.name='Beam rifle';
   rig.satellites.forEach(({g},i)=>g.name='Fin Funnel '+(i+1));
   const mat=new MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.27});
   mat.name='Painted armor';const remove=[];let count=0,triangles=0;
   root.traverseVisible(o=>{
     o.userData={};
     if(o.isSprite||(o.isMesh&&!o.geometry.hasAttribute('finish')))remove.push(o);
     else if(o.isMesh){
       const geo=o.geometry;
       count++;triangles+=geo.index.count/3;
       for(const k of Object.keys(geo.attributes))if(!['normal','position','color'].includes(k))geo.deleteAttribute(k);
       o.material=mat;
     }
   });
   remove.forEach(o=>o.removeFromParent());
   root.updateMatrixWorld(true);
   const glb=await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true});
   const scene=(await new GLTFLoader().parseAsync(glb,'')).scene;
   const dim=new Box3().setFromObject(scene,true).getSize(new Vector3());
   let loaded=0,faces=0;
   scene.traverse(o=>{if(o.isMesh){loaded++;faces+=o.geometry.index.count/3}});
   const bytes=new Uint8Array(glb);let data='';
   for(let i=0;i<bytes.length;i+=24576)data+=String.fromCharCode(...bytes.subarray(i,i+24576));
   return {bytes:btoa(data),count,triangles,loaded,faces,size:dim.toArray()}
 }`},bundle:true,write:false,format:'iife',minify:true});
 await page.goto(path+'?unit=hinu');await page.waitForFunction(()=>window.game&&!game.restoring);
 await page.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true});
 await page.evaluate(bundle.outputFiles[0].text);
 const {bytes,...info}=await page.evaluate(()=>window.exportNu());
 console.log(info);
 assert.ok(info.size.every(x=>Number.isFinite(x)&&x>4&&x<12));
 assert.equal(info.loaded,info.count);assert.equal(info.faces,info.triangles);
 fs.writeFileSync(process.argv[2]||'shots/Hi-Nu.glb',Buffer.from(bytes,'base64'))
}finally{await browser.close()}
