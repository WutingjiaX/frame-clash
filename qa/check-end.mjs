import {start} from './base.mjs';import {command,setup} from './pilot.mjs';import assert from 'node:assert/strict';
const {page:p,path,browser}=await start(1440,900);
const err=[],remote=[];p.on('pageerror',e=>err.push(e.stack));p.on('request',r=>{if(/^http/.test(r.url()))remote.push(r.url())});
try{
 await p.context().setOffline(true);await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate('window.cmd = '+command.toString());
 const stats=await p.evaluate(cfg=>{
   cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;
   game.cfg=cfg;game.start();game.sim.reset(31);game.sim.cd=0;game.input.read=()=>cmd(game.sim,3);
   for(let i=0;i<20000&&!game.sim.result;i++){game.sim.step(1/120,game.input.read());game.sim.drain()}
   for(let i=0;i<180&&game.screen==='battle';i++)game.updateSim(1/60);
   return game.sim.result;
 },setup(3));
 console.log('victory',stats);assert.ok(stats.win);
 await p.waitForTimeout(441);await p.screenshot({path:'shots/end-won.png'});await p.keyboard.press('Enter');
 const defeat=await p.evaluate(()=>{
    const s=game.sim;game.input.read=()=>({});
    for(let i=0;i<18800&&!s.result;i++){
       s.step(1/120);for(const e of s.drain())if(e.type==='kill'){game.chase.event(e);game.fx.event(e)}
    }
    for(let i=0;i<92&&game.screen==='battle';i++)game.updateSim(1/60);
    return s.result
 });
 console.log('defeat',defeat);assert.ok(!defeat.win);await p.waitForTimeout(350);await p.screenshot({path:'shots/end-lost.png'});await p.keyboard.press('Escape');
 const mem=await p.evaluate(()=>{
   const records=[];
   for(let i=0;i<15;i++){
      game.cfg.mode=1;game.cfg.map=i%3;game.start();
      for(let j=0;j<5;j++)game.updateSim(1/60);
      game.home();game.renderLobby(1/60);
      records.push([game.renderer.info.memory.geometries,game.renderer.info.memory.textures,game.renderer.info.programs.length])
   }
   return records
 });
 console.log({mem,err,remote});assert.deepEqual(err,[]);assert.deepEqual(remote,[])
}finally{await browser.close()}
