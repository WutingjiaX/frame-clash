import {units} from '../src/common.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArena} from '../server/http.mjs';
import {Rooms} from '../server/matches.mjs';
import {Battle} from '../src/battle.js';
import {applyFrame,smoothFrame} from '../src/online.js';

function staging(capacity,clock,map=0){
 const rooms=new Rooms(clock),names=['alpha','beta','gamma','delta'].slice(0,capacity);
 const {code}=rooms.change(names[0],'create',{unit:0,map,capacity}).room;
 names.slice(1).forEach((name,index)=>rooms.change(name,'join',{code,unit:[0,3,1][index]}));
 names.forEach(name=>rooms.change(name,'ready',{code,ready:true}));
 return {rooms,names,code};
}
test('Mark 42 summons synchronize to the opposing pilot without becoming players',()=>{
 const rooms=new Rooms(),pilot='iron',foe='rival';
 assert.throws(()=>rooms.change(pilot,'create',{unit:units.length,map:2,capacity:2}),/机体无效/);
 const {code}=rooms.change(pilot,'create',{unit:4,map:2,capacity:2}).room;
 rooms.change(foe,'join',{unit:4,code});for(const name of [pilot,foe])rooms.change(name,'ready',{code,ready:true});
 rooms.change(pilot,'start',{code});const {sim}=rooms.rooms.get(code);sim.cd=0;sim.actors[0].gauge=100;
 rooms.sync(pilot,{code,input:{ult:true}});for(let tick=0;tick<144;tick++)rooms.step();
 const view=new Battle(sim.cfg),packet=JSON.parse(JSON.stringify(rooms.sync(foe,{code,after:0})));
 applyFrame(view,packet,2,true);assert.equal(view.actors.length,2);assert.equal(view.drones.length,5);
 assert.ok(view.drones.every(suit=>suit.a.team===1&&suit.b===view.player&&suit.p.isVector3));
 assert.equal(view.player.hp,sim.actors[1].hp);
});
test('full ready rooms, host transfer, membership and ready gates',()=>{
 const {rooms,code}=staging(2);
 assert.throws(()=>rooms.change('alpha','create',{capacity:2,map:0,unit:0}),/退出/);
 assert.throws(()=>rooms.change('third','join',{code,unit:1}),/已满/);
 assert.throws(()=>rooms.change('beta','start',{code}),/房主/);
 assert.throws(()=>rooms.sync('third',{code}),/不在/);
 rooms.change('beta','ready',{code,ready:false});assert.throws(()=>rooms.change('alpha','start',{code}),/全员准备/);
 rooms.change('alpha','leave',{code});const info=rooms.lobby('beta').room;
 assert.equal(info.host,'beta');assert.equal(info.members[0].ready,false);
 rooms.change('beta','leave',{code});assert.equal(rooms.rooms.size,0);
});
test('four human inputs, replicated perspective, real weapon damage and per-team result',()=>{
 const {rooms,code,names}=staging(4,()=>1000);rooms.change('alpha','start',{code});
 const room=rooms.rooms.get(code),sim=room.sim;sim.brain=()=>assert.fail('no bots in PvP');
 const input=(name,cmd)=>rooms.sync(name,{code,input:cmd,after:0});
 input('alpha',{fire:true,hp:0,skip:true});input('gamma',{x:99,up:true});input('beta',{z:0});
 for(let tick=0;tick<120*6;tick++)rooms.step();
 assert.ok(sim.actors[0].dealt>0);assert.ok(sim.actors[1].received>0);assert.ok(sim.actors[2].p.y>1);assert.equal(sim.actors[3].shots,0);
 const view=new Battle(sim.cfg);const packet=JSON.parse(JSON.stringify(input('beta',{})));
 const events=applyFrame(view,packet,2,true);assert.equal(view.player.key,2);assert.equal(view.player.team,0);
 assert.equal(view.actors[0].team,1);assert.equal(view.player.target,view.actors[sim.actors[1].target.key-1]);assert.equal(view.player.hp,sim.actors[1].hp);
 assert.ok(events.some(e=>e.type==='damage'&&e.b===view.player&&e.pos.isVector3));assert.doesNotThrow(()=>view.incoming(view.player));
 applyFrame(view,packet,2,false);smoothFrame(view,.016);assert.ok(view.player.p.isVector3);
 assert.deepEqual(rooms.sync('alpha',{code,after:packet.cursor}).events,[]);
 assert.throws(()=>rooms.change('third','join',{code,unit:1}),/开战/);
 rooms.change('alpha','leave',{code});
 for(const name of names.slice(1)){const r=input(name,{}).result;assert.equal(r.win,name!=='gamma');assert.match(r.reason,/alpha/)}
});
test('short disconnect releases controls; stale players forfeit and rooms expire',()=>{
 let now=1000;const {rooms,code}=staging(2,()=>now);rooms.change('alpha','start',{code});
 rooms.sync('beta',{code,input:{fire:true,sub:true}});const room=rooms.rooms.get(code);
 now+=501;rooms.step();assert.equal(room.members[1].input.fire,undefined);
 now+=14000;assert.equal(rooms.lobby('alpha').room.phase,'playing');now+=16000;rooms.sweep();
 assert.equal(rooms.sync('alpha',{code}).result.win,true);assert.equal(rooms.byUser.has('beta'),false);
 now+=121000;rooms.sweep();assert.equal(rooms.rooms.size,0);
});
test('server resolves knockout and equal-health timeout (draw)',()=>{
 for(const draw of [true,false]){
  const {rooms,code}=staging(2,()=>0);rooms.change('alpha','start',{code});const sim=rooms.rooms.get(code).sim;
  sim.cd=0;if(draw)sim.timeLeft=.001;else rooms.sync('alpha',{code,input:{fire:true}});
  for(let tick=0;tick<120*100&&!sim.result;tick++)rooms.step();
  const a=rooms.sync('alpha',{code}).result,b=rooms.sync('beta',{code}).result;
  assert.equal(a.draw,draw);assert.equal(a.win,!draw);assert.equal(b.win,false);assert.equal(a.timeout,draw);
 }
});
test('HTTP registration, cookies, authorization, logout and account persistence after restart',async()=>{
 const dataDir=await mkdtemp(join(tmpdir(),'mecha-auth-'));let server,base;
 const boot=async()=>{server=createArena({dataDir,htmlFile:'src/index.html'});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));base=`http://127.0.0.1:${server.address().port}`};
 const stop=()=>new Promise(ok=>server.close(ok));
 const post=(path,data,cookie='',origin=base)=>fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',cookie,origin},body:JSON.stringify(data)});
 const login={name:'Pilot_一',password:'keyboard-A1'};
 try{
  await boot();assert.equal((await post('room/create',{})).status,401);
  const busy=async()=> (await (await fetch(base+'/healthz')).json()).busy;
  assert.equal(await busy(),false);
  assert.equal((await post('register',{...login,password:'123'})).status,400);
  const register=await post('register',login);assert.equal(register.status,200);
  const set=register.headers.get('set-cookie'),first=set.split(';')[0];assert.match(set,/HttpOnly/);assert.match(set,/SameSite=Strict/);
  assert.equal((await post('register',login)).status,409);
  assert.equal((await post('login',{...login,password:'invalid-one'})).status,401);
  assert.equal((await post('room/create',{unit:1,capacity:2,map:0},first,'https://example.invalid')).status,403);
  const result=await post('room/create',{unit:1,capacity:2,map:0},first);assert.equal(result.status,200);assert.equal(await busy(),true);
  const {room}=await result.json();assert.match(room.code,/^[A-F0-9]{6}$/);
  assert.equal((await post('logout',{},first)).status,200);assert.equal((await post('room/ready',{code:room.code,ready:true},first)).status,401);
  await stop();await boot();const logged=await post('login',login);assert.equal(logged.status,200);assert.equal((await logged.json()).name,login.name);
 }finally{if(server?.listening)await stop();await rm(dataDir,{recursive:true,force:true})}
});

