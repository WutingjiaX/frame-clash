import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {start} from './base.mjs';
import {repairAmount,refitCost} from '../src/invasion.js';

const {page,browser,path}=await start(1024,640);
const errors=[],remote=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
page.on('request',req=>{if(/^https?:/.test(req.url()))remote.push(req.url())});
const click=action=>page.locator(`button[data-act="${action}"]`).last().click();
const shot=name=>page.screenshot({path:`shots/invasion-${name}.png`,animations:'disabled'});
const freeze=()=>page.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true});
const playWave=style=>page.evaluate(async style=>{
 const sim=game.sim,summary={wave:sim.wave,boss:false,fuse:false};
 for(let tick=0;tick<120*100&&sim.phase==='assault'&&!sim.result;tick++){
    const pilot=sim.player,target=pilot.target,distance=target?.p.distanceTo(pilot.p)??0;
    const priority=target?.breed==='heavy'||target?.breed==='brood',elapsed=Math.round(sim.t*120);
    const cmd=style==='idle'?{}:style==='intercept'?{z:distance>8?.65:0,fire:priority,melee:priority&&distance<20,ex:priority&&elapsed%100===0,sub:priority&&elapsed%90===0,ult:priority&&pilot.gauge>=100,lock:!priority&&elapsed%120===0&&sim.living(1).some(enemy=>enemy.breed==='heavy'||enemy.breed==='brood')}:
       {fire:true,melee:distance<21,sub:tick%90===0,ex:tick%100===0,ult:pilot.gauge>=100,z:distance>48?.65:0,x:target?.fuse>0?.82:0};
    sim.step(1/120,cmd);
    for(const event of sim.drain()){
       if(event.type==='kill'&&event.b.breed==='brood')summary.boss=true;
       if(tick%36===0||['kill','blast','warning','transfer','end'].includes(event.type))game.battleEvent(event)
    }
    if(!summary.fuse&&sim.actors.some(enemy=>enemy.fuse>0)){
       summary.fuse=true;game.updateSim(0);
       if(!window.capturedFuse){window.capturedFuse=true;await window.invasionCapture('warning')}
    }
    if(sim.mother&&!sim.mother.dead&&sim.mother.hp<sim.mother.max&&!window.capturedMother){
       window.capturedMother=true;game.updateSim(0);await window.invasionCapture('mother')
    }
    if(tick%170===0)game.updateSim(0)
 }
 game.updateSim(sim.result?1.4:0);
 return {...summary,core:sim.core.hp,parts:sim.parts,phase:sim.phase,reason:sim.result?.reason}
},style);
try{
 await page.context().setOffline(true);
 await page.exposeFunction('invasionCapture',async name=>{await shot(name)});
 await page.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,intro:false,volume:0,music:0})));
 await page.goto(process.env.INVASION_TEST_HTML?pathToFileURL(resolve(process.env.INVASION_TEST_HTML)).href:path);
 await page.waitForFunction(()=>window.game&&!game.restoring);await freeze();
 const roster=await page.locator('.sel-name').allTextContents();
 await click('match:mode');await click('config:map:3');await click('config:mode:4');
 assert.equal(await page.locator('[data-act^="config:map:"]').count(),0);
 await click('close');await page.reload();await page.waitForFunction(()=>window.game&&!game.restoring);await freeze();
 assert.match(await page.locator('.stage-config').innerText(),/丧尸入侵赛博坦/);
 await click('start');
 // Use a wave in which enemies reach the core before the last refit.
 // A perfect defense never enables repair, even when enough parts drop.
 await page.evaluate(()=>{game.sim.reset(2);game.sim.cd=0;game.updateSim(.03)});
 await page.keyboard.down('j');
 assert.ok(await page.evaluate(()=>{for(let frame=0;frame<7;frame++)game.updateSim(.065);return game.sim.player.shots>0}));
 await page.keyboard.up('j');await shot('combat');
 let boss=false,armed=false,upgraded=false,repaired=false;
 for(let wave=1;wave<=5;wave++){
    const report=await playWave(wave<=3?'idle':'fight');console.log('defend',report);
    assert.equal(report.wave,wave);armed||=report.fuse;boss||=report.boss;
    if(wave<5){
       assert.equal(report.phase,'refit');await page.getByRole('heading',{name:'波间整备'}).waitFor();
       if(wave===1){await shot('refit');await click('refit:fire');upgraded=true}
       else if(!repaired&&await page.locator('[data-act="refit:repair"]').isEnabled()){
          assert.ok(report.core<1800&&report.parts>=refitCost);
          await click('refit:repair');
          assert.deepEqual(await page.evaluate(()=>[game.sim.core.hp,game.sim.parts]),
             [Math.min(1800,report.core+repairAmount),report.parts-refitCost]);
          repaired=true
       }
       else await click('refit:save');
    }
 }
 assert.ok(armed&&upgraded&&repaired&&boss);assert.match(await page.locator('.results').innerText(),/作战胜利[\s\S]*母体已击破/);await shot('victory');
 await click('restart');
 assert.deepEqual(await page.evaluate(()=>[game.sim.wave,game.sim.parts,game.sim.fireLevel,game.sim.core.hp,game.sim.drops.length]),[1,0,0,1800,0]);
 await page.evaluate(()=>{game.sim.reset(17);game.sim.cd=0});
 for(let wave=1;wave<=5;wave++){
    const report=await playWave('idle');if(report.reason)break;await click('refit:save')
 }
 assert.match(await page.locator('.results').innerText(),/作战失败[\s\S]*能源核心被毁/);await shot('defeat');
 await click('hangar');await click('slot:2');await click('match:mode');await click('config:ally:1');await click('config:diff:2');await click('close');await click('start');
 // With inertia and blade sweeps, seed 8 loses its core first in
 // Chromium. Seed 3 still exercises pilot transfer and a living core.
 await page.evaluate(()=>{game.sim.reset(3);game.sim.cd=0});
 for(let wave=1;wave<=5;wave++){
    const report=await playWave('intercept');if(report.reason){console.log('squad wipe',report);break}
    await click(await page.locator('[data-act="refit:repair"]').isEnabled()?'refit:repair':'refit:save')
 }
 assert.match(await page.locator('.results').innerText(),/全员阵亡/);
 assert.ok(await page.evaluate(()=>game.sim.core.hp>0&&game.sim.living(0).length===0));
 await click('hangar');
 assert.deepEqual(await page.locator('.sel-name').allTextContents(),roster);
 for(const mode of [0,1,2,3]){
    await click('match:mode');await click('config:mode:'+mode);
    if(mode===0)assert.ok(await page.locator('[data-act="config:map:3"]').evaluate(el=>el.classList.contains('chosen')));
    await click('config:map:'+(mode===0?3:2));await click('close');await click('start');
    const status=await page.evaluate(()=>{game.updateSim(.09);return [game.sim.mode,game.sim.actors.length,!!game.sim.core,!!game.land.sector]});
    assert.deepEqual(status,[mode,mode===1?4:2,false,false]);await page.keyboard.press('Escape');await click('hangar');
 }
 console.log({roster:roster.length,boss,armed,upgraded,repaired,oldModes:4,errors,remote});
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[])
}finally{await browser.close()}
