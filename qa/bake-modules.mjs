// Produce the UI contact sheet directly from the mounted Blender links.
// Run after npm run debug when modules.blend has changed.
import {start} from './base.mjs';
import {inventory} from '../src/modules.js';
import {writeFileSync} from 'node:fs';
const {browser,page,path}=await start(1280,720);
try{
 await page.goto(path);await page.waitForFunction(()=>window.mxTest&&window.game&&!game.restoring);
 const data=await page.evaluate(ids=>{
   game.stepping=true;cancelAnimationFrame(game.raf);
   const {T,Pod}=window.mxTest;
   const canvas=document.createElement('canvas');
   const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
   r.setClearColor(0,0);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.24;
   const w=256,h=180,rows=Math.ceil(ids.length/5);
   r.setSize(w*5,h*rows);r.setScissorTest(true);
   const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,.7,-.7,.1,60);
   const light=(col,str,x,y,z)=>{
     const s=new T.DirectionalLight(col,str);s.position.set(x,y,z);scene.add(s)
   };
   scene.add(new T.HemisphereLight(0xecf6ff,0x58647c,1.17));
   light(0xddebff,2.53,2,7,4);light(0x91d9ff,3.8,-4,3,-6);light(0xffd2a0,1.72,-3,.5,3);
   cam.position.set(8.4,4.41,5.4);cam.lookAt(0,0,0);cam.updateMatrixWorld();
   for(const [i,id] of ids.entries()){
     const p=new Pod(scene,id);p.pose(.69);p.link.updateMatrixWorld(true);
     const box=new T.Box3(),v=new T.Vector3();
     for(const mesh of p.solids){
        const points=mesh.geometry.attributes.position;
        for(let n=0;n<points.count;n++)box.expandByPoint(v.fromBufferAttribute(points,n).applyMatrix4(mesh.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
     }
     const dim=box.getSize(v),scale=Math.max(dim.x,dim.y*w/h)*.537;
     const c=box.getCenter(v);
     cam.left=c.x-scale;cam.right=c.x+scale;cam.bottom=c.y-scale*h/w;cam.top=c.y+scale*h/w;cam.updateProjectionMatrix();
     const x=(i%5)*w,y=(rows-1-Math.floor(i/5))*h;
     r.setViewport(x,y,w,h);r.setScissor(x,y,w,h);r.render(scene,cam);p.destroy()
   }
   const url=canvas.toDataURL('image/webp',.96);r.dispose();return url.split(',')[1]
 },inventory.map(m=>m.id));
 const bytes=Buffer.from(data,'base64');if(bytes.length<12000)throw Error('Incomplete WebGL thumbnail render');
 writeFileSync('assets/foundry/modules.webp',bytes);console.log('MX thumbnails',bytes.length)
}finally{await browser.close()}