test('lobby accepts all four arenas and rejects invalid map ids',()=>{
 for(const map of [0,1,2,3]){
   const {rooms,code}=staging(2,()=>0,map);
   assert.equal(rooms.lobby('observer').rooms[0].map,map);
   rooms.change('alpha','start',{code});
   assert.equal(!!rooms.sync('alpha',{code}).state.fleet,map===3)
 }
 for(const map of [-1,4,3.5,'3',null])assert.throws(()=>new Rooms().change('one','create',{unit:1,map,capacity:2}),/战场/)
});
for(const capacity of [2,4])test('orbital PvP synchronizes both perspectives, personal kills, reconnect and finish for '+capacity+' pilots',()=>{
 const {rooms,code,names}=staging(capacity,()=>1000,3);
 rooms.change('alpha','start',{code});
 const {sim}=rooms.rooms.get(code),fleet=sim.fleet;
 const views=names.map(()=>new Battle(sim.cfg,9));
 const read=i=>JSON.parse(JSON.stringify(rooms.sync(names[i],{code,after:0})));
 for(let i=0;i<402;i++)rooms.step();
 assert.ok(fleet.time>3&&fleet.rounds.length);
 const pilot=sim.actors[1],before=pilot.gauge;
 const victim=fleet.units.find(u=>!u.ship&&!u.dead&&u.team===0);
 fleet.hit(sim,victim,pilot);rooms.step();
 assert.ok(pilot.gauge>=before+3);
 for(const [i,v] of views.entries()){
   const packet=read(i),events=applyFrame(v,packet,i+1,true);
   assert.equal(v.fleet.time,fleet.time);
   assert.equal(v.fleet.tally,i===1?1:0);
   assert.equal(v.fleet.units[victim.index].dead,true);
   assert.equal(v.fleet.rounds.length,fleet.rounds.length);
   assert.ok(events.some(e=>e.type==='fleetKill'&&e.a===v.actors[1]));
   for(const u of v.fleet.units){
      const q=fleet.units[u.index];
      assert.equal(u.team,q.team^(i%2));assert.equal(u.size,q.size);
      assert.ok(u.p.distanceTo(q.p)<.001);assert.equal(u.hp,q.hp);
      assert.equal(u.aim?.index,q.dead?undefined:q.aim?.index)
   }
   const p=v.fleet.units[0].p.clone();smoothFrame(v,.016);
   assert.ok(v.fleet.units[0].p.distanceTo(p)>0);
   smoothFrame(v,1);assert.ok(v.fleet.time<=fleet.time+.051);
   applyFrame(v,packet,i+1,false);
   assert.equal(v.fleet.units[0].team,i%2)
 }
 for(let i=0;i<864;i++)rooms.step();
 const restored=new Battle(sim.cfg,77);
 applyFrame(restored,read(1),2,true);
 assert.equal(restored.fleet.tally,1);
 assert.equal(restored.fleet.time,fleet.time);
 assert.equal(restored.fleet.units[victim.index].hp,victim.hp);
 rooms.change('alpha','leave',{code});assert.equal(read(1).result.win,true)
});
test('both clients receive launcher recoil, exhaust direction and shell impact',()=>{
 const rooms=new Rooms(()=>0);
 const {code}=rooms.change('one','create',{unit:3,map:3,capacity:2}).room;
 rooms.change('two','join',{unit:1,code});
 for(const name of ['one','two'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('one','start',{code});
 const sim=rooms.rooms.get(code).sim;sim.cd=0;
 rooms.sync('one',{code,input:{ex:true}});
 for(let t=0;t<23;t++)rooms.step();
 for(const [i,name] of ['one','two'].entries()){
   const view=new Battle(sim.cfg),packet=JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0})));
   const events=applyFrame(view,packet,i+1,true);
   assert.ok(!events.some(e=>e.type==='auxShot'));
   assert.equal(view.actors[0].act.kind,'bazooka');assert.equal(view.actors[0].rocketTime,0);
   assert.equal(view.actors[0].act.target,view.actors[1]);assert.equal(view.shots.length,0)
 }
 rooms.step();
 for(const [i,name] of ['one','two'].entries()){
   const view=new Battle(sim.cfg);
   const packet=JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0})));
   const events=applyFrame(view,packet,i+1,true);
   const fire=events.find(e=>e.type==='auxShot'&&e.heavy);
   assert.ok(fire.dir.isVector3&&fire.a===view.actors[0]);assert.ok(fire.a.rocketTime>1);
   assert.equal(view.shots[0].a,fire.a);assert.equal(view.shots[0].gravity,0);
 }
 for(let i=0;i<100;i++)rooms.step();
 assert.equal(rooms.sync('two',{code,after:0}).events.filter(e=>e.type==='blast'&&e.kind==='shell').length,1)
});

