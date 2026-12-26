import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
 await page.goto(pathToFileURL(resolve('test.html')).href+'?watch=ffa&map=orbit&launch=1');
 await page.waitForFunction(()=>window.game?.screen==='battle'&&!game.restoring);
 const rows=await page.evaluate(()=>{
   game.stepping=true;cancelAnimationFrame(game.raf);
   const assembly=game.land.root.getObjectByName('Eclipse IX transfer spine');
   return [game.s.quality,1,0].map(quality=>{
     game.s.quality=quality;game.resize();game.updateSim(.05);
     return {quality,width:game.renderer.domElement.width,shadow:game.land.sun.castShadow,
       simplifiedSky:game.land.sky.material.uniforms.uLean.value,solarWings:assembly.children[1].visible,
       hull:assembly.children[0].visible,cards:game.sim.actors.length,gl:game.renderer.getContext().getError()}
   })
 });
 assert.deepEqual(rows.map(row=>row.quality),[0,1,0]);
 for(const row of rows){assert.equal(row.shadow,!!row.quality);assert.equal(row.simplifiedSky,!row.quality);assert.equal(row.solarWings,!!row.quality);assert.ok(row.hull);assert.equal(row.cards,4);assert.equal(row.gl,0)}
 assert.deepEqual(errors,[]);console.log(JSON.stringify(rows));if(process.env.KEEL_SHOTS)writeFileSync(resolve(process.env.KEEL_SHOTS,'detail.json'),JSON.stringify(rows,null,2))
}finally{await browser.close()}
