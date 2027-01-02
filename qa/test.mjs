import './zeta.test.mjs';
import './chaseImpact.test.mjs';
import './combatCamera.test.mjs';
import './combatStats.test.mjs';
import './bindings.test.mjs';
import './performance.test.mjs';
import './unicorn.test.mjs';
import {Battle,centerOf,boxHit,facing,canAim,modes,watchFormats} from '../src/battle.js';
import {landAt} from '../src/support.js';
import {EDGE,CEILING} from '../src/layout.js';
import {units,V,MARK42,arenas} from '../src/common.js';
import {campaigns,operations} from '../src/campaigns.js';
import {raidBosses} from '../src/raidData.js';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('README covers the playable roster, modes, spectator formats and raid bosses',()=>{
 const doc=readFileSync(new URL('../README.md',import.meta.url),'utf8');
 const roster=doc.split('## 可驾驶机体')[1].split('\n## ')[0];
 const listed=[...roster.matchAll(/^\|\s*([^|]+?)\s*\|/gm)].slice(2).map(m=>m[1]);
 assert.deepEqual(listed.sort(),units.map(u=>u.name).sort(),'请同步 README.md 可驾驶机体列表');
 for(const {name,retired} of modes)if(!retired)assert.ok(doc.includes('**'+name+'**'),'README.md 缺少模式介绍：'+name);
 for(const [mode,labels] of [['电子斗蛐蛐',Object.values(watchFormats)],['讨伐战',raidBosses.map(b=>b.name)]]){
    const line=doc.split('\n').find(s=>s.startsWith('- **'+mode+'**'));
    for(const label of labels)assert.ok(line?.includes(label),'README.md 的'+mode+'缺少'+label)
 }
 const totals=[units.length,arenas.length,campaigns.length,operations.length];
 const summary=doc.match(/(\d+) 架机体\s*\/\s*(\d+) 张对战地图\s*\/\s*(\d+) 个战役\s*\/\s*(\d+) 个任务/);
 assert.deepEqual(summary?.slice(1).map(Number),totals,'请同步 README.md 首页数量')
});

const create=(mode=3,slot=0,opt={})=>{const s=new Battle({slot,mode,enemy:(slot+1)%3,...opt},245);s.cd=0;return s};
function advance(s,secs,control={}){
 const seen=[];
 for(let i=0;i<Math.round(secs*120)&&!s.result;i++){
   const c=typeof control==='function'?control(i,s):control;
   s.step(1/120,c);seen.push(...s.drain())
 }
 return seen
}
test('skip intro and freeze during hit pause',()=>{
 const b=new Battle({},0);b.step(1/120,{skip:true});assert.equal(b.cd,0);assert.equal(b.drain()[0].type,'start');
 const t=b.t;b.halt=.02;b.step(1/120);assert.equal(t,b.t)
});
test('ground take-off, flight ceiling, quick descent, recovery',()=>{
 let b=create(0),a=b.player;b.brain=()=>({});
 const events=advance(b,1,{up:true});assert.ok(events.some(e=>e.type==='launch'));
 assert.ok(a.airborne&&a.p.y>15&&a.energy<a.st.boost);const partial=a.energy;
 advance(b,2.2,{up:true});assert.ok(a.p.y<=CEILING);assert.ok(a.energy<partial);
 assert.ok(advance(b,2,{down:true}).some(e=>e.type==='landing'));assert.ok(!a.airborne&&a.p.y===0);
 advance(b,3);assert.equal(a.energy,a.st.boost)
});
test('dashing expends boost, dodges a hit, respects arena limits',()=>{
 const b=create(0),a=b.player;b.brain=()=>({});
 b.step(1/120,{dash:true,x:1});
 assert.ok(a.inv>0&&a.dash>0&&a.energy<a.st.boost);
 assert.ok(!b.damage(a.target,a,100,'bolt',centerOf(a)));assert.equal(a.hp,a.max);
 advance(b,.21);assert.ok(a.p.x< -8);assert.ok(b.damage(a.target,a,100,'bolt',centerOf(a)));
 a.p.set(EDGE-.01,12,0);a.v.set(40,0,0);advance(b,.1,{x:-1});assert.ok(a.p.x<=EDGE)
});
test('front parry opens counter, held guard reduces damage, rear hits bypass it',()=>{
 const b=create(),a=b.player,e=a.target;e.p.z=-12;
 b.step(1/120,{block:true});assert.equal(b.damage(e,a,300,'slash',centerOf(a)),false);assert.equal(a.deflects,1);assert.ok(e.stun>0);
 b.step(1/120,{melee:true});assert.equal(a.act.style,'counter');advance(b,.65);assert.ok(e.hp<e.max);
 const c=create(),p=c.player;advance(c,.3,{block:true});c.damage(p.target,p,100,'bolt',centerOf(p));const blocked=p.max-p.hp;
 p.target.p.z=p.p.z-7;c.damage(p.target,p,100,'bolt',centerOf(p));assert.ok(p.max-p.hp>blocked*4)
});
for(const [id,st] of units.entries()){
 for(const [style,cmd] of id===1?[['ram',{}]]:[['normal',{}],['flank',{x:1}],['stab',{z:1}],['lift',{z:-1}]]){
   test(st.code+' '+style+' full combo from maximum reach',()=>{
     const b=create(3,id),a=b.player,e=a.target;
     e.p.z=a.p.z+st.reach;
     const events=advance(b,2.1,i=>({meleeTap:i===0||!!(a.act?.connected&&a.act.t/a.act.len>.53&&!a.meleeBuf),...cmd}));
     const hits=events.filter(k=>k.a===a&&k.type==='damage'&&k.kind==='slash');
     assert.equal(hits.length,st.melee.length);assert.ok(hits.at(-1).finish);assert.ok(e.hp<e.max);
     if(id!==1&&style!=='normal')assert.ok(events.find(k=>k.style===style));
   })
 }
 test(st.code+' primary and automatic reload',()=>{
    let b=create(3,id),a=b.player;
    const shot=advance(b,st.rate*(st.mag-1)+(st.zeta?.5:0)+.16,{fire:true});assert.ok(shot.some(e=>e.type==='damage'));
    assert.equal(a.mag,0);assert.ok(a.reload>0);advance(b,st.reload);assert.equal(a.mag,st.mag);
    advance(b,st.unicorn?.34:.013,{fire:true});advance(b,.09,{reload:true});assert.ok(a.reload>0)
 });
 test(st.code+' secondary, special, ultimate and cooldown',()=>{
    for(const key of ['sub','ex','ult']){
       let b=create(3,id),a=b.player,e=a.target;
       if(key==='ex')e.p.z=a.p.z+26;
       b.step(1/120,{[key]:true});
       if(key==='ult')assert.equal(a.gauge,0);else assert.ok(a[key]>0);
       if(st.code==='X'&&key==='ex')assert.equal(a.act.kind,'thrust');
       if(id===2&&key==='ex'){
          assert.equal(a.act.kind,'orbit');assert.ok(a.inv>0&&a.p.z<e.p.z);
          advance(b,.5);assert.ok(a.p.z>e.p.z&&!canAim(e,a));continue
       }
       if(id===2&&key==='ult'){
          assert.ok(a.overdrive>4.9);advance(b,2,{fire:true});assert.equal(a.mag,a.st.mag);assert.ok(a.shots>=8);
          advance(b,3.2);assert.equal(a.overdrive,0);continue
       }
       const events=advance(b,3.8);assert.ok(e.hp<e.max,key+' missed');assert.ok(events.find(ev=>ev.type==='damage'));
    }
 })
}
test('Mark 42 alternates palms and can neither fire its chest beam early nor through cover',()=>{
 const sim=create(3,MARK42),owner=sim.player,enemy=owner.target;
 const shots=advance(sim,.4,{fire:true}).filter(event=>event.type==='shoot');
 assert.equal(shots.length,2);assert.ok(shots[0].pos.x*shots[1].pos.x<0);
 const wall=sim.cover.find(item=>!item.breakable);
 owner.p.set(wall.x,0,wall.near-10);enemy.p.set(wall.x,0,wall.far+10);
 sim.shots=[];const hp=enemy.hp;
 const windup=advance(sim,.4,index=>({sub:index===0}));assert.equal(owner.act.kind,'unibeam');
 assert.ok(!windup.some(event=>event.type==='beam'));
 const pulses=advance(sim,.8).filter(event=>event.kind==='unibeam'&&event.type==='beam');
 assert.equal(pulses.length,5);assert.equal(enemy.hp,hp);
 assert.ok(pulses.every(event=>Math.abs(event.from.x-owner.p.x)<.001&&event.to.z<=wall.near));
});
test('steel legion surrounds one target, deals damage on its dives and leaves no combatants behind',()=>{
 const sim=create(3,MARK42),owner=sim.player,target=owner.target;
 sim.step(1/120,{ult:true});assert.equal(sim.drones.length,5);
 assert.equal(new Set(sim.drones.map(suit=>suit.theta)).size,5);
 const events=advance(sim,4.3),hits=events.filter(event=>event.type==='damage'&&event.kind==='legion');
 assert.equal(events.filter(event=>event.type==='beam'&&event.kind==='legion').length,10);
 assert.ok(hits.length>10);assert.ok(hits.every(event=>event.b===target&&event.a===owner));
 assert.equal(sim.actors.length,2);assert.equal(sim.drones.length,0);
 for(const which of [owner,target]){
    owner.gauge=100;sim.step(1/120,{ult:true});assert.equal(sim.drones.length,5);
    which.dead=true;sim.updateDrones(1/120);assert.equal(sim.drones.length,0);which.dead=false;
    advance(sim,.7);
 }
});
test('cover blocks shots and collapses after sufficient damage',()=>{
  const b=create(),a=b.player,c=b.cover.find(c=>c.breakable),from=V(c.x,3,c.near-4),to=V(c.x,3,c.far+4);
  assert.ok(boxHit(from,to,c)<1);assert.equal(b.collide(from,to,0).cover,c);b.damageCover(c,c.hp+1,from,a);assert.ok(!c.alive);assert.ok(b.drain().some(e=>e.type==='collapse'));
  assert.notEqual(b.collide(from,to,0).cover,c)
});
test('training dummy actions and respawn',()=>{
  const b=create(),a=b.player,e=a.target;for(const n of [1,2,0]){b.step(1/120,{dummy:true});assert.equal(b.dummy,n)}
  b.damage(a,e,999999,'bolt',centerOf(e));assert.ok(e.dead);advance(b,2.9);assert.ok(!e.dead&&e.hp===e.max);assert.equal(b.result,null)
});
test('duel victory, defeat and timeout score',()=>{
 for(const win of [true,false]){const b=create(0),a=b.player,e=a.target,p=win?e:a;b.damage(win?a:e,p,999999,'bolt',centerOf(p));b.checkResult();assert.equal(b.result.win,win)}
 let b=create(0);b.player.target.hp-=3;b.timeLeft=.003;b.step(1/120);assert.ok(b.result.timeout&&b.result.win)
});
test('2v2 lock changes, reserves, control transfer and defeat',()=>{
 const b=create(1),a=b.player,e=a.target;b.brain=()=>({});
 b.step(1/120,{lock:true});assert.notEqual(a.target,e);
 for(let k=0;k<2;k++){
    b.damage(e,a,99999,'bolt',centerOf(a));assert.equal(b.reserves[0],1-k);advance(b,4.6);assert.ok(!a.dead&&a.hp===a.max)
 }
 b.damage(e,a,99999,'bolt',centerOf(a));b.checkResult();assert.notEqual(a,b.player);assert.ok(b.player.isPlayer&&!a.isPlayer);
 b.damage(e,b.player,99999,'bolt',centerOf(b.player));b.checkResult();assert.ok(!b.result.win)
});
test('old survival config resolves to a single free battle with no wave spawns',()=>{
 const b=create(2),[a,q]=b.actors;
 assert.equal(b.mode,0);assert.equal(q.hp,q.st.hp);
 b.damage(a,q,999999,'bolt',centerOf(q));b.checkResult();
 assert.ok(b.result.win);assert.equal(b.result.kills,1)
});
test('normal AI battles run to completion and replay deterministically',()=>{
 for(let id=0;id<3;id++){
    function run(){
       const b=create(0,id,{map:id,diff:id});
       for(let k=0;k<18128&&!b.result;k++){
          const a=b.player,t=b.t,d=a.target?a.p.distanceTo(a.target.p):100;
          b.step(1/120,{x:Math.sin(t*1.29),z:d>49?.61:0,fire:true,melee:d<19,dash:k%264===0,up:t%6<1.33,sub:true,ex:d>20&&d<45,ult:a.gauge>=100});
          b.drain();for(const v of b.actors)assert.ok(Number.isFinite(v.hp+v.p.length()+v.v.length()+v.energy)&&v.hp>=0&&v.energy>=0)
       }
       assert.ok(b.result&&b.result.damage>0);return b.result
    }
    assert.deepEqual(run(),run())
 }
});

