import {SF} from '../src/common.js';
import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {browser,page:p,path}=await start(1280,720);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))});
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({intro:false,volume:0,quality:1,music:0,cutin:true})));
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 const poses=await p.evaluate(slot=>{
   const g=game;g.stepping=true;cancelAnimationFrame(g.raf);
   Object.assign(g.cfg,{slot,map:3,enemy:1,mode:3});
   g.start();
   const s=g.sim,poses={};
   for(const key of ['fire','rail','ex','sub','vulcan','ult']){
      s.reset(47);s.cd=0;
      const a=s.player;a.target.p.copy(a.p);a.target.p.z+=42;
      const run=(n,cmd={})=>{g.input.read=()=>cmd;for(let i=0;i<n;i++)g.updateSim(1/30)};
      run(24);
      if(['ex','rail','sub'].includes(key)){run(1,{fire:true});run(3)}
      run(1,{[key]:true});run(key==='ult'?49:key==='ex'?14:key==='fire'?1:key==='vulcan'?1:10);
      const r=g.fx.bind(a).rig;
      poses[key]={action:a.act?.kind,aim:r.firing,flash:r.guns.map(x=>x.flash.material.opacity),
         elevation:r.arms.map(x=>x.gunRoot.getWorldDirection(a.p.clone()).y),shots:a.act?.tick}
   }
   return poses
 },SF);
 console.log(poses);
 for(const [key,pose] of Object.entries(poses)){
    const armed=key==='fire'||key==='ult';
    assert.ok(armed?pose.aim>.9:pose.aim<.01,key);
    assert.ok(armed?pose.flash.some(v=>v>0):pose.flash.every(v=>v===0),key);
    assert.ok(pose.elevation.every(v=>armed?Math.abs(v)<.45:v<-.48),key)
 }
 assert.ok(poses.rail.shots&&poses.ex.shots&&poses.ult.shots);
 assert.deepEqual(errors,[])
}finally{await browser.close()}
