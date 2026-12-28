import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V,PI,units} from '../src/common.js';
import {Armada,ARMADA} from '../src/armada.js';
import {Battle,centerOf} from '../src/battle.js';
import {dragonAction} from '../src/dragon.js';
import {at,anchor,GENERATOR,BATTERY,ENGINE,HULL,DOCK,REACTOR,active} from '../src/warfleet.js';
import {applyFrame,smoothFrame} from '../src/online.js';
import {snapshot,pack} from '../src/protocol/snapshot.js';
import {Rooms} from '../server/matches.mjs';

const dt=1/120;
function war(config={}){
   const sim=new Armada({slot:3,enemy:6,ally:2,other:1,...config},518);
   const a=sim.player,f=sim.fleet,home=f.flag(0),enemy=f.flag(1);
   sim.cd=0;
   return {sim,a,f,home,enemy}
}
function run(sim,n,cmd={}){
   const first=sim.drain();
   for(let i=0;i<n&&!sim.result;i++)sim.step(dt,cmd,{1:cmd,2:{},3:{},4:{}});
   return first.concat(sim.drain())
}
function hit(sim,a,u,section,n=680){
   const b=u.ports[section];
   return sim.damage(a,b,n,'bolt',centerOf(b))
}
function clearEscorts(sim,team=1){
   const f=sim.fleet;
   for(const u of f.ships)if(u.team===team&&!u.flag&&active(u))f.strike(sim,u.ports[HULL],99999,u.p);
   assert.equal(f.guards(f.flag(team)),0)
}
test('fleet sky is stable for a match and shared by pilots and CPU spectators',()=>{
   for(const seed of [0,1,518,519,0x7fffffff]){
      const pilot=new Armada({},seed),watch=new Armada({watch:'fleet'},seed);
      assert.equal(pilot.earthOrbit,seed%2===0);
      assert.equal(watch.orbitName,pilot.orbitName);
      assert.equal(watch.watching,true);
      pilot.cd=0;run(pilot,12);
      assert.equal(pilot.earthOrbit,watch.earthOrbit)
   }
   assert.equal(new Battle({map:3},518).earthOrbit,undefined)
});
test('dedicated theatre leaves orbital duels intact and puts both fleets inside the play space',()=>{
   const duel=new Battle({map:3});assert.equal(duel.mode,0);assert.ok(!duel.armada);
   const {sim,a,f}=war({map:0,mode:2});
   assert.equal(sim.mode,ARMADA);assert.equal(sim.cfg.map,3);
   assert.equal(f.ships.length,16);assert.equal(f.units.length,88);
   for(const t of [0,1]){
      assert.equal(f.count(t),8);assert.equal(f.links(t).length,2);assert.ok(f.flag(t).flag);
      assert.equal(f.units.filter(u=>!u.ship&&u.team===t).length,36);
   }
   assert.equal(f.ships.filter(u=>u.flag).length,2);
   assert.ok(f.ships.every(u=>Math.abs(u.p.z)<sim.edge));
   a.p.set(1000,0,500);sim.constrain(a);assert.equal(a.p.z,sim.edge);
   const ship=f.flag(1);a.p.copy(ship.p);sim.constrain(a);assert.ok(centerOf(a).distanceTo(ship.p)>8)
});
test('both fleets double escort hulls only, including relays and dock targeting',()=>{
   const {sim,f}=war();
   const hulls=[16400,4626,5644,5018,4860,6116,5096,6428];
   for(const u of f.ships){
      const expected=hulls[u.index>>1];
      assert.equal(u.hp,expected);
      assert.equal(u.max,expected);
      assert.deepEqual(u.ports.map(p=>p.max),u.flag?
         [5500,1920,1520,expected,3910,expected]:[480,500,440,expected,690,expected]);
      if(u.flag)continue;
      f.strike(sim,u.ports[HULL],480+expected/2,u.p);
      assert.equal(u.hp,expected/2);assert.ok(active(u));
      assert.equal(u.ports[DOCK].hp,u.hp);assert.equal(u.ports[HULL].hp,u.hp)
   }
   for(const team of [0,1])assert.equal(f.guards(f.flag(team)),7)
});
test('orders, section, home and switch keys select real live targets',()=>{
   const {sim,a,f,enemy,home}=war();
   run(sim,1,{order:true});assert.equal(a.target,enemy.ports[GENERATOR]);
   run(sim,1,{part:true});assert.equal(a.target,enemy.ports[BATTERY]);
   run(sim,1,{part:true});assert.equal(a.target,enemy.ports[ENGINE]);
   const decoy=sim.actors[3];decoy.p.copy(a.p).add(V(0,0,12));
   run(sim,1,{order:true});assert.ok(sim.actors.includes(a.target)&&a.target.ace);
   run(sim,1,{order:true});assert.ok(f.links(1).some(u=>u.index===a.target.shipId));
   run(sim,1,{home:true});assert.equal(a.target,home.ports[DOCK]);
   const shots=a.shots;
   run(sim,21,{fire:true,sub:true,ult:true});assert.equal(a.shots,shots);
   run(sim,1,{lock:true});assert.equal(a.target.team,1)
});
test('fleet order and part in one poll act on the new target and never replay after a return lock',()=>{
   for(const freeze of [0,4*dt]){
      const {sim,a,enemy}=war(),attacker=sim.actors[3];
      a.hitStop=freeze;
      run(sim,1,{order:true,part:true});
      assert.equal(a.target,enemy.ports[BATTERY]);
      assert.ok(sim.damage(attacker,a,20,'bolt',centerOf(a)));
      run(sim,1,{lock:true,order:true,part:true});
      assert.equal(a.target,attacker);
      assert.equal(a.focus,0);
      run(sim,8);
      assert.equal(a.target,attacker);
      assert.equal(a.focus,0);
      assert.equal(a.order,0)
   }
});
test('actual segment collision selects external station, stern approach and intervening escort',()=>{
   const {sim,enemy:u}=war();
   const atPort=(id,from)=>sim.collide(from,anchor(u,id),0,.22).target;
   assert.equal(atPort(GENERATOR,at(u,0,22,62)),u.ports[GENERATOR]);
   assert.equal(atPort(BATTERY,at(u,0,19,6)),u.ports[BATTERY]);
   assert.equal(atPort(ENGINE,at(u,0,2,-59)),u.ports[ENGINE]);
   assert.equal(atPort(ENGINE,at(u,0,2,61)),u.ports[HULL]);
   assert.equal(sim.collide(at(u,0,2,-66),at(u,0,2,-36),1,.12).target,null);
   assert.notEqual(atPort(REACTOR,at(u,18.9,20,-8)),u.ports[REACTOR]);
   u.open=true;assert.equal(atPort(REACTOR,at(u,18.9,20,-8)),u.ports[REACTOR])
});
test('projectiles and pilots respect both mirrored deck and hangar contours',()=>{
   const {sim,a,home,enemy}=war();
   for(const u of [home,enemy])for(const [x,y,z] of [[18.9,4.63,3],[-17.5,2.93,6]]){
      const mid=at(u,x,y,z);
      const hit=sim.collide(at(u,x,26,z),mid,1-u.team,.2);
      assert.equal(hit.target,u.ports[HULL]);
      a.p.copy(mid).y-=4.1;
      sim.constrain(a);
      assert.ok(centerOf(a).distanceTo(mid)>5)
   }
});
test('all seven escort hulls guard each flagship independently, including both relays',()=>{
   for(const team of [0,1]){
      const {sim,f}=war(),a=sim.actors[1-team],flag=f.flag(team);
      const snapshot=()=>[flag.hp,...flag.ports.map(p=>p.hp)];
      const before=snapshot(),dealt=a.shipDamage,gauge=a.gauge;
      assert.equal(f.guards(flag),7);
      flag.open=true;
      for(const b of flag.ports){
         for(const kind of ['slash','bolt','fireSupport','ult']){
            assert.equal(sim.damage(a,b,999999,kind,b.p,false,null,true),false)
         }
         assert.equal(f.strike(sim,b,999999,b.p),0)
      }
      assert.deepEqual(snapshot(),before);assert.equal(a.shipDamage,dealt);assert.equal(a.gauge,gauge);
      for(const u of f.links(team))hit(sim,a,u,GENERATOR,840);
      assert.equal(f.links(team).length,0);assert.equal(f.guards(flag),7);
      assert.deepEqual(snapshot(),before);
      const escorts=f.ships.filter(u=>u.team===team&&!u.flag).sort((a,b)=>Number(a.relay)-Number(b.relay));
      for(const [i,u] of escorts.entries()){
         assert.equal(hit(sim,a,flag,HULL,999999),false);
         hit(sim,a,u,HULL,999999);
         assert.equal(f.guards(flag),6-i);
         assert.deepEqual(snapshot(),before)
      }
      assert.equal(sim.drain().filter(e=>e.type==='flagExposed'&&e.ship===flag.index).length,1);
      assert.equal(f.guards(f.flag(1-team)),7);
      assert.ok(hit(sim,a,flag,GENERATOR,450));
      assert.ok(flag.ports[GENERATOR].hp<before[1]);assert.equal(flag.hp,flag.max)
   }
});
test('protected flag cannot be boarded or spend a support salvo, even with an offline generator',()=>{
   const {sim,a,home,enemy}=war();
   enemy.ports[GENERATOR].hp=0;
   a.p.copy(at(enemy,20,11,24));a.target=enemy.ports[HULL];
   run(sim,12,{board:true,salvo:true});
   assert.equal(a.deck,-1);assert.equal(home.salvo,0);assert.equal(enemy.hp,enemy.max)
});
test('shield, gun damage and engine damage have separate consequences after escorts sink',()=>{
   const {sim,a,f,enemy,home}=war();clearEscorts(sim);
   const shield=enemy.ports[GENERATOR],capacity=shield.hp;
   hit(sim,a,enemy,BATTERY,450);
   assert.ok(shield.hp<capacity);
   assert.equal(enemy.hp,enemy.max);assert.equal(enemy.ports[BATTERY].hp,enemy.ports[BATTERY].max);
   hit(sim,a,enemy,GENERATOR,2500);assert.equal(shield.hp,0);
   hit(sim,a,enemy,ENGINE,1510);
   const p=enemy.p.clone(),q=home.p.clone();
   run(sim,112);assert.equal(enemy.p.distanceTo(p),0);assert.ok(home.p.distanceTo(q)>.1);
   assert.ok(!enemy.dead&&enemy.ports[BATTERY].hp);
   const before=f.rounds.length;f.launch(sim,enemy,home);
   assert.equal(f.rounds.length,before+1);
   hit(sim,a,enemy,BATTERY,1800);f.launch(sim,enemy,home);assert.equal(f.rounds.length,before+1);
   assert.equal(enemy.ports[BATTERY].hp,0);assert.equal(enemy.ports[ENGINE].hp,0);
   assert.ok(!enemy.dead)
});
test('flagship support sends three timed shots and cooldown is shared',()=>{
   const {sim,a,home,enemy}=war();
   clearEscorts(sim);sim.lock(a,enemy.ports[GENERATOR]);const before=enemy.ports[0].hp;
   const first=run(sim,1,{salvo:true});assert.equal(first.filter(e=>e.type==='order').length,1);
   assert.equal(enemy.ports[0].hp,before);assert.ok(home.salvo>21);
   const events=run(sim,275,{salvo:true});
   assert.equal(events.filter(e=>e.type==='broadside'&&e.assist).length,3);
   assert.equal(events.filter(e=>e.type==='order').length,0);
   assert.ok(a.weaponDamage['旗舰火力支援']>0);
   home.salvo=0;home.ports[BATTERY].hp=0;
   assert.equal(run(sim,3,{salvo:true}).filter(e=>e.type==='order').length,0)
});
test('fleet fire actually strikes pilots but its forecast can be dodged or blocked',()=>{
   const trial=(how)=>{
      const {sim,a,f,enemy}=war();a.p.copy(at(enemy,0,14,70));a.yaw=0;
      f.launch(sim,enemy,a);
      const r=f.rounds.at(-1);assert.equal(r.threat,a.key);
      if(how==='escape')a.p.x+=20;
      if(how==='guard'){a.guard=true;a.guardTime=.31}
      f.resolve(sim,r);return a.max-a.hp
   };
   assert.ok(trial('hit')>0);assert.equal(trial('escape'),0);assert.ok(trial('guard')<trial('hit'))
});
test('interceptors leave patrol in pairs at most, telegraph, and return to the same lane on both clients',()=>{
   const {sim,a,f}=war();
   sim.cd=2;
   run(sim,120);
   assert.ok(!f.fighters.some(u=>u.run)&&!f.rounds.some(r=>r.pilot));
   sim.cd=0;sim.t=2;
   const pilots=sim.actors;
   const close=f.fighters.filter(u=>u.team===1).sort((u,v)=>u.p.distanceTo(a.p)-v.p.distanceTo(a.p));
   pilots[2].p.set(310,0,310);
   for(const u of f.units){u.aim=null;u.cool=20}
   for(const u of close.slice(0,5))u.cool=.5;
   run(sim,1);
   const pair=f.fighters.filter(u=>u.run?.key===a.key);
   assert.equal(pair.length,2);
   for(const u of pair)assert.equal(u.aim,a);
   const view=new Armada(sim.cfg,1234);
   const sync=()=>applyFrame(view,JSON.parse(JSON.stringify({state:snapshot(sim),events:[]})),2,true);
   run(sim,55);sync();
   const u=pair[0],copy=view.fleet.units[u.index];
   assert.equal(copy.aim,view.actors[0]);assert.equal(copy.team,0);
   assert.ok(copy.p.distanceTo(u.p)<1e-5&&copy.v.distanceTo(u.v)<1e-5);
   const lane=new Armada(sim.cfg,f.seed).fleet;
   for(const ship of lane.ships)ship.progress=f.ships[ship.index].progress;
   lane.advance(f.time);
   assert.ok(lane.units[u.index].p.distanceTo(u.p)>1);
   const lost=f.losses[1];f.hit(sim,u,a);
   assert.equal(u.run,null);assert.equal(u.aim,null);
   assert.equal(f.losses[1],lost+1);
   run(sim,39);sync();
   assert.ok(!f.rounds.some(r=>r.source===u));
   assert.ok(view.fleet.rounds.some(r=>r.threat===a.key));
   for(const q of f.fighters)q.cool=20;
   run(sim,250);sync();
   assert.ok(!pair[1].run&&!view.fleet.units[pair[1].index].run)
});
test('a patrol shot can be guarded or dodged and never staggers, steals a combo or damages parts',()=>{
   function trial(defense){
      const {sim,a,f}=war({slot:0}),u=f.fighters.find(q=>q.team===1);
      for(const q of f.units)q.cool=30;
      a.p.set(310,34,185);a.yaw=0;a.inv=0;
      u.p.copy(centerOf(a));u.p.z+=42;
      const h=a.act={kind:'slash'},string=a.string={count:2};
      if(defense==='guard'){a.guard=true;a.guardTime=.31}
      f.launch(sim,u,a);
      const r=f.rounds.at(-1);
      assert.equal(r.threat,a.key);assert.equal(sim.incoming(a).label,'量产机');
      if(defense==='dodge')a.p.x-=17;
      if(defense==='inv')a.inv=.8;
      const hp=a.hp,wear=[...a.wear];
      for(let i=0;i<65;i++)f.step(sim,dt);
      assert.equal(a.stun,0);assert.equal(a.heat,0);
      assert.equal(a.act,h);assert.equal(a.string,string);assert.deepEqual([...a.wear],wear);
      if(!defense){
         const hits=sim.drain().filter(e=>e.type==='damage'&&e.b===a);
         assert.equal(hits.length,1);assert.equal(hits[0].kind,'escort');
         const packet={state:snapshot(sim),events:pack(hits)};
         const view=new Armada(sim.cfg,9);
         const [hit]=applyFrame(view,JSON.parse(JSON.stringify(packet)),2,true);
         assert.equal(hit.a,view.fleet.units[u.index].gun);assert.equal(hit.a.team,0);
         assert.equal(hit.b,view.actors[0]);assert.equal(hit.b.hp,a.hp)
      }
      return hp-a.hp
   }
   const direct=trial(),guarded=trial('guard');
   assert.ok(direct>guarded&&guarded>0);
   assert.equal(trial('dodge'),0);assert.equal(trial('inv'),0)
});
test('a live funnel barrier intercepts a fighter salvo on the shield before it reaches the pilot',()=>{
   const {sim,a,f}=war({slot:3});
   for(const u of f.units)u.cool=20;
   a.p.set(310,34,185);a.yaw=0;
   run(sim,1); // settle docked funnels at the pilot's new location
   run(sim,1,{sub:true,block:true});run(sim,45);
   assert.ok(a.field&&a.planes.length);
   const u=f.fighters.find(q=>q.team===1);
   u.p.copy(centerOf(a));u.p.z+=42;
   const bank=a.bank;
   f.launch(sim,u,a);
   for(let i=0;i<65;i++)f.step(sim,dt);
   const block=sim.drain().find(e=>e.type==='intercept'&&e.a===a);
   assert.ok(block&&block.pos.distanceTo(centerOf(a))>4);
   assert.equal(a.hp,a.max);assert.ok(a.bank<bank)
});
test('a hostile suit crossing a ship or wingman tracer takes one hit, friendly suits do not intercept',()=>{
   for(const ship of [false,true]){
      const {sim,a,f}=war({slot:0});
      for(const u of f.units)u.cool=20;
      const gun=f.units.find(u=>u.team===1&&u.ship===ship&&!u.flag);
      const ally=sim.actors[1],target=sim.actors[2];
      gun.p.set(310,38.1-(ship?9.2*gun.size:0),230+(ship?24*gun.size:0));
      ally.p.set(310,34,218);a.p.set(310,34,186);target.p.set(310,34,140);
      f.launch(sim,gun,target);
      const r=f.rounds.at(-1);
      assert.equal(r.threat,target.key);
      f.step(sim,r.travel*.62);
      assert.ok(!f.rounds.includes(r)&&a.hp<a.max);
      const hp=a.hp;f.step(sim,r.travel);
      assert.equal(a.hp,hp);assert.equal(target.hp,target.max);assert.equal(ally.hp,ally.max)
   }
});
test('a home hull screens aimed patrol fire, and an invulnerable flagship cannot take the overrun',()=>{
   const {sim,a,f,home}=war();
   const u=f.fighters.find(q=>q.team===1);
   u.p.copy(at(home,47,0,0));
   a.p.copy(at(home,-47,0,0));a.p.y-=4.1;
   f.launch(sim,u,a);
   const r=f.rounds.at(-1),hp=home.hp;
   assert.equal(r.target.shipId,home.index);assert.ok(!r.threat);
   f.resolve(sim,r);assert.equal(a.hp,a.max);assert.equal(home.hp,hp)
});
test('a pilot cannot take endpoint splash through a hull that moved into the shot after launch',()=>{
   const {sim,a,f,home}=war();
   const u=f.fighters.find(q=>q.team===1);
   a.p.copy(at(home,-47,0,0));a.p.y-=4.1;
   u.p.copy(at(home,47,0,0));
   home.p.y+=75;
   f.launch(sim,u,a);
   const r=f.rounds.at(-1);
   assert.equal(r.pilot,a);
   home.p.y-=75;
   f.resolve(sim,r);
   assert.equal(a.hp,a.max)
});
test('a dragon pilot clears light units in the actual ice cone or awakened spin without changing lock',()=>{
   const {sim,a,f,enemy}=war({slot:10});
   const [front,behind,far]=f.fighters.filter(q=>q.team!==a.team);
   const ally=f.fighters.find(q=>q.team===a.team);
   const lock=a.target;
   a.p.set(304,42,285);a.yaw=0;
   front.p.set(309,46,300);behind.p.set(304,46,269);
   far.p.set(304,46,325);ally.p.copy(front.p);
   const sweep=dragon=>dragonAction(sim,a,{kind:'dragon',dragon,t:.4,tick:0,len:.81,target:lock});
   sweep(3);
   assert.ok(front.dead&&!behind.dead&&!far.dead&&!ally.dead);
   a.awake=12;sweep(6);
   assert.ok(behind.dead&&!far.dead&&!ally.dead);
   assert.equal(a.target,lock);
   assert.equal(a.escortKills,2);
   a.p.copy(at(enemy,0,0,0));a.p.z-=34;a.p.y-=4.2;
   far.p.copy(enemy.p);
   a.awake=0;sweep(3);
   assert.ok(!far.dead)
});
test('hostile deck is locked before shield collapse, tracks ship, and permits a real reactor kill',()=>{
   const {sim,a,f,enemy}=war();
   a.p.copy(at(enemy,20,11,24));a.target=enemy.ports[GENERATOR];
   run(sim,12,{board:true});assert.equal(a.deck,-1);
   clearEscorts(sim);hit(sim,a,enemy,GENERATOR,3000);assert.equal(enemy.ports[0].hp,0);assert.ok(enemy.hp>11000);
   run(sim,98,{board:true});assert.equal(a.deck,1);assert.equal(a.latch,1);
   assert.equal(a.target,enemy.ports[REACTOR]);assert.equal(a.airborne,false);
   const gap=a.p.y-enemy.p.y;run(sim,36);assert.ok(Math.abs(a.p.y-enemy.p.y-gap)<.01);
   const b=enemy.ports[REACTOR],old=b.hp;
   run(sim,75,{fire:true});assert.ok(b.hp<old);assert.equal(sim.result,null);
   const events=run(sim,1400,{fire:true,melee:true,z:1});
   assert.equal(sim.result?.winner,0);assert.equal(sim.result.sinking,1);assert.equal(a.breaches,1);
   assert.equal(f.count(1),0);assert.ok(events.some(e=>e.type==='sunk'&&e.core));
   assert.ok(a.weaponDamage['反应堆殉爆']>0)
});
test('boarding can be aborted and the core shutters close again',()=>{
   const {sim,a,enemy}=war();clearEscorts(sim);hit(sim,a,enemy,GENERATOR,7800);
   a.p.copy(at(enemy,20,11,24));a.target=enemy.ports[HULL];
   run(sim,124,{board:true});assert.equal(a.deck,1);assert.ok(enemy.open);
   run(sim,1,{up:true});assert.equal(a.deck,-1);assert.equal(enemy.open,false);
   assert.equal(hit(sim,a,enemy,REACTOR),false)
});
test('multiple detonations preserve per-weapon totals and escorts never respawn',()=>{
   const {sim,a,f}=war();
   const victims=f.ships.filter(q=>!q.flag&&q.team).slice(0,2);
   const sum=()=>Object.values(a.weaponDamage).reduce((s,n)=>s+n,0);
   for(const u of victims){
      sim.fleet.strike(sim,u.ports[GENERATOR],u.ports[0].hp,anchor(u,0),a);u.open=true;
      hit(sim,a,u,REACTOR,900);assert.ok(!active(u));assert.equal(sum(),a.dealt)
   }
   assert.equal(a.breaches,2);assert.equal(a.sunk,2);
   run(sim,1200);assert.ok(victims.every(u=>u.dead));
   assert.ok(!sim.result);assert.equal(a.dealt,sum())
});
test('return to home flagship supports repairs, not remote resupply or free repeat healing',()=>{
   const {sim,a,home}=war();
   a.hp=1000;a.wear[0]=1000;a.mag=1;
   run(sim,170,{home:false,board:true});assert.equal(a.hp,1000);
   a.p.copy(at(home,22,15,20));sim.lock(a,home.ports[DOCK]);
   run(sim,72,{board:true});assert.equal(a.repairs,0);
   run(sim,115,{board:true});assert.equal(a.repairs,1);assert.ok(a.hp>1000);
   assert.equal(a.wear[0],0);assert.equal(a.mag,a.st.mag);assert.equal(a.sprint,1);
   run(sim,181,{board:true});assert.equal(a.repairs,1)
});
test('aces intercept intruders, pilot deaths relaunch and timeout compares flagship integrity',()=>{
   const {sim,a,enemy}=war();a.p.copy(at(enemy,22,14,37));
   const ace=sim.actors.find(b=>b.team&&b.ace);sim.taskAI(ace);assert.equal(ace.target,a);
   sim.damage(ace,a,99999,'bolt',centerOf(a));assert.ok(a.dead);assert.equal(a.respawn,15);
   run(sim,1799);assert.ok(a.dead&&a.respawn>0);
   run(sim,2);assert.ok(!a.dead);assert.ok(!sim.result);
   enemy.hp-=100;sim.timeLeft=dt;run(sim,1);
   assert.ok(sim.result.timeout);assert.equal(sim.result.win,true);assert.equal(sim.result.sinking,null)
});
test('an AI raider can board a breached home ship and is the priority for an intercept order',()=>{
   const {sim,a,home}=war();
   const raider=sim.actors[3];
   clearEscorts(sim,0);home.ports[GENERATOR].hp=0;
   raider.p.copy(at(home,14,11,54));sim.taskAI(raider);
   const defend={1:{},2:{},3:{}};
   const advance=()=>{sim.step(dt,{},defend);sim.drain()};
   advance();assert.equal(raider.deck,home.index);
   a.order=0;sim.changeOrder(a);assert.equal(a.target,raider);
   sim.taskAI(sim.actors[2]);assert.equal(sim.actors[2].target,raider);
   for(let i=0;i<120*14&&!sim.result;i++)advance();
   assert.equal(raider.breaches,1);assert.equal(sim.result.sinking,home.index);assert.equal(sim.result.winner,1)
});
test('patrol arcs clear hulls and stay in sync on both clients',()=>{
   const {f}=war(),guest=new Armada({},72).fleet;
   let approaches=0;
   for(let t=0;t<80;t+=.4){
      for(const u of f.ships)u.progress=t;
      f.time=t;f.advance(t);guest.receive(f.snapshot(),1);
      for(const q of f.units.slice(16)){
         const shadow=guest.units[q.index];
         assert.ok(shadow.p.distanceTo(q.p)<1e-5);assert.equal(q.size,shadow.size);
         for(const u of f.ships){
            const dx=Math.abs(q.p.x-u.p.x)/u.size,dz=Math.abs(q.p.z-u.p.z)/u.size;
            if(dx>17||dz>41)continue;
            const dy=(q.p.y-u.p.y)/u.size;
            assert.ok(dy>15||dy< -9);approaches++
         }
      }
   }
   assert.ok(approaches>10)
});
test('unattended fleets damage each other, casualties and commander loss end a match',()=>{
   const {sim,a,f,home}=war();
   for(let i=0;i<120*180&&!sim.result;i++){sim.step(dt);sim.drain()}
   assert.ok(f.losses[0]+f.losses[1]>0);assert.ok(a.received>0);
   assert.ok(sim.result&&!sim.result.timeout);assert.equal(home.hp,0);assert.equal(sim.result.winner,1)
});
for(let id=0;id<units.length;id++)test(units[id].name+' primary, melee and specials can target a warship without moving it',()=>{
   const {sim,a,enemy}=war({slot:id});clearEscorts(sim);
   a.p.copy(at(enemy,0,5,74));a.target=enemy.ports[0];a.yaw=0;
   const start=enemy.p.clone();
   run(sim,101,{fire:true});assert.ok(a.shipDamage>0,'primary missed');
   const prev=a.shipDamage;
   a.gauge=100;run(sim,1,{ult:true});run(sim,483,{sub:true,subHeld:true});
   assert.ok(a.shipDamage>=prev);assert.ok(enemy.p.distanceTo(start)<15);
   assert.ok(sim.actors.every(q=>Number.isFinite(q.p.length()+q.energy+q.hp)));
   assert.equal(a.dealt,Object.values(a.weaponDamage).reduce((n,v)=>n+v,0))
});
for(const capacity of [2,4,6,8,10,12,14,16])test('network fleet perspective, devices, relaunch and server verdict in '+capacity+' seats',()=>{
   const rooms=new Rooms(()=>1000),names=['alpha','beta','gamma','delta','echo','foxtrot','golf','hotel',...Array.from({length:8},(_,i)=>'crew'+i)].slice(0,capacity);
   assert.throws(()=>rooms.change('alpha','create',{unit:0,capacity,map:2,armada:true}),/轨道/);
   const {room:{code}}=rooms.change('alpha','create',{unit:3,map:3,armada:true,capacity});
   for(const name of names.slice(1))rooms.change(name,'join',{unit:6,code});
   for(const name of names)rooms.change(name,'ready',{code,ready:true});
   rooms.change('alpha','start',{code});
   const sim=rooms.rooms.get(code).sim;sim.cd=0;
   assert.equal(sim.mode,ARMADA);assert.equal(sim.actors.length,capacity===16?16:capacity+2);
   assert.equal(sim.actors.filter(q=>q.isPlayer).length,capacity);
   assert.ok(sim.actors.every(q=>q.target&&!q.target.port));
   const target=sim.objective(sim.player);
   sim.lock(sim.player,target);
   const shield=target.hp;
   rooms.sync('alpha',{code,input:{salvo:true}});
   rooms.sync('beta',{code,input:{order:true,part:true}});
   for(let i=0;i<282;i++)rooms.step();
   const packet=name=>JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0})));
   const state=packet('beta'),view=new Armada(sim.cfg,sim.fleet.seed^1);
   assert.notEqual(view.earthOrbit,sim.earthOrbit);
   const events=applyFrame(view,state,2,true);
   assert.equal(view.earthOrbit,sim.earthOrbit);
   assert.equal(view.player.team,0);assert.equal(view.fleet.flag(0).index,1);
   assert.ok(target.hp<shield);
   assert.equal(view.actors[0].target,view.fleet.ships[target.shipId].ports[target.hp?GENERATOR:BATTERY]);
   assert.equal(view.player.target.section,BATTERY);
   assert.equal(view.actors[0].target.hp,sim.actors[0].target.hp);
   assert.ok(events.some(e=>e.type==='navalHit'&&e.b?.port&&e.a?.key===1));
   assert.ok(view.fleet.flag(1).salvo>0);
   const p=view.actors[0].target;applyFrame(view,state,2,false);smoothFrame(view,.05);
   assert.equal(view.actors[0].target,p);
   const h=sim.fleet.flag(1);
   assert.equal(view.fleet.guards(view.fleet.flag(0)),7);
   assert.equal(hit(sim,sim.player,h,HULL,999999),false);assert.equal(sim.result,null);
   clearEscorts(sim);rooms.step();
   applyFrame(view,packet('beta'),2,true);
   assert.equal(view.fleet.guards(view.fleet.flag(0)),0);
   assert.equal(view.fleet.guards(view.fleet.flag(1)),7);
   hit(sim,sim.player,h,HULL,999999);rooms.step();
   for(const [i,name] of names.entries()){
      const out=packet(name).result;
      assert.equal(out.sinking,1);assert.equal(out.win,i%2===0);
      assert.equal(out.armada.sunk,i===0?1:0);assert.equal(out.weapons.reduce((n,w)=>n+w.damage,0),out.damage)
   }
});

