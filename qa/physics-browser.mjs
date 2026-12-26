import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {start} from './base.mjs';
const {page,browser,path}=await start(1240,696);
const errors=[],network=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
try{
   await page.context().setOffline(true);
   await page.goto(path+'?view=physics&unit=hinu&map=orbit');
   await page.waitForFunction(()=>window.mxTest&&game.sim?.cfg.driveTest);
   const results=await page.evaluate(()=>{
      const g=game;
      cancelAnimationFrame(g.raf);g.stepping=true;g.s.shake=false;g.s.intro=false;g.s.music=g.s.volume=0;
      g.renderer.render=()=>{};g.hud.draw=()=>{};
      const runs=[],contacts=[],stop=g.battleEvent.bind(g);
      let hit=null;
      g.battleEvent=e=>{if(e.type==='damage'&&e.kind==='slash'&&e.a.isPlayer)hit=e;stop(e)};
      for(const fps of [30,60,120])for(const map of [0,3])for(let id=0;id<7;id++){
         g.testDrive(id,map);g.sim.reset(114);g.sim.cd=0;
         let command={z:1};
         g.input.read=()=>command;
         const a=g.sim.player;
         for(let i=0;i<fps;i++)g.updateSim(1/fps);
         command={z:-1};
         for(let i=0;i<fps/2;i++)g.updateSim(1/fps);
         const last=g.sim.driveLog.last;
         runs.push({map,fps,id,time:last.time,distance:last.coast,end:a.p.toArray(),tilt:a.motion.tilt.toArray()});
         // Sweep at the authored maximum approach. Inspect actual rendered
         // edges, the keyboard or palm against the victim's vertical capsule.
         g.sim.reset(114);g.sim.cd=0;g.acc=0;g.sim.cover=[];
         const p=g.sim.player,b=p.target;
         b.p.z=p.p.z+p.st.reach;command={melee:true};hit=null;
         let count=0;
         for(let i=0;i<fps*2&&count<p.st.melee.length;i++){
            g.updateSim(1/fps);
            if(!hit)continue;
            const rig=g.fx.rigs.get(p.key).rig;
            const side=(id===2||id===4)&&hit.stage%2||id===6&&!hit.stage?1:-1;
            const edge=rig.blades.find(e=>e.s===side),palm=id===4&&rig.guns.find(e=>e.s===side);
            const [base,tip]=palm?[palm.node,palm.front]:[edge.base,edge.tip];
            const u=base.getWorldPosition(p.p.clone()),v=tip.getWorldPosition(p.p.clone());
            let gap=Infinity,point=Infinity,flash=Infinity;
            const spark=g.fx.impacts.at(-1)?.p;
            if(!spark)throw Error('missing contact pulse');
            for(let i=0;i<=100;i++){
               const x=u.clone().lerp(v,i/100),y=b.p.clone();
               y.y+=Math.max(1.62,Math.min(6.32,x.y-y.y));
               gap=Math.min(gap,x.distanceTo(y));point=Math.min(point,x.distanceTo(hit.pos));flash=Math.min(flash,x.distanceTo(spark))
            }
            contacts.push({map,fps,id,stage:hit.stage,tick:Math.round(g.sim.t*120),gap,point,flash});
            hit=null;count++
         }
         if(count!==p.st.melee.length)throw Error('incomplete combo '+JSON.stringify({map,fps,id,count}))
      }
      return {version:mxTest.rapierVersion,runs,contacts}
   });
   writeFileSync('shots/physics-browser.json',JSON.stringify(results,null,1));
   const {version,runs,contacts}=results;
   console.log('Rapier',version,'runs',runs.length,'contacts',contacts.length);
   assert.equal(version,'0.21.0');assert.equal(runs.length,42);
   for(const r of runs){
      const ref=runs.find(k=>k.id===r.id&&k.map===r.map);
      for(const k of ['time','distance','end','tilt'])assert.deepEqual(r[k],ref[k]);
      assert.ok(r.distance>0&&r.time>0)
   }
   for(let i=0;i<7;i++){
      const hits=contacts.filter(c=>c.id===i);
      const distance=Math.max(...hits.map(c=>c.gap)),error=Math.max(...hits.map(c=>c.point));
      console.log('frame',i,'samples',hits.length,'max axis distance',distance.toFixed(3),'max contact offset',error.toFixed(3));
      assert.ok(hits.every(c=>c.flash<.076),'contact flash off the visible edge');
      assert.ok(Number.isFinite(error)&&distance<1.78+[.38,.53,.36,.38,.92,.83,.38][i]+.21)
   }
   assert.equal(contacts.length,126);
   assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
}finally{await browser.close()}
