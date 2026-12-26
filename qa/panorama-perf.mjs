import {start} from './base.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

// Run on one machine with no other tabs rendering. Optional before/after
// builds are measured back to back with identical inputs and the same GPU.
const {browser,page}=await start(1600,900);
const errors=[],files=process.argv.slice(2);
page.on('pageerror',e=>errors.push(String(e)));
try{
   for(const file of files.length?files:['test.html']){
      await page.goto(pathToFileURL(resolve(file)).href+'?view=cockpit&unit=hinu&quality=high');
      await page.waitForFunction(()=>window.game?.cockpit.active);
      const gpu=await page.evaluate(()=>{
         const g=game,gl=g.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
         g.s.volume=g.s.music=0;g.input.read=()=>({});
         return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'
      });
      console.log(file,gpu);
      for(const [map,quality] of [[2,2],[3,2],[2,0]]){
         const result=await page.evaluate(async([map,quality])=>{
            const g=game;
            g.s.quality=quality;g.resize();
            g.start(null,null,false,false,null,{kind:'beam',slot:3,map});g.sim.reset(71);g.sim.cd=0;
            const next=()=>new Promise(requestAnimationFrame);
            const warmup=await next();
            while((await next())<warmup+1000){}
            const frame=[],prepare=[],calls=[],tri=[];
            const q=g.cockpit,original=q.prepare;
            q.prepare=function(app){
               const t=performance.now();
               original.call(this,app);
               prepare.push(performance.now()-t)
            };
            const begin=await next();
            let now=begin;
            try{
               while(now-begin<3600){
                  const then=now;now=await next();
                  if(now<=then)continue;
                  frame.push(now-then);
                  calls.push(g.renderer.info.render.calls);
                  tri.push(g.renderer.info.render.triangles)
               }
            }finally{q.prepare=original}
            const pct=(list,p)=>+list.sort((a,b)=>a-b)[Math.floor(list.length*p)].toFixed(2);
            return {map,quality,fps:+(frame.length*1000/(now-begin)).toFixed(1),
               p50:pct(frame,.5),p95:pct(frame,.95),prep:pct(prepare,.5),
               draws:pct(calls,.5),tri:pct(tri,.5),gl:g.renderer.getContext().getError()}
         },[map,quality]);
         console.log(JSON.stringify(result));
         assert.equal(result.gl,0);assert.ok(result.draws>0&&result.fps>0)
      }
   }
   assert.deepEqual(errors,[])
}finally{await browser.close()}