test('network dash hold survives tap consumption, replicates and ends on release or packet loss',()=>{
 let now=1000;
 const {rooms,code}=staging(2,()=>now,3);rooms.change('alpha','start',{code});
 const room=rooms.rooms.get(code);room.sim.cd=0;
 const send=input=>rooms.sync('beta',{code,input,after:0});
 send({dash:true,dashHeld:true,x:1});
 for(let i=0;i<48;i++)rooms.step();
 const frame=send({dashHeld:false}),a=frame.state.actors[1];
 assert.ok(a.sprinting&&a.sprint<1&&!a.inv);assert.equal(frame.events.filter(e=>e.type==='dash').length,1);
 for(let i=0;i<8;i++)rooms.step();
 const b=send({dashHeld:true}).state.actors[1];assert.ok(!b.sprinting&&b.sprint>a.sprint);
 for(let i=0;i<30;i++)rooms.step();
 assert.ok(room.sim.actors[1].sprinting);now+=501;rooms.step();assert.ok(!room.sim.actors[1].sprinting)
});

test('online weapon report stays private to each pilot and survives a forfeit',()=>{
 const {rooms,code}=staging(4,()=>1000);rooms.change('alpha','start',{code});
 const sim=rooms.rooms.get(code).sim,[a,b,mate]=sim.actors;
 sim.damage(a,b,100,'drone',b.p.clone());sim.damage(mate,b,50,'shell',b.p.clone());
 const sync=name=>rooms.sync(name,{code,input:{weaponDamage:{fake:999}},after:0});
 assert.ok(sync('alpha').state.actors.every(x=>!('weaponDamage' in x)));
 const read=(name,knownDamage)=>JSON.parse(JSON.stringify(rooms.sync(name,{code,knownDamage,after:0})));
 const view=new Battle(sim.cfg),first=read('gamma',-1);
 assert.deepEqual(first.myWeapons,{'重型火箭筒':36});
 assert.deepEqual(read('alpha',0).myWeapons,{'浮游炮阵':71});
 assert.deepEqual(read('beta',-1).myWeapons,{});
 applyFrame(view,first,mate.key,true);
 assert.equal(view.player.weaponDamage['重型火箭筒'],36);
 const next=read('gamma',36);
 assert.ok(!('myWeapons' in next));
 applyFrame(view,next,mate.key,false);
 assert.deepEqual(view.player.weaponDamage,first.myWeapons);
 assert.deepEqual(read('gamma',-1).myWeapons,first.myWeapons);
 rooms.change('delta','leave',{code});
 assert.deepEqual(sync('alpha').result.weapons,[{unit:0,name:'浮游炮阵',damage:71}]);
 assert.deepEqual(sync('gamma').result.weapons,[{unit:0,name:'重型火箭筒',damage:36}]);
 assert.deepEqual(sync('beta').result.weapons,[])
});

