import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {units,V} from '../src/common.js';
import {Rooms} from '../server/matches.mjs';
import {applyFrame,smoothFrame} from '../src/online.js';

const dt=1/120,cut={melee:true},tap={meleeTap:true},shoot={ex:true};
function arena(slot,enemy=slot,gap=7,reverse=false,config={}){
 const s=new Battle({slot,enemy,mode:0,online:true,...config},245);
 const [a,b]=s.actors;
 s.cd=0;s.cover=[];a.p.set(0,0,0);b.p.set(0,0,gap);a.gauge=b.gauge=100;
 if(reverse)s.actors.reverse();
 const log=[];
 function step(left={},right={},others={}){
    s.step(dt,{},{[a.key]:left,[b.key]:right,...others});
    const events=s.drain();
    for(const e of events)log.push({...e,tick:Math.round(s.t/dt)});
    return events
 }
 function run(n,left={},right={}){
    for(let t=0;t<n;t++)step(typeof left==='function'?left(t):left,typeof right==='function'?right(t):right)
 }
 const events=k=>log.filter(e=>e.type===k);
 const losses=()=>[a.max-a.hp,b.max-b.hp];
 return {s,a,b,step,run,events,losses}
}
const first=cmd=>t=>t?{}:cmd;
const wall=z=>({left:-12,right:12,near:z-.5,far:z+.5,alive:true,h:21,breakable:false,x:0,z});

