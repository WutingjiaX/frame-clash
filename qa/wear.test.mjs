import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle,canAim,centerOf} from '../src/battle.js';
import {V,units,PI} from '../src/common.js';
import {SENSOR,SHIELD,WEAPON,LEGS,DRIVE,MOUNT,restore,aimError,failures,focusPoint,broken,tracking} from '../src/wear.js';
import {Rooms} from '../server/matches.mjs';
import {applyFrame} from '../src/online.js';
import {commandArray} from '../src/axiom.js';

const dt=1/120;
function drill(id=0,enemy=3){
   const game=new Battle({slot:id,enemy,mode:3,map:3},43276);
   game.cd=0;const [a,b]=game.actors;
   return {game,a,b}
}
function hit(game,a,b,i,n=1350){
   a.focus=i;
   const p=focusPoint(a,b),direction=p.clone().sub(centerOf(a)).normalize();
   return game.damage(a,b,n,'bolt',p,false,direction)
}
for(let id=0;id<units.length;id++)test('real primary fire from '+units[id].name+' reaches the selected point',()=>{
   for(const part of [SENSOR,SHIELD,WEAPON,LEGS,DRIVE,MOUNT]){
      const {game,a,b}=drill(id);
      b.yaw=part>=DRIVE?0:PI;
      a.focus=part;
      game.shoot(a,b,36,a.st);
      if(a.st.unicorn)for(let i=0;i<20;i++)game.updateAction(a,b,a.act,dt,{});
      a.focus=-1; // Switching the reticle cannot retarget rounds already travelling.
      for(let i=0;i<89;i++)game.updateShots(dt);
      assert.ok(b.hp<b.max,part+' missed');
      if(id!==2)assert.equal(b.wear.indexOf(Math.max(...b.wear)),part,JSON.stringify({part,wear:b.wear}))
   }
});
test('cycle uses actual chassis and a rear target needs a clear angle',()=>{
   const {game,a,b}=drill(0,3);
   const cycle=[];
   for(let i=0;i<7;i++){game.step(dt,{part:true});cycle.push(a.focus)}
   assert.deepEqual(cycle,[0,1,2,3,4,5,-1]);
   hit(game,a,b,MOUNT);assert.equal(broken(b,MOUNT),false);
   restore(b);b.yaw=0;hit(game,a,b,MOUNT);assert.equal(broken(b,MOUNT),true);
   const other=drill(0,1);
   for(let i=0;i<6;i++)other.game.step(dt,{part:true});
   assert.equal(other.a.focus,-1)
});
test('no extra hull damage, no random roll, no repeated break, two active faults per life',()=>{
   const {game,a,b}=drill();
   const twin=drill();
   hit(game,a,b,SENSOR,1000);hit(twin.game,twin.a,twin.b,WEAPON,1000);
   assert.equal(twin.b.hp,b.hp);assert.equal(twin.game.rand(),game.rand());
   hit(game,a,b,SENSOR,300);hit(game,a,b,WEAPON,1180);hit(game,a,b,LEGS,1300);
   assert.equal(failures(b),2);assert.equal(a.fractures,2);
   assert.deepEqual(game.drain().filter(e=>e.type==='fracture').map(e=>e.part),[SENSOR,WEAPON]);
   restore(b,false);assert.equal(failures(b),1);
   game.respawn(b);assert.deepEqual(b.wear,Array(6).fill(0));assert.equal(a.fractures,2);
   assert.equal(b.st,units[3]);
});
test('blocked, braced, downed, invulnerable and barrier hits do not damage equipment',()=>{
   for(const state of [{guard:true,guardTime:.8},{guard:true,guardTime:.03},{brace:.32},{down:{}},{inv:.71},{field:4}]){
      const {game,a,b}=drill();Object.assign(b,state);hit(game,a,b,SENSOR,29);
      assert.deepEqual(b.wear,Array(6).fill(0))
   }
});
test('long range optical lock, gun spread, emergency block and precision parry remain independent',()=>{
   const {game,a,b}=drill();b.p.z=88;
   assert.ok(canAim(a,b));a.wear[SENSOR]=1000;
   assert.equal(tracking(a),96);assert.ok(!canAim(a,b));
   b.p.z=42;assert.ok(canAim(a,b));
   assert.equal(aimError(a,120),0);a.wear[WEAPON]=1000;
   assert.ok(aimError(a,110)>aimError(a,20));assert.ok(aimError(a,250)<=2.5);
   const incoming=(fail,time)=>{
      const {game,a,b}=drill();b.guard=true;b.guardTime=time;
      if(fail)b.wear[SHIELD]=1000;
      hit(game,a,b,LEGS,150);return b.max-b.hp
   };
   assert.ok(incoming(true,.5)>incoming(false,.5));assert.equal(incoming(true,.1),0);
   assert.ok(incoming(true,.5)<150*.5)
});
test('damaged propulsion burns sprint faster and legs slow ground travel only',()=>{
   const run=(part,space)=>{
      const battle=new Battle({slot:0,mode:3,map:space?3:0},31);
      const a=battle.player;battle.cd=0;
      if(part>=0)a.wear[part]=1000;
      for(let i=0;i<78;i++)battle.step(dt,{x:1,dashHeld:space});
      return [a.sprint,a.speed]
   };
   assert.ok(run(DRIVE,true)[0]<run(-1,true)[0]);
   assert.ok(run(LEGS,false)[1]<.92*run(-1,false)[1]);assert.equal(run(LEGS,true)[1],run(-1,true)[1])
});
test('launch racks lose two attack craft and still support an emergency shield',()=>{
   const {game,a}=drill(3);
   a.wear[MOUNT]=1000;
   commandArray(game,a,{sub:true,subHeld:true},.01);
   commandArray(game,a,{subHeld:true},.25);
   assert.equal(a.nodes.filter(n=>n.state==='hunt').length,4);
   commandArray(game,a,{sub:true,block:true},.01);
   assert.equal(a.nodes.filter(n=>n.state==='guard').length,6);
   const other=drill(0);other.a.wear[MOUNT]=1000;
   other.game.launchDrones(other.a,other.b,false);assert.equal(other.game.drones.length,4)
});
test('PvP server owns part selection and wear across rejoin and perspective swap',()=>{
   const rooms=new Rooms(()=>1000);
   const {room:{code}}=rooms.change('pilot','create',{unit:6,map:3,capacity:2});
   rooms.change('peer','join',{code,unit:3});
   for(const name of ['pilot','peer'])rooms.change(name,'ready',{code,ready:true});
   rooms.change('pilot','start',{code});
   const s=rooms.rooms.get(code).sim;s.cd=0;
   rooms.sync('pilot',{code,input:{fire:true,part:true,wear:[1000],focus:4}});
   for(let n=0;n<120*7;n++)rooms.step();
   assert.equal(s.player.focus,SENSOR);assert.equal(failures(s.player),0);
   const packet=JSON.parse(JSON.stringify(rooms.sync('peer',{code,after:0})));
   const copy=new Battle(s.cfg);
   const events=applyFrame(copy,packet,2,true);
   assert.equal(copy.player.team,0);assert.equal(copy.actors[0].focus,SENSOR);
   assert.deepEqual(copy.player.wear,s.actors[1].wear);assert.equal(copy.player.wear[SENSOR],1000);
   assert.ok(events.some(e=>e.type==='fracture'&&e.b===copy.player))
});
