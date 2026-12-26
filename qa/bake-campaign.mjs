// Bake the chart from the flight shader. No remote art or runtime WebGL capture.
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {writeFile} from 'node:fs/promises';
const code=await build({bundle:true,format:'iife',write:false,stdin:{resolveDir:process.cwd(),contents:`
 import {entrySky} from './src/entrySky.js';
 import {T,V,rng} from './src/common.js';
 const r=new T.WebGLRenderer({preserveDrawingBuffer:true});
 const rand=rng(7352),pixels=new Uint8Array(256*256);
 for(let i=0;i<pixels.length;i++)pixels[i]=rand()*256;
 const noise=new T.DataTexture(pixels,256,256,T.RedFormat);
 noise.magFilter=noise.minFilter=T.LinearFilter;
 noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.needsUpdate=true;
 const scene=new T.Scene(),sky=entrySky(noise);
 sky.material.uniforms.chart.value=1;scene.add(sky);
 window.map=(alt,yaw,pitch,roll,fov,t)=>{
   r.setSize(2400,528);
   sky.material.uniforms.alt.value=alt;sky.material.uniforms.clock.value=t;
   const c=new T.PerspectiveCamera(fov,2400/528,.1,1500);
   c.lookAt(V(Math.sin(yaw),pitch,Math.cos(yaw)));c.rotateZ(roll);
   r.render(scene,c);
   return r.domElement.toDataURL('image/webp',.94).split(',')[1]
 }
`}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage();
 p.on('pageerror',err=>console.error(err));p.on('console',m=>{if(m.type()==='error')throw Error(m.text())});
 await p.addScriptTag({content:code.outputFiles[0].text});
 const result=await p.evaluate(()=>window.map(131,.126,-.135,-.21,23,47));
 await writeFile('assets/uc0079.webp',Buffer.from(result,'base64'))
}finally{await browser.close()}
