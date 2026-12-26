// Compare debug builds serially, in the same Chromium process. One fixed
// 60 Hz input frame per browser callback keeps simulation loads comparable.
// Frame intervals here measure display cadence (including refresh limits).
import {start} from './base.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const {browser,page}=await start(1920,1080);
const files=process.argv.slice(2),errors=[];
if(!files.length)files.push('test.html');
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,512))});
try{
 await page.context().setOffline(true);
 await page.addInitScript(()=>{
    localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:2,volume:0,music:0,intro:false,shake:false}));
    let state=34;Math.random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
 });
 for(const file of files){
   await page.goto(pathToFileURL(resolve(file)).href+'?unit=hinu&view=motion');
   await page.waitForFunction(()=>window.game?.demo);
   console.log(file,await page.evaluate(()=>{
      cancelAnimationFrame(game.raf);game.stepping=true;
      const gl=game.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
      return [ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),gl.drawingBufferWidth,gl.drawingBufferHeight]
   }));
   for(const scene of ['cannon','fleet','four']){
      const result=await page.evaluate(async scene=>{
         const g=game,gl=g.renderer.getContext();
         let index=0;
         function reset(){
            index=0;
            if(scene==='cannon'){g.demo.select(5);g.demo.rate=1;return}
            if(g.demo)g.demo.control('exit');
            const fleet=scene==='fleet';
            g.cfg=fleet?{mode:6,slot:3,ally:4,enemy:1,other:2,map:3,diff:1}:
               {mode:1,slot:3,ally:3,enemy:3,other:3,map:2,diff:1};
            g.start();const s=g.sim;s.reset(141);s.cd=0;
            if(fleet){
               s.player.gauge=100;
               g.input.read=()=>({order:index===8,salvo:index===16,ult:index===35,fire:index>210})
            }else{
               const step=s.step.bind(s);
               for(const [j,a] of s.actors.entries()){
                  a.p.set(j<2?-6:6,0,a.team?22:-22);a.gauge=100;
               }
               s.step=dt=>{
                  const pilots={};
                  for(const a of s.actors)pilots[a.key]={ult:index===34,fire:index>211};
                  step(dt,{},pilots)
               }
            }
         }
         function render(){
            index++;
            if(scene==='cannon')g.demo.frame(1/60);
            else{g.t+=1/60;g.updateSim(1/60)}
         }
         const length=scene==='cannon'?214:250;
         reset();
         for(let i=0;i<length;i++)render();
         reset();
         for(let i=0;i<10;i++)render();
         gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
         const intervals=[],calls=[],sparks=[],channels=[],rounds=[],dropped=[];
         const tick=()=>new Promise(requestAnimationFrame);
         await tick();await tick();
         let last=await tick();
         while(index<length){
            render();
            calls.push(g.renderer.info.render.calls);
            sparks.push(g.fx.lightPaths?.stats.sparks||0);
            channels.push(g.fx.lightPaths?.stats.channels||0);
            rounds.push(g.sim.fleet?.rounds.length||0);
            dropped.push(g.fx.lightPaths?.stats.dropped||0);
            const t=await tick();intervals.push(t-last);last=t
         }
         const pct=(arr,f)=>+arr.slice().sort((a,b)=>a-b)[Math.floor(arr.length*f)].toFixed(2);
         return {scene,frames:intervals.length,hz:+(1000*intervals.length/intervals.reduce((a,b)=>a+b)).toFixed(1),
            p50:pct(intervals,.5),p95:pct(intervals,.95),p99:pct(intervals,.99),over35:intervals.filter(t=>t>35).length,
            medianCalls:pct(calls,.5),peakSparks:Math.max(...sparks),peakChannels:Math.max(...channels),
            peakRounds:Math.max(...rounds),peakDropped:Math.max(...dropped),units:g.sim.fleet?.units.length,elapsed:g.sim.t,glError:gl.getError()}
      },scene);
      console.log(JSON.stringify(result));
      assert.equal(result.glError,0);
      assert.equal(result.peakDropped,0);
      assert.ok(result.elapsed>2);
      if(scene==='fleet')assert.ok(result.peakRounds>10&&result.units>16);
      assert.deepEqual(errors,[])
   }
 }
}finally{await browser.close()}
