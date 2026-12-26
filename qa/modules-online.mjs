import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArena} from '../server/http.mjs';
import {units} from '../src/common.js';
import {modules} from '../src/modules.js';

const dataDir=await mkdtemp(join(tmpdir(),'mx-game-'));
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
     localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,volume:0,music:0,shake:0}))
   });
   const page=await context.newPage();page.setDefaultTimeout(45000);
   page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)});
   await page.goto(url+(transfer?'/?view=online#gear='+codeList+'&frame=3':''));
   if(!transfer){await act(page,'match:mode');await act(page,'online')}
   await page.locator('#net-name').fill(name);await page.locator('#net-password').fill('test-formation-93');
   await page.locator('[value="register"]').click();await page.locator('#net-unit').waitFor();
   return page
 }
 const [host,peer]=await Promise.all([pilot('试飞甲',true),pilot('试飞乙',false)]);
 assert.equal(await host.inputValue('#net-unit'),'3');assert.equal(await host.inputValue('#net-fit'),'CQP');
 assert.equal(await host.evaluate(()=>localStorage.getItem('local-arena-v1-mx1-3')),null);
 await peer.locator('#net-unit').selectOption('3');await net(peer,'fitting');
 await peer.locator('#mx-code').fill('mx1-jps');await act(peer,'mx:import');await act(peer,'mx:apply');
 await peer.locator('#net-fit').waitFor();assert.equal(await peer.inputValue('#net-fit'),'JPS');
 await host.locator('#net-map').selectOption('3');await net(host,'create');
 const code=await host.locator('.room-code').innerText();
 await peer.locator('#net-code').fill(code);await peer.locator('button[value="join"]').click();
 await host.locator('.net-members li').nth(1).waitFor();
 for(const page of [host,peer]){
   const names=await page.locator('.net-members').innerText();
   for(const id of 'CQPJPS')assert.ok(names.includes(modules[id].name),id+' '+names)
 }
 await host.screenshot({path:'shots/mx-room.jpg',quality:90});
 await Promise.all([net(host,'ready'),net(peer,'ready')]);await net(host,'start');
 const sync=(p,fn)=>p.waitForResponse(async res=>{
    if(!res.url().endsWith('/api/sync')||!res.ok())return false;
    const packet=await res.json();return !!packet.state&&fn(packet.state,packet)
 },{timeout:35000}).then(r=>r.json());
 await Promise.all([host,peer].map(p=>p.locator('[data-act="pause"]').waitFor()));
 const start=await sync(host,s=>s.t>.06);
 assert.deepEqual(start.state.actors.map(a=>a.rack.code),['CQP','JPS']);
 const mark=sync(host,s=>s.actors[1].rack.cells[0].phase==='mark');
 const aim=sync(peer,s=>s.actors[0].rack.cells[0].phase==='wind');
 const hit=sync(host,s=>s.actors[1].received>0);
 await Promise.all([host.keyboard.press('7'),peer.keyboard.press('7')]);
 const [m,w,h]=await Promise.all([mark,aim,hit]);
 const amount=h.state.actors[1].received;
 assert.ok(m.state.actors[1].rack.cells[0].point.$v);
 assert.ok(w.state.actors[0].rack.cells[0].aim.$v);
 assert.equal(h.state.actors[0].dealt,amount);
 await host.screenshot({path:'shots/mx-network-hit.jpg',quality:88});
 await peer.reload();await act(peer,'match:mode');await act(peer,'online');await peer.locator('[data-act="pause"]').waitFor();
 const fresh=await sync(peer,()=>true);
 assert.deepEqual(fresh.state.actors.map(a=>a.rack.code),['CQP','JPS']);
 assert.equal(fresh.state.actors[1].received,amount);assert.ok(fresh.state.actors[0].rack.cells[0].cd>0);
 await act(peer,'pause');await act(peer,'netLeave');
 await host.locator('.winner').waitFor();
 assert.equal(await host.locator('.winner').innerText(),'VICTORY');
 assert.equal(await host.locator('.weapon-name').first().innerText(),modules.C.name);
 assert.equal(await host.locator('.weapon-share').first().innerText(),'100.0%');
 await host.screenshot({path:'shots/mx-network-result.jpg',quality:90});
 await act(host,'netLeave');await host.locator('#net-rooms').waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS MX online: independent identities, same frame, distinct equipment, activation, reconnect, result',amount)
}finally{
 await browser?.close();await new Promise(ok=>server.close(ok));await rm(dataDir,{recursive:true,force:true})
}
