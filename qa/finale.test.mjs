import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,centerOf} from '../src/battle.js';
import {units} from '../src/common.js';
import {RogueBattle} from '../src/rogue.js';
import {Rooms} from '../server/matches.mjs';
import {applyFrame} from '../src/online.js';
import {finalBlow} from '../src/finale.js';
import {curtain,ignition,launchPlan} from '../src/fireworks.js';

function finish(sim,source,target,kind='slash'){
 target.inv=0;target.hp=1;
 sim.damage(source,target,300,kind,centerOf(target),true);
 sim.checkResult(1/120);
 return finalBlow(sim,sim.drain())
}
for(const map of [0,1,2,3])test('all pilots and victors get the correct last victim on map '+map,()=>{
 for(const slot of units.keys())for(const enemy of units.keys())for(const win of [true,false]){
    const sim=new Battle({slot,enemy,map},453);
    const [a,b]=win?sim.actors:[...sim.actors].reverse();
    const {event,weapon}=finish(sim,a,b);
    assert.equal(event.a,a);assert.equal(event.b,b);
    assert.equal(weapon,a.st.moves[1]);
    assert.deepEqual(event.pos,centerOf(b));
    assert.equal(sim.result.win,win);
    assert.equal(finalBlow(sim,[]),undefined)
 }
});
test('respawns, timeout, reactor loss and a withdrawal cannot replay stale kills',()=>{
 for(const mode of [1,3]){
    const sim=new Battle({mode}),[a,b]=sim.actors;
    assert.equal(finish(sim,a,b),undefined);
    assert.equal(sim.result,null)
 }
 const sim=new Battle(),[a,b]=sim.actors;
 const old=finish(sim,a,b,'bolt').event;
 assert.equal(finalBlow(sim,[{...old,respawn:2.62}]),undefined);
 sim.result.timeout=true;assert.equal(finalBlow(sim,[old]),undefined);
 sim.result.timeout=false;sim.core={hp:0};assert.equal(finalBlow(sim,[old]),undefined);
 const squad=new Battle({mode:1,online:true});
 const [host,rival]=squad.actors;
 squad.reserves=[0,0];squad.damage(host,rival,99999,'bolt',centerOf(rival));
 const events=squad.drain();assert.ok(events.some(e=>e.type==='kill'));
 squad.result={win:true,reason:'离开了战斗'};
 assert.equal(finalBlow(squad,events),undefined)
});
test('the last of simultaneous KOs wins the shot even if another event follows',()=>{
 const sim=new Battle({mode:1,slot:3,enemy:1,other:2});
 sim.reserves=[0,0];const [a,b,,d]=sim.actors;
 sim.damage(a,b,99999,'shell',centerOf(b));sim.damage(a,d,99999,'shell',centerOf(d));
 sim.checkResult();
 const events=sim.drain();assert.equal(events.filter(e=>e.type==='kill').length,2);
 const blow=finalBlow(sim,events);
 assert.equal(blow.event.b,d);assert.equal(blow.weapon,a.st.moves[3])
});
test('a normal roguelike draft or cash-out is separate from a combat loss',()=>{
 const sim=new RogueBattle({slot:3,mode:5,map:0},3);
 assert.equal(finish(sim,sim.actors[1],sim.player).event.b,sim.player);
 const clear=new RogueBattle({slot:3,mode:5,map:0},3);
 for(const b of clear.living(1))assert.equal(finish(clear,clear.player,b),undefined);
 assert.equal(clear.phase,'draft');
 clear.wave=9;assert.equal(clear.bank(),true);assert.equal(finalBlow(clear,clear.drain()),undefined)
});
for(const watch of ['1v1','2v2','ffa'])test('spectator '+watch+' ends only at the decisive knockout',()=>{
 const sim=new Battle({watch}),[a]=sim.actors;
 const rivals=sim.actors.filter(b=>b.team!==a.team);
 for(const b of rivals){
    const blow=finish(sim,a,b);
    if(b===rivals.at(-1))assert.equal(blow.event.b,b);else assert.equal(blow,undefined)
 }
});
for(const capacity of [2,4])test('every seat in a '+capacity+' player room selects the same pilot and weapon',()=>{
 const rooms=new Rooms(),pilots=['A1','B1','A2','B2'].slice(0,capacity);
 const {code}=rooms.change(pilots[0],'create',{capacity,unit:3,map:3}).room;
 for(const [i,name] of pilots.entries()){
    if(i)rooms.change(name,'join',{code,unit:i});
    rooms.change(name,'ready',{code,ready:true})
 }
 rooms.change(pilots[0],'start',{code});
 const {sim}=rooms.rooms.get(code);sim.cd=0;sim.reserves=[0,0];
 const a=sim.actors[0],victims=sim.living(1);
 for(const b of victims)sim.damage(a,b,99999,'slash',centerOf(b),true);
 rooms.step();
 for(const [i,name] of pilots.entries()){
    const frame=JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0})));
    const view=new Battle(sim.cfg),events=applyFrame(view,frame,i+1,true);
    const blow=finalBlow(view,events);
    assert.equal(blow.event.b.key,victims.at(-1).key);
    assert.equal(blow.event.a.key,a.key);assert.equal(blow.weapon,a.st.moves[1]);
    assert.equal(!!view.result.win,sim.actors[i].team===a.team);
    const replay=rooms.sync(name,{code,after:frame.cursor});
    assert.equal(finalBlow(view,applyFrame(view,replay,i+1,false)),undefined)
 }
});
test('the five carriers burst at their actual flight endpoints at every quality level',()=>{
 for(const space of [true,false])for(const q of [0,1,2]){
    const {stars,shells}=launchPlan(space,q,1905);
    assert.equal(shells.length,5);
    assert.ok(stars.length>1100&&stars.length<3400);
    for(const s of stars){
       assert.ok(s.life>0&&s.drag>0&&s.p.toArray().concat(s.v.toArray()).every(Number.isFinite));
       assert.equal(s.gravity===0,space)
    }
    for(const s of shells){
       const c=s.carrier,time=s.at-c.when;
       assert.ok(stars.includes(c));
       const p=c.p.clone().addScaledVector(c.v,(1-Math.exp(-time*c.drag))/c.drag);
       p.y-=.5*c.gravity*time*time;
       assert.ok(p.distanceTo(s.p)<1e-5);
       assert.ok(c.when>ignition&&s.at<curtain-.85)
    }
 }
});
