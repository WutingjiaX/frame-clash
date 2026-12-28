import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Raid,exposedTo} from '../src/raid.js';
import {centerOf,seats} from '../src/battle.js';
import {T,V,SI} from '../src/common.js';
import {RaidArt} from '../src/raidArt.js';
import {raidMap,drawingScale} from '../src/raidData.js';
import {Rooms} from '../server/matches.mjs';
import {launchData,FlightTape} from '../src/flightTape.js';
import {applyFrame,smoothFrame} from '../src/online.js';
import {replay} from '../server/verify.mjs';
import {installSource} from './rig-sources.mjs';
import {raidKits} from '../src/raidKits.js';
await Promise.all(raidKits.map(installSource));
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
test('raid rooms accept 1–8 humans, fill empty seats with CPU and roundtrip targets, breakage and attacks',()=>{
 for(const size of [4,8])for(let n=1;n<=size;n++){
    const rooms=new Rooms(()=>1),data={boss:1,map:raidMap,blue:size,red:0,raid:true,capacity:size,unit:0};
    const {code}=rooms.change('p0','create',data).room;
    for(let j=1;j<n;j++)rooms.change('p'+j,'join',{code,unit:j});
    for(let j=0;j<n;j++)rooms.change('p'+j,'ready',{code,ready:true});
    rooms.change('p0','start',{code});
    const s=rooms.rooms.get(code).sim;
    assert.equal(s.bots.length,size-n);
    for(let j=0;j<445;j++)rooms.step();
    assert.ok(s.actors.slice(n).every(a=>a.p.z> -55||a.shots>0));
    const client=new Raid({...s.cfg},8);
    const update=()=>applyFrame(client,JSON.parse(JSON.stringify(rooms.sync('p0',{code,after:0}))),1,true);
    update();assert.equal(client.player.target,client.parts[0]);assert.ok(client.pattern[0].from.isVector3);
    const before=client.origin.clone();
    for(let j=0;j<6;j++)rooms.step();
    applyFrame(client,JSON.parse(JSON.stringify(rooms.sync('p0',{code,after:0}))),1,false);
    smoothFrame(client,.025);
    assert.ok(client.origin.distanceTo(before.lerp(s.origin,.5))<.001);
    smoothFrame(client,.025);
    assert.ok(client.origin.distanceTo(s.origin)<.001);
    for(const [i,f] of client.feet.entries()){
       assert.ok(f.p.distanceTo(s.feet[i].p)<.001);
       assert.ok(Math.abs(f.yaw-s.feet[i].yaw)<.001)
    }
    s.damage(s.player,s.parts[3],1e6,'bolt',centerOf(s.parts[3]));rooms.step();update();
    assert.equal(client.parts[3].dead,true);assert.equal(client.pattern.length,0)
 }
});
test('invalid raid sizes, mixed modes and unavailable targets are rejected',()=>{
 const base={boss:0,map:raidMap,blue:2,red:0,raid:true,capacity:2,unit:0};
 for(const cfg of [{boss:2},{boss:'1'},{blue:9,capacity:9},{red:1},{armada:true},{map:3},{raid:'yes'}])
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
test('raid bosses advance while firing, brace for their special and can still walk after a waist break',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss,blue:1,diff:1},8);s.cd=0;
    const start=s.origin.clone();run(s,480);
    assert.ok(start.z-s.origin.z>(boss?20:28)&&Math.abs(s.origin.x)>4);
    run(s,50);assert.ok(s.burstAt!=null);
    const brace=s.origin.clone();
    run(s,245);assert.ok(s.origin.equals(brace));
    run(s,180);assert.ok(s.origin.distanceTo(brace)>3);
    const hit=s.origin.clone();
    s.damage(s.player,s.parts[4],1e6,'bolt',centerOf(s.parts[4]));
    run(s,310);assert.ok(s.origin.equals(hit));
    run(s,240);assert.ok(s.origin.distanceTo(hit)>3);
    assert.ok(s.walk.v.length()<s.spec.speed*.65)
 }
});
test('raid bosses retreat from a close pilot, turn gradually and keep clear of cover',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss,blue:1},8);s.cd=0;s.next=Infinity;
    s.player.p.set(0,0,-1);run(s,180);
    assert.ok(s.origin.z>14);
    const facing=s.heading;
    s.player.p.set(0,0,85);run(s,60);
    assert.ok(Math.abs(s.heading-facing)>.15&&Math.abs(s.heading-facing)<=s.spec.turnRate*.51);
    s.player.p.set(-90,0,0);
    for(let j=0;j<8;j++){
       const start=s.origin.clone();
       for(let i=0;i<240;i++){
          run(s,1);
          assert.equal(s.coverHit(s.origin,s.origin,s.spec.clearance).cover,null)
       }
       assert.ok(start.distanceTo(s.origin)>1)
    }
 }
});
test('raid leg joints track stationary soles and alternating lifts through an interrupted stride',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss,blue:1,diff:1},8);s.cd=0;
    const art=new RaidArt(new T.Scene(),s);
    const steps=[],height=(s.spec.floor-s.spec.ankle[1])*drawingScale*s.spec.scale;
    for(let j=0;j<650;j++){
       const prev=s.feet.map(f=>f.p.clone());
       s.step(1/120,{});steps.push(...s.drain().filter(e=>e.type==='raidStep'));art.update(s);
       assert.ok(s.feet.some((f,i)=>!f.p.y&&f.p.equals(prev[i])));
       for(const [i,f] of s.feet.entries()){
          assert.ok(f.p.y>=0&&f.p.distanceTo(prev[i])<.45);
          const ankle=art.rig.legs[i].ankle.getWorldPosition(V());
          assert.ok(ankle.distanceTo(f.p.clone().add(V(0,height,0)))<1e-5)
       }
    }
    assert.ok(steps.length>=6);
    art.destroy()
 }
});
test('a walking emitter follows its arm but its telegraph does not chase a dodging pilot',()=>{
 const s=new Raid({boss:0,blue:1},8);s.cd=0;
 run(s,65);
 const q=s.pattern.find(q=>q.part===1&&Math.abs(q.aim.x)<1);
 const from=q.from.clone(),aim=q.aim.clone();
 s.player.p.x=20;run(s,44);
 assert.ok(q.from.distanceTo(from)>1);
 assert.ok(q.from.distanceTo(s.socket(q.mount,q.part))<1e-5);
 assert.ok(q.aim.equals(aim)&&exposedTo(q,aim)&&!exposedTo(q,centerOf(s.player)));
 run(s,36);assert.ok(q.done);
 const fired=q.from.clone();run(s,10);assert.ok(q.from.equals(fired))
});