test('impact builds, breaks posture once and recovers',()=>{
 const s=create(),a=s.player,b=a.target;
 const shot=()=>s.damage(a,b,85,'bolt',centerOf(b),false,V(1,0,0));
 shot();assert.ok(b.heat>0&&b.kick.x>0&&b.stun===.14&&!b.broken);assert.equal(s.halt,0);
 advance(s,1.5);assert.equal(b.heat,0);
 for(let i=0;i<Math.ceil(b.st.stability/(60*1.14));i++)shot();
 assert.ok(b.broken===b.st.breakTime&&b.stun>0&&b.heat===0&&b.hitStop>0&&!s.halt);
 for(let i=0;i<6;i++)shot();
 assert.equal(s.drain().filter(e=>e.broken).length,1);
 advance(s,.82);assert.equal(b.stun,0);assert.ok(b.armorBreak>0)
});
test('incoming vector decides guard and brace suppresses stagger',()=>{
 const s=create(),a=s.player,b=a.target;
 advance(s,.3,{block:true});
 s.damage(b,a,85,'bolt',centerOf(a),false,V(0,0,-1));
 assert.equal(a.heat,0);
 s.damage(b,a,85,'bolt',centerOf(a),false,V(0,0,1));
 assert.ok(a.heat>0);
 b.brace=1;s.damage(a,b,500,'cannon',centerOf(b));assert.equal(b.heat,0);assert.equal(b.stun,0)
});
test('dash coasts into buffered shot and a tap is consumed once',()=>{
 const s=create(),a=s.player;
 s.step(1/120,{dash:true,x:1});advance(s,.075);
 const peak=a.speed;s.step(1/120,{fire:true,fireTap:true});assert.equal(a.shots,0);
 advance(s,.086);assert.equal(a.shots,1);assert.ok(!a.dash&&a.speed<peak);
 advance(s,.5);assert.equal(a.shots,1)
});
test('windup has a separate sound and the finisher pauses longer',()=>{
 for(let slot=0;slot<3;slot++){
    const s=create(3,slot),a=s.player;
    a.target.p.z=a.p.z+7;
    const hits=[];let wind=0;
    for(let i=0;i<250;i++){
       s.step(1/120,{meleeTap:i===0||!!(a.act?.connected&&a.act.t/a.act.len>.53&&!a.meleeBuf)});
       for(const e of s.drain()){
          if(e.type==='swing')wind=s.t;
          if(e.type==='damage'){assert.ok(wind>0&&s.t-wind>.04); assert.equal(s.halt,0);hits.push(a.hitStop);wind=0}
       }
    }
    assert.equal(hits.length,a.st.melee.length);assert.ok(hits.at(-1)>hits[0]);if(slot===1)assert.ok(hits.at(-1)>.08)
 }
});

test('holding K cycles every string continuously without hitting through knockdown',()=>{
 for(const [id,st] of units.entries()){
    const s=create(0,id,{online:true,enemy:0}),[a,b]=s.actors;
    a.p.z=0;b.p.z=7;s.cover=[];
    const swings=[],hits=[];
    for(let i=0;i<720;i++){
       const hp=b.hp,protectedNow=!!b.down;
       s.step(1/120,{}, {1:{melee:true,meleeTap:i===0}});
       assert.equal(a.act?.kind,'slash',st.name+' idle at tick '+i);
       assert.equal(a.recovery,0);
       if(protectedNow)assert.equal(b.hp,hp,st.name+' hit through protection');
       for(const e of s.drain()){
          if(e.type==='swing')swings.push(e.step);
          if(e.type==='damage'&&e.a===a)hits.push(e)
       }
    }
    assert.ok(swings.length>=st.melee.length*3);
    assert.deepEqual(swings,swings.map((_,i)=>i%st.melee.length));
    assert.ok(hits.length>=st.melee.length&&hits[st.melee.length-1].finish);
    const started=a.attackNum;
    advance(s,1.2);assert.equal(a.attackNum,started);assert.equal(a.act,null)
 }
});
test('a powered miss costs boost and commits to the arc, with no cooldown after the tail',()=>{
 const s=create(0),a=s.player;s.brain=()=>({});
 a.target.p.z=a.p.z+a.st.reach;a.target.inv=1;
 s.step(1/120,{meleeTap:true});
 assert.equal(a.energy,a.st.boost-a.st.cost);
 const ev=advance(s,a.act.len-.035,{fire:true});
 assert.ok(!ev.some(e=>e.type==='damage'));assert.equal(a.shots,0);
 advance(s,.16,{fire:true});assert.equal(a.shots,1);
 const t=create(0),p=t.player;t.brain=()=>({});
 t.step(1/120,{meleeTap:true});assert.equal(p.energy,p.st.boost);
 advance(t,p.act.len);assert.equal(p.act,null);assert.equal(p.recovery,0);
 t.step(1/120,{meleeTap:true});assert.equal(p.act.step,1)
});
test('symmetric swings clash without actor-order damage',()=>{
 const s=create(0,0,{enemy:0}),a=s.player,b=a.target;b.p.z=a.p.z+7;
 s.brain=()=>({melee:true});const events=advance(s,.32,{melee:true});
 assert.equal(events.filter(e=>e.type==='clash').length,1);
 assert.equal(a.hp,a.max);assert.equal(b.hp,b.max);assert.ok(a.recovery&&b.recovery)
});
test('turn cap applies to both sides, no backwards shot, melee or rail',()=>{
 for(let id=0;id<3;id++){
    const s=create(3,id),a=s.player,b=a.target;
    b.p.z=a.p.z-11;
    for(let i=0;i<30;i++){
       const prev=a.yaw;s.step(1/120,{fire:true,meleeTap:true,ex:true});
       assert.ok(Math.abs(a.yaw-prev)<=a.st.turn/120+.00001);
       assert.ok(!a.act&&!a.shots)
    }
    advance(s,1.7,{fire:true});assert.ok(a.shots>0)
 }
});
test('orbit is continuous and gives a real counter-turn window on both sides',()=>{
 for(const x of [-1,1])for(let id=0;id<3;id++){
    const s=create(3,2,{enemy:id}),a=s.player,b=a.target;b.p.z=a.p.z+22;
    s.step(1/120,{ex:true,x});let n=0,mid=0;
    while(a.act&&++n<100){
       const prev=a.p.clone();s.step(1/120);
       assert.ok(prev.distanceTo(a.p)<1.7);mid=Math.max(mid,-x*a.p.x)
    }
    assert.ok(n>30&&n<90&&mid>4);assert.ok(facing(b,a)>1.88);
    assert.ok(canAim(a,b));s.brain=()=>({melee:true,fire:true});
    advance(s,.22);assert.ok(!b.shots&&!b.attackNum)
 }
});
test('orbit stops at a wall, and is not a teleport at long range',()=>{
 const s=create(3,2),a=s.player,b=a.target;
 b.p.z=a.p.z+64;s.step(1/120,{ex:true});assert.equal(a.ex,0);
 b.p.z=a.p.z+24;
 s.cover=[{alive:true,near:-13,far:-10,left:-35,right:35,h:23}];
 advance(s,.63,i=>({ex:i===0}));assert.ok(a.p.z< -14)
});
test('point blank scatter dominates distant damage and counts one trigger',()=>{
 const damage=[8,25,48,82].map(d=>{
    const s=create(3,2),a=s.player;a.target.p.z=a.p.z+d;
    advance(s,1,i=>({fire:i===0}));assert.ok(a.hit<=a.shots);
    return a.dealt
 });
 assert.ok(damage[0]>damage[1]&&damage[1]>damage[2]&&damage[2]>damage[3]&&damage[3]===0)
});
test('rail telegraph stays committed after lock, and bombardment can be escaped',()=>{
 for(const key of ['ex','ult']){
    const s=create(3,1),a=s.player,b=a.target;
    advance(s,.47,i=>({[key]:!i}));b.p.x+=55;
    advance(s,3);assert.equal(b.hp,b.max)
 }
});

