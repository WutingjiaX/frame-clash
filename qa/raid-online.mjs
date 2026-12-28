import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArena} from '../server/http.mjs';
import {units} from '../src/common.js';
import {raidBosses} from '../src/raidData.js';


await mkdir('shots',{recursive:true});
const dataDir=await mkdtemp(join(tmpdir(),'raid-game-'));
const server=createArena({dataDir});await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url=`http://127.0.0.1:${server.address().port}`,errors=[];let browser;
const net=(p,k)=>p.locator('[data-net="'+k+'"]').first().click();
const act=(p,k)=>p.locator('[data-act="'+k+'"]').first().click();
const codeList=units.map((_,id)=>id===3?'CQP':'000').join('.');
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,headless:true,
   args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:[])]});
 async function pilot(name,transfer){
   const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:.71});
   await context.addInitScript(()=>{
     localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,volume:0,music:0,shake:0,cutin:true}));
     const ctx=CanvasRenderingContext2D.prototype,draw=ctx.fillText;
     window.labels=new Set();
     ctx.fillText=function(label,...args){window.labels.add(label);return draw.call(this,label,...args)}
   });
   const page=await context.newPage();page.setDefaultTimeout(45000);
   page.on('pageerror',error=>{errors.push(error.stack||error.message);console.error(error.stack||error.message)});
   await page.goto(url+(transfer?'/?view=online#gear='+codeList+'&frame=3':''));
   if(!transfer){await act(page,'match:mode');await act(page,'online')}
   await page.locator('#net-name').fill(name);await page.locator('#net-password').fill('test-formation-93');
   await page.locator('[value="register"]').click();await page.locator('#net-unit').waitFor();
   return page
 }
 const [host,peer]=await Promise.all([pilot('试飞甲',true),pilot('试飞乙',false)]);
 await host.selectOption('#net-format','raid');
 await host.selectOption('#net-blue','4');
 await host.selectOption('#net-boss','1');
 assert.equal(await host.inputValue('#net-map'),'2');await net(host,'create');
 const code=await host.locator('.room-code').innerText();
 await peer.locator('#net-code').fill(code);await peer.locator('button[value="join"]').click();
 await host.locator('.net-members li').nth(1).waitFor();
 assert.match(await host.locator('.net-panel').innerText(),/CPU/);
 await Promise.all([net(host,'ready'),net(peer,'ready')]);await net(host,'start');
 const sync=(p,fn)=>p.waitForResponse(async res=>{
    if(!res.url().endsWith('/api/sync')||!res.ok())return false;
    const packet=await res.json();return !!packet.state&&fn(packet.state,packet)
 },{timeout:35000}).then(r=>r.json());
 await Promise.all([host,peer].map(p=>p.locator('[data-act="pause"]').waitFor()));
 const start=await sync(host,s=>s.t>.2);
 assert.equal(start.state.actors.length,4);
 await host.keyboard.down('j');await peer.keyboard.press('z');
 const packet=await sync(peer,s=>s.t>2&&s.raid.pattern.length>0);
 assert.equal(packet.state.actors[1].target.$port,2);
 // CPU pilots can rush ahead and cause flanking or retreat.
 const [x,,z]=start.state.raid.origin.$v,[u,,v]=packet.state.raid.origin.$v;
 console.log('raid travel',start.state.t,x,z,packet.state.t,u,v);
 assert.ok(Math.hypot(x-u,z-v)>4);
 assert.equal(packet.state.raid.feet.length,2);
 assert.ok(packet.state.raid.feet.every(f=>f.p.$v.every(Number.isFinite)&&Number.isFinite(f.yaw)));
 assert.ok(packet.state.raid.hp[0]<start.state.raid.hp[0]);
 await host.keyboard.up('j');
 const boss=raidBosses[1],pilotName=boss.pilots[packet.state.raid.pilotIndex];
 assert.ok(pilotName);
 await Promise.all([host,peer].map(p=>p.waitForFunction(([name,move])=>labels.has(name)&&labels.has(move),[pilotName,boss.ultimate])));
 console.log('PASS synchronized cut-in',pilotName,boss.ultimate);
 await host.screenshot({path:'shots/raid-room.jpg',quality:94});
 assert.deepEqual(errors,[]);
 console.log('PASS raid with two players and two CPU allies',packet.state.raid.hp)
}finally{
 await browser?.close();await new Promise(ok=>server.close(ok));await rm(dataDir,{recursive:true,force:true})
}