test('office skill state, stamp target and damage survive PvP serialization',()=>{
 const unit=units.findIndex(u=>u.office),rooms=new Rooms(()=>200);
 const {code}=rooms.change('desk','create',{capacity:2,map:3,unit}).room;
 rooms.change('peer','join',{code,unit:0});
 for(const name of ['desk','peer'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('desk','start',{code});
 const sim=rooms.rooms.get(code).sim,a=sim.player;sim.cd=0;a.gauge=100;
 rooms.sync('desk',{code,input:{ult:true}});
 for(let i=0;i<47;i++)rooms.step();
 const packet=JSON.parse(JSON.stringify(rooms.sync('peer',{code,after:0}))),view=new Battle(sim.cfg);
 applyFrame(view,packet,2,true);
 assert.equal(view.zones[0].b,view.player);assert.equal(view.zones[0].kind,'stamp');assert.equal(view.actors[0].desk.version,1);
 for(let i=0;i<115;i++)rooms.step();
 rooms.change('peer','leave',{code});assert.equal(rooms.sync('desk',{code}).result.weapons[0].name,'敢为极致')
});

test('an online hold crosses the finisher and the new swings respect down protection',()=>{
 const rooms=new Rooms(()=>200);
 const {code}=rooms.change('alpha','create',{unit:3,map:0,capacity:2}).room;
 rooms.change('beta','join',{code,unit:0});
 for(const name of ['alpha','beta'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('alpha','start',{code});
 const {sim}=rooms.rooms.get(code),[a,b]=sim.actors;
 sim.cd=0;a.p.z=-20;b.p.z=a.p.z+a.st.reach;
 for(let tick=0;tick<260;tick++){
   if(tick%4===0)rooms.sync('alpha',{code,input:{melee:true,meleeTap:tick===0}});
   rooms.step()
 }
 assert.ok(a.attackNum>3&&a.act?.kind==='slash');
 assert.equal(b.max-b.hp,435);assert.ok(b.down);
 const count=a.attackNum;
 rooms.sync('alpha',{code,input:{melee:false}});
 for(let i=0;i<120;i++)rooms.step();
 assert.equal(a.attackNum,count);assert.equal(a.act,null)
});

test('a dropped connection releases held K and visual time never changes the server attack',()=>{
 let now=1010;
 const {rooms,code}=staging(2,()=>now);
 rooms.change('alpha','start',{code});
 const {sim}=rooms.rooms.get(code),[a,b]=sim.actors;sim.cd=0;
 a.p.z=0;b.p.z=7;sim.cover=[];
 const view=new Battle(sim.cfg);let cursor=0,stops=0,between=0,count;
 for(let tick=0;tick<555;tick++){
    now+=1000/120;
    if(tick%6===0){
       if(tick<246)rooms.sync('alpha',{code,input:{melee:true,meleeTap:tick===0}});
       const pkt=JSON.parse(JSON.stringify(rooms.sync('beta',{code,after:cursor})));
       applyFrame(view,pkt,b.key,tick===0);cursor=pkt.cursor;
       const v=view.actors[0],h=v.act;
       if(h){
          assert.ok(!('poseT' in a.act));
          const stamp=h.t,pose=h.poseT; smoothFrame(view,1/60);
          if(v.hitStop){stops++;assert.equal(h.poseT,stamp)}
          else if(h.poseT>pose&&h.poseT-stamp<=.051)between++;
          smoothFrame(view,1/60);smoothFrame(view,1/60);
          assert.equal(h.t,stamp);assert.ok(h.poseT<=stamp+.05001)
       }
    }
    rooms.step();
    if(tick===310)count=a.attackNum
 }
 assert.ok(stops>=3&&between>22&&count>3);
 assert.equal(a.attackNum,count);assert.equal(a.act,null)
});

test('online contact keeps the room live and retains a single directional tech across frames',()=>{
 const {rooms,code}=staging(2,()=>200);
 rooms.change('alpha','start',{code});
 const {sim}=rooms.rooms.get(code),[a,b]=sim.actors;sim.cd=0;
 sim.damage(a,b,210,'slash',b.p.clone(),true);
 const first=sim.t;
 rooms.sync('beta',{code,input:{dash:true,x:1}});
 rooms.step();
 rooms.sync('beta',{code,input:{}});
 assert.ok(sim.t>first&&b.hitStop>0&&sim.halt===0);
 for(let i=0;i<26;i++)rooms.step();
 const packet=JSON.parse(JSON.stringify(rooms.sync('beta',{code,after:0})));
 const view=new Battle(sim.cfg),events=applyFrame(view,packet,2,true);
 assert.equal(events.filter(e=>e.tech).length,1);
 assert.ok(view.player.tech>0&&view.player.ddir.x>.9&&!view.player.fall);
 assert.equal(view.player.energy,b.st.boost-16);assert.ok(!view.player.escapeCD);
 assert.ok(!('contactInput' in packet.state.actors[1]))
});

for(const capacity of [2,4])for(const map of [0,3]){
 test(capacity+' seats / map '+map+' transmits knockdown, protection, wake direction and the release tick',()=>{
   const {rooms,code}=staging(capacity,()=>200,map);rooms.change('alpha','start',{code});
   const {sim}=rooms.rooms.get(code),[a,b]=sim.actors;sim.cd=0;
   const view=new Battle(sim.cfg);
   let cursor=0,first=true,slams=0,wakes=0,between=0;
   sim.damage(a,b,210,'slash',b.p.clone(),true);
   for(let tick=0;tick<205;tick++){
     if(tick%6===0){
        const packet=JSON.parse(JSON.stringify(rooms.sync('beta',{code,after:cursor,input:{x:tick>=96&&tick<156?1:0}})));
        const events=applyFrame(view,packet,b.key,first);first=false;cursor=packet.cursor;
        assert.equal(!!view.player.down,!!b.down);
        const {fall,poseFall}=view.player;
        smoothFrame(view,1/60);
        if(view.player.poseFall>fall&&view.player.poseFall<poseFall)between++;
        assert.equal(view.player.fall,fall);
        smoothFrame(view,1/60);smoothFrame(view,1/60);
        if(tick===84){
           assert.ok(view.player.down&&view.player.inv&&view.player.fall);
           assert.equal(!!view.player.down.groundAt,!map);
           assert.equal(view.player.down.space,map===3)
        }
        for(const e of events){
           if(e.type==='slam'){slams++;assert.equal(e.a,view.player);assert.ok(e.dir.isVector3)}
           if(e.type==='wake'){
              wakes++;assert.equal(e.a,view.player);assert.equal(e.move,'right');
              assert.ok(view.player.down.dir.isVector3&&e.dir.isVector3)
           }
        }
     }
     rooms.step()
   }
   assert.equal(slams,map===3?0:1);assert.equal(wakes,1);
   assert.ok(between>=21);assert.equal(view.player.poseFall,null);
   assert.ok(!view.player.down&&!view.player.stun&&!view.player.fall&&!view.player.inv)
 })
}
test('G disc, collapse and both finisher inputs survive room serialization',()=>{
 for(const skill of ['sub','ult','sword']){
   const rooms=new Rooms(()=>200);
   const {code}=rooms.change('alpha','create',{unit:6,map:3,capacity:2}).room;
   rooms.change('beta','join',{unit:0,code});
   for(const name of ['alpha','beta'])rooms.change(name,'ready',{code,ready:true});
   rooms.change('alpha','start',{code});
   const {sim}=rooms.rooms.get(code),[a,b]=sim.actors;sim.cd=0;a.gauge=a.cutGauge=100;b.p.z=a.p.z+20;
   rooms.sync('alpha',{code,input:{sub:skill==='sub',ult:skill==='ult',rail:skill==='sword'}});
   for(let i=0;i<(skill==='ult'?164:36);i++)rooms.step();
   const packet=JSON.parse(JSON.stringify(rooms.sync('beta',{code,after:0})));
   const view=new Battle(sim.cfg);applyFrame(view,packet,2,true);
   assert.equal(view.actors[0].id,6);
   assert.equal(view.actors[0].gauge===100,skill!=='ult');
   assert.equal(view.actors[0].cutGauge===100,skill!=='sword');
   if(skill==='ult')assert.ok(view.zones.some(z=>z.kind==='well'&&z.p.isVector3));
   else assert.deepEqual(view.drones.filter(d=>d.kind==='wheel'&&d.a===view.actors[0]&&d.p.isVector3).map(d=>d.wing).sort(),[-1,1]);
   for(let i=0;i<260;i++)rooms.step();
   assert.equal(a.weaponDamage[a.st.moves[skill==='ult'?4:skill==='sword'?5:2]],a.dealt);
   assert.ok(a.dealt>0)
 }
});

test('server and both clients agree on the rising lock-on boost',()=>{
 const {rooms,code}=staging(2,()=>1000,3);
 rooms.change('alpha','start',{code});
 const sim=rooms.rooms.get(code).sim;sim.cd=0;
 const [a,b]=sim.actors;
 a.p.set(0,4,0);a.yaw=0;b.p.set(0,58,-54);
 rooms.sync('alpha',{code,input:{dash:true,dashHeld:true,z:1}});
 for(let i=0;i<44;i++)rooms.step();
 assert.ok(a.p.y>16&&a.p.z< -12&&a.sprinting);
 for(const [i,name] of ['alpha','beta'].entries()){
    const view=new Battle(sim.cfg),packet=JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0})));
    applyFrame(view,packet,i+1,true);
    assert.ok(view.actors[0].p.distanceTo(a.p)<.01);
    assert.ok(view.actors[0].v.y>0)
 }
});

