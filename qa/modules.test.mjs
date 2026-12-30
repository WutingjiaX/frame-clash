import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V,units} from '../src/common.js';
import {stock,modules,inventory,kitIssue,cleanKit,shareCode,parseCode,used,capacity,recommendations,builds} from '../src/modules.js';
import {Battle,weaponResults,centerOf,right} from '../src/battle.js';
import {equip,feedPoint} from '../src/auxiliary.js';
import {Rooms} from '../server/matches.mjs';
import {applyFrame} from '../src/online.js';
import {Relay} from '../src/relay.js';
import {Invasion} from '../src/invasion.js';

const dt=1/120,fire={aux1:true};
function duel(code,second=stock,range=28,id=0){
 const sim=new Battle({online:true,slot:id,enemy:id,kits:[code,second]},734);
 const [a,b]=sim.actors;sim.cd=0;sim.cover=[];
 a.p.set(0,0,0);b.p.set(0,0,range);
 return {sim,a,b,m:a.rack?.cells[0]}
}
function go(sim,sec,cmd={},enemy={}){
 for(let i=0;i<Math.round(sec/dt);i++)sim.step(dt,{},i?{}:{1:cmd,2:enemy})
}
const wall=(z=14,hp=0)=>({x:0,z,w:14,d:3,h:17,left:-7,right:7,near:z-1.5,far:z+1.5,alive:true,hp,breakable:hp>0});
test('MX budget, sharing, invalid inputs and all factory presets',()=>{
 assert.equal(inventory.length,26);assert.equal(inventory.filter(m=>m.auto).length,14);
 assert.equal(inventory.filter(m=>m.passive).length,5);
 assert.equal(recommendations.length,units.length);
 for(const [,kit] of [...recommendations,...builds]){
  assert.equal(kitIssue(kit),'',kit);assert.ok(used(kit)<=capacity);
  assert.equal(parseCode(' '+shareCode(kit).toLowerCase()+' '),kit)
 }
 for(const bad of ['ABC','GCG','GG0','0AA','AGE1','A0','A0D\n','D1K','😀0','__proto__','',null,123,true,{},[],['A','B','C']]){
   assert.ok(kitIssue(bad));assert.equal(cleanKit(bad),stock)
 }
 assert.equal(used('GB0'),10);assert.equal(kitIssue('0AL'),'')
});
test('lateral firing origins stay on their own rail and fold back at cover for every heading',()=>{
 const {sim,a}=duel('AB0');
 for(const yaw of [0,.75,Math.PI*.5,Math.PI,-2.29]){
   a.yaw=yaw;
   const r=right(yaw);
   for(const i of [0,1,2]){
      const side=feedPoint(sim,a,i).sub(a.p).dot(r);
      assert.ok(Math.abs(side-[-1.94,1.94,0][i])<.001)
   }
 }
 a.yaw=0;
 sim.cover=[{...wall(0),left:1.42,right:2.92}];
 assert.ok(feedPoint(sim,a,0).equals(centerOf(a,4.7)));
 assert.ok(feedPoint(sim,a,1).x<0)
});
test('A tethers without teleporting or extending hard stun, guard and cover can stop it',()=>{
 const {sim,a,b}=duel('A00');go(sim,.28,fire);
 assert.ok(b.p.z>22&&b.p.z<28);go(sim,1);
 assert.ok(b.p.z>9&&b.p.z<20,b.p.z);assert.equal(b.stun,0);
 assert.equal(weaponResults([a])[0].name,modules.A.name);
 const blocked=duel('A00');blocked.sim.cover.push(wall());go(blocked.sim,.7,fire);
 assert.equal(blocked.m.cd,0);assert.equal(blocked.b.hp,blocked.b.max);
 const guarding=duel('A00');go(guarding.sim,.01,fire);
 for(let i=0;i<98;i++)guarding.sim.step(dt,{},{2:{block:true}});
 assert.equal(guarding.b.p.z,28);
 for(const mode of ['guard','dash','wall']){
  const {sim,b,m}=duel('A00');go(sim,.25,fire);assert.equal(m.phase,'tow');
  if(mode==='wall')sim.cover.push(wall());else b[mode]=mode==='guard'?true:.4;
  go(sim,.05);assert.equal(m.phase,'')
 }
});
test('B sends six real missiles and charges their damage to the launcher on every chassis',()=>{
 for(let i=0;i<units.length;i++){
   const {sim,a}=duel('B00',stock,40,i);go(sim,2.3,fire);
   assert.equal(sim.drain().filter(e=>e.type==='aux'&&e.id==='B'&&e.stage==='fire').length,6);
   assert.ok(a.weaponDamage[modules.B.name]>0,'slot '+i);
   if(a.desk)assert.equal(a.desk.samples,0)
 }
});
test('C burns through exactly one destructible, cannot shoot rock, misses late sidestep',()=>{
 for(const [walls,expected] of [[[],true],[[wall(13)],false],[[wall(13,890)],true],[[wall(12,332),wall(20,283)],false]]){
   const {sim,b}=duel('C00');sim.cover=walls;go(sim,1,fire);
   assert.equal(b.hp<b.max,expected);
   if(walls.length===2)assert.ok(!walls[0].alive&&walls[1].alive)
 }
 const {sim,b}=duel('C00');go(sim,.54,fire);b.p.x=14;go(sim,.4);assert.equal(b.hp,b.max)
});
test('D chains over short hops to new enemies only',()=>{
 const {sim,a,b}=duel('D00');
 const ally=sim.spawn(1,0,6,28,true),c=sim.spawn(1,1,15,28,true),d=sim.spawn(0,1,30,28,true),e=sim.spawn(1,1,42,28,true);
 go(sim,.26,fire);assert.ok(b.received>c.received&&c.received>d.received&&d.received>0);
 assert.equal(ally.received+e.received,0);assert.equal(a.dealt,b.received+c.received+d.received)
});
test('E mine waits to arm, detonates once, validates its seven-second lifetime',()=>{
 const {sim,a,b}=duel('E00',stock,6);go(sim,.39,fire);assert.equal(a.dealt,0);
 go(sim,.54);assert.ok(a.dealt>0);assert.ok(b.p.z>9);assert.equal(a.received,0);
 const test=duel('E00');go(test.sim,7.7,fire);test.b.p.z=6;go(test.sim,.26);assert.equal(test.a.dealt,0)
});
test('F gathers nearby enemies, respects terrain and does not pull a charging gun',()=>{
 const {sim,a,b}=duel('F00');
 const c=sim.spawn(1,1,13,28,true);go(sim,1.42,fire);
 assert.ok(c.p.x<8,c.p.x);go(sim,1);assert.ok(a.dealt>0&&b.received>0);
 const x=duel('F00');x.sim.cover=[wall()];go(x.sim,1,fire);assert.equal(x.m.cd,0)
});
test('G gives a final escape window and pulses three times at the fixed point',()=>{
 const {sim,b}=duel('G00');go(sim,1.18,fire);b.p.z+=23;go(sim,1.36);
 assert.equal(b.received,0);
 assert.equal(sim.drain().filter(e=>e.type==='aux'&&e.stage==='burst').length,3);
 const q=duel('G00');go(q.sim,2.64,fire);assert.ok(q.b.received>=420,q.b.received)
});
test('H can interrupt pressure but cannot cancel a knockdown or reach a distant enemy',()=>{
 const {sim,a,b}=duel('H00',stock,7);a.stun=.52;go(sim,.6,fire);
 assert.ok(!a.stun&&b.p.z>20,b.p.z);
 const r=duel('H00');go(r.sim,.4,fire);assert.equal(r.b.received,0);
 const q=duel('H00');q.a.launch=.34;go(q.sim,.19,fire);assert.equal(q.m.cd,0)
});
test('I blocks a single direct shot. Mirrors cannot bounce recursively or negate ultimates',()=>{
 const {sim,a,b,m}=duel('I00','I00');go(sim,.2,fire,fire);
 assert.equal(sim.damage(b,a,150,'bolt',centerOf(a)),false);
 assert.equal(a.received,0);assert.ok(b.received>0);assert.equal(m.phase,'');
 assert.equal(b.rack.cells[0].phase,'mirror');
 assert.equal(sim.damage(b,a,155,'bolt',centerOf(a)),true);
 assert.equal(sim.damage(a,b,155,'ult',centerOf(b),false,null,true),true)
});
test('J second press checks occupancy and the entire path and cannot survive death',()=>{
 const {sim,a,b,m}=duel('J00');go(sim,.36,fire);a.p.z=22;sim.cover.push(wall());go(sim,.05,fire);
 assert.equal(a.p.z,22);assert.equal(m.phase,'mark');
 sim.cover=[];b.p.z=0;go(sim,.05,fire);assert.equal(a.p.z,22);
 b.p.z=36;go(sim,.05,fire);assert.equal(a.p.z,0);assert.ok(m.cd>8);
 const other=duel('J00');go(other.sim,.36,fire);other.sim.respawn(other.a);
 assert.equal(other.a.rack.cells[0].phase,'');assert.ok(other.a.rack.cells[0].cd>0)
});
test('K intercepts hostile projectiles but does not delete friendly fire or buff beams',()=>{
 const {sim,a,b}=duel('K00');a.energy=26;
 for(const [attacker,target] of [[b,a],[a,b]])sim.shots.push({a:attacker,b:target,type:'missile',p:V(3,4,5),age:0,v:V(),radius:.17,dmg:120,life:9});
 go(sim,.2,fire);assert.equal(sim.shots.length,1);assert.equal(sim.shots[0].a,a);
 assert.ok(a.energy>=51);assert.ok(sim.damage(b,a,180,'rail',centerOf(a)))
});
test('L repairs the weakest nearby ally without overheal and breaks on damage',()=>{
 const {sim,a,b,m}=duel('L00');const c=sim.spawn(0,0,14,0,true),d=sim.spawn(1,0,21,0,true);
 a.hp-=400;c.hp-=350;d.hp-=470;go(sim,1,fire);
 assert.equal(a.hp,a.max-340);assert.equal(d.hp,d.max-410);assert.equal(c.hp,c.max-350);
 sim.damage(b,a,100,'bolt',centerOf(a));const hp=a.hp;go(sim,2);
 assert.equal(a.hp,hp);assert.equal(m.phase,'');
 const t=duel('L00');t.a.hp-=10;go(t.sim,3,fire);assert.equal(t.a.hp,t.a.max)
});
test('M follow-up only on clean melee and only once per cooldown',()=>{
 const {sim,a,b}=duel('M00',stock,7);
 sim.damage(a,b,130,'slash',centerOf(b));go(sim,.15);
 const damage=a.weaponDamage[modules.M.name];assert.ok(damage>0);
 const arcs=sim.drain().filter(e=>e.type==='aux'&&e.id==='M'&&e.stage==='arc');
 assert.equal(arcs.length,1);assert.ok(arcs[0].pos.distanceTo(arcs[0].to)<2);
 sim.damage(a,b,130,'slash',centerOf(b));go(sim,.25);
 assert.equal(a.weaponDamage[modules.M.name],damage);
 const x=duel('M00',stock,7);x.b.guard=true;x.b.guardTime=.34;
 x.sim.damage(x.a,x.b,130,'slash',centerOf(x.b));go(x.sim,.15);assert.equal(x.m.cd,0)
});
test('N rewards perfect dodge and parry, without double-credit',()=>{
 const {sim,a,b,m}=duel('N00');a.guard=true;a.energy=22;a.sprint=.1;
 sim.damage(b,a,180,'bolt',centerOf(a));assert.ok(m.cd>0);assert.equal(a.energy,56);
 assert.ok(Math.abs(a.sprint-.45)<.001);
 const q=duel('N00');Object.assign(q.a,{sprint:.3,inv:.08,evadeWindow:.12,dash:.15,dodgeOrigin:{p:V()}});
 q.sim.evade(q.a,q.b);q.sim.evade(q.a,q.b);assert.ok(Math.abs(q.a.sprint-.65)<.001)
});
test('O reduces subsequent damage once below threshold and never resurrects',()=>{
 const {sim,a,b,m}=duel('O00');a.hp=Math.floor(.36*a.max);
 sim.damage(b,a,100,'bolt',centerOf(a));assert.equal(m.phase,'shell');const hp=a.hp;
 sim.damage(b,a,100,'bolt',centerOf(a));assert.ok(hp-a.hp<46);go(sim,2.1);
 assert.equal(m.phase,'');sim.damage(b,a,1e4,'bolt',centerOf(a));assert.equal(a.dead,true)
});
test('frozen controls are buffered and stock actors have no equipment state',()=>{
 const {sim,a,b}=duel('0D0');assert.equal(b.rack,undefined);a.hitStop=.099;go(sim,.08,{aux2:true});
 assert.equal(a.rack.cells[1].cd,0);go(sim,.31);assert.ok(a.dealt>0)
});
test('room rejects illegal kits and replicates four individually fitted copies, including reconnect',()=>{
 const rooms=new Rooms();
 for(const kit of ['GCI','AA0',[],'<a>',{},null,42,'ABC1']){
   assert.throws(()=>rooms.change('a','create',{capacity:4,map:1,unit:3,kit}),e=>e.status===400)
 }
 const kits=['D00','J00','K00','MNO'];
 const {code}=rooms.change('a','create',{capacity:4,map:1,unit:3,kit:kits[0]}).room;
 for(const [i,name] of ['b','c','d'].entries())rooms.change(name,'join',{unit:3,code,kit:kits[i+1]});
 for(const name of ['a','b','c','d'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('a','start',{code});const {sim}=rooms.rooms.get(code);sim.cd=0;
 rooms.sync('b',{code,input:{aux1:true,kit:'G00'}});for(let k=0;k<65;k++)rooms.step();
 const packet=JSON.parse(JSON.stringify(rooms.sync('d',{code,after:0})));
 const client=new Battle({online:true,mode:1,slot:3,enemy:3,ally:3,other:3,map:1});
 applyFrame(client,packet,4,true);
 assert.deepEqual(client.actors.map(a=>a.rack.code),kits);
 assert.equal(client.player.rack.code,kits[3]);
 assert.ok(client.actors[1].rack.cells[0].point.isVector3);
 assert.equal(client.actors[1].rack.cells[0].phase,'mark');
 assert.ok(packet.events.some(e=>e.type==='aux'&&e.stage==='drop'))
});
test('wave-local rack state and control transfer do not fit enemies',()=>{
 const r=new Relay({mode:8,slot:2,kits:['JAM']},43);
 assert.equal(r.player.rack.code,'JAM');r.choose('01');r.actors[1].dead=true;r.checkResult();r.choose('12');
 assert.equal(r.player.rack.code,'JAM');assert.ok(r.actors.slice(1).every(a=>!a.rack));
 const inv=new Invasion({mode:4,slot:3,ally:0,kits:['CFN']},31);
 inv.player.dead=true;inv.player.hp=0;inv.checkResult(dt);assert.equal(inv.player.rack.code,'CFN')
});
test('every pilot can use every module and the CPU can operate different builds',()=>{
 for(const id of units.keys())for(const {id:mod,auto} of inventory){
   const {sim,a,m}=duel(mod+'00',stock,28,id);go(sim,.01,fire);assert.equal(m.cd>0,!auto,mod);go(sim,2.6);
   assert.ok(a.p.toArray().every(Number.isFinite));equip(a,'000');assert.equal(a.rack,undefined)
 }
 const sim=new Battle({watch:'ffa',map:3,kits:['IKM','JAM','GF0','BDN']},341);
 for(let i=0;i<1000&&!sim.result;i++)sim.step(dt);
 assert.ok(sim.drain().some(e=>e.type==='aux'&&e.stage==='prime'))
});

test('recommended traps reel a stationary mid-range target into a freshly armed mine on every frame',()=>{
 for(const id of units.keys()){
   const sim=new Battle({slot:id,mode:3,drill:1,kits:['EAF'],enemy:1},133);sim.cd=0;
   for(let f=0;f<170;f++)sim.step(dt,{aux1:f===0,aux2:f===42});
   for(const item of 'EA')assert.ok(sim.player.weaponDamage[modules[item].name]>0,id+' '+item)
 }
 const {sim,b}=duel('A00');go(sim,1.8,fire);
 assert.ok(b.p.z>=10&&b.p.z<10.5,'end of 18 m cable at '+b.p.z)
});
test('release defeats committed auto-pursuit while preserving follow-up movement',()=>{
 for(const id of units.keys())for(const frame of [0,12,24]){
   const sim=new Battle({slot:0,online:true,enemy:id,kits:['H00']},43);
   sim.cd=0;sim.cover=[];const [a,b]=sim.actors;a.p.set(0,0,0);b.p.set(0,0,8);
   for(let f=0;f<100;f++)sim.step(dt,{}, {1:{aux1:f===frame},2:{meleeTap:f===0,melee:true}});
   assert.ok(b.p.distanceTo(a.p)>20,'held K, attacker '+id+' frame '+frame);
   assert.equal(b.stun,0)
 }
});
test('gravity followed by orbital fire catches three stationary dummies and still permits an escape',()=>{
 const sim=new Battle({slot:1,mode:3,drill:3,kits:['GF0']},347);sim.cd=0;
 for(let f=0;f<410;f++)sim.step(dt,{aux2:f===0,aux1:f===51});
 const [a,...others]=sim.actors;
 for(const m of 'GF')assert.ok(a.weaponDamage[modules[m].name]>450);
 for(const b of others)assert.ok(b.received>=450,b.received);
 const q=duel('GF0');go(q.sim,.43,{aux2:true});go(q.sim,1.05,fire);
 go(q.sim,.042,{}, {dash:true,x:1});go(q.sim,1.38);
 assert.ok(!q.a.weaponDamage[modules.G.name])
});

test('a quick roll across slots works even when both buttons arrive in a single online tick',()=>{
 const {sim,a,b}=duel('EA0',stock,24);
 go(sim,.125,{aux1:true,aux2:true,aux3:true});
 assert.equal(a.rack.queued,1);assert.equal(b.received,0);
 go(sim,1.4);assert.equal(a.rack.queued,-1);
 assert.ok(a.weaponDamage[modules.E.name]&&a.weaponDamage[modules.A.name]);
 const q=duel('CF0');go(q.sim,1,{aux1:true,aux2:true});
 assert.equal(q.a.rack.cells[1].cd,0)
});

test('P/Q accelerate recovery and complete one reload across all chassis',()=>{
 for(const id of units.keys()){
  const {a,sim}=duel('PQ0',stock,28,id);
  a.sprint=0;a.reload=1;a.mag=0;
  go(sim,.6,{aux1:true,aux2:true});
  assert.ok(Math.abs(a.sprint-.26)<.0001&&Math.abs(a.reload-.19)<.0001);
  go(sim,.16);assert.equal(a.mag,a.st.mag);assert.equal(a.reload,0);
  assert.equal(a.rack.lock,0);assert.equal(a.rack.cells[0].cd,0)
 }
});
test('R/S/T only scale the intended weapons, including the 40 m boundary',()=>{
 const damage=(first,second,kind,range,guard=false)=>{
   const {a,b,sim}=duel(first,second,range);
   if(guard){b.guard=true;b.guardTime=.4}
   sim.damage(a,b,500,kind,centerOf(b));return b.received
 };
 for(const [first,second,kind,range,factor,guard] of [
   ['R00',stock,'slash',8,1.10],['R00',stock,'thrust',8,1.10],
   ['R00',stock,'slash',8,1,true],['R00',stock,'bolt',8,1],
   [stock,'S00','bolt',30,.90],[stock,'S00','thrust',8,1],
   ['T00',stock,'bolt',39.9,1],['T00',stock,'bolt',40,1.14],
   ['T00',stock,'auxC',60,1],['T00','S00','ult',45,1]
 ])assert.ok(Math.abs(damage(first,second,kind,range,guard)-factor*damage(stock,stock,kind,range,guard))<=1,kind+range)
});
test('U follows the actual victim once per volley without changing lock or combo',()=>{
 const {a,b,sim,m}=duel('QTU','U00',45);
 const other=sim.spawn(0,1,12,24,true);a.target=other;
 for(let i=0;i<3;i++)sim.damage(a,b,70,'bolt',centerOf(b));
 const count=b.string?.count;
 go(sim,.45);assert.ok(a.weaponDamage[modules.U.name]>0);
 assert.equal(a.target,other);assert.equal(other.received,0);
 assert.equal(b.string?.count,count);assert.equal(b.dealt,0);
 assert.equal(a.rack.lock,0);assert.equal(m.cd,0);
 assert.equal(sim.drain().filter(e=>e.type==='aux'&&e.id==='U').length,1);
 const q=duel('U00');
 for(const kind of ['auxC','ult'])q.sim.damage(q.a,q.b,90,kind,centerOf(q.b));
 assert.equal(q.m.phase,'');
 q.sim.damage(q.a,q.b,90,'charged',centerOf(q.b));
 assert.equal(q.m.phase,'assist');q.sim.cover=[wall()];go(q.sim,.4);
 assert.equal(q.m.cd,0);assert.ok(!q.a.weaponDamage[modules.U.name])
});
test('V intercepts hostile projectiles only and does not fire on distant traffic',()=>{
 const {a,b,sim,m}=duel('V00');
 const add=(owner,z)=>sim.shots.push({a:owner,b:owner===a?b:a,type:'bolt',age:0,p:V(0,4,z),v:V(),dmg:40,life:4,radius:.1});
 add(a,9);add(b,16);go(sim,.04);assert.equal(m.cd,0);
 add(b,10);go(sim,.04);assert.equal(m.phase,'chaff');assert.equal(sim.shots.length,2);
 add(b,8);go(sim,.05);assert.equal(sim.shots.length,2);assert.equal(sim.shots[0].a,a);
 go(sim,1.24);add(b,9);go(sim,.03);assert.equal(sim.shots.length,3);
 assert.equal(m.phase,'');assert.ok(m.cd>0)
});
test('W is automatic and can coexist with a manual cast on another socket',()=>{
 const {a,sim,m}=duel('WD0');a.hot=.8;a.energy=a.st.boost*.25;a.regenWait=1;a.sprint=.1;
 const start=a.energy;go(sim,.05,{aux2:true});
 assert.equal(a.energy,start+30);assert.equal(a.hot,0);assert.ok(a.sprint>=.4);
 assert.ok(m.cd>0&&a.rack.cells[1].cd>0);
 a.energy=10;go(sim,.1);assert.equal(a.energy,10)
});
test('X retaliates against melee once, without a stun loop, even with both sides equipped',()=>{
 const {a,b,sim}=duel('MRX','MRX',7);
 sim.damage(b,a,90,'slash',centerOf(a));go(sim,.45);
 assert.ok(a.weaponDamage[modules.X.name]>0);assert.ok(b.weaponDamage[modules.M.name]>0);
 assert.equal(b.stun,0);assert.equal(b.heat,0);assert.equal(b.weaponDamage[modules.X.name],undefined);
 const q=duel('X00',stock,8);q.a.guard=true;q.a.guardTime=.5;
 q.sim.damage(q.b,q.a,110,'slash',centerOf(q.a));q.a.guard=false;
 q.sim.damage(q.b,q.a,110,'bolt',centerOf(q.a));assert.equal(q.m.phase,'')
});
test('Y waits four undamaged seconds, resets on hit, then respects cooldown',()=>{
 const {a,b,sim,m}=duel('Y00');
 a.hp=Math.floor(.55*a.max);go(sim,3.7);sim.damage(b,a,65,'bolt',centerOf(a));
 const hp=a.hp;go(sim,3.9);assert.equal(a.hp,hp);
 go(sim,.35);assert.equal(a.hp,hp+220);assert.ok(m.cd>0);
 go(sim,5);assert.equal(a.hp,hp+220)
});
test('Z covers the blind spot without aiming through walls or shooting allies',()=>{
 const {a,b,sim,m}=duel('Z00',stock,32);
 sim.spawn(0,0,6,0,true);
 const c=sim.spawn(1,1,0,-12,true);
 sim.cover=[wall(-6)];go(sim,.4);assert.equal(m.cd,0);
 sim.cover=[];go(sim,.45);assert.ok(c.received>0&&m.cd>0);
 assert.equal(a.target,b);assert.equal(b.received,0);assert.equal(c.stun,0)
});
test('room synchronizes automatic fire and its cooldown without any aux input',()=>{
 const rooms=new Rooms(),kit='VYZ';
 const {code}=rooms.change('a','create',{capacity:2,map:1,unit:3,kit}).room;
 rooms.change('b','join',{unit:3,code,kit:'QTU'});
 for(const name of ['a','b'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('a','start',{code});const {sim}=rooms.rooms.get(code);sim.cd=0;sim.cover=[];
 sim.actors[0].p.set(0,0,0);sim.actors[1].p.set(0,0,10);
 for(let i=0;i<35;i++)rooms.step();
 const data=JSON.parse(JSON.stringify(rooms.sync('b',{code,after:0})));
 const client=new Battle({online:true,slot:3,enemy:3,map:1});
 applyFrame(client,data,2,true);
 assert.equal(client.actors[0].rack.code,kit);
 assert.ok(client.actors[0].rack.cells[2].cd>0);
 assert.equal(client.actors[1].rack.code,'QTU');assert.ok(client.actors[1].received>0);
 assert.ok(data.events.some(e=>e.type==='aux'&&e.id==='Z'))
});
