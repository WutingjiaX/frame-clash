// Two independent clients and disposable room data. No public accounts.
import {start} from './base.mjs';
import {createArena} from '../server/http.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dataDir=await mkdtemp(join(tmpdir(),'cockpit-vs-'));
const server=createArena({dataDir,htmlFile:'test.html'});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port+'/?view=online';
const {browser}=await start(1280,720);
const errors=[];
try{
   async function client(n){
      const p=await browser.newPage({viewport:{width:1280,height:720}});
      p.on('pageerror',e=>errors.push(String(e)));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
      p.setDefaultTimeout(18000);
      await p.goto(url+(n===1?'&cockpit=1':''));
      await p.fill('#net-name','座舱测试'+n);await p.fill('#net-password','arena-test-only-'+n);
      await p.click('[value=register]');await p.locator('#net-unit').selectOption(n===1?'3':'1');
      return p
   }
   const pages=await Promise.all([client(1),client(2)]),[a,b]=pages;
   const click=(p,k)=>p.locator('[data-net="'+k+'"]').first().click();
   await a.locator('#net-map').selectOption('2');await click(a,'create');
   await b.fill('#net-code',await a.locator('.room-code').innerText());await b.click('button[value="join"]');
   await Promise.all(pages.map(p=>click(p,'ready')));await click(a,'start');
   await Promise.all(pages.map(p=>p.waitForFunction(()=>window.game?.sim?.cfg.online&&game.sim.t>0)));
   const sample=()=>Promise.all(pages.map(p=>p.evaluate(()=>{
      const g=game,a=g.sim.player,q=g.cockpit;
      return {on:q.active,id:a.id,seat:q.pilot?.id??null,actual:q.pilot===a,gl:g.renderer.getContext().getError(),
         masked:q.masked.length,damage:g.sim.actors[0].dealt,hp:g.sim.actors[1].hp,peak:window.seatPeak||0}
   })));
   const state=await sample();
   assert.deepEqual(state.map(q=>[q.on,q.id,q.seat]),[[true,3,3],[false,1,null]]);
   await Promise.all(pages.map(p=>p.evaluate(()=>{
      const q=game.cockpit,fn=q.update.bind(q);
      window.seatPeak=0;
      q.update=(app,dt)=>{fn(app,dt);window.seatPeak=Math.max(window.seatPeak,q.shift.length())}
   })));
   // Watch an actual input on two independent clients, including the
   // observer's animation between snapshots. Only the owner gets seat kick.
   await Promise.all(pages.map(p=>p.evaluate(()=>{
      const g=game,fx=g.fx,update=fx.update.bind(fx),dispatch=g.battleEvent.bind(g);
      const log=window.launch={steps:[],shots:[],hits:[],preKick:0,ownKick:0,early:false};
      g.battleEvent=e=>{
         if(e.type==='auxShot'&&e.heavy)log.shots.push([e.a.key,...e.pos.toArray(),...e.dir.toArray()]);
         if(e.type==='damage'&&e.kind==='shell')log.hits.push(e.amount);
         dispatch(e)
      };
      fx.update=(...args)=>{
         update(...args);
         const a=g.sim.actors[0],mount=fx.rigs.get(a.key)?.rig.rocketMount;
         if(a.act?.kind==='bazooka'){
            log.steps.push(mount.travel);
            if(a.rocketTime||g.sim.shots.some(q=>q.type==='shell'))log.early=true;
            log.preKick=Math.max(log.preKick,g.cockpit.seat.flash)
         }
         if(a.rocketTime>0)log.ownKick=Math.max(log.ownKick,g.cockpit.seat.flash)
      }
   })));
   await a.keyboard.press('r');
   await Promise.all(pages.map(p=>p.waitForFunction(()=>launch.hits.length>0)));
   const fired=await Promise.all(pages.map(p=>p.evaluate(()=>launch)));
   for(const log of fired){
      assert.ok(log.steps.some(x=>x>0&&x<1)&&!log.early);
      assert.ok(log.steps.every((x,i)=>!i||x>=log.steps[i-1]));
      assert.equal(log.shots.length,1);assert.equal(log.hits.length,1);
      assert.equal(log.preKick,0)
   }
   assert.deepEqual(fired[0].shots,fired[1].shots);assert.deepEqual(fired[0].hits,fired[1].hits);
   assert.ok(fired[0].ownKick>0);assert.equal(fired[1].ownKick,0);
   console.log('Launcher sync',JSON.stringify(fired));
   await a.mouse.move(638,365);await a.mouse.down({button:'middle'});
   await a.mouse.move(314,448,{steps:4});await a.waitForFunction(()=>game.cockpit.lookX>.6);
   assert.equal(await b.evaluate(()=>game.cockpit.active),false);
   await a.mouse.up({button:'middle'});await a.waitForFunction(()=>game.cockpit.looking<.01);
   await a.keyboard.down('w');
   await a.waitForFunction(()=>seatPeak>.005&&game.cockpit.hands[0].grip.rotation.x<-.08);
   await a.keyboard.up('w');
   await b.keyboard.press('F2');
   await b.waitForFunction(()=>game.cockpit.active&&game.cockpit.pilot===game.sim.player);
   await a.keyboard.down('j');
   try{
      await Promise.all(pages.map(p=>p.waitForFunction(()=>game.sim.actors[0].dealt>launch.hits[0])));
      await b.waitForFunction(()=>seatPeak>.005)
   }finally{await a.keyboard.up('j')}
   await Promise.all(pages.map((p,i)=>p.screenshot({path:'shots/cabin-link-'+i+'.jpg',quality:91})));
   const both=await sample();
   for(const q of both)assert.ok(q.on&&q.actual&&q.peak>.005&&q.damage>0&&!q.masked&&!q.gl);
   await a.keyboard.press('Backquote');await a.waitForFunction(()=>!game.cockpit.active);
   const swapped=await sample();
   assert.ok(!swapped[0].on&&swapped[1].on&&swapped[1].actual);
   assert.deepEqual(errors,[]);
   console.log('Independent perspective and local feedback from real server snapshots',JSON.stringify({state,both,swapped}))
}finally{
   await browser.close();server.closeAllConnections();await new Promise(ok=>server.close(ok));await rm(dataDir,{recursive:true,force:true})
}
