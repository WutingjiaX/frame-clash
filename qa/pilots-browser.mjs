import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArena} from '../server/http.mjs';
import {start} from './base.mjs';
import {rank,total} from '../src/career.js';

const dataDir=await mkdtemp(join(tmpdir(),'pilot-browser-'));
let time=Date.now();
// Match the two-port deployment with an isolated static hangar and account
// service. Both listen only on loopback. No live account is created.
let file;
const hangar=createServer((req,res)=>{
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(file)
});
await new Promise(ok=>hangar.listen(0,'127.0.0.1',ok));
const staticOrigin='http://127.0.0.1:'+hangar.address().port;
const server=createArena({dataDir,htmlFile:'test.html',staticOrigin,clock:()=>time});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port;
file=(await readFile('test.html','utf8')).replaceAll('http://hangar.invalid',staticOrigin).replaceAll('http://arena.invalid',url);
assert.ok(file.includes(staticOrigin)&&file.includes(url));
const {page:p,browser,path}=await start(1600,900);
const errors=[],requests=[],name='飞行试验员',password=randomBytes(12).toString('hex');
const tap=(q,selector)=>q.locator(selector).first().click();
const button=(q,cmd)=>tap(q,'button[data-act="'+cmd+'"]');
const pt=(q,cmd)=>tap(q,'button[data-pt="'+cmd+'"]');
const shot=async(q,key)=>{await q.waitForTimeout(400);await q.screenshot({path:'shots/career-'+key+'.jpg',quality:95})};
async function load(q,link){
 q.setDefaultTimeout(18000);q.on('pageerror',e=>errors.push(e.message));
 q.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await q.goto(link);await q.waitForFunction(()=>window.game&&!game.restoring);
 await q.evaluate(()=>{game.stepping=true;cancelAnimationFrame(game.raf);game.s.volume=game.s.music=0})
}
async function login(q,newId){
 await q.fill('#pt-name',name);
 if(newId)await pt(q,'register');
 await q.fill('#pt-password',password);
 if(newId){
   await q.fill('#pt-repeat',password+'x');await tap(q,'#pt-submit');assert.match(await q.innerText('#pt-status'),/不一致/);
   await q.fill('#pt-repeat',password)
 }
 await tap(q,'#pt-submit');await q.getByRole('heading',{name}).waitFor();
 assert.equal(await q.evaluate(p=>JSON.stringify(localStorage).includes(p),password),false);
}
async function play(q,mode,offline=false,blue=1,red=1){
 await q.evaluate(({mode,blue,red})=>{
   game.home();Object.assign(game.cfg,{mode,blue,red,slot:3,enemy:1,ally:0,other:6,map:2,diff:0});
   game.s.intro=mode===1;game.runSeed=27;
   game.start()
 },{mode,blue,red});
 if(!offline){
   assert.ok(await q.evaluate(async()=>!!(await game.sim.ticket)?.id));
   time+=1500000 // advance only the fixture's wall clock, never the combat engine
 }
 const round=await q.evaluate(()=>{
    const g=game,s=g.sim;
    let t=0,decisions=0;
    const read=g.input.read,render=g.renderBattle;
    g.renderBattle=()=>{};
    g.input.read=()=>{
       t++;
       return {fire:true,melee:true,ex:t%123===0,sub:t%177===0,ult:t%341===0,skip:t===30,
          x:t%400<9?-.352:0,z:t%700<160?.95:0,board:s.mode===6}
    };
    try{
       for(let f=0;f<7400&&g.screen!=='result';f++){
          if(g.ui.modal==='refit'){g.command('refit','save');decisions++}
          if(g.ui.modal==='draft'){
             if(s.rerolls)g.command('rgRoll');
             if(s.wave>=9)g.command('rgBank');else g.command('rgPick',s.offer[0].id);
             decisions++
          }
          g.updateSim(.1)
       }
       return {mode:s.mode,win:s.result?.win,decisions,wave:s.wave,t:s.t,over:g.screen==='result'}
    }finally{g.input.read=read;g.renderBattle=render}
 });
 assert.ok(round.over);await q.waitForFunction(()=>game.sim.payout.receipt||/未发放|未登记|不完整/.test(game.sim.payout.status),null,{timeout:40000}).catch(async e=>{
    console.error(round,await q.innerText('#pilot-receipt'));throw e
 });
 const data=await q.evaluate(()=>({p:game.pilots.profile,r:game.sim.payout.receipt}));
 assert.ok(data.r,JSON.stringify(round)+' '+await q.innerText('#pilot-receipt'));
 assert.equal(data.r.win,round.win);assert.equal(data.r.mode,mode);assert.ok(data.r.xp>0);
 console.log('Round',JSON.stringify(round),data.r.xp,data.p.xp);
 return data
}
try{
 await load(p,staticOrigin+'/?view=login&unit=hinu');await login(p,true);
 await button(p,'close');await button(p,'match:mode');
 await button(p,'config:mode:0');await button(p,'config:diff:0');
 assert.match(await p.innerText('.pt-estimate'),/完成 \+100 EXP（含首战）/);
 await button(p,'config:diff:2');assert.match(await p.innerText('.pt-estimate'),/完成 \+125/);
 await shot(p,'match');
 await button(p,'config:mode:3');assert.match(await p.innerText('.pt-estimate'),/不计经验/);
 await button(p,'close');
 let drop=1,dropLaunch=1;
 await p.route('**/api/pilot/launch',route=>{
    if(dropLaunch-->0)return route.abort('connectionreset');
    return route.continue()
 });
 await p.route('**/api/pilot/settle',async route=>{
    if(drop-->0){await route.fetch();return route.abort('connectionreset')}
    return route.continue()
 });
 const first=await play(p,0);
 assert.equal(first.p.battles,1);assert.equal(first.r.levels,1);
 assert.ok(drop<0&&dropLaunch<0,'dropped request and lost settlement response should have retried');
 await shot(p,'earned');await button(p,'pilot');
 await pt(p,'plus:2');await pt(p,'plus:4');await pt(p,'versus');await shot(p,'online-preview');
 assert.match(await p.innerText('.pt-test'),/29\.15/);
 await pt(p,'solo');assert.match(await p.innerText('.pt-test'),/29\.29/);
 assert.ok(await p.locator('[data-pt="plus:0"]').isDisabled());
 await pt(p,'reset');assert.ok(await p.locator('[data-pt="save"]').isDisabled());
 await pt(p,'plus:1');await pt(p,'plus:4');await pt(p,'save');
 await p.waitForFunction(()=>document.querySelector('#pt-status').textContent.includes('已保存'));
 await button(p,'close');await button(p,'hangar');
 await button(p,'match:mode');await button(p,'online');
 await p.waitForURL(url+'/?view=online*');await p.waitForSelector('#net-rule');
 assert.equal(await p.locator('#net-name').count(),0);
 assert.equal(await p.evaluate(()=>game.pilots.profile.xp),first.p.xp);
 await tap(p,'[data-net="logout"]');await p.waitForSelector('#net-name');
 await p.goto(staticOrigin+'/?view=pilot');await p.waitForSelector('.pt-chart');
 assert.equal(await p.evaluate(()=>game.pilots.profile.xp),0);
 const b=await browser.newPage({viewport:{width:1366,height:768}});
 await load(b,url+'/?view=login');await login(b,false);
 assert.deepEqual(await b.evaluate(()=>game.pilots.profile.points),[0,1,0,0,1,0]);
 await button(b,'close');
 const check=await b.evaluate(()=>{
   game.cfg.slot=3;game.cfg.mode=3;game.start();
   return [game.sim.player.st.speed,game.sim.player.st.aptitude.shoot,!!game.sim.ticket]
 });
 assert.ok(Math.abs(check[0]-29.29)<.001&&check[1]===1.012&&!check[2]);
 for(const [blue,red] of [[2,2],[1,2],[2,1],[4,4]])await play(b,1,false,blue,red);
 await play(b,6);
 const final=await b.evaluate(()=>game.pilots.profile);
 assert.equal(final.battles,6);assert.equal(final.history.length,6);
 assert.ok(rank(final.xp).budget>=total(final.points));
 await button(b,'pilot');await pt(b,'history');await shot(b,'all');
 await pt(b,'build');
 const cycle=[1,2,5,1,3,0,1,4];
 for(let i=0;i<rank(final.xp).budget-total(final.points);i++)await pt(b,'plus:'+cycle[i%cycle.length]);
 await pt(b,'select:1');await shot(b,'dossier');
 assert.equal(await b.evaluate(()=>game.pilots.draft.reduce((n,v)=>n+v,0)),rank(final.xp).budget);
 await pt(b,'undo');
 assert.deepEqual(await b.evaluate(()=>game.pilots.draft),final.points);
 await button(b,'close');await button(b,'hangar');
 await b.reload();await b.waitForFunction(()=>window.game&&!game.restoring);
 assert.equal(await b.evaluate(()=>game.pilots.profile.xp),final.xp);
 await b.close();
 const off=await browser.newPage({viewport:{width:1280,height:720}});
 await off.context().setOffline(true);const before=requests.length;
 await load(off,path);const local=await play(off,0,true);await button(off,'pilot');
 await pt(off,'plus:0');await pt(off,'save');await button(off,'close');
 await off.reload();await off.waitForFunction(()=>window.game&&!game.restoring);
 assert.deepEqual(await off.evaluate(()=>[game.pilots.profile.points[0],game.pilots.profile.xp]),[1,local.p.xp]);
 assert.deepEqual(requests.slice(before),[]);assert.deepEqual(errors,[]);
 console.log('PASS two-port register, dropped launch and receipt, save, shared session, logout, second login, free battles and fleet, reload and isolated guest')
}finally{await browser.close();await Promise.all([server,hangar].map(s=>new Promise(ok=>s.close(ok))));await rm(dataDir,{recursive:true,force:true})}