test('C can land a rear strike on a turning heavy defender, but not through cover',()=>{
 const s=create(3,2,{enemy:1}),a=s.player,b=a.target;b.p.z=a.p.z+22;
 s.step(1/120,{ex:true,x:1});advance(s,.38);
 const events=advance(s,.4,i=>({meleeTap:!i}));
 const hit=events.find(e=>e.type==='damage');
 assert.ok(hit.rear&&hit.amount===Math.round(a.st.melee[0]*.95*1.35));
 const t=create(3,2,{enemy:1});t.player.target.p.z=-12;
 t.cover=[{alive:true,near:-17,far:-15,left:-20,right:20,h:23}];
 advance(t,.5,i=>({meleeTap:!i}));assert.equal(t.hitCount,0)
});
test('a moving target can escape the committed arc and pivot without any yaw snap',()=>{
 const s=create(3,2,{enemy:0}),a=s.player,b=a.target;b.p.z=a.p.z+20;s.brain=()=>({x:1,dash:s.t>.17&&s.t<.185});
 s.step(1/120,{ex:true,x:1});
 const end=a.act.end.clone();
 for(let i=0;i<90;i++){
   const yaw=b.yaw;
   s.step(1/120);
   const delta=b.yaw-yaw;
   assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<=b.st.turn/120+.000001);
   if(!a.act)break
 }
 assert.ok(a.p.distanceTo(end)<1.2&&b.p.distanceTo(end)>7);
});
test('a unit stepping across the orbit interrupts the manoeuvre',()=>{
 const s=create(3,2,{enemy:0}),a=s.player,b=a.target;b.p.z=a.p.z+20;s.dummy=1;
 s.step(1/120,{ex:true,x:-1});const end=a.act.end.clone();
 for(let i=0;i<100&&a.act;i++)s.step(1/120);
 assert.ok(a.recovery>0&&a.p.distanceTo(end)>1&&a.p.distanceTo(b.p)>=4.22)
});
test('response, reversal and dash release respect each chassis',()=>{
 const times=[];
 for(let slot=0;slot<3;slot++){
    const s=create(3,slot),a=s.player;
    let n=0;
    while(a.forward<.9&&++n<30)s.step(1/120,{z:1});
    assert.ok(n<15);times.push(n);
    advance(s,.14,{z:-1});assert.ok(a.forward<-.89);
    const v=create(3,slot);
    advance(v,.083,i=>({dash:!i,fire:true,x:1}));assert.equal(v.player.shots,0);
    advance(v,.067,{fire:true,x:1});assert.equal(v.player.shots,1);
    assert.equal(v.player.inv,0)
 }
 assert.ok(times[2]<times[0]&&times[0]<times[1])
});
test('a confirmed light attack can flow into a shot, without changing whiff rules',()=>{
 for(const slot of [0,2]){
    const s=create(3,slot),a=s.player;a.target.p.z=a.p.z+7;
    s.step(1/120,{meleeTap:true});const len=a.act.len;
    advance(s,len*.82,{fire:true});
    assert.equal(a.shots,1);assert.ok(!a.act&&s.hitCount>=1)
 }
});
function boltAt(s,x=0,z=10){
 const a=s.player;
 s.shots.push({a:a.target,b:a,p:centerOf(a).add(V(x,0,z)),v:V(0,0,-125),radius:.3,life:.9,age:0,dmg:150,type:'bolt'})
}
test('a late sidestep against a volley refunds once and empowers only one shot on all three frames',()=>{
 for(let id=0;id<3;id++){
   const s=create(0,id),a=s.player;s.brain=()=>({});
   for(let i=0;i<7;i++)boltAt(s,0,9+i*.18);
   assert.equal(s.incoming(a).label,'射击');
   const events=advance(s,.083,{x:1,dash:true});
   assert.equal(events.filter(e=>e.type==='evade').length,1);assert.equal(a.energy,a.st.boost-8);
   assert.ok(a.riposte>0&&a.hp===a.max);
   const fired=advance(s,.105,{fire:true});
   assert.ok(fired.some(e=>e.type==='shoot'&&e.charged));assert.equal(a.riposte,0);
   const shots=s.shots.filter(x=>x.a===a);
   assert.equal(shots.length,id===2?7:1);assert.ok(shots.every(x=>x.dmg===a.st.shot*1.4));
   s.shoot(a,a.target,46,a.st);assert.equal(s.shots.at(-1).dmg,a.st.shot)
 }
});
test('missing shots, cover and spawn immunity cannot generate a precision dodge',()=>{
 for(const k of ['miss','cover','spawn']){
   const s=create(),a=s.player;
   if(k==='cover')s.cover=[{alive:true,left:-12,right:12,near:a.p.z+4,far:a.p.z+5,h:20}];
   if(k==='spawn')a.inv=.45;
   boltAt(s,k==='miss'?12:0);
   assert.equal(s.incoming(a),null);
   assert.equal(advance(s,.3,{dash:true,x:1}).filter(e=>e.type==='evade').length,0);
   assert.equal(a.riposte,0)
 }
});
test('rail warning, dodge on the locked line, and counter expiration',()=>{
 const s=create(),a=s.player,b=a.target;
 s.useEx(b,a,36);advance(s,.49);assert.equal(s.incoming(a).label,'轨道炮');
 advance(s,.17);const events=advance(s,.1,{dash:true,x:1});
 assert.ok(events.some(e=>e.type==='evade'));assert.equal(a.hp,a.max);
 advance(s,.94);assert.equal(a.riposte,0)
});
test('a real melee contact can be evaded, a swing outside the arc cannot',()=>{
 for(const wrong of [true,false]){
   const s=create(),a=s.player,b=a.target;b.p.copy(a.p).add(V(0,0,6));
   b.yaw=wrong?0:Math.PI;s.slash(b,a,6,{});
   advance(s,.11);assert.equal(!!s.incoming(a),!wrong);
   const ev=advance(s,.08,{dash:true,x:-1});
   assert.equal(ev.some(e=>e.type==='evade'),!wrong)
 }
});
test('a stagger amplifies only subsequent unguarded hits during the break',()=>{
 const s=create(),a=s.player,b=a.target;
 b.heat=b.st.stability-5;
 const hit=()=>{s.damage(a,b,100,'bolt',centerOf(b));return s.drain().find(e=>e.type==='damage')};
 const start=hit();assert.ok(start.broken);assert.equal(start.amount,71);
 assert.equal(hit().amount,92);advance(s,.75);assert.equal(hit().amount,71)
});