test('every frame binds for one contact, holding melee separates the pair on the second',()=>{
 for(const [id,st] of units.entries()){
    const {a,b,run,events,losses}=arena(id);
    run(360,cut,cut);
    const start=events('clash'),end=events('unbind');
    assert.equal(start.length,2,st.name);assert.equal(end.length,2,st.name);
    assert.deepEqual(start.map(e=>e.repeat),[false,true]);
    assert.equal(end[0].tick-start[0].tick,start[0].heavy?41:12);
    assert.equal(end[1].tick-start[1].tick,12);
    assert.ok(a.p.distanceTo(b.p)>30,st.name);assert.deepEqual(losses(),[0,0]);
    assert.ok(!a.bladeBind&&!b.bladeBind)
 }
});
test('blade timing, facing and cover protect a clean first strike, independent of seat order',()=>{
 for(const reverse of [false,true]){
    for(const delay of [0,3,4]){
       const {run,events,losses}=arena(9,9,7,reverse);
       run(52,first(tap),t=>t===delay?tap:{});
       assert.equal(events('clash').length,delay<=3?1:0);
       assert.equal(losses()[0],0);assert.equal(losses()[1]>0,delay===4)
    }
    const {s,run,losses,events}=arena(9,9,7,reverse);
    s.cover=[wall(3.5)];run(65,first(tap),first(tap));
    assert.equal(events('clash').length,0);assert.deepEqual(losses(),[0,0]);
    const flank=arena(9,9,7,reverse);
    flank.run(12,first(tap),first(tap));
    flank.b.yaw=0;flank.step();assert.equal(flank.events('clash').length,0)
 }
});
test('a contact pause retains both blades and lets the pilot buffer a guard',()=>{
 const {a,b,step,run}=arena(9);
 run(13,first(tap),first(tap));
 for(const x of [a,b]){
    assert.equal(x.act.kind,'slash');assert.equal(x.bladeBind.foe,x===a?b:a);
    assert.ok(x.p.clone().add(x.act.aimVector).distanceTo(x.bladeBind.point)<.01);
    assert.ok(x.hitStop>0)
 }
 step({block:true});run(11);assert.ok(a.guard&&!a.act&&!a.bladeBind&&!a.recovery)
});
test('the awakened joined blade wins a simultaneous heavy bind without a seat advantage',()=>{
 for(const reverse of [false,true]){
    const {a,b,run,events,losses}=arena(9,9,7,reverse);a.awake=12;
    run(63,first(tap),t=>t===3?tap:{});
    const [start]=events('clash'),[end]=events('unbind');
    assert.ok(start.heavy);assert.equal(end.tick-start.tick,41);
    assert.ok(end.breaks&&end.winner===a&&b.stun>0&&!a.stun);assert.deepEqual(losses(),[0,0])
 }
});
test('either tip of a joined wheel can catch the opposite sweep before hull damage',()=>{
 for(const reverse of [false,true])for(const gap of [4,7,12]){
    const {run,events,losses}=arena(9,9,gap,reverse);
    run(90,first({rail:true}),first({rail:true}));
    assert.equal(events('clash').length,1);assert.ok(events('clash')[0].heavy);
    assert.deepEqual(losses(),[0,0])
 }
});
test('a second pair keeps fighting through hitstop and a third-party hit interrupts pressure',()=>{
 const {s,a,b,step,events}=arena(9,9,7,false,{mode:1,blue:2,red:2,ally:8,other:8});
 const [,,c,d]=s.actors;
 c.p.set(32,0,0);d.p.set(32,0,40);c.target=d;d.target=c;c.yaw=0;d.yaw=Math.PI;
 for(let n=0;n<20;n++)step(cut,cut,{3:n?{}:shoot,4:n?{}:shoot});
 assert.ok(a.hitStop&&b.hitStop);assert.ok(c.act.t>.15&&d.act.t>.15);
 assert.equal(events('clash').length,1);
 for(let n=0;n<30;n++)step();
 assert.equal(events('beamClash').length,1);assert.ok(c.beamBind.foe===d&&!a.bladeBind);
 s.damage(a,d,320,'rail',d.p.clone().add(V(0,4,0)));
 step();assert.ok(events('beamBreak')[0].interrupted);
 assert.ok(!c.beamBind&&!d.beamBind&&!d.act&&d.stun>0)
});
test('opposing sustained fire gets 25 ms leeway and a 400 ms contact independent of traversal',()=>{
 for(const reverse of [false,true])for(const id of [4,6,8]){
    const cmd=id===4?{sub:true}:shoot;
    for(const delay of [0,3]){
       const {a,b,run,events,losses}=arena(id,id,40,reverse);
       run(145,first(cmd),t=>t===delay?cmd:{});
       const [start]=events('beamClash'),[end]=events('beamBreak');
       assert.ok(start&&!start.instant&&!start.winner);
       assert.equal(end.tick-start.tick,48);assert.ok(!end.interrupted);
       assert.deepEqual(losses(),[0,0]);assert.ok(!a.beamBind&&!b.beamBind);
       const rays=events('beam');assert.equal(rays.length,2);
       for(const e of rays)assert.ok(e.clipped&&e.to.distanceTo(start.pos)<1e-7)
    }
 }
 const early=arena(8,8,40);
 early.run(155,first(shoot),t=>t===4?shoot:{});
 assert.equal(early.events('beamClash').length,0);assert.ok(early.losses()[1]>0)
});
test('a more powerful stream pushes the center away, then breaks through once',()=>{
 for(const reverse of [false,true]){
    const {a,b,run,events,losses}=arena(6,8,40,reverse);
    run(83,t=>t===10?shoot:{},first(shoot));
    const lock=a.beamBind;
    assert.ok(lock&&lock.winner===a&&lock.foe===b);
    assert.ok(lock.point.distanceTo(b.p)<lock.point.distanceTo(a.p));
    assert.deepEqual(losses(),[0,0]);run(13);
    assert.equal(events('beamBreak')[0].winner,a);
    assert.ok(losses()[1]>0&&!losses()[0]);assert.equal(events('damage').length,1)
 }
});
test('walls prevent a beam contest and a new obstruction interrupts it',()=>{
 for(const before of [true,false]){
    const {s,run,events,losses}=arena(8,8,40);
    if(before)s.cover=[wall(20)];
    run(52,first(shoot),first(shoot));
    assert.equal(events('beamClash').length,before?0:1);
    if(!before)s.cover=[wall(20)];
    run(142);
    if(!before)assert.ok(events('beamBreak')[0].interrupted);
    assert.deepEqual(losses(),[0,0])
 }
});
test('a guaranteed support beam penetrates and a full burst loses only the main emitter',()=>{
 const support=arena(3,0,40);
 support.run(410,first({ult:true}),t=>t===173?{ult:true}:{});
 const [e]=support.events('beamClash');
 assert.ok(e.instant&&e.winner===support.a);
 assert.equal(support.losses()[0],0);assert.ok(support.losses()[1]>0);
 assert.equal(support.events('beam').filter(x=>x.a===support.a&&!x.clipped).length,11);
 const salvo=arena(8,8,40);
 salvo.run(525,first({ult:true}),first({ult:true}));
 assert.equal(salvo.events('beamClash').length,1);
 for(const f of [salvo.a,salvo.b]){
    const main=salvo.events('beam').filter(x=>x.a===f&&x.kind==='ult'&&x.index===4);
    assert.equal(main.length,1);assert.ok(main[0].clipped);
    for(let i=0;i<13;i++)if(i!==4){
       assert.equal(salvo.events('beam').filter(x=>x.a===f&&x.index===i&&x.kind==='ult'&&!x.clipped).length,7)
    }
 }
 assert.ok(salvo.losses()[0]>0);assert.equal(salvo.losses()[0],salvo.losses()[1])
});
test('opposed rifle shots cancel, shells, friendly projectiles and separated lanes do not',()=>{
 for(const id of [0,3,6,8,9,10]){
    const {events,run,losses}=arena(id,id,40);
    run(85,first({fire:true}),first({fire:true}));
    assert.equal(events('beamClash').length,1,units[id].name);
    assert.ok(events('beamClash')[0].instant);assert.deepEqual(losses(),[0,0])
 }
 const artillery=arena(1,1,40);
 artillery.run(70,first({fire:true}),first({fire:true}));assert.equal(artillery.events('beamClash').length,0);
 for(const mode of ['same team','far','wall','head on']){
    const {s,a,b,step,events}=arena(0,0,40);
    const shot=(a,x,z,v)=>({type:'bolt',a,p:V(x,4,z),v:V(0,0,v),dmg:50,age:0,life:2,radius:.4});
    s.shots.push(shot(a,0,17,900),shot(mode==='same team'?a:b,mode==='far'?5:0,23,-900));
    if(mode==='wall')s.cover=[wall(20)];
    step();assert.equal(events('beamClash').length,mode==='head on'?1:0)
 }
});

