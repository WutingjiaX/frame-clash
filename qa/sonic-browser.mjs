import {SF} from '../src/common.js';
import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1366,768);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||m.text().includes('载入失败'))errors.push(m.text())});
try{
 const go=async()=>{
   await page.goto(path+'?view=beam&frame=3&quality=high');
   await page.waitForFunction(()=>window.game?.sim&&!game.restoring&&game.portraits.source(3));
 };
 await go();
 await page.keyboard.press('j');
 await page.waitForFunction(()=>game.audio.weapons?.voices.size>0);
 await page.evaluate(()=>game.command('settings'));
 await page.click('[data-act="cutin"]');
 await page.selectOption('#pilot-frame','6');
 await page.setInputFiles('#pilot-pick','assets/map0.jpg');
 await page.waitForFunction(()=>!document.querySelector('#pilot-save').disabled);
 await page.click('#pilot-save');
 await page.waitForFunction(()=>game.portraits.custom.has(6));
 await page.screenshot({path:'shots/sonic-custom.jpg'});
 await go();
 await page.waitForFunction(()=>game.portraits.source(6)?.[1]===null);
 assert.ok(await page.evaluate(()=>game.portraits.source(3)[1]==='amuro'&&game.portraits.source(3)[0]===game.portraits.amuro));
 await page.evaluate(()=>game.command('settings'));
 await page.click('[data-act="cutin"]');
 await page.selectOption('#pilot-frame','6');
 await page.click('#pilot-default');
 await page.screenshot({path:'shots/sonic-panel.jpg'});
 assert.match(await page.locator('#pilot-state').innerText(),/雅兹·圣克劳斯/);
 assert.ok(await page.evaluate(()=>!game.portraits.custom.size&&game.portraits.source(6)[1]==='az'&&game.portraits.source(6)[0]===game.portraits.az));
 await page.selectOption('#pilot-frame','3');
 assert.match(await page.locator('#pilot-state').innerText(),/阿姆罗·雷/);
 await page.screenshot({path:'shots/sonic-amuro-panel.jpg'});
 await page.selectOption('#pilot-frame',String(SF));
 assert.match(await page.locator('#pilot-state').innerText(),/基拉·大和/);
 await page.screenshot({path:'shots/sonic-kira-panel.jpg'});
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>game.ui.modal==='settings');
 await page.click('[data-act="toggle:cutin"]');
 await page.evaluate(()=>{game.ui.close();game.stepping=true;cancelAnimationFrame(game.raf);game.s.music=0;game.audio.stop()});
 const run=async(slot,cabin,enabled,sword=false)=>{
    const r=await page.evaluate(({slot,cabin,enabled,sword})=>{
       const g=game;g.cockpitOverride=cabin;
       g.start(null,null,false,false,slot);
       g.acc=g.sim.cd=0;
       if(enabled)g.s.cutin=true;
       let i=0;g.input.read=()=>({ult:i===4,block:sword&&i<=4});
       const next=n=>{for(let k=0;k<n;k++){g.t+=1/60;g.updateSim(1/60);i++}};
       g.roll=next;next(16);
       return [!!g.portraits.shot,!!g.cockpit.active,sword?g.sim.player.cutGauge<100&&g.sim.player.gauge===100:g.sim.player.gauge<100,g.renderer.getContext().getError()]
    },{slot,cabin,enabled,sword});
    assert.deepEqual(r,[enabled,cabin,true,0]);
    if(enabled){
       const [pilot,input]=await page.evaluate(()=>[game.portraits.shot.src[1],game.portraits.shot.sword]);
       assert.equal(pilot,slot===SF?'kira':slot===3?'amuro':'az');assert.equal(input,sword)
    }
    await page.screenshot({path:'shots/sonic-'+slot+'-'+cabin+'-'+enabled+(sword?'-sword':'')+'.jpg'});
    if(enabled){
       const hold=await page.evaluate(n=>{
          game.roll(n);
          return [game.portraits.shot?.duration,!!game.ultimateView?.box]
       },sword?37:55);
       assert.deepEqual(hold,[sword?.92:1.24,false]);
       if(slot===SF)await page.screenshot({path:'shots/sonic-kira-hold-'+cabin+'.jpg',quality:95})
    }
    const after=await page.evaluate(n=>{game.roll(n);return [!!game.portraits.shot,!!game.ultimateView?.box]},enabled?11:34);
    assert.equal(after[0],false);
    assert.equal(after[1],!cabin);
    if(slot===SF){
       assert.deepEqual(await page.evaluate(()=>{
          game.roll(12);
          return [!!game.portraits.shot,!!game.ultimateView?.box,game.sim.player.act.tick>0]
       }),[false,false,true])
    }
 };
 await run(3,false,false);await run(3,false,true);await run(3,true,true);await run(6,false,true);await run(6,true,true);await run(6,false,true,true);await run(6,true,true,true);
 await run(SF,false,true);await run(SF,true,true);
 assert.deepEqual(errors,[]);
 console.log('Live sample playback, local image persistence, reset, opt-out, pilot and rig cut-ins OK')
}finally{await browser.close()}
