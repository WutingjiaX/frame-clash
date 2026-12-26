import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArena} from '../server/http.mjs';
import {units} from '../src/common.js';
import {modules} from '../src/modules.js';

const dataDir=await mkdtemp(join(tmpdir(),'recovery-duel-'));
const server=createArena({dataDir});await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url=`http://127.0.0.1:${server.address().port}`,errors=[];let browser;
const net=(p,k)=>p.locator('[data-net="'+k+'"]').first().click();
const act=(p,k)=>p.locator('[data-act="'+k+'"]').first().click();
const codeList=units.map((_,id)=>id===3?'CFN':'000').join('.');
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
 assert.equal(await host.inputValue('#net-unit'),'3');assert.equal(await host.inputValue('#net-fit'),'CFN');
 assert.equal(await host.evaluate(()=>localStorage.getItem('local-arena-v1-mx1-3')),null);
 await peer.locator('#net-unit').selectOption('3');await net(peer,'fitting');
 await peer.locator('#mx-code').fill('mx1-jam');await act(peer,'mx:import');await act(peer,'mx:apply');
 await peer.locator('#net-fit').waitFor();assert.equal(await peer.inputValue('#net-fit'),'JAM');
 await host.locator('#net-map').selectOption(process.env.ARENA||'0');await net(host,'create');
 const code=await host.locator('.room-code').innerText();
 await peer.locator('#net-code').fill(code);await peer.locator('button[value="join"]').click();
 await host.locator('.net-members li').nth(1).waitFor();
 for(const page of [host,peer]){
   const names=await page.locator('.net-members').innerText();
   for(const id of 'CFNJAM')assert.ok(names.includes(modules[id].name),id+' '+names)
 }

 await Promise.all([net(host,'ready'),net(peer,'ready')]);await net(host,'start');
 const sync=(p,fn)=>p.waitForResponse(async res=>{
    if(!res.url().endsWith('/api/sync')||!res.ok())return false;
    const packet=await res.json();return !!packet.state&&fn(packet.state,packet)
 },{timeout:35000}).then(r=>r.json());
 await Promise.all([host,peer].map(p=>p.locator('[data-act="pause"]').waitFor()));
 const map=process.env.ARENA||'0',field=s=>s.actors[1];
 const dist=s=>Math.hypot(...s.actors[0].p.$v.map((v,i)=>v-s.actors[1].p.$v[i]));
 const started=await sync(host,s=>s.t>.06);
 await host.keyboard.down('w');await sync(host,s=>dist(s)<14);
 await host.keyboard.up('w');
 const both=test=>Promise.all([host,peer].map(p=>sync(p,test)));
 const launch=both(s=>!!field(s).down);
 const first=sync(peer,s=>field(s).stun>0&&s.actors[0].comboHits===1);
 await host.keyboard.down('k');await first;
 await peer.keyboard.down('j');
 const locked=await launch;
 await peer.keyboard.up('j');
 assert.ok(locked.every(p=>p.state.actors[0].comboHits===3&&field(p.state).shots===0));
 await peer.keyboard.down('a');
 const prone=await both(s=>field(s).fall<1&&field(s).fall>.4&&field(s).down&&s.actors[0].attackNum>=4);
 await host.keyboard.up('k');
 assert.ok(prone.every(p=>p.state.actors[0].act?.kind==='slash'&&p.state.actors[0].comboHits===3));
 assert.ok(prone.every(p=>field(p.state).inv>0&&Boolean(field(p.state).down.groundAt)===(map==='0')));
 const rolled=await both(s=>field(s).down?.move==='left');
 assert.ok(rolled.every(p=>field(p.state).down.dir.$v[0]<-.8));
 await peer.keyboard.up('a');
 const released=await both(s=>!field(s).down&&!field(s).stun&&field(s).inv>0);
 for(const k of [0,1]){
    const a=locked[k].state,b=released[k].state;
    const end=b.t-(.18-field(b).inv),start=a.t-(field(a).hitStop>0?0:1.5-field(a).fall);
    assert.ok(Math.abs(end-start-1.5)<.09);assert.equal(field(a).hp,field(b).hp);
    console.log(k,'map',map,'lock',start,'contact remaining',field(prone[k].state).down.groundAt,'unlocked',end,'dir',field(rolled[k].state).down.dir.$v,'delta',(field(b).p.$v[0]-field(a).p.$v[0]).toFixed(2))
 }
 await act(peer,'pause');await act(peer,'netLeave');
 await host.locator('.winner').waitFor();assert.deepEqual(errors,[]);
 console.log('PASS room recovery through both native clients')
}finally{
 await browser?.close();await new Promise(ok=>server.close(ok));await rm(dataDir,{recursive:true,force:true})
}
