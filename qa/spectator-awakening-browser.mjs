import {start} from './base.mjs';
import {SF} from '../src/common.js';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {browser,page:p,path}=await start(1440,810);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
mkdirSync('shots/watchfilm',{recursive:true});
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({intro:false,volume:0,quality:1,music:0,cutin:true})));
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(sf=>{
   const g=game;g.stepping=true;cancelAnimationFrame(g.raf);
   const draw=g.hud.text.bind(g.hud);
   window.labels=[];
   g.hud.text=(x,...args)=>{labels.push(x);return draw(x,...args)};
   window.match=(watch,slot=0,enemy=3)=>{
      if(g.sim)g.home();
      g.start(null,{...g.cfg,watch,slot,enemy,blue:1,red:1,diff:2,map:0,ally:3,other:sf});
      const s=g.sim;
      s.cd=0;s.cover=[];
      for(const a of s.actors)a.resolve=0;
      return s
   };
   window.show=(frames=1)=>{
      for(let i=0;i<frames;i++){labels.length=0;g.updateSim(.05)}
      return labels.slice()
   };
   window.seed=sf;
   const s=match('free');
   const b=s.actors[1];b.p.copy(s.player.p);b.p.z+=26;b.resolve=100;
   show(5);
   if(!b.awake||b===s.player)throw Error('Expected off-camera CPU awakening')
 },SF);
 const hi='精神力框架样本',sf='SEED 觉醒';
 const first=await p.evaluate(()=>labels);
 assert.ok(first.includes(hi)&&first.includes('B1'));
 await p.evaluate(()=>{game.command('camera','wide');game.rate=4});
 assert.ok((await p.evaluate(()=>show(10))).includes(hi));
 await p.evaluate(()=>game.command('camera','1'));
 assert.ok((await p.evaluate(()=>show(2))).includes(hi));
 assert.ok(!(await p.evaluate(()=>show(20))).includes(hi));
 const dual=await p.evaluate(()=>{
    const s=match('training',seed,3);
    s.actors[1].p.copy(s.player.p);s.actors[1].p.z+=26;
    for(const a of s.actors)a.resolve=100;
    return show(13)
 });
 assert.ok(dual.includes(hi)&&dual.includes(sf)&&dual.includes('A')&&dual.includes('B'));
 await p.screenshot({path:'shots/watchfilm/dual.jpg',quality:93});
 const checks=await p.evaluate(()=>{
    const g=game;
    g.s.cutin=false;const off=show();g.s.cutin=true;const cleared=show();
    const s=match('ffa',3,seed);
    // A four-seat burst must not overwrite either of the first two panels.
    for(const a of s.actors){a.awake=12;g.battleEvent({type:'awaken',a,pos:a.p.clone()})}
    const pair=show(5),later=show(34);
    match('free');const reset=show();
    g.home();Object.assign(g.cfg,{mode:3,slot:0,enemy:3});g.start();
    const b=g.sim.actors[1];b.awake=12;
    g.battleEvent({type:'awaken',a:b,pos:b.p.clone()});
    return {off,cleared,pair,later,reset,opponent:show(3)}
 });
 for(const k of ['off','cleared','reset','opponent'])assert.ok(!checks[k].includes(hi)&&!checks[k].includes(sf),k);
 assert.ok(checks.pair.includes('A')&&checks.pair.includes('B'));
 assert.ok(checks.later.includes('C')&&checks.later.includes('D'));
 // Use the actual event path and canvas. A generic HUD skill banner on its
 // own is not evidence that the pilot portrait made it onto the screen.
 await p.waitForFunction(()=>game.portraits.source(6)?.[1]==='az');
 for(const watch of ['ffa','free']){
    const result=await p.evaluate(watch=>{
       const g=game;
       g.home();
       g.start(null,{...g.cfg,watch,blue:2,red:2,slot:6,enemy:6,ally:6,other:6,diff:2,map:0});
       const s=g.sim;
       s.cd=0;
       if(watch==='free')g.command('camera','wide');
       const [a,b,c,d]=s.actors;
       const ctx=g.hud.ctx,draw=ctx.drawImage;
       let count=0;
       ctx.drawImage=function(img,...args){
          if(img===g.portraits.az)count++;
          return draw.call(this,img,...args)
       };
       try{
          const ult=(actor,i)=>g.battleEvent({type:'ult',a:actor,pos:actor.p.clone(),name:actor.st.moves[i]});
          // Off-camera ultimates must work even without awakening.
          ult(b,4);ult(c,5);
          const pair=show(5),images=count;
          g.command('camera','3');g.rate=4;
          const switched=show(2);
          g.s.cutin=false;const hidden=show();g.s.cutin=true;
          g.rate=1;d.awake=12;
          g.battleEvent({type:'awaken',a:d,pos:d.p.clone()});
          const awake=show(4);
          ult(d,4);
          const followup=show(2);
          return {ids:s.actors.map(x=>x.id),seats:[b.badge,c.badge,d.badge],images,pair,switched,hidden,awake,followup,
             cannon:b.st.moves[4],sword:c.st.moves[5]}
       }finally{ctx.drawImage=draw}
    },watch);
    assert.deepEqual(result.ids,[6,6,6,6]);
    assert.ok(result.images>=8,watch+' missing pilot textures');
    for(const row of [result.pair,result.switched]){
       for(const text of [...result.seats.slice(0,2),result.cannon,result.sword,'雅兹·圣克劳斯'])
          assert.ok(row.includes(text),watch+' '+text)
    }
    assert.ok(!result.hidden.includes('雅兹·圣克劳斯'));
    assert.ok(result.awake.includes('觉醒 · 奇点领域')&&result.awake.includes(result.seats[2]));
    assert.equal(result.followup.filter(x=>x==='雅兹·圣克劳斯').length,1);
    assert.ok(result.followup.includes(result.cannon)&&result.followup.includes('觉醒 · 奇点领域'));
    const rows=await p.evaluate(()=>{
       const g=game,actors=g.sim.actors;
       g.portraits.clear();
       // The four awakenings and both finisher variants share two display lanes.
       for(const [i,a] of actors.entries()){
          a.awake=12;
          g.battleEvent({type:'awaken',a,pos:a.p.clone()});
          g.battleEvent({type:'ult',a,pos:a.p.clone(),name:a.st.moves[4+i%2]})
       }
       const first=show(5),second=show(22);
       return {first,second,seats:actors.map(a=>a.badge)}
    });
    for(const labels of [rows.first,rows.second]){
       assert.equal(labels.filter(x=>x==='雅兹·圣克劳斯').length,2);
       assert.equal(labels.filter(x=>x==='觉醒 · 奇点领域').length,2)
    }
    for(const badge of rows.seats)assert.ok(rows.first.includes(badge)||rows.second.includes(badge));
 }
 console.log('Four PT30s in FFA and free 2v2: Az texture, both ultimates, awakening and follow-up OK');
 assert.deepEqual(errors,[]);
 console.log('Spectator awakening OK: non-focus, panorama, 4x, focus swap, training, simultaneous seats, settings, reset, solo isolation')
}finally{await browser.close()}