import {encounter} from './escape.mjs';
test('emergency boost after first cut breaks a four-hit rush even on empty and while firing',()=>{
 for(const slot of [0,1,2])for(const wall of [true,false]){
   const s=encounter(slot,2,wall),a=s.player,b=a.target;
   a.energy=0;a.hot=1.2;a.dashCD=.49;
   advance(s,.19);assert.ok(a.stun&&a.escapeWindow&&a.received);
   const hp=a.hp;
   const events=advance(s,.25,i=>({dash:!i,fire:true}));
   assert.equal(events.filter(e=>e.emergency).length,1);
   assert.ok(a.p.distanceTo(b.p)>24);assert.ok(a.escapeCD>4.7);
   assert.equal(a.hp,hp);assert.ok(!a.stun&&!a.broken&&!a.riposte);
   if(!wall)assert.ok(events.some(e=>e.type==='shoot'&&e.a===a));
   advance(s,.22);assert.equal(a.hp,hp)
 }
});
test('near retreat uses ordinary energy, preserves a shot, and does not replace distant or lateral boosts',()=>{
 for(const [distance,z,x,withdraw] of [[6,0,0,true],[6,0,1,false],[22,-1,0,true],[26,-1,0,false],[23,0,0,false]]){
   const s=encounter(0,2),a=s.player,b=a.target;s.brain=()=>({});b.p.z=a.p.z+distance;
   const events=advance(s,.18,i=>({dash:!i,fireTap:!i,x,z}));
   assert.equal(!!a.retreat,withdraw);
   assert.equal(a.energy,a.st.boost-19);assert.ok(!a.escapeCD);
   // The point-blank lateral boost outruns the turret. Never fire out of arc.
   if(x)assert.equal(canAim(a,b),false);
   assert.equal(events.filter(e=>e.type==='shoot').length,x?0:1);
   if(withdraw)assert.ok(a.dash>0&&a.p.distanceTo(b.p)>distance+19)
 }
});
test('backstab in a two-on-two chooses the attacker rather than the locked target',()=>{
 const s=create(1,1),a=s.player,other=s.actors[3];s.brain=()=>({});
 other.p.copy(a.p).add(V(0,0,-6));
 s.damage(other,a,91,'slash',centerOf(a));
 const events=advance(s,.28,{dash:true});
 assert.ok(events.some(e=>e.emergency));assert.ok(a.p.z>-20);
 assert.equal(a.shots,0);assert.ok(Math.abs(a.yaw)<.1)
});
test('escape picks a lane along solid cover, and clears an arena corner without passing through the attacker',()=>{
 for(const corner of [true,false]){
  const s=encounter(1,2),a=s.player,b=a.target;
  if(corner){
    a.p.set(-EDGE,0,-EDGE);b.p.set(-EDGE+5,0,-EDGE+5)
  }else{
    s.cover=[{alive:true,left:-60,right:60,near:-37,far:-22,h:24}]
  }
  const start=a.p.clone();s.brain=()=>({});
  s.damage(b,a,100,'slash',centerOf(a));let pressed=false;
  for(let i=0;i<38;i++){
     const tap=!pressed&&s.halt<=0;if(tap)pressed=true;
     s.step(1/120,{dash:tap});
     assert.ok(a.p.z>=-EDGE&&a.p.x>=-EDGE&&a.p.distanceTo(b.p)>4.2);
     if(!corner)assert.ok(a.p.z>=-20.361)
  }
  assert.ok(start.distanceTo(a.p)>19)
 }
});
test('reserve cannot be farmed by repeated hits, blocked attacks or a bullet',()=>{
 const s=encounter(1,0),a=s.player,b=a.target;s.brain=()=>({});
 s.damage(b,a,25,'bolt',centerOf(a));assert.equal(a.escapeWindow,0);
 a.guard=true;a.guardTime=.44;s.damage(b,a,25,'slash',centerOf(a));assert.equal(a.escapeWindow,0);
 a.guard=false;s.damage(b,a,100,'slash',centerOf(a));advance(s,.43,{dash:true});assert.ok(a.escapeCD);
 s.damage(b,a,87,'slash',centerOf(a));
 const events=advance(s,.37,{dash:true,z:-1});
 assert.ok(!events.some(e=>e.emergency));assert.ok(a.escapeCD>4);
 advance(s,4.9);assert.equal(a.escapeCD,0)
});
test('buffered input during knockdown triggers recovery after impact, but only once',()=>{
 const s=encounter(0,1),a=s.player,b=a.target;s.brain=()=>({});
 s.damage(b,a,310,'slash',centerOf(a),true);
 s.halt=0;s.step(1/120,{dash:true});
 assert.ok(a.fall&&!a.dash);
 const events=advance(s,.38);
 assert.equal(events.filter(e=>e.emergency).length,1);
 assert.ok(!a.fall&&!a.stun&&a.escapeCD&&a.p.distanceTo(b.p)>24)
});
test('during reserve cooldown a buffered backstep can slip between cuts',()=>{
 const s=encounter(1,2),a=s.player,b=a.target;
 a.escapeCD=3;
 advance(s,.18);assert.ok(a.stun);
 const events=advance(s,.53,i=>({dash:!i,z:i===0?-1:0}));
 assert.ok(events.some(e=>e.retreat&&!e.emergency));assert.ok(a.p.distanceTo(b.p)>18);
 assert.ok(!a.fall&&a.escapeCD<3)
});
test('D tap sends two, hold launches all and the six delayed shots converge in one tick',()=>{
 for(const held of [false,true]){
   const s=create(3,3),a=s.player;
   advance(s,.36,i=>({sub:!i,subHeld:held}));
   const count=held?6:2;
   assert.equal(a.nodes.filter(n=>n.state==='hunt').length,count);
   let max=0,total=0;
   let last=0;
   for(let i=0;i<915;i++){
     s.step(1/120,{});
     const n=s.drain().filter(e=>e.kind==='node'&&e.type==='beam').length;
     if(n)last=s.t;max=Math.max(n,max);total+=n;
   }
   assert.equal(max,count);assert.equal(total,count*6);assert.ok(last>6&&last<6.3);
   assert.ok(a.nodes.every(n=>n.state==='dock'));advance(s,3);assert.equal(a.bank,100)
 }
});
test('D recalls in flight, intercepts bolts and beams outside the hull, collapses and recharges',()=>{
 const s=create(3,3),a=s.player,b=a.target;
 advance(s,.48,i=>({sub:!i,subHeld:true}));
 advance(s,.05,i=>({sub:!i,block:true}));
 assert.equal(a.field,0);advance(s,.45);assert.ok(a.field);
 const origin=centerOf(b),goal=centerOf(a);
 const wall=s.collide(origin,goal,b.team);
 assert.equal(wall.target,a);assert.ok(wall.point.distanceTo(goal)>3);
 s.shoot(b,a,36,b.st);advance(s,.4);assert.equal(a.hp,a.max);assert.equal(a.deflects,1);
 s.cast(b,origin,goal,100,'ult',.44,.12);assert.equal(a.deflects,2);assert.equal(a.hp,a.max);
 s.cast(b,origin,goal,1500,'ult',.44,.12);assert.equal(a.field,0);
 s.cast(b,origin,goal,100,'ult',.44,.12);assert.ok(a.hp<a.max);
 advance(s,4);assert.equal(a.bank,100)
});
test('D barrier tracks motion, blocks siege shell and rail, allows melee and outbound fire',()=>{
 for(const rail of [true,false]){
   const s=create(3,3,{enemy:1}),a=s.player,b=a.target;
   advance(s,.46,i=>({sub:!i,block:!i,x:1}));assert.ok(a.field);
   s.brain=()=>({ex:rail,fire:!rail});
   advance(s,1,{fire:true});assert.ok(a.deflects>0);assert.equal(a.hp,a.max);
   assert.ok(b.hp<b.max);
   s.damage(b,a,115,'slash',centerOf(a));assert.ok(a.hp<a.max)
 }
});
test('D secondary trigger combinations and respawn',()=>{
 for(const cmd of [{block:true,fire:true},{block:true,ex:true},{assist:true,fire:true},{vulcan:true},{fire:true}]){
   const s=create(3,3),a=s.player,b=a.target;
   const events=advance(s,1.22,i=>i<110?cmd:{});
   assert.ok(b.hp<b.max,JSON.stringify(cmd));
   if(cmd.ex){assert.equal(a.ex,0);assert.ok(a.silo>0);assert.equal(events.filter(e=>e.kind==='missile'&&e.type==='damage').length,4)}
   if(cmd.assist||cmd.block||cmd.vulcan)assert.equal(a.mag,9);
   else assert.ok(events.some(e=>e.kind==='charged'));
   s.respawn(a);assert.equal(a.bank,100);assert.ok(a.nodes.every(n=>n.state==='dock'))
 }
});
test('D full-power array duration, late defensive recall and six-vertex screen lifetime',()=>{
 const s=create(3,3,{enemy:1}),a=s.player;
 advance(s,4.86,i=>({sub:!i,subHeld:i<48}));
 assert.ok(a.nodes.every(n=>n.state==='hunt'&&n.volley===4));
 const hits=advance(s,.58,i=>({block:true,sub:!i}));
 assert.equal(hits.filter(e=>e.kind==='node'&&e.type==='beam').length,0);
 assert.ok(a.field>0);assert.equal(a.planes.length,8);
 const q=create(3,3);
 advance(q,5.61,i=>({block:!i,sub:!i}));assert.ok(q.player.field>0);
 advance(q,.2);assert.equal(q.player.field,0)
});
test('D super fires ten sustained pulses followed by one knockdown blast',()=>{
 const s=create(3,3,{enemy:1,map:0}),a=s.player,b=a.target;
 const events=advance(s,2.75,i=>({ult:!i}));
 const hits=events.filter(e=>e.type==='damage'&&e.kind==='ult');
 assert.equal(hits.length,11);assert.equal(events.filter(e=>e.type==='nova').length,1);
 assert.ok(!hits[9].finish&&hits[10].finish&&hits[10].amount>300);
 assert.equal(a.dealt,1719);assert.ok(b.fall>0);assert.ok(b.p.distanceTo(a.p)>41)
});
test('D support beam penetrates solid cover',()=>{
 const s=create(3,3,{enemy:1}),a=s.player,b=a.target;
 s.cover=[{alive:true,breakable:false,left:-20,right:20,near:-5,far:1,h:40}];
 const events=advance(s,2.75,i=>({ult:!i}));
 const nova=events.find(e=>e.type==='nova');
 assert.ok(nova?.contact&&nova.pos.z>1);assert.ok(b.hp<b.max)
});
test('D materializes once, interrupts a close attacker and remains immune until ignition',()=>{
 const s=create(3,3),a=s.player,b=a.target;
 b.p.copy(a.p);b.p.z+=6;
 let e=advance(s,landAt-.04,i=>({ult:!i,x:1,z:1}));
 assert.ok(a.act.support&&!a.act.landed);assert.equal(b.hp,b.max);
 b.inv=.45;b.act={kind:'slash',t:0,len:1,step:0,target:a};
 e.push(...advance(s,.14));assert.equal(b.act,null);assert.ok(b.kick.z>50&&b.p.y>0);
 assert.equal(e.filter(x=>x.type==='supplyImpact').length,1);
 for(let i=0;i<104;i++){
    assert.equal(s.damage(b,a,500,'rail',centerOf(a)),false);
    s.step(1/120,{up:true,x:.8,melee:true,dash:true});s.drain();
 }
 assert.equal(a.hp,a.max);assert.equal(a.p.z,-20);assert.equal(a.p.x,0);
 assert.ok(b.p.distanceTo(a.p)>24);
 assert.equal(a.act.tick,0);advance(s,.24);
 assert.ok(a.act.tick>0);assert.ok(s.damage(b,a,20,'bolt',centerOf(a)));
 advance(s,1.4);assert.equal(a.act,null);assert.equal(a.brace,0);assert.equal(a.inv,0)
});
test('airborne support stays at ignition coordinates through printing, recoil and release',()=>{
 for(const map of [0,3]){
    const s=create(3,3,{map}),a=s.player;
    s.cover=[];a.p.set(3,32,-21);a.airborne=true;a.v.set(12,19,5);a.kick.set(6,-7,4);
    const origin=a.p.clone(),events=[];
    for(let i=0;i<440;i++){
       s.step(1/120,{ult:i===0,x:1,z:1,down:true});
       events.push(...s.drain());
       assert.ok(a.p.equals(origin)&&a.airborne,'moved at tick '+i);
       if(i>0&&!a.act)break;
       assert.ok(a.act?.support)
    }
    assert.equal(a.act,null);
    assert.equal(events.filter(e=>e.a===a&&e.type==='landing').length,0);
    assert.equal(events.filter(e=>e.a===a&&e.type==='damage'&&e.kind==='ult').length,11);
    assert.ok(Math.abs(events.find(e=>e.type==='supplyImpact').pos.y-origin.y)<.2);
    assert.ok(events.some(e=>e.type==='nova'));
    advance(s,.1,{down:true});
    assert.ok(a.p.y<origin.y)
 }
});
test('D pins moving lock through field, parry, dash and knockdown across the arena',()=>{
 const s=create(3,3,{enemy:3}),a=s.player,b=a.target;
 a.p.z=-101;b.p.z=99;a.p.y=CEILING;a.airborne=true;
 s.cover=[];a.yaw=Math.PI;
 const e=advance(s,2.72,i=>{
   if(s.t>1.55){
      b.inv=.3;b.guard=true;b.guardTime=.02;b.dash=.1;b.fall=.2;
      b.field=3;b.p.x=Math.sin(s.t*4)*90;b.p.y=16;
   }
   return {ult:!i}
 });
 assert.equal(a.p.y,CEILING);assert.ok(a.received===0&&b.hp<b.max);
 const hit=e.filter(x=>x.type==='damage'&&x.kind==='ult');
 assert.equal(hit.length,11);assert.ok(hit.every(x=>!x.guard&&x.amount>0));
 assert.ok(new Set(hit.map(x=>x.pos.x)).size>6);
 assert.ok(e.find(x=>x.type==='beamStart').pos.distanceTo(a.p)>12)
});
test('D mirror charges fire both volleys and consume only pulses overlapping startup',()=>{
 const s=create(3,3,{enemy:3}),a=s.player,b=a.target;
 s.brain=()=>({ult:s.t>.18&&s.t<.24});
 const e=advance(s,3.6,i=>({ult:!i}));
 for(const q of [a,b]){
   assert.equal(e.filter(x=>x.type==='beam'&&x.a===q).length,11);
   assert.equal(e.filter(x=>x.type==='damage'&&x.a===q).length,q===a?8:11);
   assert.ok(q.hp<q.max);assert.equal(q.act,null)
 }
});
test('D ignores target switches during charge, hands off a destroyed lock to a living foe',()=>{
 const s=create(1,3),a=s.player,b=a.target;a.gauge=100;s.brain=()=>({});
 advance(s,.75,i=>({ult:!i,lock:i===40}));
 assert.equal(a.target,b);assert.equal(a.act.target,b);
 s.damage(a,b,99999,'bolt',centerOf(b));const e=advance(s,2.2);
 const nova=e.find(x=>x.type==='nova');assert.ok(nova?.contact);assert.notEqual(a.target,b);
 assert.ok(a.target.hp<a.target.max)
});

