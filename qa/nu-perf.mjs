import {start} from './base.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

// Optional CLI paths allow sequential runs against a pre-change debug build.
const files=process.argv.slice(2);
const {page:p,browser}=await start(1280,720);
const errors=[];p.on('pageerror',e=>errors.push(e.message));
try{
 for(const f of files.length?files:['test.html']){
   await p.goto(pathToFileURL(resolve(f)).href+'?unit=hinu');
   await p.waitForFunction(()=>window.game&&!game.restoring);
   const desc=await p.evaluate(()=>{
     const g=game,gl=g.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
     g.s.quality=1;g.s.volume=g.s.music=0;g.s.intro=false;g.s.shake=false;
     g.input.read=()=>({});g.resize();
     return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'Unknown',asset:!!g.rig.motion}
   });
   console.log(f,desc);
   for(const mode of [3,1]){
     await p.evaluate(mode=>{
       game.cfg={slot:3,ally:3,enemy:mode===3?1:3,other:3,mode,diff:1,map:2};
       game.start();game.sim.reset(937);game.sim.cd=0;
       if(mode===1){
         // Drive all seats with the same short input loop on both builds.
         const s=game.sim,tick=s.step.bind(s),pilots={};
         for(const [j,a] of s.actors.entries())a.p.set(j<2?-5:5,0,a.team?13:-13);
         s.step=dt=>{
           for(const a of s.actors){
             const t=s.t+.02*a.key;
             pilots[a.key]={x:.11*Math.cos(t*3),fire:t>1.42&&t<3.4,sub:t>1.05&&t<=1.06,subHeld:t>1.05&&t<1.41,ex:t>4.16&&t<4.18}
           }
           tick(dt,{},pilots)
         };
       }
     },mode);
     await p.waitForTimeout(1050);
     const stats=await p.evaluate(async()=>{
       const samples=[],calls=[],triangles=[];
       let t=await new Promise(requestAnimationFrame);const t0=t;
       while(t-t0<4450){
          const now=await new Promise(requestAnimationFrame);
          if(now<=t)continue;
          samples.push(now-t);t=now;
          calls.push(game.renderer.info.render.calls);
          triangles.push(game.renderer.info.render.triangles)
       }
       const pct=(a,q)=>+a.sort((x,y)=>x-y)[Math.floor(a.length*q)].toFixed(2);
       return {actors:game.sim.actors.length,simTime:+game.sim.t.toFixed(2),fps:+(samples.length*1000/(t-t0)).toFixed(1),
        p50:pct(samples,.5),p95:pct(samples,.95),slow:samples.filter(x=>x>35).length,draws:pct(calls,.5),tri:pct(triangles,.5),memory:game.renderer.info.memory}
     });
     console.log(JSON.stringify(stats));assert.ok(stats.simTime>2);
     await p.evaluate(()=>game.home())
   }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
