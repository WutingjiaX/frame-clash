import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {page,browser,path}=await start(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,500))});
try{
 await page.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:1,intro:false,music:0,volume:0})));
 for(const [unit,press,heavy,cockpit] of [['freedom','i'],['huckebein','i'],['impulse','k',false],['impulse','k',true],['impulse','l',true],['freedom','i',undefined,true],['impulse','k',true,true]]){
    await page.goto(path+'?view=clash&unit='+unit+(press==='i'?'&range=far':''));
    await page.waitForFunction(()=>window.game?.screen==='battle');
    await page.evaluate(()=>{
       const g=game;cancelAnimationFrame(g.raf);g.stepping=true;
       const tick=window.tick=n=>{for(let i=0;i<n;i++){g.t+=1/60;g.updateSim(1/60)}};
       tick(8)
    });
    if(cockpit){
       await page.keyboard.press('F2');
       await page.evaluate(()=>tick(5));
       assert.ok(await page.evaluate(()=>game.cockpit.active))
    }
    if(heavy&&press==='k'){
       await page.keyboard.down('Control');
       await page.evaluate(()=>tick(3));
       await page.keyboard.up('Control');
       await page.evaluate(()=>tick(16))
    }
    await page.keyboard.down(press);
    const state=await page.evaluate(({press,heavy})=>{
       const g=game,s=g.sim,a=s.player,b=a.target;
       for(let i=0;i<56&&!a.bladeBind&&!a.beamBind;i++)tick(1);
       if(a.bladeBind||a.beamBind)tick(press==='i'?11:heavy?10:2);
       const lock=a.bladeBind||a.beamBind;
       return {mode:s.dummy,id:a.id,opponent:b.id,awake:!!a.awake,pair:lock?.foe===b,
          hp:[a.max-a.hp,b.max-b.hp],heavy:a.bladeBind?.heavy,note:g.hud.note,
          orbs:g.fx.orbs?.filter(o=>o.visible).length,channels:g.fx.lightPaths.channels.filter(r=>r.duel&&r.to.distanceTo(lock?.point||a.p)<.02).length}
    },{press,heavy});
    await page.keyboard.up(press);
    console.log(unit,state);
    await page.screenshot({path:(process.env.SHOTS||'shots')+'/'+unit+(press==='l'?'-spin':'')+(heavy?'-heavy':'')+(cockpit?'-cockpit':'')+'-clash.jpg',quality:93});
    assert.equal(state.mode,4);assert.equal(state.id,state.opponent);assert.ok(state.pair);
    assert.deepEqual(state.hp,[0,0]);
    if(press==='i'){assert.equal(state.channels,2);assert.equal(state.orbs,1)}else assert.equal(state.heavy,heavy);
    const clean=await page.evaluate(()=>{
       tick(28);
       return game.sim.actors.every(a=>!a.bladeBind&&!a.beamBind)&&game.fx.lightPaths.channels.every(r=>!r.duel)&&!game.fx.orbs?.some(o=>o.visible)
    });
    assert.ok(clean);assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