test('remote pilot receives the same launch window and one buffered follow-up',()=>{
 const {rooms,code}=staging(2,()=>200);rooms.change('alpha','start',{code});
 const {sim}=rooms.rooms.get(code),[a,b]=sim.actors;sim.cd=0;sim.cover=[];a.p.z=0;b.p.z=7;
 const view=new Battle(sim.cfg);
 rooms.sync('beta',{code,input:{z:-1,meleeTap:true}});
 for(let tick=0;tick<35&&!b.pursueTime;tick++)rooms.step();
 const sync=(after,input)=>JSON.parse(JSON.stringify(rooms.sync('beta',{code,after,input})));
 const lift=sync(0,{dash:true});applyFrame(view,lift,2,true);
 assert.ok(view.player.pursueTime>0&&view.player.hitStop>0);
 for(let i=0;i<15;i++)rooms.step();
 const events=applyFrame(view,sync(lift.cursor,{}),2,false);
 assert.equal(events.filter(e=>e.type==='pursue'&&e.a===view.player).length,1);
 assert.ok(view.player.act.pursuit&&view.player.sprint<.84&&!view.player.pursueTime)
});

test('server owns the Ctrl meter, replicates one resonance and its shield to both seats',()=>{
 const rooms=new Rooms(()=>200);
 const {code}=rooms.change('alpha','create',{unit:0,map:0,capacity:2}).room;
 rooms.change('beta','join',{code,unit:3});
 for(const name of ['alpha','beta'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('alpha','start',{code});
 const {sim}=rooms.rooms.get(code),[p,q]=sim.actors;sim.cd=0;
 rooms.sync('beta',{code,input:{awaken:true,resolve:100,awake:12}});rooms.step();
 assert.equal(q.awake,0);assert.equal(q.resolve,20);
 q.resolve=100;
 rooms.sync('beta',{code,input:{awaken:true}});
 for(let i=0;i<66;i++)rooms.step();
 sim.cast(p,p.p.clone().setY(4.2),q.p.clone().setY(4.2),500,'bolt',.3,.18);
 for(let i=0;i<16;i++)rooms.step();
 for(const [name,key] of [['alpha',p.key],['beta',q.key]]){
    const packet=JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0})));
    const view=new Battle(sim.cfg),events=applyFrame(view,packet,key,true),pilot=view.actors[1];
    assert.equal(events.filter(e=>e.type==='awaken'&&e.a===pilot).length,1);
    assert.ok(pilot.awake>11&&pilot.prism?.hold>0&&pilot.resolve===0);
    assert.equal(pilot.nodes.filter(n=>n.state==='screen').length,3);
    assert.ok(events.some(e=>e.type==='intercept'&&e.a===pilot&&e.psycho))
 }
});

