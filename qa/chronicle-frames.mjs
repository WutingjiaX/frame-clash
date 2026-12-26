// Capture in-engine frames with the same fixed-step inputs as pilot verification.
import {start} from './base.mjs';
import {guide} from './campaign-flight.mjs';
import {chronicle} from '../src/chronicle/chapters.js';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const mode=process.argv[2]||'stages',ids=new Set(process.argv.slice(3));
const dir='shots/'+mode;
await mkdir(dir,{recursive:true});
const {browser,page,path}=await start(+process.env.WIDTH||1280,+process.env.HEIGHT||720);
const errors=[];
page.on('pageerror',e=>errors.push(e.stack));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-800))});
try{
 await page.context().setOffline(true);
 await page.goto(path+'?view=campaign&unit=hinu&quality=high');
 await page.waitForFunction(()=>window.game&&!game.restoring);
 await page.evaluate(code=>{
    const g=game;g.stepping=true;cancelAnimationFrame(g.raf);
    g.s.volume=g.s.music=0;g.s.intro=true;
    window.guide=eval('('+code+')');
    g.input.read=()=>window.opening?{}:guide(g.sim,window.sample++,'pilot');
 },guide.toString());
 for(const c of chronicle)for(const m of c.missions){
    if(ids.size&&!ids.has(m.id)&&!ids.has(c.id))continue;
    await page.evaluate(id=>{
       const g=game;window.sample=0;
       if(g.sim)g.home();
       const old=Math.random;let index=0;
       Math.random=()=>++index===1?1/2**31:old();
       try{g.board.launch(id)}finally{Math.random=old}
    },m.id);
    for(const request of mode==='intro'?['intro']:mode==='start'?[1]:mode==='stages'?[1,2,3,4,5]:[1]){
       const snap=await page.evaluate(req=>{
          const g=game,s=g.sim,d=s.story;
          if(req==='intro'){window.opening=true;s.cd=2.25;g.updateSim(.079);return [s.cd,'opening']}
          const reached=()=>req===1?s.t>=1.01:req===2?d.stage>=1&&d.age>=.83:
             req===3?d.stage===2&&d.age>=.62:req===4?d.field&&d.field.elapsed>=5:!!d.scene&&s.t-d.scene.t>.68;
          if(req===4&&!['rainbow','miracle'].includes(d.id))return;
          if(req===3&&d.scene)return;
          for(let i=0;i<30000&&!reached()&&!s.result;i++){
             if(req!==5&&d.scene)return;
             s.step(1/120,g.input.read());s.drain()
          }
          if(s.result)return;
          for(let j=0;j<4;j++)g.updateSim(.047);
          return [s.stage,s.t.toFixed(2),g.renderer.info.render.calls,Math.round(g.renderer.info.render.triangles/1000)]
       },request);
       if(snap){
          await page.screenshot({path:dir+'/'+m.id+'-'+request+'.jpg',quality:94});
          console.log(m.id,request,snap)
       }
       if(errors.length)throw Error(errors.join(' | '));
    }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
