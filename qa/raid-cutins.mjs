import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {raidBosses} from '../src/raidData.js';

// Run after npm run debug. Capture the game HUD, including the broadcast path.
const {browser,page:p,path}=await start(1440,810);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({intro:false,quality:1,volume:0,music:0,cutin:true})));
 await p.goto(path);
 await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(()=>{
    const g=game;g.stepping=true;cancelAnimationFrame(g.raf);
    const ctx=g.hud.ctx,draw=ctx.drawImage,text=g.hud.text.bind(g.hud);
    let labels,images;
    ctx.drawImage=function(img,...args){
       if(img instanceof Image&&img.src.startsWith('data:image/png'))images++;
       return draw.call(this,img,...args)
    };
    g.hud.text=(v,...args)=>{labels.push(v);return text(v,...args)};
    window.frame=(steps=1)=>{
       for(let i=0;i<steps;i++){images=0;labels=[];g.t+=.05;g.updateSim(.05)}
       return {labels,images,watch:g.sim.watching,age:g.sim.t-g.sim.burstAt}
    };
    window.enter=(boss,pilot)=>{
       if(g.sim)g.home();
       Object.assign(g.cfg,{slot:0,mode:7,boss,blue:pilot?4:1,diff:1});
       g.start(null,pilot?{...g.cfg,watch:'raid'}:null);
       g.sim.cd=0;g.acc=0;
       g.sim.pilotIndex=pilot;
       frame(6)
    }
 });
 for(const boss of [0,1])for(const pilot of [0,1]){
    await p.evaluate(([b,i])=>enter(b,i),[boss,pilot]);
    const shot=s=>p.screenshot({path:'shots/raid-'+boss+'-'+pilot+'-'+s+'.jpg',quality:94});
    if(!pilot)await shot('idle');
    const state=await p.evaluate(()=>{
       const g=game,s=g.sim;
       // Fast-forward to the first naturally scheduled special.
       for(let i=0;i<1800&&s.burstAt==null&&!s.result;i++){s.step(1/120,{});s.drain()}
       if(s.burstAt==null)throw Error('no burst');
       return frame(25)
    });
    const {pilots,ultimate}=raidBosses[boss];
    assert.equal(state.watch,!!pilot);
    assert.ok(state.images>0&&state.labels.includes(pilots[pilot])&&state.labels.includes(ultimate),JSON.stringify(state));
    await shot('cut');
    await p.evaluate(()=>{game.s.cutin=false;return frame()}).then(r=>assert.ok(!r.labels.includes(pilots[pilot])));
    await p.evaluate(()=>{game.s.cutin=true;return frame(18)});
    await shot('fire');
    console.log('PASS',pilots[pilot],ultimate,state.watch?'watch':'player')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
