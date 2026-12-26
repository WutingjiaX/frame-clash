// Exercise the real command path using one simple pilot for every chassis.
import {RogueBattle} from '../src/rogue.js';
import {units} from '../src/common.js';
import assert from 'node:assert/strict';

export function pilot(s,i){
 const a=s.player,b=a.target;
 if(!b||b.dead)return {};
 const d=a.p.distanceTo(b.p),close=a.id===2||a.id===5||a.id===4,ready=d<a.st.reach;
 const chasing=d>(close?19:43),danger=s.fields.some(f=>f.owner.team&&f.left<.8&&f.pos.distanceTo(a.p)<f.radius+4);
 const dash=danger||a.escapeWindow>.1;
 return {x:(Math.floor(s.t/2.3)%2?1:-1)*.73,z:dash?-1:chasing?1:d<14&&a.id===1?-1:0,
  dash:dash&&i%9===0,up:b.p.y-a.p.y>10||!s.line(a,b)&&a.energy>25,down:a.p.y-b.p.y>16,
  fire:!ready,melee:ready,meleeTap:ready&&i%24===0,sub:i%39===0,subHeld:!!a.nodes,ex:i%53===0,ult:i%23===0}
}
export function exercise(slot,map,diff,seed,limit=9,auto=pilot){
 const s=new RogueBattle({slot,map,diff},seed);s.cd=0;
 for(let i=0;i<90000&&!s.result;i++){
    s.step(1/120,auto(s,i));s.drain();
    if(s.phase==='draft'){
      if(s.wave===limit){s.bank();break}
      let choice;
      for(const id of ['signature','orbit','rage','recycle','blood','shield','lance','rocket','power']){
        choice=s.offer.find(c=>c.id===id);if(choice)break
      }
      if(!choice&&s.player.hp<s.player.max*.4)choice=s.offer.find(c=>c.id==='repair');
      assert.ok(s.choose((choice||s.offer[0]).id))
    }
 }
 assert.ok(s.result,'battle stuck '+[slot,map,diff,seed,s.wave,s.t]);
 assert.equal(s.result.damage,s.result.weapons.reduce((v,w)=>v+w.damage,0));
 return s
}
if(process.argv[1]?.endsWith('rogue-balance.mjs')){
 const rounds=Number(process.argv[2]||1);
 for(const diff of [1,0,2]){
    const times=[];let total=0;
    for(let id=0;id<units.length;id++){
       const clears=[];
       for(let i=0;i<4*rounds;i++){
          const s=exercise(id,i%4,diff,583+i*1151);
          clears.push(s.cleared);if(s.result.win){total++;times.push(s.t)}
       }
       console.log(diff,units[id].name,clears.join(' '))
    }
    console.log(diff,'clears',total,'/',rounds*4*units.length,'median seconds',Math.round(times.sort((a,b)=>a-b)[times.length>>1]))
 }
}