test('free rooms: all team sizes keep seat order, perspective and timeout result across snapshots',()=>{
 for(let blue=1;blue<=8;blue++)for(let red=1;red<=8;red++){
   const rooms=new Rooms(()=>100),capacity=blue+red,names=Array.from({length:capacity},(_,i)=>'pilot'+i);
   const {code}=rooms.change(names[0],'create',{unit:0,blue,red,capacity,map:0}).room;
   for(let i=1;i<capacity;i++)rooms.change(names[i],'join',{code,unit:i%units.length});
   for(const name of names)rooms.change(name,'ready',{code,ready:true});
   rooms.change(names[0],'start',{code});
   const {sim}=rooms.rooms.get(code);
   assert.deepEqual(sim.actors.map(a=>a.id),names.map((_,i)=>i%units.length));assert.equal(sim.bots.length,0);
   assert.equal(sim.living(0).length,blue);assert.equal(sim.living(1).length,red);
   rooms.step();
   for(let i=0;i<capacity;i++){
     const view=new Battle(sim.cfg);
     applyFrame(view,JSON.parse(JSON.stringify(rooms.sync(names[i],{code,after:0}))),i+1,true);
     assert.equal(view.player.id,i%units.length);assert.equal(view.player.team,0);
     assert.equal(view.living(0).length,sim.actors[i].team?red:blue)
   }
   sim.actors[1].hp*=.9;sim.timeLeft=0;sim.checkResult();assert.equal(sim.result.winner,0)
 }
 const rooms=new Rooms();
 for(const [blue,red,capacity] of [[9,1,10],[0,3,3],[2,1,4],[1.5,1.5,3]])
    assert.throws(()=>rooms.change('pilot','create',{unit:0,blue,red,capacity,map:0}),/模式/)
});