test('orbital arena has no ground collision and maintains altitude after thrust',()=>{
 const b=create(0,0,{map:3});b.brain=()=>({});
 const a=b.player;
 assert.equal(a.p.y,32);assert.equal(b.cover.length,0);
 advance(b,.45,{up:true});advance(b,1.2);
 const altitude=a.p.y;
 assert.ok(altitude>41);advance(b,.5);assert.ok(Math.abs(a.p.y-altitude)<.01);
 const events=advance(b,2,{down:true});
 assert.ok(a.airborne&&a.p.y===0&&!events.some(e=>e.type==='landing'));
 assert.equal(create(0,0,{map:2}).fleet,null)
});
test('opposing fleets exchange fire and take losses without consuming team reserves',()=>{
 const b=create(1,3,{map:3});b.brain=()=>({});
 const {fleet}=b,ships=fleet.units.filter(u=>u.ship);
 assert.equal(ships.length,16);assert.equal(fleet.units.length,88);
 const events=advance(b,30);
 for(const type of ['hullHit','broadside','fleetKill'])assert.ok(events.some(e=>e.type===type),type);
 assert.ok(events.some(e=>e.type==='fleetKill'&&e.ship));
 assert.deepEqual(b.reserves,[2,2]);assert.equal(fleet.tally,0);
 assert.equal(b.actors.length,4);assert.equal(b.result,null);
 assert.ok(b.actors.every(a=>a.hp===a.max&&b.actors.includes(a.target)));
 assert.ok(ships[0].p.distanceTo(V(0,32,0))>150)
});
test('a single shot destroys an enemy escort and continues through to the duel target',()=>{
 const b=create(0,0,{map:3}),a=b.player,f=b.fleet,target=a.target;
 const [friend,enemy]=[0,1].map(team=>f.units.find(u=>!u.ship&&u.team===team));
 for(const u of f.units)u.p.set(100,100,100);
 for(const u of [friend,enemy])u.p.set(0,36,0);
 a.gauge=22;
 b.shots.push({a,b:target,p:V(0,36,-32),v:V(0,0,100),age:0,life:2,radius:.26,type:'bullet',dmg:123});
 b.updateShots(.85);
 assert.ok(enemy.dead&&target.hp<target.max);assert.equal(friend.hp,1);
 assert.equal(f.tally,1);assert.equal(a.target,target);assert.ok(a.gauge>=25);
 enemy.dead=.01;f.step(b,.02);assert.equal(enemy.hp,1);assert.equal(enemy.dead,0);
 b.reset(245);assert.equal(b.fleet.tally,0);assert.equal(b.fleet.rounds.length,0)
});
test('orbital crossfire counts only enemy escorts once even across multiple pulses',()=>{
 const b=create(0,3,{map:3}),a=b.player;
 for(const u of b.fleet.units)u.p.set(100,100,100);
 const enemies=b.fleet.units.filter(u=>!u.ship&&u.team===1).slice(0,3);
 enemies.forEach((u,i)=>u.p.set(0,37,i*9));
 for(let i=0;i<2;i++)b.emit('beam',{a,from:V(0,37,-12),to:V(0,37,20),width:1});
 assert.equal(b.fleet.tally,3);assert.equal(a.gauge,31);assert.equal(a.kills,0)
});
test('orbital support stays at altitude and fires all eleven pulses',()=>{
 const b=create(3,3,{map:3,enemy:1});b.brain=()=>({});
 const events=advance(b,3.1,i=>({ult:i===0}));
 assert.equal(events.filter(e=>e.type==='damage'&&e.kind==='ult').length,11);
 assert.equal(b.player.p.y,32);assert.ok(b.player.airborne)
});
test('orbital shell keeps a straight trajectory and retains explosive damage',()=>{
 const b=create(0,1,{map:3});b.brain=()=>({});
 advance(b,.05,{fire:true});
 const shot=b.shots.find(s=>s.type==='shell');assert.equal(shot.gravity,0);
 const vy=shot.v.y;b.updateShots(.03);assert.equal(shot.v.y,vy);
 const events=advance(b,1.1);assert.ok(events.some(e=>e.type==='blast'));assert.ok(b.player.dealt>0)
});
test('heavy launcher raises for 24 ticks before a single round; shield rockets remain instant',()=>{
 for(const map of [0,3]){
    const b=create(0,3,{enemy:1,map});b.brain=()=>({});
    const a=b.player;
    const first=advance(b,1/120,{ex:true});
    assert.ok(first.some(e=>e.type==='ex'&&e.launcher));assert.equal(a.ex,5.4);
    assert.equal(a.act.kind,'bazooka');assert.equal(a.act.target,a.target);
    const wind=[...first,...advance(b,22/120)];
    assert.ok(!wind.some(e=>e.type==='auxShot'||e.type==='shoot'||e.type==='blast'));
    assert.equal(a.shots,0);assert.equal(b.shots.length,0);assert.equal(a.rocketTime,0);
    assert.equal(a.recoilTime,0);assert.equal(a.aim,0);
    const released=advance(b,1/120),start=released.find(e=>e.type==='auxShot'&&e.heavy);
    assert.equal(released.filter(e=>e.heavy).length,1);assert.equal(a.act,null);
    assert.ok(start?.dir.isVector3&&Math.abs(start.dir.length()-1)<1e-6);
    assert.equal(a.rocketTime,1.25);assert.equal(a.shots,1);assert.equal(a.aim,0);assert.equal(a.recoilTime,0);
    const q=b.shots[0];assert.equal(q.type,'shell');assert.equal(q.dmg,325);
    assert.equal(q.gravity,map?0:36);
    const events=advance(b,1.5);
    assert.equal(events.filter(e=>e.type==='blast'&&e.kind==='shell').length,1);
    assert.equal(a.rocketTime,0);assert.ok(a.ex>0&&a.dealt>0);
    const shield=create(3,3,{map});
    const volley=advance(shield,1/120,{ex:true,block:true});
    assert.equal(shield.shots.filter(s=>s.type==='missile').length,4);
    assert.equal(shield.player.rocketTime,0);assert.ok(!volley.some(e=>e.heavy))
 }
});

