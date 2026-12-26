import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const target=pathToFileURL(resolve(process.env.TEST_HTML||'test.html')).href;
const folder=resolve(process.env.KEEL_SHOTS||'shots/keel'),tag=process.env.KEEL_TAG||'after';
const errors=[],rows=[];mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage({viewport:{width:960,height:540}});
 page.on('pageerror',err=>errors.push(err.message));page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
 await page.addInitScript(()=>{
   let seed=42;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:1,intro:false,volume:0,music:0}));
 });
 for(const map of [3,0,1,2]){
   await page.goto(target+'?watch=ffa&map=orbit');await page.waitForFunction(()=>window.game&&!game.restoring);
   const row=await page.evaluate(map=>{
     game.stepping=true;cancelAnimationFrame(game.raf);game.t=1;game.watchConfig.map=map;
     game.command('playWatch');game.sim.reset(1917);game.sim.cd=0;game.updateSim(.05);
     const gl=game.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
     const canvas=document.createElement('canvas');canvas.width=96;canvas.height=54;
     const pen=canvas.getContext('2d');pen.drawImage(gl.canvas,0,0,96,54);const bytes=pen.getImageData(0,0,96,54).data;
     const colors=new Set();let sum=0;
     for(let index=0;index<bytes.length;index+=4){colors.add((bytes[index]>>4)*256+(bytes[index+1]>>4)*16+(bytes[index+2]>>4));sum+=bytes[index+1]}
     return {map,actors:game.sim.actors.length,seed:game.sim.fleet?.seed,render:gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),glError:gl.getError(),colors:colors.size,luma:sum/(96*54),calls:game.renderer.info.render.calls,triangles:game.renderer.info.render.triangles,eye:game.camera.position.toArray(),yards:game.land.root.children.filter(mesh=>mesh.name==='KEEL-07 drydock').length}
   },map);
   assert.equal(row.glError,0);assert.ok(row.calls>10&&row.colors>30&&row.luma>6);assert.equal(row.actors,4);
   if(tag==='after'&&map===3)assert.equal(row.yards,4);
   rows.push(row);await page.screenshot({path:`${folder}/${tag}-map${map}.jpg`,quality:90});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify(rows));
 writeFileSync(`${folder}/${tag}-render.json`,JSON.stringify({rows,errors},null,2));
}finally{await browser.close()}
