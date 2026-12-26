import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {SI,V,impulseReach} from '../src/common.js';
import {spinWindow} from '../src/impulseForm.js';
import {edgeAt} from '../src/strike.js';
import {Rooms} from '../server/matches.mjs';
import {Battle} from '../src/battle.js';
import {applyFrame,smoothFrame} from '../src/online.js';

const room=new Rooms(()=>1000);
const {code}=room.change('one','create',{unit:SI,map:0,capacity:2}).room;
room.change('two','join',{unit:0,code});
for(const id of ['one','two'])room.change(id,'ready',{code,ready:true});
room.change('one','start',{code});
const {sim}=room.rooms.get(code),[a,b]=sim.actors;
sim.cover=[];sim.cd=0;a.p.setScalar(0);b.p.set(0,0,84);a.resolve=a.gauge=100;
const peer=new Battle(sim.cfg),forms=new Set();
let chasing=false;
for(let n=0;n<324;n++){
   if(!(n%3))room.sync('one',{code,input:{awaken:n===0,ult:n===12}});
   room.step();
   if(n%3)continue;
   const state=JSON.parse(JSON.stringify(room.sync('two',{code,after:0})));
   applyFrame(peer,state,2,n===0);
   const h=peer.actors[0].act;
   if(h?.chaseLeft){
      chasing=true;smoothFrame(peer,1/60);
      assert.equal(h.poseT,0)
   }
   if(h?.over)forms.add(h.form);
   assert.equal(peer.actors[1].hp,b.hp)
}
assert.ok(chasing);
assert.deepEqual([...forms],['cross','rise','cleave']);
assert.equal(a.highCombo,3);
console.log('PvP',...forms,a.dealt);
const {page,browser,path}=await start(1120,720);
try{
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
   page.setDefaultTimeout(180000);
   await page.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,volume:0,music:0,intro:false})));
   await page.goto(path+'?view=motion&unit=impulse&take=10');
   await page.waitForFunction(()=>window.game?.demo);
   const results=await page.evaluate(()=>{
      const g=game,d=g.demo,{T}=mxTest;
      cancelAnimationFrame(g.raf);g.stepping=true;d.rate=1;
      // Evaluate all poses including hitstop. Rasterize the contact and
      // separation frames on software WebGL as well as real hardware.
      const draw=g.renderBattle.bind(g);
      g.renderBattle=dt=>{if([82,248,470,538].includes(d.tick))draw(dt)};
      return [8,9,5,10,11].map(i=>{
         d.select(i);
         const a=g.sim.player,b=d.opponent,count=d.takes[i].frames;
         let hits=0,locked=0,high=0,split=false,low=Infinity;
         const forms=new Set();
         while(d.tick<count){
            const before=a.dealt;d.frame(1/60);
            if(a.dealt>before)hits++;
            const r=g.fx.rigs.get(a.key).rig,h=a.act;
            if(h?.form)forms.add(h.form);
            if(a.awake&&d.tick>88&&!r.pole.locked)throw Error('Unexpected release');
            if(r.pole.locked){
               const {swordR,swordL}=r.studio.links;
               const at=(m,y)=>m.localToWorld(new T.Vector3(0,y,0));
               const gap=at(swordR,-.87).distanceTo(at(swordL,-.87));
               const span=at(swordR,8.54).distanceTo(at(swordL,8.54));
               if(!(gap<1e-4&&Math.abs(span-18.82)<1e-4))throw Error('Disconnected swords');
               for(const m of [swordR,swordL])for(let o=m;o;o=o.parent)if(!o.visible)throw Error('Hidden blade');
               locked++;
               if(h?.form==='cleave'){
                  const tip=at(swordR,8.54).y-a.p.y;
                  if(!h.connected)high=Math.max(high,tip);
                  else low=Math.min(low,tip)
               }
            }
            split||=b.dead&&g.fx.impacts3D.halves.length>0;
         }
         if(i===10&&(!d.hint.textContent.endsWith('11 HIT')||a.highCombo!==11))throw Error('Broken knife chain');
         return {hits,locked,forms:[...forms],high,low,split,remaining:g.fx.impacts3D.halves.length}
      })
   });
   console.log('Blade / demo',JSON.stringify(results));
   const [k,chain,base,,over]=results;
   assert.deepEqual(over.forms,['cross','rise','cleave']);
   assert.deepEqual(results.map(r=>r.hits),[5,9,3,11,3]);
   assert.equal(k.forms.length,5);
   for(const r of [chain,base,over])assert.ok(r.high>14&&r.low<2.5&&r.remaining===0);
   assert.ok(chain.split&&!base.split);
   // Drive real keyboard handlers in a regular training battle. The demo
   // injects commands directly and cannot catch a swallowed Ctrl chord.
   await page.goto(path+'?unit=impulse');
   await page.waitForFunction(()=>window.game&&!game.restoring);
   await page.evaluate(()=>{
      cancelAnimationFrame(game.raf);game.stepping=true;
      game.renderBattle=()=>{};
      Object.assign(game.cfg,{mode:3,map:2,enemy:0})
   });
   // Compare the two real sword sockets during an L press with the
   // collision tracks used on the server, including the first live frame.
   for(const awake of [false,true]){
      await page.evaluate(range=>{
         if(game.sim)game.home();
         game.start();game.sim.cd=0;game.sim.cover=[];
         const a=game.sim.player;
         a.p.setScalar(0);a.target.p.set(0,0,range);a.yaw=0;a.target.yaw=Math.PI;
         game.updateSim(1/120)
      },impulseReach.spin);
      if(awake)await page.keyboard.press('Control');
      await page.evaluate(()=>{for(let i=0;i<75;i++)game.updateSim(1/120)});
      await page.keyboard.press('KeyL');
      const samples=await page.evaluate(({start,end})=>{
         const data=[],a=game.sim.player,r=game.fx.rigs.get(a.key).rig;
         const local=node=>r.root.worldToLocal(node.getWorldPosition(new mxTest.T.Vector3())).toArray();
         for(let i=0;i<120;i++){
            game.updateSim(1/120);
            const h=a.act;
            if(!h?.spin)continue;
            const phase=h.t/h.len-h.contact;
            if(phase<start||phase>end)continue;
            if(!r.pole.locked)throw Error('Unlatched sweep');
            data.push({phase,edges:r.blades.map(b=>[local(b.base),local(b.tip)])})
         }
         return {data,hits:a.highCombo,seed:!!a.awake}
      },spinWindow);
      assert.equal(samples.seed,awake);assert.equal(samples.hits,1);
      assert.ok(samples.data.length>36);
      const pilot={id:SI,p:V(),yaw:0};
      let maxError=0;
      for(const {phase,edges} of samples.data)for(const [i,[base,tip]] of edges.entries()){
         const track=edgeAt(pilot,{spin:true},phase,i===1);
         maxError=Math.max(maxError,track.tip.distanceTo(V(...tip)),track.base.distanceTo(V(...base)))
      }
      console.log('L',awake?'SEED':'normal','max blade error (m)',maxError);
      assert.ok(maxError<.15)
   }
   async function play(keys,range=28){
      await page.evaluate(range=>{
         if(game.sim)game.home();
         game.start();game.sim.cd=0;
         const a=game.sim.player,b=a.target;
         a.p.set(0,0,-range/2);b.p.set(0,0,range/2);a.yaw=0;b.yaw=Math.PI;
         window.strokes=[]
      },range);
      let last=0;
      for(const [tick,key] of keys.concat([[600]])){
         await page.evaluate(n=>{
            for(let i=0;i<n;i++){
               game.t+=1/120;game.updateSim(1/120);
               const a=game.sim.player,h=a.act;
               if(!h?.form)continue;
               if(strokes.at(-1)!==h.form)strokes.push(h.form);
               if(a.awake&&!game.fx.bind(a).rig.pole.locked)throw Error('Blade released during '+h.form)
            }
         },tick-last);
         last=tick;
         if(key)await page.keyboard[key[0]](key[1])
      }
      return page.evaluate(()=>({forms:strokes,hits:game.sim.player.highCombo}))
   }
   const ctrl=[25,['down','Control']],release=[180,['up','Control']];
   const heldK=await play([ctrl,[25,['down','KeyK']],release,[236,['up','KeyK']]],18);
   const heldO=await play([ctrl,[110,['press','KeyO']],release],84);
   const manual=await play([[25,['press','Control']],[110,['press','KeyU']],[148,['press','KeyI']],
      [225,['press','KeyK']],[273,['press','KeyL']],[322,['press','KeyO']]]);
   console.log('Keyboard',heldK,heldO,manual);
   for(const [actual,demo] of [[heldK,k],[heldO,over],[manual,chain]]){
      assert.deepEqual(actual.forms,demo.forms);
      assert.equal(actual.hits,demo.hits)
   }
   assert.deepEqual(errors,[])
}finally{await browser.close()}
