import assert from 'node:assert/strict';
import {Rooms} from '../server/matches.mjs';
import {SI} from '../src/common.js';
import {Battle} from '../src/battle.js';
import {applyFrame} from '../src/online.js';
import {start} from './base.mjs';

for(const knife of [false,true]){
 const rooms=new Rooms(()=>1000);
 const {code}=rooms.change('alpha','create',{unit:SI,map:0,capacity:2}).room;
 rooms.change('beta','join',{unit:1,code});
 for(const name of ['alpha','beta'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('alpha','start',{code});
 const {sim}=rooms.rooms.get(code),[a,b]=sim.actors;
 sim.cover=[];sim.cd=0;a.p.setScalar(0);b.p.set(0,0,knife?9:35);
 const remote=new Battle(sim.cfg),seen=new Set();
 rooms.sync('alpha',{code,input:knife?{assist:true,fire:true}:{ex:true}});
 for(let i=0;i<130;i++){
    rooms.step();
    if(i===12)rooms.sync('alpha',{code,input:{}});
    if(i%3)continue;
    const packet=JSON.parse(JSON.stringify(rooms.sync('beta',{code,after:0})));
    applyFrame(remote,packet,2,i===0);
    const h=remote.actors[0].act;
    if(h?.[knife?'knife':'assault'])seen.add(h.step);
    assert.equal(remote.actors[1].hp,b.hp)
 }
 assert.deepEqual([...seen],[0,1]);assert.equal(a.highCombo,2);
 console.log('Online',knife?'M71-AAK':'MMI-710',a.dealt)
}
const {page,browser,path}=await start(1120,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(path+'?unit=impulse&view=motion&take=5');
 await page.waitForFunction(()=>window.game?.demo);
 const result=await page.evaluate(()=>{
   const g=game,d=g.demo;
   cancelAnimationFrame(g.raf);g.stepping=true;d.rate=1;
   return [4,7].map(index=>{
     d.select(index);
     const a=g.sim.player,take=d.takes[index],events=new Set(),{T}=mxTest;
     let frames=0,opened=0,closed=0,hits=0,peak=0;
     while(d.tick<take.frames){
        const prev=a.dealt;d.frame(1/60);
        if(a.dealt>prev)hits++;
        const rig=g.fx.rigs.get(a.key).rig,h=a.act,blade=rig.blades[0];
        const {handle,hinge,port,point}=rig.dagger;
        if(h?.assault||h?.knife)events.add(h.step);
        if(h?.knife&&handle.parent===blade.node){
           if(!blade.node.visible||rig.arms[0].gunRoot.visible)throw Error('Grip visibility');
           for(let o=point;o;o=o.parent)if(!o.visible)throw Error('Hidden knife '+o.name);
           if(hinge.rotation.z===0)opened++;
           if(hinge.rotation.z>2.5)closed++;
           frames++;
           peak=Math.max(peak,handle.getWorldPosition(new T.Vector3()).distanceTo(rig.arms[0].wrist.getWorldPosition(new T.Vector3())),
             point.getWorldPosition(new T.Vector3()).distanceTo(blade.tip.getWorldPosition(new T.Vector3())))
        }
        if(!h&&handle.parent!==port)throw Error('Unlatched');
     }
     return {frames,opened,closed,hits,peak,events:[...events]}
   })
 });
 console.log(JSON.stringify(result));
 for(const t of result){assert.equal(t.hits,2);assert.deepEqual(t.events,[0,1])}
 const knife=result[1];
 assert.ok(knife.opened>15&&knife.closed>0&&knife.peak<1e-4);
 assert.deepEqual(errors,[])
}finally{await browser.close()}
