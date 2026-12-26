import {start} from './base.mjs';
import {PT30} from '../src/common.js';
import {operations} from '../src/campaigns.js';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const {browser,page:p,path}=await start(1440,810);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
mkdirSync('shots/watchfilm',{recursive:true});
const az='雅兹·圣克劳斯',awake='觉醒 · 奇点领域';
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({intro:false,volume:0,quality:1,music:0,cutin:true})));
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring&&game.portraits.source(6)?.[1]==='az');
 await p.evaluate(({slot,mission})=>{
   const g=game;g.stepping=true;cancelAnimationFrame(g.raf);
   const ctx=g.hud.ctx,draw=ctx.drawImage,txt=g.hud.text.bind(g.hud);
   let images,labels;
   ctx.drawImage=function(img,...args){
     if(img===g.portraits.az)images++;
     return draw.call(this,img,...args)
   };
   g.hud.text=(v,...args)=>{labels.push(v);return txt(v,...args)};
   window.frame=(n=1,cmd={})=>{
     let tap=true;
     g.input.read=()=>{if(!tap)return {};tap=false;return cmd};
     for(let i=0;i<n;i++){images=0;labels=[];g.t+=.05;g.updateSim(.05)}
     return {images,labels,cabin:g.cockpit.active,active:g.sim.player.awake>0}
   };
   window.launch=(mode,cabin=false)=>{
     if(g.sim)g.home();
     g.cockpitOverride=cabin;
     Object.assign(g.cfg,{slot,enemy:mode===3?slot:1,ally:2,other:0,map:mode===6?3:0,mode:mode==='mission'?0:mode,blue:2,red:2});
     if(mode==='mission')g.start(null,null,false,false,null,null,{slot,diff:1,mission});
     else g.start();
     g.sim.cd=0;g.acc=0;
     const a=g.sim.player;
     // The sword finisher only starts within 32 metres.
     if(mode===3&&cabin){a.target.p.copy(a.p);a.target.p.z+=24}
     frame(2);
     a.resolve=a.gauge=a.cutGauge=100;
     return frame(5,{awaken:true})
   };
 },{slot:PT30,mission:operations[1]});
 for(const [mode,cabin] of [[3,false],[3,true],[0,false],[1,false],[6,false],['mission',false]]){
   const result=await p.evaluate(({mode,cabin})=>launch(mode,cabin),{mode,cabin});
   assert.equal(result.active,true,'awakening did not trigger: '+mode);
   assert.equal(result.cabin,cabin);
   assert.equal(result.images,1,'Az texture, mode '+mode);
   for(const name of [awake,az,'CTRL'])assert.ok(result.labels.includes(name),name+' '+mode);
   if(mode===3){
     await p.screenshot({path:'shots/watchfilm/az-'+(cabin?'cockpit':'player')+'.jpg',quality:95});
     const follow=await p.evaluate(block=>frame(4,{ult:true,block}),cabin);
     assert.equal(follow.images,1);
     assert.ok(follow.labels.includes(awake)&&follow.labels.includes(cabin?'零度分子剑·超限轰击':'全功率黑洞加农炮'));
     await p.screenshot({path:'shots/watchfilm/az-combo-'+Number(cabin)+'.jpg',quality:94});
     assert.equal(await p.evaluate(()=>frame(28).images),0)
   }
   console.log('PASS Az, mode',mode,'cockpit',cabin)
 }
 for(const watch of ['free','training','fleet','campaign']){
   const seen=await p.evaluate(({watch,slot})=>{
     const g=game;
     g.home();g.cockpitOverride=false;
     g.start(null,{...g.cfg,watch,slot,enemy:1,blue:1,red:1,ally:0,other:2,operation:1,diff:2});
     const s=g.sim,a=s.player;
     s.cd=0;a.resolve=100;
     if(watch==='free'||watch==='training'){s.cover=[];a.target.p.copy(a.p);a.target.p.z+=26}
     for(let i=0;i<240&&!a.awake;i++)frame();
     return {...frame(4),badge:a.badge}
   },{watch,slot:PT30});
   assert.ok(seen.active&&seen.images===1&&seen.labels.includes(az)&&seen.labels.includes(awake)&&seen.labels.includes(seen.badge),watch);
   console.log('PASS Az, spectator',watch)
 }
 const states=await p.evaluate(()=>{
   const g=game;
   g.s.cutin=false;const disabled=launch(3);
   g.s.cutin=true;const reset=frame();
   const b=g.sim.actors[1];b.awake=12;g.battleEvent({type:'awaken',a:b,pos:b.p.clone()});
   const opponent=frame(3);
   launch(3);g.sim.player.awake=0;const expired=frame();
   return [disabled,reset,opponent,expired].map(q=>q.images)
 });
 assert.deepEqual(states,[0,0,0,0]);
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