test('held dash coasts into steerable sprint, without repeating invulnerability or consuming melee reserves',()=>{
 for(const [slot,st] of units.entries()){
   const s=create(0,slot),a=s.player;s.brain=()=>({});
   const events=advance(s,.68,i=>({dash:!i,dashHeld:true,x:1}));
   assert.equal(events.filter(e=>e.type==='dash').length,1);
   assert.ok(a.sprinting&&a.speed>st.speed*1.95&&a.sprint<.9&&a.sprint>.8);
   assert.ok(!a.inv&&!a.evadeWindow&&!a.dash&&a.energy>=st.boost-19);
   const before=a.v.clone();
   advance(s,.16,{dashHeld:true,x:-1});assert.ok(a.v.dot(before)<0);
   const partial=a.sprint;
   advance(s,.24,{x:-1});assert.ok(!a.sprinting&&a.sprint>partial&&a.speed<st.speed*1.1);
   advance(s,.8);assert.equal(a.sprint,1)
 }
});
test('sprint drains in training, stays empty until released, and does not block gunfire or guarding',()=>{
 const s=create(3,3),a=s.player;
 const events=advance(s,.45,i=>({dash:!i,dashHeld:true,fire:true}));
 assert.ok(a.sprinting&&a.shots&&events.some(e=>e.type==='dash'));
 const partial=a.sprint;
 advance(s,.18,{dashHeld:true,block:true});assert.ok(a.guard&&!a.sprinting);assert.equal(a.sprint,partial);
 advance(s,4,{dashHeld:true,x:1});assert.equal(a.sprint,0);assert.ok(!a.sprinting);
 advance(s,.5,{dashHeld:true});assert.equal(a.sprint,0);
 advance(s,1.5);assert.ok(Math.abs(a.sprint-.5)<1e-6);
 advance(s,1.5);assert.equal(a.sprint,1);
 advance(s,.25,i=>({dash:!i}));assert.ok(!a.sprinting);assert.equal(a.sprint,1)
});
test('neutral retreat keeps moving away while held; melee takes priority over sprint',()=>{
 const s=create(0,3),a=s.player,b=a.target;s.brain=()=>({});b.p.z=a.p.z+10;
 advance(s,.43,i=>({dash:!i,dashHeld:true}));
 assert.ok(a.sprinting&&a.v.dot(a.p.clone().sub(b.p))>0&&a.p.distanceTo(b.p)>44);
 b.p.copy(a.p);b.p.z+=10;
 advance(s,.04,i=>({dashHeld:true,meleeTap:!i}));
 assert.ok(!a.sprinting&&a.act?.kind==='slash')
});
test('full rush lasts 3.5 seconds beyond the initial dodge, respawn resets it',()=>{
 const s=create(0,3,{map:3}),a=s.player;s.brain=()=>({});
 let ticks=0;
 for(let i=0;i<480;i++){
   s.step(1/120,{dash:!i,dashHeld:true,x:1});
   if(a.sprinting)ticks++
 }
 assert.equal(ticks,3.5*120);assert.equal(a.sprint,0);
 s.respawn(a);assert.equal(a.sprint,1);assert.ok(!a.sprinting&&!a.dashHold)
});

test('weapon report counts HP lost, groups firing modes and excludes blocked and excess damage',()=>{
 const s=create(0,3,{enemy:0}),a=s.player,b=a.target;
 const hit=(kind,power)=>s.damage(a,b,power,kind,centerOf(b));
 b.inv=.5;assert.equal(hit('shell',100),false);b.inv=0;
 b.guard=true;b.guardTime=.02;assert.equal(hit('slash',100),false);b.guard=false;b.inv=0;
 b.hp=200;hit('bolt',50);hit('charged',50);hit('node',100);hit('ult',1000);s.checkResult();
 assert.equal(s.result.damage,200);
 assert.deepEqual(s.result.weapons.map(w=>[w.name,w.damage]),[['蓄能光束枪',72],['星环浮游炮',71],['超绝米加粒子炮',57]]);
 s.reset(245);s.timeLeft=0;s.checkResult();assert.deepEqual(s.result.weapons,[])
});
test('shared pellet, shell and missile effects are attributed to the actual weapons',()=>{
 const s=create(0,3,{enemy:0}),a=s.player,b=a.target;s.brain=()=>({});b.p.z=a.p.z+16;
 advance(s,.3,i=>({vulcan:!i,assist:!i,fire:!i}));
 assert.equal(a.weaponDamage['头部火神炮'],6);assert.equal(a.weaponDamage['右臂机枪'],15);
 for(const kind of ['shieldBeam','shell','missile'])s.damage(a,b,50,kind,centerOf(b));
 s.timeLeft=0;s.checkResult();
 assert.deepEqual(new Set(s.result.weapons.map(w=>w.name)),new Set(['头部火神炮','右臂机枪','盾内光束炮','重型火箭筒','盾载四联导弹']));
 assert.equal(s.result.weapons.reduce((sum,row)=>sum+row.damage,0),a.dealt);
 const team=create(1,1,{ally:2,enemy:0,other:3}),[main,target,wing]=team.actors;
 target.heat=35;
 for(const [actor,kind] of [[main,'shell'],[wing,'pellet'],[wing,'missile']])team.damage(actor,target,100,kind,centerOf(target));
 assert.ok(target.broken);
 team.respawn(wing);team.damage(wing,target,20,'pellet',centerOf(target));
 team.timeLeft=0;team.checkResult();
 assert.deepEqual(team.result.weapons.map(w=>[w.unit,w.name,w.damage]),[[1,'双持霰弹枪',89],[0,'爆破榴弹炮',71],[1,'追踪蜂群',71]]);
 assert.equal(team.result.damage,231)
});

const employee=units.findIndex(s=>s.office);
test('office prototype iterates on real hits only, then resets on reload',()=>{
 const sim=create(0,employee,{enemy:0}),a=sim.player,b=a.target;sim.brain=()=>({});b.p.z=a.p.z+22;
 const fire=()=>advance(sim,.35,i=>({fire:!i})).find(e=>e.type==='damage')?.amount;
 b.inv=.4;assert.equal(fire(),undefined);assert.equal(a.desk.version,1);
 b.inv=0;assert.equal(fire(),47);assert.equal(fire(),52);assert.equal(a.desk.version,3);
 advance(sim,2.1,i=>({reload:!i}));assert.equal(a.desk.version,1);assert.equal(a.mag,a.st.mag)
});
test('keyboard exposes a target for allies, samples respect defenses, growth needs three distinct moves',()=>{
 const s=create(1,employee,{ally:0,enemy:1,other:3}),[a,b,mate,other]=s.actors;
 s.brain=()=>({});const hit=(kind,target=b,actor=a)=>s.damage(actor,target,10,kind,centerOf(target));
 const max=mate.max;hit('slash');assert.equal(b.exposed,4);
 s.damage(mate,b,100,'bolt',centerOf(b));assert.equal(mate.dealt,82);
 for(let i=0;i<6;i++)hit('bolt');
 assert.equal(a.desk.samples,5);assert.equal(a.desk.version,5);assert.equal(a.desk.level,0);
 b.inv=.1;assert.ok(!hit('facts'));assert.equal(a.desk.samples,5);
 b.inv=0;b.guard=true;b.guardTime=.3;
 const before=a.dealt;s.damage(a,b,247,'facts',centerOf(b));assert.equal(a.dealt-before,87);assert.equal(a.desk.samples,0);
 assert.equal(a.desk.level,1);assert.equal(mate.max,max+120);assert.equal(mate.hp,mate.max);
 b.guard=false;hit('bolt');hit('bolt',other);assert.equal(a.desk.samples,1);assert.equal(a.desk.sampleKey,other.key);
 for(let i=0;i<5;i++){hit('bolt');hit('slash');hit('blue')}
 assert.equal(a.desk.level,3);assert.equal(mate.max,max+360);assert.equal(b.max,b.st.hp);
 s.timeLeft=0;s.checkResult();assert.equal(s.result.weapons.reduce((n,x)=>n+x.damage,0),s.result.damage)
});
test('three proposals hit separately but count as one ability, recover health and energy',()=>{
 const s=create(0,employee,{enemy:0}),a=s.player,b=a.target;s.brain=()=>({});b.p.z=a.p.z+23;
 a.energy=30;a.regenWait=3;a.hp-=170;
 const hits=advance(s,.53,i=>({sub:!i})).filter(e=>e.type==='damage');
 assert.deepEqual(hits.map(e=>e.kind).sort(),['blue','gold','pink']);
 assert.equal(a.hp,a.max-70);assert.equal(a.energy,50);assert.equal(a.desk.samples,3);assert.deepEqual(a.desk.skills,[2]);
 assert.equal(a.weaponDamage['多元兼容'],a.dealt)
});
test('stamp tracks then commits to a position, miss causes rework',()=>{
 for(const dodge of [true,false]){
   const s=create(0,employee,{enemy:0,map:3}),a=s.player,b=a.target;s.brain=()=>({});a.gauge=100;
   advance(s,.4,i=>({ult:!i}));b.p.x=10;advance(s,.36);assert.equal(s.zones[0].p.x,10);
   if(dodge)b.p.x=-25;
   const events=advance(s,.45);assert.equal(events.some(e=>e.type==='rework'),dodge);
   if(dodge){assert.ok(a.stun>.6);assert.equal(a.dealt,0)}
   else assert.ok(a.weaponDamage['敢为极致']>1400)
 }
});

for(const [slot,st] of units.entries()){
 test(st.name+' melee accepts single and rapid taps during startup at full reach',()=>{
   for(const count of [1,st.melee.length]){
     const s=create(3,slot),a=s.player;
     a.target.p.z=a.p.z+st.reach;
     let taps=0;
     const events=advance(s,2,i=>{
       if(s.halt>0||taps>=count||i<taps*6)return {};
       taps++;return {meleeTap:true}
     });
     assert.deepEqual(events.filter(e=>e.type==='swing').map(e=>e.step),Array.from({length:count},(_,i)=>i));
     assert.equal(s.hitCount,count)
   }
 });
 test(st.name+' respects distance, guard and character-specific escape timing',()=>{
   for(const scenario of ['far','miss','escape','guard']){
     const s=create(0,slot,{enemy:0,online:true}),a=s.player,b=a.target;
     a.p.z=-20;b.p.z=a.p.z+(scenario==='far'?48:st.reach);
     if(scenario==='miss')b.inv=.32;
     if(scenario==='guard'){b.guard=true;b.guardTime=.5}
     let first=null,hits=0,dashed=false;
     for(let i=0;i<300;i++){
       const dash=scenario==='escape'&&!dashed&&first!==null&&s.halt<=0&&s.t-first>.09;
       dashed||=dash;
       // Inspect one string in isolation. A longer hold now starts the next.
       s.step(1/120,{},{1:{melee:a.attackNum<(scenario==='guard'?1:st.melee.length)},2:{dash,block:scenario==='guard'}});
       for(const e of s.drain())if(e.type==='damage'){first??=s.t;hits++}
     }
     assert.equal(a.attackNum,scenario==='guard'?1:st.melee.length,scenario);
     const expected={far:0,miss:st.melee.length-1,escape:st.sword?st.melee.length:1,guard:1};
     assert.equal(hits,expected[scenario],scenario)
   }
 });
}

