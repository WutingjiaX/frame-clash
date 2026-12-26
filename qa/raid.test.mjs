import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Raid,exposedTo} from '../src/raid.js';
import {centerOf,seats} from '../src/battle.js';
import {T,V} from '../src/common.js';
import {RaidArt} from '../src/raidArt.js';
import {raidMap} from '../src/raidData.js';
import {Rooms} from '../server/matches.mjs';
import {launchData,FlightTape} from '../src/flightTape.js';
import {applyFrame} from '../src/online.js';
import {replay} from '../server/verify.mjs';
const run=(s,n)=>{for(let i=0;i<n&&!s.result;i++){s.step(1/120);s.drain()}};
test('raid formation, shared lives, spectator and threat scaling',()=>{
 for(const boss of [0,1])for(let blue=1;blue<=4;blue++){
   const s=new Raid({boss,blue},5),w=new Raid({watch:'raid',boss,blue},5);
   assert.equal(s.actors.length,blue);assert.equal(s.bots.length,blue-1);
   assert.ok(s.actors.every(a=>a.team===0));assert.equal(s.reserves[0],blue);
   assert.equal(w.bots.length,blue);assert.equal(seats('raid',w.cfg).length,blue);
   assert.ok(s.boss.max>40000*blue*.75);
   run(w,420);assert.ok(w.pattern.length>=12);
   assert.ok(w.pattern.every(q=>q.kind===(boss?'rocket':'beam')));
   assert.ok(w.actors.every(a=>Number.isFinite(a.p.length())))
 }
});
test('Z skips destroyed hardpoints and breaks cancel volleys, expose core and remove the associated fire',()=>{
 for(const boss of [0,1]){
   const s=new Raid({boss},2);s.cd=0;
   const a=s.player;s.step(1/120,{part:true});assert.equal(a.target,s.parts[1]);
   s.volleyAt([a]);assert.ok(s.pattern.some(q=>q.part===1));
   const first=s.parts[1],hp=s.boss.hp;
   assert.equal(s.collide(centerOf(first).add(V(0,0,-26)),centerOf(first),0).target,first);
   assert.ok(s.damage(a,first,1e6,'bolt',centerOf(first)));
   assert.equal(s.pattern.length,0);assert.equal(hp-s.boss.hp,first.max);
   assert.ok(first.dead);assert.equal(s.damage(a,first,1,'bolt',centerOf(first)),false);
   s.damage(a,s.boss,100,'bolt',centerOf(s.boss));assert.equal(a.dealt-first.max,160);
   s.step(1/120,{part:true});assert.equal(a.target.section,2);
   run(s,720);assert.ok(s.pattern.every(q=>q.part!==1));
   s.damage(a,s.boss,1e6,'bolt',centerOf(s.boss));s.step(1/120);
   assert.equal(s.result.winner,0);assert.equal(s.result.damage,hp);assert.equal(s.result.fractures,1)
 }
});
test('telegraphs miss a dodging pilot, phases escalate, timeout and wipe lose',()=>{
 const s=new Raid({blue:1});s.cd=0;
 const q={kind:'beam',from:V(0,5,0),to:V(0,5,-80),width:1};
 assert.ok(exposedTo(q,centerOf(s.player)));assert.ok(!exposedTo(q,V(8,5,-42)));
 for(const [hp,n] of [[.9,1],[.55,2],[.21,3]]){
   s.boss.hp=s.boss.max*hp;assert.equal(s.phase,n)
 }
 s.player.dead=true;s.player.respawn=.01;run(s,5);assert.ok(!s.player.dead);
 s.player.dead=true;s.step(1/120);assert.equal(s.result.winner,1);
 const timeout=new Raid();timeout.cd=timeout.timeLeft=0;timeout.step(.01);assert.ok(timeout.result.timeout&&!timeout.result.win)
});
test('raid rooms accept 1–4 humans, fill empty seats with CPU and roundtrip targets, breakage and attacks',()=>{
 for(const n of [1,2,3,4]){
    const rooms=new Rooms(()=>1),data={boss:1,map:raidMap,blue:4,red:0,raid:true,capacity:4,unit:0};
    const {code}=rooms.change('p0','create',data).room;
    for(let j=1;j<n;j++)rooms.change('p'+j,'join',{code,unit:j});
    for(let j=0;j<n;j++)rooms.change('p'+j,'ready',{code,ready:true});
    rooms.change('p0','start',{code});
    const s=rooms.rooms.get(code).sim;
    assert.equal(s.bots.length,4-n);
    for(let j=0;j<445;j++)rooms.step();
    assert.ok(s.actors.slice(n).every(a=>a.p.z> -55||a.shots>0));
    const client=new Raid({...s.cfg},8);
    const update=()=>applyFrame(client,JSON.parse(JSON.stringify(rooms.sync('p0',{code,after:0}))),1,true);
    update();assert.equal(client.player.target,client.parts[0]);assert.ok(client.pattern[0].from.isVector3);
    s.damage(s.player,s.parts[3],1e6,'bolt',centerOf(s.parts[3]));rooms.step();update();
    assert.equal(client.parts[3].dead,true);assert.equal(client.pattern.length,0)
 }
});
test('invalid raid sizes, mixed modes and unavailable targets are rejected',()=>{
 const base={boss:0,map:raidMap,blue:2,red:0,raid:true,capacity:2,unit:0};
 for(const cfg of [{boss:2},{boss:'1'},{blue:5,capacity:5},{red:1},{armada:true},{map:3},{raid:'yes'}])
   assert.throws(()=>new Rooms().change('p','create',{...base,...cfg}))
});
test('deterministic raid replay matches the local result, including elevated launcher targets',()=>{
 const s=new Raid({slot:3,boss:1,diff:2,blue:2,kits:['000','000'],ratings:[Array(6).fill(0)]},42);
 const tape=new FlightTape();s.cd=0;
 const config=launchData(s);
 for(let i=0;i<31000&&!s.result;i++){
   s.step(1/120,tape.frame({ex:i%200===0,fire:true,part:i===8}));s.drain()
 }
 assert.ok(s.result);assert.ok(s.actors.every(a=>Number.isFinite(a.p.length())));
 assert.equal(replay({...config,ratings:s.cfg.ratings},tape.rows)?.win,s.result.win)
});
test('raid models preserve front-view extents, articulated targets and the per-machine face budget',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss},13),scene=new T.Scene();
    s.heading=0;s.origin.set(0,0,0);s.place();
    const art=new RaidArt(scene,s),bounds=new T.Box3().setFromObject(art.body,true);
    const size=bounds.getSize(V());
    assert.ok(Math.abs(size.y-(boss?38.28:30.88))<.2);
    assert.ok(Math.abs(size.x-(boss?26.4:21.3))<.25);
    let triangles=0;
    art.body.traverse(o=>{
       if(!o.isMesh)return;
       triangles+=(o.geometry.index||o.geometry.attributes.position).count/3;
       for(const attr of Object.values(o.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    });
    assert.ok(triangles>0&&triangles<=500000);
    for(const {hip,knee,ankle} of art.rig.legs){
       assert.equal(knee.parent,hip);assert.equal(ankle.parent,knee);
       assert.equal(knee.userData.at[1],boss?677:453);
       assert.equal(ankle.userData.at[1],boss?880:699)
    }
    s.heading=2.2;s.origin.set(8,0,14);s.t=1;s.volleyAt(s.actors);
    s.t+=.66;s.place();art.update(s);
    for(const [j,elbow] of art.rig.elbows.entries()){
       const i=j+1,[x,y,z]=s.spec.sockets[i],[cx,cy,cz]=elbow.userData.at;
       const world=elbow.localToWorld(V(x-cx,cy-y,z-cz));
       assert.ok(world.distanceTo(centerOf(s.parts[i]))<1e-5)
    }
    art.destroy();assert.equal(scene.children.length,0)
 }
});
test('boss special, pilot and disc replicate through the charge, then a break interrupts the cut-in',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss},7),copy=new Raid({boss},8);
    const art=new RaidArt(new T.Scene(),s);
    assert.notEqual(s.pilotIndex,copy.pilotIndex);
    s.t=5;s.volley=2;s.volleyAt(s.actors);
    assert.equal(s.burstAt,5);
    const extra=s.pattern.filter(p=>p.part===3);
    assert.equal(extra.length,4);
    for(const age of [.1,.68,1.4,2.1]){
       s.t=5+age;s.place();art.update(s);
       copy.t=s.t;copy.readRaid(s.snapshot());
       assert.equal(s.pilotIndex,copy.pilotIndex);
       assert.equal(s.burstAt,copy.burstAt);
       assert.ok(s.parts[3].p.distanceTo(copy.parts[3].p)<1e-5);
       if(boss&&age>=1.4){
          const disc=art.parts[3];
          assert.equal(disc.rotation.x,Math.PI/2);
          for(const x of [-60,60])for(const z of [-209,-256]){
             const muzzle=disc.localToWorld(V(x,405-19,z+124));
             assert.ok(extra.some(p=>p.from.distanceTo(muzzle)<1e-5))
          }
       }
    }
    s.damage(s.player,s.parts[3],1e6,'bolt',centerOf(s.parts[3]));art.update(s);
    assert.equal(s.burstAt,null);assert.equal(s.pattern.length,0);
    assert.equal(art.parts[3].visible,false);
    s.t=21;s.volley=1;s.volleyAt(s.actors);
    assert.equal(s.burstAt,21);assert.ok(s.pattern.length>0&&s.pattern.every(p=>p.part!==3));
    art.destroy()
 }
});
