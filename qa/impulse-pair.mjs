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
 sim.cover=[];sim.cd=0;a.p.setScalar(0);b.p.set(0,0,knife?20:60);
 const remote=new Battle(sim.cfg),seen=new Set();
 rooms.sync('alpha',{code,input:knife?{assist:true,fire:true}:{ex:true}});
 for(let i=0;i<210;i++){
    rooms.step();
    if(i===12)rooms.sync('alpha',{code,input:{}});
    if(i%3)continue;
    const packet=JSON.parse(JSON.stringify(rooms.sync('beta',{code,after:0})));
    applyFrame(remote,packet,2,i===0);
    const h=remote.actors[0].act;
    if(h?.[knife?'knife':'assault'])seen.add(h.step);
    assert.equal(remote.actors[1].hp,b.hp)
 }
 assert.deepEqual([...seen],knife?[0,1,2,3]:[0,1]);assert.equal(a.highCombo,knife?4:2);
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
     let frames=0,opened=0,closed=0,hits=0,peak=0,slide=0;
     let rig;
     while(d.tick<take.frames){
        const prev=a.dealt;d.frame(1/60);
        if(a.dealt>prev)hits++;
        rig=g.fx.rigs.get(a.key).rig;
        const h=a.act,blade=rig.blades[0];
        slide=Math.max(slide,rig.studio.links.shieldSlide.position.y);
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
     const {shield,shieldSlide,knifeEdge,knifeR}=rig.studio.links;
     const bounds=node=>new T.Box3().setFromObject(node,true);
     const size=node=>bounds(node).getSize(new T.Vector3());
     const localCopy=node=>{
        const copy=node.clone(true);copy.position.setScalar(0);copy.quaternion.identity();
        return copy
     };
     const carrier=localCopy(shield);
     carrier.getObjectByName('shieldSlide').position.y=0;
     const {x,y,z}=size(carrier);
     if(!(y>4.2&&y<4.35&&z>1.6&&z<1.78&&x<1.15))throw Error('Shield proportions');
     const edge=size(localCopy(knifeEdge));
     if(knifeEdge.parent!==knifeR||edge.x>.35||edge.y<1.51||edge.y>1.64)throw Error('Knife silhouette');
     if(index===4&&slide<.46||index===7&&slide>.01)throw Error('Shield slide');
     a.act=null;a.guard=true;
     for(let n=0;n<30;n++)rig.pose(a,0,1/60);
     const facing=new T.Vector3(1,0,0).applyQuaternion(shield.getWorldQuaternion(new T.Quaternion()))
       .applyQuaternion(rig.root.getWorldQuaternion(new T.Quaternion()).invert());
     if(shieldSlide.position.y>.001||facing.z<.985)throw Error('Guard face');
     return {frames,opened,closed,hits,peak,events:[...events],slide,shield:y,edge:edge.y}
   })
 });
 console.log(JSON.stringify(result));
 for(const [i,t] of result.entries()){
    assert.equal(t.hits,i?4:2);assert.deepEqual(t.events,i?[0,1,2,3]:[0,1])
 }
 const knife=result[1];
 assert.ok(knife.opened>15&&knife.closed>0&&knife.peak<1e-4);
 assert.deepEqual(errors,[])
}finally{await browser.close()}
