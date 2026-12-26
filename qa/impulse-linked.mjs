import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {SI} from '../src/common.js';
import {Rooms} from '../server/matches.mjs';
import {Battle} from '../src/battle.js';
import {applyFrame} from '../src/online.js';

const room=new Rooms(()=>1000);
const {code}=room.change('one','create',{unit:SI,map:0,capacity:2}).room;
room.change('two','join',{unit:0,code});
for(const id of ['one','two'])room.change(id,'ready',{code,ready:true});
room.change('one','start',{code});
const {sim}=room.rooms.get(code),[a,b]=sim.actors;
sim.cover=[];sim.cd=0;a.p.setScalar(0);b.p.set(0,0,26);a.resolve=a.gauge=100;
const peer=new Battle(sim.cfg),forms=new Set();
for(let n=0;n<324;n++){
   if(!(n%3))room.sync('one',{code,input:{awaken:n===0,ult:n===12}});
   room.step();
   if(n%3)continue;
   const state=JSON.parse(JSON.stringify(room.sync('two',{code,after:0})));
   applyFrame(peer,state,2,n===0);
   const h=peer.actors[0].act;
   if(h?.over)forms.add(h.form);
   assert.equal(peer.actors[1].hp,b.hp)
}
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
      return [8,9,5,10].map(i=>{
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
   const [k,chain,base]=results;
   assert.deepEqual(results.map(r=>r.hits),[5,9,3,11]);
   assert.equal(k.forms.length,5);
   for(const r of [chain,base])assert.ok(r.high>14&&r.low<2.5&&r.remaining===0);
   assert.ok(chain.split&&!base.split);
   assert.deepEqual(errors,[])
}finally{await browser.close()}