test('raid fire hits the actual frontmost armour and passes through empty gaps',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss},4),a=s.player;
    s.cover=[];a.target=s.parts[1];
    const x=boss?6.24:5.6;
    const fire=(x,y)=>s.cast(a,V(x,y,-24),V(x,y,16),100,'bolt',.2,.1);
    const hp=s.boss.hp;
    for(const [u,y] of [[0,boss?26.7:29.5],[boss?4.2:2.8,boss?12:13.8],[x,1.2],[-x,1.2]]){
       assert.equal(fire(u,y).target,s.boss)
    }
    assert.equal(hp-s.boss.hp,260);
    assert.ok(s.parts.slice(1).every(p=>p.hp===p.max));
    assert.ok(!fire(0,1.2).target);
    const p=V(x,1.2,-20),end=V(x,1.2,25);
    s.cover=[{left:1,right:9,near:-7,far:-5,h:4,alive:true}];
    assert.equal(s.collide(p,end,0,.35).cover,s.cover[0]);
    assert.equal(s.collide(p,end,0,.35,true).target,s.boss);
    assert.equal(s.collide(p,end,1,.35,true).target,null)
 }
});

test('raid hit surfaces follow the animated joints and vanish on part destruction',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss},4),art=new RaidArt(new T.Scene(),s);
    s.cover=[];s.cd=0;s.next=Infinity;run(s,168);
    const probe=(joint,owner)=>{
       const mesh=joint.children.find(o=>o.isMesh),position=mesh.geometry.attributes.position;
       // Shoot across a rendered triangle at the joint, independent of the lock points.
       const tri=new T.Triangle();
       const indices=mesh.geometry.index.array;
       for(let k=0;k<indices.length;k+=3){
          tri.setFromAttributeAndIndices(position,indices[k],indices[k+1],indices[k+2]);
          if(tri.getArea()>4)break
       }
       const p=tri.getMidpoint(V()).applyMatrix4(mesh.matrixWorld);
       const n=tri.getNormal(V()).transformDirection(mesh.matrixWorld);
       const from=p.clone().addScaledVector(n,.015),to=p.clone().addScaledVector(n,-.015);
       const shot=()=>s.collide(from,to,0);
       assert.equal(shot().target?.section,owner,joint.name);
       return shot
    };
    for(const burst of [false,true]){
       s.burstAt=burst?s.t-1.4:null;s.armAt=s.t-.65;s.place();
       art.update(s);art.body.updateMatrixWorld(true);
       probe(art.rig.mask,0);
       for(const {hip,knee,ankle} of art.rig.legs)for(const node of [hip,knee,ankle])probe(node,0);
       for(const [i,node] of art.rig.elbows.entries())probe(node,i+1);
       probe(art.parts[4],4);
       const shot=probe(art.parts[3],3);
       if(burst){
          if(boss){probe(art.rig.guns,3);probe(art.rig.hoist,3)}
          s.damage(s.player,s.parts[3],1e6,'bolt',centerOf(s.parts[3]));
          assert.notEqual(shot().target?.section,3)
       }
    }
    art.destroy()
 }
});

test('melee and splash can reach the legs far below the selected chest, once per attack',()=>{
 for(const boss of [0,1]){
    const s=new Raid({boss,slot:SI},4),a=s.player;
    s.cover=[];s.cd=0;s.stagger=10;s.next=Infinity;
    const x=boss?6.24:5.6;
    s.blast(a,V(x,1,4.9),200,3,'shell');
    assert.equal(s.drain().filter(e=>e.type==='navalHit').length,1);
    a.p.set(x,0,1);a.yaw=0;
    const hits=[];
    for(let i=0;i<100;i++){
       s.step(1/120,{melee:i===0,meleeTap:i===0});
       hits.push(...s.drain().filter(e=>e.type==='navalHit'))
    }
    assert.equal(hits.length,1);
    assert.equal(hits[0].kind,'slash');
    assert.ok(hits[0].pos.y<centerOf(s.boss).y-8)
 }
});
