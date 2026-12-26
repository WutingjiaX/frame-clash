import {start} from './base.mjs';
import assert from 'node:assert/strict';
import {units} from '../src/common.js';
const {browser,page,path}=await start(1104,621);
try{
 await page.goto(path+'?view=beam');
 await page.waitForFunction(()=>window.game?.sim?.cfg.beamDrill);
 await page.evaluate(()=>{
    const g=game;g.stepping=true;cancelAnimationFrame(g.raf);
    g.s.volume=g.s.music=0;g.renderBattle=()=>{};g.hud.draw=()=>{}
 });
 for(const [slot,unit] of units.entries()){
   const data=await page.evaluate(slot=>{
     const g=game;
     g.start(null,null,false,false,null,{kind:'beam',map:2,slot});g.sim.cd=0;
     const a=g.sim.player,b=g.fx.lightPaths;
     let i=0,shots=0,last=-1,exposure=0,hold=0,peakTurn=0,dropped=0;
     g.input.read=()=>({fire:i>=18&&i<150,fireTap:i===18});
     for(;i<270;i++){
        g.updateSim(1/60);
        const rig=g.fx.rigs.get(a.key).rig,m=rig.shotMotion;
        if(a.shots>shots){last=i;shots=a.shots}
        if(m&&last>=0){
           peakTurn=Math.max(peakTurn,Math.abs(m.turn));
           if(m.hold>.01)hold=Math.max(hold,i-last);
           if(b.channels.some(c=>c.owner===a)||[...b.paths.values()].some(p=>p.a===a))exposure=Math.max(exposure,i-last)
        }
        dropped=Math.max(dropped,b.stats.dropped);
        if(!Number.isFinite(rig.body.rotation.x))throw Error('invalid posture')
     }
     return {shots,exposure,hold,peakTurn,dropped,paths:b.paths.size}
   },slot);
   console.log(unit.name,data);
   assert.ok(data.shots>=2&&data.hold>=30&&data.peakTurn>.3);
   assert.ok(data.exposure>=11);
   assert.equal(data.dropped,0);
   assert.equal(data.paths,0)
 }
}finally{await browser.close()}