test('mirror practice accepts the same awakening and beam commands as real combat',()=>{
 for(const id of [9,8,6]){
    const close=id===9,s=new Battle({slot:id,enemy:id,mode:3,drill:close?0:null,clashDrill:{far:!close}});
    s.cd=0;
    for(let n=-38;n<25+(close?0:32);n++)s.step(dt,{melee:close&&n>=0,ex:!close&&n===0,awaken:close&&n===-38});
    assert.ok(s.actors.every(a=>close?a.bladeBind?.heavy&&a.awake:a.beamBind));
    s.step(dt,{dummy:true});assert.equal(s.dummy,0)
 }
});
test('both network seats receive the same collision, active pose and release without stale locks',()=>{
 for(const [id,key,lock,start,end] of [[9,'meleeTap','bladeBind','clash','unbind'],[8,'ex','beamBind','beamClash','beamBreak']]){
    const rooms=new Rooms(()=>320),names=['left','right'];
    const {code}=rooms.change(names[0],'create',{unit:id,map:0,capacity:2}).room;
    rooms.change(names[1],'join',{code,unit:id});
    for(const name of names)rooms.change(name,'ready',{code,ready:true});
    rooms.change(names[0],'start',{code});
    const {sim}=rooms.rooms.get(code);sim.cd=0;
    sim.actors[0].p.z=0;sim.actors[1].p.z=id===9?7:40;
    for(const c of sim.cover)c.alive=false;
    for(const name of names)rooms.sync(name,{code,input:{[key]:true}});
    const views=names.map(()=>new Battle(sim.cfg)),cursors=[0,0];
    for(const active of [true,false]){
       for(let t=0;t<65&&!!sim.actors[0][lock]!==active;t++)rooms.step();
       assert.equal(!!sim.actors[0][lock],active);
       for(const [i,view] of views.entries()){
          const packet=JSON.parse(JSON.stringify(rooms.sync(names[i],{code,after:cursors[i]})));
          const ev=applyFrame(view,packet,i+1,active);smoothFrame(view,dt);
          cursors[i]=packet.cursor;
          assert.equal(ev.filter(e=>e.type===(active?start:end)).length,1);
          const actor=view.actors[i],pair=actor[lock];
          if(active){
             assert.ok(pair.foe===view.actors[1-i]&&pair.point.isVector3);
             assert.ok(pair.point.distanceTo(pair.foe[lock].point)<.01);
             if(id===9)assert.equal(actor.act.poseT,actor.act.t)
          }else assert.ok(view.actors.every(f=>f[lock]===null))
       }
    }
 }
});
