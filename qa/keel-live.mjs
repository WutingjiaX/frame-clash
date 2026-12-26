import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const url=new URL(process.argv[2]),folder=resolve(process.env.KEEL_SHOTS||'shots/keel');mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const reports=[];
 for(const phone of [false,true]){
   const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:960,height:540},deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone});
   const page=await context.newPage(),errors=[],requests=[];
   page.on('pageerror',err=>errors.push(err.message));page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
   page.on('requestfailed',req=>errors.push(req.url()));page.on('response',resp=>{if(/^https?:/.test(resp.url()))requests.push([resp.status(),resp.url()])});
   await page.goto(url.href);const seats=page.locator('.cast-seats button');await seats.first().waitFor();assert.equal(await seats.count(),4);
   await page.waitForFunction(()=>document.querySelector('.cast-head strong')?.textContent==='2:29',null,{timeout:90000});
   const frame=await page.evaluate(()=>{
     const canvas=document.getElementById('view'),gl=canvas.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');
     return {build:document.querySelector('meta[name="arena-build"]').content,marker:document.querySelector('.cast-head small').textContent,width:canvas.width,height:canvas.height,renderer:gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),glError:gl.getError(),debug:!!window.game}
   });
   const eclipse=frame.build==='ECLIPSE-09 / 2026.12.22-r2';assert.ok(eclipse||frame.build==='KEEL-07 / 2026.12.22-r1');
   assert.equal(frame.marker,eclipse?'E/09':'K/07');assert.equal(frame.debug,false);assert.equal(frame.glError,0);if(phone)assert.equal(frame.width,390);
   await page.screenshot({path:`${folder}/live-${phone?'phone':'desktop'}.jpg`,quality:88});
   await page.locator('[data-act="camera:next"]').click();await page.locator('[data-act="pause"]').click();await page.locator('[data-act="resume"]').click();
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[[200,url.href]]);reports.push({phone,frame,requests,errors});await context.close()
 }
 console.log(JSON.stringify(reports));writeFileSync(`${folder}/live.json`,JSON.stringify(reports,null,2))
}finally{await browser.close()}
