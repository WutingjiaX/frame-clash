import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createArena} from '../server/http.mjs';
import {start} from './base.mjs';
import {units} from '../src/common.js';
import {guide} from './campaign-flight.mjs';
import {campaigns,supportFor,missionById} from '../src/campaigns.js';

const second=process.argv.includes('--odessa'),chronicle=process.argv.includes('--chronicle');
const root=await mkdtemp(join(tmpdir(),'uc0079-')),issues=[];
let clock=Date.now(),client;
const hangar=createServer((req,res)=>{
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(client)
});
async function listen(server){
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));return 'http://127.0.0.1:'+server.address().port
}
const staticOrigin=await listen(hangar);
const arena=createArena({dataDir:root,htmlFile:'test.html',staticOrigin,clock:()=>clock});
const url=await listen(arena);
client=(await readFile('test.html','utf8')).replaceAll('http://hangar.invalid',staticOrigin).replaceAll('http://arena.invalid',url);
const {page,browser,path}=await start(1600,900);
const name='突入测试员',password=randomBytes(16).toString('hex');
const click=(p,key)=>p.locator('button[data-act="'+key+'"]').first().click();
async function shot(p,key){
 await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
 await p.screenshot({path:'shots/'+(chronicle?'chronicle-':second?'odessa-':'campaign-')+key+'.jpg',quality:95})
}
async function load(p,at){
 p.on('pageerror',e=>issues.push(e.message));
 p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,124))});
 await p.goto(at);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(code=>{
    game.stepping=true;cancelAnimationFrame(game.raf);
    game.s.volume=game.s.music=0;window.routePilot=eval('('+code+')')
 },guide.toString())
}
async function connect(p,create){
 await load(p,staticOrigin+'/?view=login&unit=hinu&quality=high');
 if(create)await p.click('[data-pt="register"]');
 await p.fill('#pt-name',name);await p.fill('#pt-password',password);
 if(create)await p.fill('#pt-repeat',password);
 await p.click('#pt-submit');await p.getByRole('heading',{name}).waitFor();
 await click(p,'close');await click(p,'match:mode');await click(p,'campaign');
 if(second)await click(p,'op:chapter:odessa')
}
async function launch(p,id){
 assert.equal(await p.evaluate(()=>game.board.op.id),id);
 // These are fixed full-medal replay fixtures, not a balance sample.
 // Exercise the machine picker as well as pilot carry-over and star sync.
 const [slot,seed]=chronicle?({
    canopy:[6,1],vanguard:[6,1],ironwall:[9,1],breach:[9,1],
    trail:[2,1],farewell:[8,1],fifth:[2,2],industrial:[2,2]
 }[id]||[3,1]):[null,1];
 if(slot!==null){
    const at=await p.evaluate(()=>game.board.slot);
    const steps=(slot-at+units.length)%units.length;
    const forward=steps<=units.length/2;
    for(let i=0;i<Math.min(steps,units.length-steps);i++)await click(p,forward?'op:slot:1':'op:slot:-1');
    assert.equal(await p.evaluate(()=>game.board.slot),slot)
 }
 await p.evaluate(seed=>{
    const m=game.board,original=m.launch;
    m.launch=function(){
       const old=Math.random;let index=0;
       Math.random=()=>++index===1?seed/2**31:old();
       try{return original.call(m)}finally{Math.random=old;m.launch=original}
    }
 },seed);
 await click(p,'op:launch');
 const actual=await p.evaluate(async()=>{
    const s=game.sim;
    return [s.mission.id,s.cfg.support,s.seed,!!(await s.ticket)?.id]
 });
 const expected=chronicle?!!supportFor(await p.evaluate(()=>game.pilots.profile),missionById(id)):id!=='luna2'&&id!=='medea';
 assert.deepEqual(actual,[id,expected,seed,true]);clock+=300000
}
async function progress(p,end,style=chronicle?'medals':'pilot'){
 return p.evaluate(([end,style])=>{
    const g=game,s=g.sim;
    const draw=g.renderBattle,read=g.input.read;
    g.renderBattle=()=>{};
    // Count fixed steps, including hit stops when no input is sampled.
    const step=s.step;
    s.guideFrame??=0;
    if(style==='medals')s.step=function(...args){this.guideFrame++;return step.apply(this,args)};
    g.input.read=()=>window.routePilot(s,style==='medals'?s.guideFrame:++s.guideFrame,style);
    const test=()=>end==='field'?!s.story.field||s.story.field.elapsed<2.3:
       end==='nav'?!s.story.nav||s.story.age<.63:Array.isArray(end)?s.stage!==end[0]||s.t-s.stageAt<end[1]:end==='report'?g.screen!=='result':end==='recover'?s.stage!=='recover'||s.t-s.stageAt<1.44:
       end==='armor'?s.stage!=='armor':end==='tanks'?s.stage==='armor'&&s.t-s.stageAt<3.8:typeof end==='number'?s.t<end:s.entry.altitude>Number(end);
    try{
       for(let i=0;i<3600&&test()&&g.screen==='battle';i++)g.updateSim(.1)
    }finally{
       g.renderBattle=draw;g.input.read=read;if(style==='medals')delete s.step
    }
    if(g.screen==='battle'){
       g.renderBattle(0);g.hud.draw(s,g.camera,0);
       const gl=g.renderer.getContext();
       if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error')
    }
    return {stage:s.stage,time:s.t,stars:s.result?.stars,reason:s.result?.reason,win:s.result?.win,screen:g.screen,
       heat:s.entry?.heat,speed:s.entry?.speed,hp:s.player.hp,carrier:s.base.hp}
 },[end,style])
}
async function report(p,id,offline=false){
 const r=await progress(p,'report');
 console.log(id,r);
 assert.equal(r.screen,'result');assert.ok(r.win&&r.stars>=(chronicle?1:2));
 await p.waitForFunction(()=>game.sim.payout.receipt||/未发放|未登记|不完整/.test(game.sim.payout.status),null,{timeout:45000});
 const receipt=await p.evaluate(()=>game.sim.payout.receipt);
 assert.equal(receipt?.stars,r.stars,await p.innerText('#pilot-receipt'));
 assert.equal(receipt.mission,id);
 assert.ok((await p.innerText('#pilot-receipt')).includes(offline?'本机存档':'账号已同步'));
 assert.ok(await p.locator('.weapon-report li').count()>0,id+' empty weapon report');
 await shot(p,id+'-report'+(offline?'-local':''))
}
async function firstChapter(){
 await connect(page,true);await shot(page,'map');
 await page.keyboard.press('ArrowDown');
 assert.equal(await page.evaluate(()=>game.board.op.id),'reentry');
 await page.keyboard.press('ArrowUp');
 await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowLeft');
 await launch(page,'luna2');
 await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>game.ui.modal),'pause');
 await click(page,'resume');
 await progress(page,1.86);await shot(page,'luna2');
 await report(page,'luna2');
 await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>game.board.op.id),'reentry');
 await shot(page,'route');
 await page.close();
 // A separate context has neither the first cookie nor its local storage.
 const p=await browser.newPage({viewport:{width:1600,height:900}});
 await connect(p,false);await launch(p,'reentry');
 for(const [stop,key] of [[2,'orbit'],['112','approach'],['85','film'],['63','fire'],['24','cloud'],['6','whiteout'],['recover','ground']]){
    const r=await progress(p,stop);console.log(key,r);
    assert.equal(r.screen,'battle');await shot(p,key);
    if(key==='fire'){
       await p.keyboard.press('F2');await progress(p,'61');await shot(p,'cockpit');
       assert.ok(await p.evaluate(()=>game.cockpit.active));await p.keyboard.press('F2')
    }
 }
 await report(p,'reentry');await click(p,'campaign:north');await launch(p,'north');
 await progress(p,.7);await shot(p,'air');await progress(p,'armor');await shot(p,'column');
 await progress(p,'tanks');await shot(p,'tanks');
 await report(p,'north');
 assert.match(await p.locator('.result-title').innerText(),/战役完成/);
 assert.match(await p.locator('.op-debrief').innerText(),/★ 9 \/ 9/);
 await p.keyboard.press('Enter');await p.waitForSelector('.op-panel');await shot(p,'complete');
 const completed=await p.evaluate(()=>game.pilots.profile);
 assert.deepEqual(Object.keys(completed.campaigns).sort(),['luna2','north','reentry']);
 assert.equal(completed.battles,3);
 await p.reload();await p.waitForFunction(()=>window.game&&!game.restoring);
 assert.deepEqual(await p.evaluate(()=>game.pilots.profile.campaigns),completed.campaigns);
 await p.close();
 const off=await browser.newPage({viewport:{width:1280,height:720}});await off.context().setOffline(true);
 const requests=[];off.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await load(off,path+'?view=reentry&unit=hinu');
 assert.equal(await off.evaluate(()=>game.sim.mission.id),'reentry');
 await off.keyboard.press('Escape');await click(off,'restart');
 assert.equal(await off.evaluate(()=>game.sim.mission.id),'reentry');
 const failure=await progress(off,'report','burn');
 assert.ok(!failure.win&&failure.reason.includes('热防护'),JSON.stringify(failure));
 await shot(off,'failure');
 assert.deepEqual(await off.evaluate(()=>game.pilots.profile.campaigns),{});
 await off.keyboard.press('Enter');await report(off,'reentry',true);
 await off.goto(path+'?view=campaign');await off.waitForSelector('.op-panel');
 assert.equal(await off.evaluate(()=>game.pilots.profile.campaigns.reentry.clears),1);
 assert.deepEqual(requests,[]);assert.deepEqual(issues,[]);
 console.log('Verified guest + two account contexts, all 3 missions',completed.campaigns)
}
async function secondChapter(){
 await connect(page,true);
 await shot(page,'map');
 assert.equal(await page.locator('.op-hd b').innerText(),'CAMPAIGN　 /　 02');
 await page.keyboard.press('KeyQ');
 assert.equal(await page.evaluate(()=>game.board.op.id),'luna2');
 await page.keyboard.press('KeyE');
 await launch(page,'medea');
 await progress(page,3.86);await shot(page,'supply');
 await report(page,'medea');
 await page.keyboard.press('Enter');await page.locator('.op-panel').waitFor();
 assert.equal(await page.evaluate(()=>game.board.op.id),'trinity');
 await page.close();
 const p=await browser.newPage({viewport:{width:1600,height:900}});
 await connect(p,false);
 assert.equal(await p.evaluate(()=>game.board.op.id),'trinity');
 await shot(p,'night');
 await launch(p,'trinity');
 await progress(p,1.79);await shot(p,'lineup');
 await progress(p,3.53);await shot(p,'rush');
 await progress(p,['break',.35]);await shot(p,'break');
 await report(p,'trinity');await click(p,'campaign:odessa-final');
 await shot(p,'dawn');await launch(p,'odessa-final');
 await progress(p,2.74);await shot(p,'trace');
 await p.keyboard.press('F2');await progress(p,3.42);await shot(p,'trace-seat');
 assert.ok(await p.evaluate(()=>game.cockpit.active));
 await p.keyboard.press('F2');
 for(const [stage,age,key] of [['offense',1.35,'attack'],['interdict',.61,'missile'],['clear',.33,'cut'],['clear',.94,'split']]){
    const r=await progress(p,[stage,age]);assert.equal(r.stage,stage);assert.equal(r.screen,'battle');
    await shot(p,key)
 }
 await report(p,'odessa-final');
 assert.match(await p.locator('.result-title').innerText(),/战役完成/);
 assert.match(await p.locator('.op-debrief').innerText(),/★ 9 \/ 9/);
 assert.match(await p.locator('.op-debrief').innerText(),/提前 [0-9.]+ 秒截断/);
 await p.keyboard.press('Enter');await p.locator('.op-panel').waitFor();
 await shot(p,'complete');
 const profile=await p.evaluate(()=>game.pilots.profile);
 assert.deepEqual(Object.keys(profile.campaigns).sort(),['medea','odessa-final','trinity']);
 assert.equal(profile.battles,3);
 await click(p,'op:chapter:uc0079');
 assert.equal(await p.locator('.op-progress i').textContent(),'★ 0 / 9');
 await p.goto(staticOrigin+'/?view=odessa');
 await p.waitForSelector('.op-panel');
 assert.equal(await p.locator('.op-progress i').textContent(),'★ 9 / 9');
 assert.deepEqual(await p.evaluate(()=>game.pilots.profile.campaigns),profile.campaigns);
 await p.close();
 const off=await browser.newPage({viewport:{width:1280,height:720}});
 const requests=[];off.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await off.context().setOffline(true);
 await load(off,path+'?view=odessa&mission=odessa-final&unit=hinu&launch=1');
 assert.equal(await off.evaluate(()=>game.sim.mission.id),'odessa-final');
 const failure=await progress(off,'report','miss');
 assert.ok(!failure.win&&failure.reason.includes('未能及时截断导弹'),JSON.stringify(failure));
 await shot(off,'miss');assert.deepEqual(await off.evaluate(()=>game.pilots.profile.campaigns),{});
 await off.keyboard.press('Enter');await report(off,'odessa-final',true);
 await off.goto(path+'?view=campaign&mission=odessa-final');
 await off.waitForSelector('.op-panel');
 assert.equal(await off.evaluate(()=>game.pilots.profile.campaigns['odessa-final'].clears),1);
 assert.deepEqual(requests,[]);assert.deepEqual(issues,[]);
 console.log('Verified Odessa guest, intercepted and missed missile, second account session, all 9 stars',profile.campaigns)
}
async function fullChronicle(){
 await connect(page,true);
 let p=page,seen=0,total=0;
 for(const [index,c] of campaigns.entries()){
    assert.equal(await p.locator('.op-sky h2').innerText(),c.name);
    for(const [i,m] of c.missions.entries()){
       await launch(p,m.id);
       if(['lifeline','miracle','rainbow'].includes(m.id)){
          await p.keyboard.press('F2');
          const r=await progress(p,m.id==='lifeline'?'nav':'field');
          assert.equal(r.screen,'battle',m.id);
          assert.equal(await p.evaluate(()=>game.cockpit.active),true);
          await shot(p,m.id+'-seat');
          await p.keyboard.press('F2');
          await p.keyboard.press('Escape');await click(p,'resume')
       }
       await report(p,m.id);
       const {profile,receipt}=await p.evaluate(()=>({profile:game.pilots.profile,receipt:game.sim.payout.receipt}));
       assert.equal(profile.battles,++seen);assert.equal(profile.wins,seen);
       total+=receipt.xp;
       assert.equal(profile.xp,total);assert.equal(profile.campaigns[m.id].stars,receipt.stars);
       assert.equal(Object.keys(profile.campaigns).length,seen);
       const overflow=await p.locator('#overlay [data-act]').evaluateAll(list=>list.filter(a=>{
          const b=a.getBoundingClientRect();
          return b.width&&b.height&&(b.bottom>innerHeight+1||b.left< -1||b.right>innerWidth+1)
       }).map(a=>a.innerText));
       assert.deepEqual(overflow,[],m.id+' debrief buttons');
       if(i<2){
          await p.keyboard.press('Enter')
       }else{
          assert.match(await p.locator('.result-title').innerText(),/战役完成/);
          if(campaigns[index+1])await click(p,'campaign:'+campaigns[index+1].missions[0].id);
          else await p.keyboard.press('Enter')
       }
       await p.locator('.op-panel').waitFor()
    }
    console.log('Chapter saved',c.name,seen,total);
    if(index===1||index===6){
       const data=await p.evaluate(()=>game.pilots.profile.campaigns);
       await p.close();
       p=await browser.newPage({viewport:{width:index===1?1366:1600,height:index===1?768:900}});
       await connect(p,false);
       assert.deepEqual(await p.evaluate(()=>game.pilots.profile.campaigns),data);
       await click(p,'op:chapter:'+campaigns[index+1].id)
    }
 }
 assert.match(await p.locator('.op-total').innerText(),/30 \/ 30/);
 assert.match(await p.locator('.op-total').innerText(),/90 \/ 90/);
 await shot(p,'all');
 const completed=await p.evaluate(()=>game.pilots.profile);
 await p.reload();await p.waitForFunction(()=>window.game&&!game.restoring);
 assert.deepEqual(await p.evaluate(()=>game.pilots.profile.campaigns),completed.campaigns);
 await p.close();
 const off=await browser.newPage({viewport:{width:1366,height:768}});
 const calls=[];
 off.on('request',r=>{if(r.url().startsWith('http'))calls.push(r.url())});
 await off.context().setOffline(true);
 await load(off,path+'?view=laplace&mission=rainbow&unit=hinu&launch=1');
 await progress(off,'field');
 const failed=await progress(off,'report','idle');
 assert.ok(!failed.win&&failed.reason.includes('屏障'),JSON.stringify(failed));
 assert.deepEqual(await off.evaluate(()=>game.pilots.profile.campaigns),{});
 await off.keyboard.press('Enter');await report(off,'rainbow',true);
 await off.goto(path+'?view=laplace');await off.waitForSelector('.op-panel');
 assert.equal(await off.evaluate(()=>game.pilots.profile.campaigns.rainbow.clears),1);
 assert.deepEqual(calls,[]);assert.deepEqual(issues,[]);
 console.log('PASS 30 consecutive sorties, 90 stars, 3 account contexts, F2 in navigation and finales, guest shield failure and retry',completed.battles,total)
}
try{
 if(chronicle)await fullChronicle();else if(second)await secondChapter();else await firstChapter()
}finally{
 if(issues.length)console.error(issues);
 await browser.close();await new Promise(ok=>arena.close(ok));await new Promise(ok=>hangar.close(ok));
 await rm(root,{recursive:true,force:true})
}