test('fleet exhibition launches four autonomous pilots on the orbital map',()=>{
 const s=new Armada({watch:'fleet',slot:0,enemy:1,ally:2,other:3},123);
 assert.ok(s.watching&&s.bots.length===4&&s.cfg.map===3);
 assert.deepEqual(s.actors.map(a=>a.badge),['A1','B1','A2','B2']);
 assert.ok(s.actors.every(a=>!a.isPlayer&&a.target))
});
test('scaled hulls leave flight and docking clearance for both fleets throughout patrol',()=>{
   const {sim,f}=war();
   for(let t=0;t<=300;t+=.5){
      for(const u of f.ships)u.progress=t;
      f.advance(t);
      for(const u of f.ships){
         const length=100.5*u.size/8.03;
         assert.ok(length>=(u.flag?23:u.relay?13.8:10.9));
         assert.ok(Math.abs(u.p.z)+55*u.size<sim.edge);
         assert.ok(Math.abs(u.p.x)+26*u.size<sim.edge);
         for(const b of u.ports)assert.ok(b.p.y<67);
         for(const v of f.ships)if(v.index>u.index){
            const width=26*(u.size+v.size),span=55*(u.size+v.size);
            assert.ok(Math.abs(u.p.x-v.p.x)>width||Math.abs(u.p.z-v.p.z)>span,
              'overlap '+u.index+'/'+v.index+' at '+t)
         }
      }
   }
});
test('late damage and movement never take a live fleet lock away; Tab can return one hit even in contact freeze',()=>{
   const {sim,a,f}=war(),[,shooter,,last]=sim.actors;
   const u=sim.nearestWing(a),part=u.ports[ENGINE];
   sim.lock(a,part);
   shooter.p.copy(a.p).add(V(0,0,10));
   last.p.copy(a.p).add(V(-90,10,-125));
   assert.ok(sim.damage(shooter,a,50,'bolt',centerOf(a)));
   assert.ok(sim.damage(last,a,50,'bolt',centerOf(a)));
   assert.equal(sim.counterTarget(a),last);
   const patrol=f.fighters.find(q=>q.team===1);
   assert.ok(sim.damage(f.flag(1).ports[BATTERY],a,15,'naval',centerOf(a)));
   assert.ok(sim.damage(patrol.gun,a,15,'escort',centerOf(a)));
   sim.findTarget(a);
   assert.equal(a.target,part);
   assert.equal(sim.counterTarget(a),last);
   a.hitStop=dt*3;
   run(sim,1,{lock:true});
   assert.equal(a.target,last);
   run(sim,5);
   assert.equal(a.target,last,'no duplicate press after the freeze');
   assert.equal(sim.counterTarget(a),null);
   run(sim,1,{lock:true});
   const next=a.target;
   assert.notEqual(next,last);
   sim.damage(last,a,20,'bolt',centerOf(a));
   assert.equal(sim.counterTarget(a),null,'one ongoing burst cannot trap the user in a loop');
   assert.equal(a.target,next);
   sim.damage(shooter,a,20,'bolt',centerOf(a));
   assert.equal(sim.counterTarget(a),shooter===next?null:shooter);
});
test('misses, old hits, dead attackers and a new sortie never trigger a return lock',()=>{
   const {sim,a}=war(),enemy=sim.actors[1];
   sim.lock(a,sim.objective(a));
   a.inv=1;
   assert.equal(sim.damage(enemy,a,100,'bolt',centerOf(a)),false);
   assert.equal(sim.counterTarget(a),null);
   a.inv=0;sim.damage(enemy,a,20,'bolt',centerOf(a));
   assert.equal(sim.counterTarget(a),enemy);
   sim.t+=4.01;
   assert.equal(sim.counterTarget(a),null);
   sim.damage(enemy,a,20,'bolt',centerOf(a));
   sim.damage(a,enemy,99999,'bolt',centerOf(enemy));
   assert.equal(sim.counterTarget(a),null);
   sim.respawn(a);
   assert.equal(sim.counterTarget(a),null);
   assert.ok(!(a.breakthroughUntil>sim.t))
});
test('stay on the same ship through allied shield, battery and engine kills, then acquire a different hull when sunk',()=>{
   const {sim,a,f}=war(),ally=sim.actors[2],u=sim.nearestWing(a);
   sim.lock(a,u.ports[GENERATOR]);
   a.act={target:a.target};
   for(const [from,to] of [[GENERATOR,BATTERY],[BATTERY,ENGINE],[ENGINE,HULL]]){
      const b=u.ports[from];
      f.strike(sim,b,b.hp,b.p,ally);
      assert.equal(active(b),false);
      sim.checkResult();
      assert.equal(a.target,u.ports[to]);
      assert.equal(a.act.target,a.target,'a pending strike must follow the same hull');
      assert.ok(active(a.target));
   }
   sim.section(a);assert.equal(a.target,u.ports[HULL]);
   f.strike(sim,u.ports[HULL],99999,u.p);
   sim.checkResult();
   assert.ok(active(a.target)&&a.target.port&&a.target.shipId!==u.index)
});
test('a destroyed station skips dead neighbors and never selects the sealed reactor or the dock',()=>{
   const {sim,a,f}=war(),u=sim.nearestWing(a);
   sim.lock(a,u.ports[BATTERY]);
   for(const k of [GENERATOR,ENGINE,BATTERY])f.strike(sim,u.ports[k],u.ports[k].hp,u.p);
   a.hitStop=.08;run(sim,1);
   assert.equal(a.target,u.ports[HULL]);
   sim.findTarget(a,false);assert.equal(a.target,u.ports[HULL]);
   sim.lock(a,sim.fleet.flag(a.team).ports[DOCK]);sim.findTarget(a);
   assert.equal(a.target.section,DOCK)
});
test('screened hulls resist human and AI pilots alike, until a personal kill or a local withdrawal',()=>{
   for(const kind of ['slash','bolt','fireSupport']){
      const {sim,a}=war(),[,defender,ally,second]=sim.actors,u=sim.nearestWing(a);
      const b=u.ports[GENERATOR];
      a.p.copy(b.p);ally.p.copy(b.p);
      defender.p.copy(b.p).add(V(20,0,0));second.p.copy(b.p).add(V(-25,0,0));
      const shoot=q=>{const old=b.hp;sim.damage(q,b,50,kind,b.p);return old-b.hp};
      const guarded=shoot(a);
      assert.ok(guarded>0);
      assert.equal(sim.screened(ally,u),true);
      sim.damage(a,defender,99999,'bolt',centerOf(defender));
      assert.equal(sim.screened(ally,u),true);
      assert.equal(sim.screened(a,u),false);
      const full=shoot(a);
      assert.ok(full>guarded*3);
      assert.equal(hit(sim,a,sim.fleet.flag(1),HULL,99999),false);
      sim.t+=10.01;
      assert.equal(shoot(a),guarded);
      second.p.set(350,30,-350);
      assert.equal(shoot(a),full)
   }
});
test('all wingmen intercept a close raider and take a ship objective after the opposing pilots are down',()=>{
   const {sim,a}=war(),raider=sim.actors[3];
   a.p.copy(raider.p).add(V(0,0,64));
   a.target=sim.objective(a);
   sim.taskAI(raider);assert.equal(raider.target,a);
   for(const q of sim.actors.filter(q=>!q.team))sim.damage(raider,q,99999,'bolt',centerOf(q));
   sim.taskAI(raider);
   assert.ok(raider.target.port&&raider.target.team===a.team);
   assert.equal(sim.screened(raider,sim.fleet.ships[raider.target.shipId]),false)
});
test('PVE and spectator fleet lineups handle uneven sizes and unique respawn pads',()=>{
   for(const [blue,red] of [[1,1],[1,8],[7,3],[8,8]])for(const watch of [null,'fleet']){
      const {sim}=war({blue,red,watch,red8:10,blue7:9});
      const coords=()=>new Set(sim.actors.map(a=>a.p.toArray().join(','))).size;
      assert.equal(coords(),blue+red);
      assert.equal(sim.actors.filter(a=>a.isPlayer).length,watch?0:1);
      for(const team of [0,1]){
         const pilots=sim.actors.filter(a=>a.team===team);
         assert.equal(pilots.length,team?red:blue);
         for(const [i,p] of pilots.entries()){
            assert.equal(p.flightIndex,i);
            if(watch)assert.equal(p.badge,'AB'[team]+(i+1));
            if(team&&i===7)assert.equal(p.id,10);
            if(!team&&i===6)assert.equal(p.id,9);
            assert.equal(p.target.team,1-team)
         }
      }
      for(const p of sim.actors)sim.respawn(p);
      assert.equal(coords(),blue+red);
      for(let i=0;i<60;i++){sim.step(dt);sim.drain()}
      assert.ok(sim.actors.every(p=>Number.isFinite(p.p.length())&&active(p.target)))
   }
});