test('contact stops only the duelling pair, not the clock, wingman or other shots',()=>{
 const s=create(1,3,{online:true,enemy:0,ally:2,other:1}),[a,b,c]=s.actors;
 const t=s.t,p=c.p.clone();
 s.damage(a,b,108,'slash',centerOf(b));
 s.shots.push({a:c,b:s.actors[3],p:V(0,22,0),v:V(0,0,40),type:'bolt',dmg:12,radius:.1,age:0,life:1});
 const held=b.p.clone();assert.ok(a.hitStop&&b.hitStop&&!c.hitStop);
 s.step(1/120,{},{3:{x:1}});
 assert.ok(s.t>t&&!s.halt&&c.p.distanceTo(p)>0);
 assert.equal(b.p.distanceTo(held),0);assert.ok(s.shots[0].p.z>0)
});
test('directional recovery spends energy once and preserves emergency reserve on every frame',()=>{
 for(const [slot,st] of units.entries())for(const map of [0,3])for(const x of [-1,1]){
   const s=create(0,slot,{map,online:true}),a=s.player,b=a.target;
   const pos=a.p.clone(),energy=a.energy;
   s.damage(b,a,244,'slash',centerOf(a),true);
   advance(s,.16,i=>({dash:i===0,x:i?0:x}));
   assert.ok(a.fall&&!a.dash);
   const events=advance(s,.15);
   assert.equal(events.filter(e=>e.tech).length,1,st.name);
   assert.ok(a.p.clone().sub(pos).x*x< -3,st.name);
   assert.equal(a.energy,energy-16);assert.ok(!a.fall&&!a.stun&&!a.escapeCD);
   assert.ok(!advance(s,.45).some(e=>e.tech))
 }
});
test('touchdown starts a protected skid and the grounded pilot has to get up before guarding',()=>{
 const s=create(),a=s.player;
 s.damage(a.target,a,240,'slash',centerOf(a),true);
 const events=advance(s,.67);
 assert.equal(events.filter(e=>e.type==='slam').length,1);
 assert.ok(a.fall&&a.stun&&a.inv&&a.kick.length()>1&&!a.launch);
 advance(s,.42,{block:true});assert.ok(!a.guard&&!a.airborne&&a.down.groundAt);
 const wake=advance(s,.37,{block:true}).filter(e=>e.type==='wake');
 assert.equal(wake.length,1);assert.equal(wake[0].move,'stand');assert.ok(!a.guard);
 advance(s,.07,{block:true});assert.ok(a.guard&&a.inv&&!a.fall&&!a.stun&&!a.down)
});
test('directional tech on cooldown needs energy, neutral reserve works even while hot',()=>{
 for(const ready of [false,true]){
   const s=create(0,0,{online:true}),a=s.player;a.hot=1;a.energy=0;a.escapeCD=ready?0:3;
   s.damage(a.target,a,198,'slash',centerOf(a),true);
   const events=advance(s,.3,i=>({dash:i===2,x:1}));
   assert.ok(!events.some(e=>e.tech));assert.equal(events.some(e=>e.emergency),ready);
   assert.equal(!!a.fall,!ready)
 }
});
test('light fire preserves control, heavy shells launch, stability varies by unit',()=>{
 for(const [slot,st] of units.entries()){
   const s=create(0,slot,{online:true}),a=s.player;
   assert.equal(st.stability,st.zeta?248:st.unicorn?272:st.dragon?259:st.sword?330:st.sf?214:st.code==='X'?250:[250,340,190,280,225,200,235][slot]);
   for(const kind of ['vulcan','node','gatling','bolt']){
     s.damage(a.target,a,25,kind,centerOf(a));assert.ok(!a.stun&&!a.hitStop&&a.reaction)
   }
   a.heat=0;s.damage(a.target,a,325,'shell',centerOf(a));
   assert.ok(a.launch&&a.kick.length()>20);assert.equal(!!a.broken,st.stability<=231*1.18);
   assert.ok(advance(s,.27,i=>({dash:i===1,z:-1})).some(e=>e.tech))
 }
});
test('guard tap in hitstop is remembered without granting a free parry',()=>{
 const s=create(),a=s.player;
 s.damage(a.target,a,99,'slash',centerOf(a));
 advance(s,a.hitStop+a.stun+.012,i=>({block:!i}));assert.ok(a.guard&&a.guardTime>=.184);
 advance(s,.16);assert.ok(!a.guard)
});
test('overlapping cuts cannot reset hitstop indefinitely or prevent recovery',()=>{
 const s=create(1,0,{enemy:1,ally:3,other:2,online:true}),[a,b,,d]=s.actors;
 let recovered=false;
 for(let i=0;i<115;i++){
   s.damage(i%2?b:d,a,4,'slash',centerOf(a));
   s.step(1/120,{},{});
   if(i>12&&!a.hitStop&&!a.stun)recovered=true
 }
 assert.ok(recovered&&a.received>100)
});

test('G disc makes three passes while the rifle stays available, then returns',()=>{
 const sim=create(3,6,{enemy:0}),a=sim.player;
 const ev=advance(sim,2.35,i=>({sub:!i,fire:i===28}));
 assert.equal(ev.filter(e=>e.type==='damage'&&e.kind==='wheel').length,3);
 assert.ok(a.weaponDamage['光子步枪']&&a.weaponDamage['跃斩轮刃']);
 assert.equal(sim.drones.length,0)
});
test('G twin guns, wing missiles and gravity well run on the shared combat clock',()=>{
 for(const map of [0,3]){
   const sim=create(3,6,{enemy:0,map}),a=sim.player;
   const cross=advance(sim,1.9,i=>({ex:!i}));
   const beams=cross.filter(e=>e.type==='beam'&&e.kind==='gravity');
   assert.equal(beams.length,4);assert.ok(beams[0].from.distanceTo(beams[1].from)>3);assert.ok(beams[2].from.distanceTo(beams[3].from)<1.1);
   assert.ok(a.weaponDamage[a.st.moves[3]]>0);
   const start=sim.lastID;
   const ev=advance(sim,2.6,i=>({ult:!i}));
   assert.equal(sim.lastID-start,21);
   const volley=ev.filter(e=>e.type==='beam'&&e.a===a);
   assert.deepEqual(volley.map(e=>e.kind),['gravity','gravity','singularity','singularity','nucleus']);
   assert.ok(volley[0].from.distanceTo(volley[1].from)>3);
   assert.ok(volley.slice(0,2).every(e=>e.from.y>a.p.y+6));
   assert.equal(ev.filter(e=>e.type==='damage'&&e.kind==='collapseRifle').length,2);
   assert.equal(ev.filter(e=>e.type==='damage'&&e.kind==='singularity'&&e.finish).length,1);
   assert.equal(sim.zones.length,0);assert.ok(a.weaponDamage[a.st.moves[4]]>800)
 }
});
test('G guarded ultimate rejects out of range, closes with two swords and scores separately',()=>{
 const sim=create(3,6,{enemy:0}),a=sim.player,b=a.target;
 advance(sim,.1,{block:true,ult:true});assert.equal(a.gauge,100);assert.equal(a.cutGauge,100);assert.equal(a.act,null);
 b.p.z=a.p.z+20;
 const events=advance(sim,2.2,i=>({block:true,ult:!i}));
 assert.equal(events.filter(e=>e.type==='swing').length,3);
 assert.equal(events.filter(e=>e.type==='damage'&&e.finish).length,1);
 assert.deepEqual(Object.keys(a.weaponDamage),[a.st.moves[5]]);
 assert.ok(a.dealt>1100&&a.p.z>b.p.z)
});
test('G can spend either ultimate first, then the other without recharging the first',()=>{
 for(const sword of [false,true]){
    const s=create(0,6,{enemy:1,map:3}),a=s.player,b=a.target;
    s.cover=[];s.brain=()=>({});
    assert.equal(a.gauge,a.cutGauge);
    a.gauge=a.cutGauge=100;
    const launch=cut=>{
       a.p.set(0,32,-10);b.p.set(0,32,10);a.yaw=0;
       s.step(1/120,{ult:!cut,rail:cut});
       assert.equal(a.act?.kind,cut?'overdriveCut':'collapse');
       assert.equal(s.drain().find(e=>e.type==='ult').name,a.st.moves[cut?5:4]);
       assert.equal(cut?a.cutGauge:a.gauge,0)
    };
    launch(sword);
    assert.equal(sword?a.gauge:a.cutGauge,100);
    for(let i=0;i<400&&(a.act||a.recovery||a.hitStop);i++){s.step(1/120);s.drain()}
    assert.ok(!a.act&&!a.recovery);
    const partial=sword?a.cutGauge:a.gauge;
    assert.ok(partial>0&&partial<4);
    launch(!sword);
    assert.ok((sword?a.cutGauge:a.gauge)>=partial)
 }
});
test('G remembers a cannon tap while turning back after the sword passes through a target',()=>{
 const s=create(3,6,{enemy:1,map:3,meleeDrill:6,drill:0}),a=s.player;
 s.step(1/120,{rail:true});
 for(let n=0;n<350&&a.act;n++)s.step(1/120);
 assert.ok(a.p.z>a.target.p.z&&!canAim(a,a.target));
 advance(s,.68,i=>({ult:!i}));
 assert.equal(a.act?.kind,'collapse');
 assert.ok(canAim(a,a.target)&&a.cutGauge>45&&a.gauge<10)
});
test('G keeps the buffered sword distinct from the cannon and rejects an uncharged sword',()=>{
 const s=create(0,6,{enemy:1}),a=s.player,b=a.target;
 s.cover=[];s.brain=()=>({});b.p.z=a.p.z+20;
 a.gauge=100;a.cutGauge=12;
 advance(s,.4,i=>({rail:!i}));
 assert.ok(!a.act&&a.gauge===100&&a.cutGauge<14);
 a.recovery=.11;a.cutGauge=100;a.hitStop=.05;
 advance(s,.2,i=>({block:!i,ult:!i}));
 assert.equal(a.act?.kind,'overdriveCut');
 assert.equal(a.gauge,100);assert.ok(a.cutGauge<1)
});
test('G disc and rifle respect solid cover, no lingering disc after pilot death',()=>{
 const sim=create(3,6,{enemy:0}),a=sim.player;
 sim.cover=[{alive:true,breakable:false,left:-25,right:25,near:-4,far:0,h:36}];
 advance(sim,1.7,i=>({sub:!i,fire:i===35}));assert.equal(a.dealt,0);assert.equal(sim.drones.length,0);
 sim.useSub(a,a.target);a.dead=true;sim.updateDrones(1/120);assert.equal(sim.drones.length,0)
});

