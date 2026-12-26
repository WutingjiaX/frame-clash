import {start} from './base.mjs';
import assert from 'node:assert/strict';
const modules=process.argv.includes('--modules');
const foundry=modules||process.argv.includes('--foundry');
const {browser,page:p,path}=await start(foundry?1920:1440,foundry?1080:900);
let errors=[],network=[];
p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
try{
 await p.context().setOffline(true);
 await p.goto(path);await p.waitForFunction(()=>window.game);
 console.log(await p.evaluate(()=>{
   const gl=game.renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');
   return {gpu:d&&gl.getParameter(d.UNMASKED_RENDERER_WEBGL),w:gl.drawingBufferWidth,h:gl.drawingBufferHeight}
 }));
 for(const i of foundry?[3,0,1,2]:[0,1,2]){
   await p.evaluate(([i,high,fitted])=>{
      if(high){game.s.quality=2;game.resize()}
      game.s.intro=false;game.s.volume=0;game.cfg=high?{slot:3,mode:1,ally:6,enemy:1,other:4,map:i,diff:2}:{slot:i,mode:1,ally:(i+2)%3,enemy:(i+1)%3,other:i,map:i,diff:2};
      if(fitted){
        game.loadout.carried[3]='BIK';
        Object.assign(game.cfg,{fit_enemy:2,fit_ally:2,fit_other:2})
      }
      game.input.read=()=>{let a=game.sim.player,b=a.target,t=game.sim.t;return {aux1:fitted&&t<.01,aux2:fitted&&t>.95&&t<.96,aux3:fitted&&t>2.14&&t<2.15,x:Math.sin(t*1.9),z:.61,up:t%4.5<1.24,fire:1,sub:1,melee:b&&a.p.distanceTo(b.p)<24,ex:t>1.9,dash:t%2.17<.019,ult:true}};
      game.start();game.sim.reset(4438);game.sim.cd=0;
   },[i,foundry,modules]);
   await p.waitForTimeout(1100);
   const v=await p.evaluate(async i=>{
      const a=[];let prev=performance.now(),length=0;
      while(length<5800){
          const t=await new Promise(requestAnimationFrame);const dt=t-prev;prev=t;
          if(dt<=0)continue;a.push(dt);length+=dt;
      }
      const sorted=a.slice().sort((a,b)=>a-b);
      return {stage:i,kits:game.sim.actors.map(a=>a.rack?.code||'000'),ships:game.sim.fleet?.units.length,frameCount:a.length,avgFPS:Math.round(a.length*1e4/length)/10,p50:sorted[a.length>>1].toFixed(1),p95:sorted[Math.floor(a.length*.95)].toFixed(1),p99:sorted[Math.floor(a.length*.99)].toFixed(1),slow:a.filter(t=>t>35).length,calls:game.renderer.info.render.calls,tri:game.renderer.info.render.triangles,time:game.sim.t.toFixed(1),mem:game.renderer.info.memory}
   },i);
   console.log(v);assert.ok(+v.time>2);
   if(i===3)assert.equal(v.ships,88);
   if(modules)assert.deepEqual(v.kits,['BIK','GF0','CFN','DHI']);
   await p.evaluate(()=>game.home())
 }
 console.log({network,errors});assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
}finally{await browser.close()}
