import {SF} from '../src/common.js';
import {start} from './base.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {browser,page:p,path}=await start(1280,720);
mkdirSync('shots/psy',{recursive:true});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))});
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({intro:false,volume:0,quality:1,music:0,cutin:true})));
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(()=>{game.stepping=true;cancelAnimationFrame(game.raf);window.run=(n,cmd={})=>{game.input.read=()=>cmd;for(let i=0;i<n;i++)game.updateSim(.05)}});
 const shot=async name=>{await p.screenshot({path:'shots/psy/'+name+'.jpg',quality:94})};
 for(const slot of [SF,3]){
   await p.evaluate(slot=>{
      const g=game;
      if(g.sim)g.home();
      Object.assign(g.cfg,{slot,map:3,enemy:1,mode:3});
      g.start();g.sim.cd=0;run(3);run(1,{awaken:true});run(11)
   },slot);
   await shot('trigger'+slot);
   assert.equal(await p.evaluate(()=>!!game.portraits.shot?.film),true);
   await p.evaluate(()=>run(17));await shot('film'+slot);
   await p.evaluate(()=>run(17));await shot('field'+slot);
   assert.ok(await p.evaluate(()=>game.fx.bind(game.sim.player).dust.points.visible));
   if(slot===SF){
      assert.ok(await p.evaluate(()=>{const r=game.fx.bind(game.sim.player);return r.lace.visible&&r.rig.feathers.every(f=>!f.jet.visible)}));
      await p.evaluate(()=>{run(1,{sub:true});run(16)});await shot('pods')
   }else{
      await p.evaluate(()=>{run(1,{sub:true,subHeld:true});run(17,{subHeld:true});
       const s=game.sim,a=s.player,b=a.target,v=a.p.clone().set(1,.16,.46).normalize();
       s.damage(b,a,100,'rail',a.p.clone(),false,v);run(4)
      });await shot('shield');
      assert.equal(await p.evaluate(()=>game.sim.player.nodes.filter(n=>n.state==='screen').length),3);
      await p.evaluate(()=>run(15));assert.equal(await p.evaluate(()=>game.sim.player.nodes.filter(n=>n.state==='hunt').length),6)
   }
   await p.evaluate(()=>{game.sim.player.awake=.01;run(3)});
   assert.ok(await p.evaluate(()=>{const r=game.fx.bind(game.sim.player);return !r.lace?.visible&&!r.dust.points.visible&&!game.sim.player.prism}))
 }
 assert.deepEqual(errors,[]);console.log('Awakening: two films, wing pairs, particles, triangle, redeployment, expiry OK')
}finally{await browser.close()}