test('CPU exhibition keeps all seats autonomous on every map, including mirrored picks',()=>{
 for(const watch of ['1v1','2v2','ffa'])for(let map=0;map<4;map++){
    const b=create(3,0,{watch,map,enemy:0,ally:0,other:0});
    assert.equal(b.bots.length,watch==='1v1'?2:4);
    assert.equal(b.training,false);
    for(const a of b.actors){
       assert.ok(!a.isPlayer&&a.target&&a.team!==a.target.team);
       assert.equal(b.opponents(a).length,watch==='ffa'?3:watch==='2v2'?2:1);
       assert.ok(!b.cover.some(c=>a.p.x>=c.left-2&&a.p.x<=c.right+2&&a.p.z>=c.near-2&&a.p.z<=c.far+2))
    }
    assert.ok(b.reserves.every(n=>!n));
    const seen=[];
    b.brain=a=>{seen.push(a.key);return {}};
    b.step(1/120,{meleeTap:true});
    assert.deepEqual(seen,b.actors.map(a=>a.key))
 }
 const net=create(1,0,{online:true,watch:'ffa'});
 assert.ok(!net.watching&&net.actors.every(a=>a.isPlayer));
 assert.deepEqual(net.reserves,[2,2])
});
test('every free-for-all size spawns clear and permits the final seat to win',()=>{
 for(let solo=2;solo<=8;solo++)for(let map=0;map<4;map++){
    const s=create(0,0,{watch:'ffa',map,solo}),last=s.actors.at(-1);
    assert.equal(s.bots.length,solo);
    assert.equal(last.badge,'ABCDEFGH'[solo-1]);
    for(const a of s.actors){
       assert.equal(s.opponents(a).length,solo-1);
       assert.ok(!s.coverHit(a.p,centerOf(a),2).cover);
    }
    for(const a of s.actors)if(a!==last)s.damage(last,a,100000,'beam',centerOf(a));
    s.checkResult();assert.equal(s.result.winner,solo-1)
 }
});
test('full training teams respawn in their own lanes in local play and spectating',()=>{
 for(const watch of [undefined,'training'])for(let map=0;map<4;map++){
    const s=create(3,0,{watch,map,blue:8,red:8});
    assert.equal(s.bots.length,watch?16:15);
    assert.equal(s.dummy,watch?2:0);
    const pads=s.actors.map(a=>a.p.toArray());
    assert.equal(new Set(pads.map(String)).size,16);
    for(const [i,a] of s.actors.entries()){
       a.p.set(0,0,0);s.respawn(a);assert.deepEqual(a.p.toArray(),pads[i])
    }
 }
});
test('four-way contest survives both initial sides dying and retargets remaining rivals',()=>{
 const s=create(0,0,{watch:'ffa'}),[a,b,c,d]=s.actors;
 for(const q of [a,b])s.damage(c,q,100000,'beam',centerOf(q));
 s.checkResult();assert.ok(!s.result);
 assert.equal(s.player,c);assert.equal(c.isPlayer,false);
 s.findTarget(d);assert.equal(d.target,c);
 s.damage(d,c,100000,'beam',centerOf(c));s.checkResult();
 assert.equal(s.result.winner,3);assert.equal(s.player,d);assert.equal(d.kills,1);
 assert.deepEqual(s.actors.map(a=>a.respawn||0),[0,0,0,0])
});
test('team exhibition keeps the surviving partner on AI and scores timeouts by HP fraction',()=>{
 const s=create(0,1,{watch:'2v2',ally:2,other:3}),[a,b,c,d]=s.actors;
 s.damage(d,a,100000,'beam',centerOf(a));s.checkResult();
 assert.equal(s.player,b);assert.equal(b.isPlayer,false);assert.ok(!s.result);
 assert.deepEqual(s.opponents(b),[c,d]);
 c.hp=c.max*.25;d.hp=d.max*.5;s.timeLeft=0;s.checkResult();
 assert.equal(s.result.winner,0);assert.ok(s.result.timeout);
 const tie=create(0,0,{watch:'ffa'});tie.timeLeft=0;tie.checkResult();
 assert.ok(tie.result.draw);assert.equal(tie.result.winner,null)
});
test('CPU seat and camera choice do not affect damage or match outcome',()=>{
 const b=create(0,0,{watch:'ffa',diff:0,enemy:0,ally:0,other:0});
 for(const [i,a] of b.actors.entries()){
   const target=b.actors[(i+1)%4];b.damage(a,target,100,'beam',centerOf(target))
 }
 assert.deepEqual(b.actors.map(a=>a.dealt),[71,71,71,71]);
 for(const watch of ['1v1','2v2','ffa']){
    const run=focus=>{
       const s=create(0,3,{watch,map:3,diff:2,enemy:6,ally:4,other:5});
       s.player=s.actors.at(focus);
       for(let i=0;!s.result&&i<36000;i++){s.step(1/120);s.drain()}
       assert.ok(s.result&&!s.result.timeout);
       assert.ok(s.actors.every(a=>!a.isPlayer&&a.dealt===Object.values(a.weaponDamage).reduce((n,d)=>n+d,0)));
       return [s.result,...s.actors.map(a=>[a.hp,a.dealt,a.kills])]
    };
    assert.deepEqual(run(0),run(-1))
 }
});

test('forward boost pursues high, low and rear locks in 3D on every chassis, on land and in orbit',()=>{
 for(const map of [0,3])for(const [slot,st] of units.entries()){
   for(const [y,height,z] of [[0,54,-48],[54,0,48],[0,50,0],[55,3,0]]){
      const s=create(0,slot,{map}),a=s.player,b=a.target;
      s.cover=[];s.brain=()=>({});
      a.p.set(0,y,0);a.airborne=y>0;a.yaw=0;
      const events=advance(s,2.25,i=>{
         b.p.set(0,height,z);b.v.setScalar(0);
         if(i===12||i===51){
            assert.ok((a.v.y*(height-y))>0);
            if(z)assert.ok(a.v.z*z>0);
            if(i===51)assert.ok(a.sprinting&&a.v.length()<=st.speed*2.12+.1)
         }
         return {dash:i===0,dashHeld:true,z:1}
      });
      assert.equal(events.filter(e=>e.type==='dash'&&e.a===a).length,1);
      assert.ok(a.p.distanceTo(b.p)<5.1&&a.p.distanceTo(b.p)>4,st.name+' arrival');
      assert.ok(a.sprint<.5&&!a.inv)
   }
 }
});
test('held forward follows a changed lock and gives manual altitude and lateral dodge priority',()=>{
 const s=create(1,3,{map:3}),a=s.player,b=a.target;
 s.brain=()=>({});a.p.set(0,30,0);b.p.set(0,62,85);a.yaw=0;
 const other=s.opponents(a).find(q=>q!==b);other.p.set(0,2,-91);
 advance(s,.3,i=>({dash:!i,dashHeld:true,z:1}));assert.ok(a.v.y>0&&a.v.z>0);
 advance(s,.28,i=>({lock:!i,z:1,dashHeld:true}));
 assert.equal(a.target,other);assert.ok(a.v.y<0&&a.v.z<0);
 advance(s,.21,{up:true,z:1,dashHeld:true});assert.ok(a.v.y>0);
 advance(s,.5);a.v.setScalar(0);
 advance(s,.1,i=>({dash:!i,dashHeld:true,x:1}));
 assert.ok(Math.abs(a.v.y)<.01&&a.speed>30)
});

test('survival is unavailable in CPU exhibitions',()=>{
 assert.equal(create(0,0,{watch:'survival'}).watching,false)
});
test('CPU sparring has two armed bots and a respawn loop. Squad reserves are optional',()=>{
 const s=create(0,0,{watch:'training'});
 assert.ok(s.training&&s.bots.length===2&&s.dummy===2);
 const a=s.actors[0];a.dead=true;a.hp=0;a.respawn=.1;advance(s,.25);
 assert.ok(!a.dead&&a.hp===a.max&&!s.result);
 for(const reinforce of [0,1]){
   const b=create(0,0,{watch:'2v2',reinforce});
   assert.deepEqual(b.reserves,[2*reinforce,2*reinforce])
 }
});

test('free match: all 64 lineups spawn clear on each map and score relative to their own initial lives',()=>{
 for(let blue=1;blue<=8;blue++)for(let red=1;red<=8;red++)for(let map=0;map<4;map++)for(const watch of [undefined,'free']){
   const b=create(blue+red===2?0:1,0,{blue,red,map,watch,reinforce:true});
   assert.equal(b.actors.length,blue+red);
   assert.equal(b.living(0).length,blue);
   assert.equal(b.bots.length,blue+red-(watch?0:1));
   assert.equal(b.player.target,b.actors[1]);assert.equal(b.actors[1].target,b.player);
   for(const a of b.actors){
     assert.equal(a.target.team,1-a.team);
     assert.ok(!b.coverHit(a.p,centerOf(a),2).cover,'spawn inside cover: map '+map+' seat '+a.key);
   }
   assert.equal(b.teamScore(0),b.teamScore(1));
   b.step(1/120,{});b.timeLeft=0;b.checkResult();
   assert.ok(b.result.draw)
 }
});
test('free match: exhausted reinforcements allow transfer through every surviving ally and end on elimination',()=>{
 const b=create(1,0,{blue:4,red:1});b.reserves[0]=0;
 for(let n=3;n>0;n--){
    const before=b.player;b.damage(b.actors[1],before,99999,"bolt",centerOf(before));b.checkResult();
    assert.notEqual(before,b.player);assert.equal(b.player.team,0);assert.ok(!b.result)
 }
 b.damage(b.actors[1],b.player,99999,"bolt",centerOf(b.player));b.checkResult();assert.equal(b.result.win,false)
});
