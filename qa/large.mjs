import {start} from './base.mjs';import assert from 'node:assert/strict';
const {page:p,browser,path}=await start(1440,900);
let errors=[],req=[];
p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(/^https?:/i.test(r.url()))req.push(r.url())});
try{
 await p.context().setOffline(true);await p.goto(path);await p.waitForFunction(()=>window.game);
 await p.setInputFiles('#modelFiles',[9,6,10].map(i=>'qa/fixtures/high-'+i+'.glb'));
 await p.waitForSelector('button[data-act="equipGroup"]');const now=Date.now();
 await p.click('button[data-act="equipGroup"]');
 await p.waitForFunction(()=>!game.applyingGroup,null,{timeout:45000});
 const state=await p.evaluate(()=>[document.querySelector('#toast').textContent,Object.values(game.models).map(m=>({name:m.name,tri:m.src.faces,meshes:m.src.meshes.length,batched:m.items.length,warnings:m.src.warnings,tex:m.items[0].mat.map?.isCompressedTexture}))]);
 console.log('import ms',Date.now()-now,state);assert.equal(state[1].length,3);for(const item of state[1]){assert.ok(item.tex);assert.equal(item.batched,3);assert.equal(item.warnings.length,0)}
 await p.evaluate(()=>{game.cfg={slot:2,ally:1,enemy:0,other:0,mode:1,diff:2,map:0};game.s.intro=false;game.start()});
 await p.keyboard.down('j');await p.keyboard.down('w');await p.keyboard.down('Space');await p.waitForTimeout(617);await p.keyboard.press('e');await p.keyboard.up('Space');await p.keyboard.press('Shift');
 await p.screenshot({path:'shots/large.png'});
 const stats=await p.evaluate(async()=>{
   const samples=[];let t0=await new Promise(requestAnimationFrame),prev=t0,last=t0;
   while(last-t0<5800){
       last=await new Promise(requestAnimationFrame);samples.push(last-prev);prev=last
   }
   const t=game.renderer.info.render;samples.sort((a,b)=>a-b);
   return {frames:samples.length,avgFPS:samples.length*1000/(last-t0),p95:samples[Math.floor(samples.length*.95)],slow:samples.filter(t=>t>35).length,calls:t.calls,tri:t.triangles,gameTime:game.sim.t}
 });
 console.log({stats,errors,req});assert.deepEqual(errors,[]);assert.deepEqual(req,[])
}finally{await browser.close()}
