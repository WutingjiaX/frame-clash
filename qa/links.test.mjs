import {bakedSlots} from '../src/strike.js';
import paths from '../src/strikePaths.json' with {type:'json'};
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle,centerOf} from '../src/battle.js';
import {units} from '../src/common.js';
import {Rooms} from '../server/matches.mjs';
import {applyFrame} from '../src/online.js';

function duel(id,d=12,foe=0,swap=false){
 const s=new Battle({slot:swap?foe:id,enemy:swap?id:foe,mode:0,online:true},245);
 const [p,q]=s.actors;
 s.cd=0;s.cover=[];p.p.z=0;q.p.z=d;
 const [a,b]=swap?[q,p]:[p,q],hits=[],log=[];
 function step(c={},def={}){
    s.step(1/120,{},{[a.key]:c,[b.key]:def});
    for(const e of s.drain()){
       log.push(e);
       if(e.type==='damage'&&e.a===a&&!e.guard)hits.push(e.kind)
    }
 }
 return {s,a,b,step,hits,log}
}

test('12m primary to blade beats guard for both seats of each baked attacker vs every defender',()=>{
 // Melee contact requires a baked sweep. Preview rigs can defend before
 // they have blade data. Keep all production attackers mandatory.
 assert.equal(paths.length,bakedSlots.length);assert.ok(paths.length>=8);
 for(const id of bakedSlots)for(const foe of units.keys())for(const reverse of [false,true]){
    const {hits,step}=duel(id,12,foe,reverse);
    for(let t=0;t<70;t++)step(t?{melee:true}:{fire:true},{block:!!hits.length});
    assert.ok(hits[0]!=='slash'&&hits.includes('slash'),[id,foe,reverse,hits].join())
 }
});
test('range requires a second clean shot, then either launcher can beat a queued guard',()=>{
 for(const id of [3,6])for(const blockAfter of [1,2]){
    const {hits,step}=duel(id,30);
    let sent=false;
    for(let t=0;t<125;t++){
       const ex=hits.length===2&&!sent;sent||=ex;
       step({fire:t===0||t===42,ex},{block:hits.length>=blockAfter})
    }
    if(blockAfter===1)assert.deepEqual(hits,['bolt']);
    else assert.deepEqual(hits.slice(0,3),['bolt','bolt',id===3?'shell':'gravity'])
 }
});
test('a confirmed rocket buys extra reach, but it cannot bypass boost or air tech',()=>{
 for(const mode of ['hit','empty','tech']){
    const {a,b,step,hits,log}=duel(3,30);
    for(let t=0;t<108;t++){
       if(mode==='empty'&&hits.length){a.energy=0;a.hot=1}
       step({ex:!t,melee:!!hits.length},mode==='tech'&&b.launch?{dash:true,x:1}:{block:!!hits.length})
    }
    assert.equal(hits[0],'shell');
    assert.equal(hits.includes('slash'),mode==='hit');
    if(mode==='tech')assert.ok(log.some(e=>e.tech))
 }
});
test('gun recovery can be cancelled only after a hit and the final scheduled shot',()=>{
 for(const [id,cmd,kind,count] of [[1,'ex','rail',1],[4,'sub','unibeam',5],[6,'ex','gravity',4]]){
    const {step,log}=duel(id,30);
    for(let t=0;t<150;t++)step(t?{fire:true}:{[cmd]:true});
    const j=log.findIndex(e=>e.type==='shoot');
    assert.ok(j>0);assert.equal(log.slice(0,j).filter(e=>e.type==='beam'&&e.kind===kind).length,count)
 }
});
test('lift to rifle to boost pursuit stays airborne and permits a finishing slam',()=>{
 const {a,step,hits,log}=duel(3,7);
 let chased=false;
 for(let t=0;t<175;t++){
    const dash=!chased&&hits.includes('bolt');chased||=dash;
    step(!t?{meleeTap:true,z:-1}:dash?{dash:true}:chased?{melee:true}:{fire:hits.length===1})
 }
 assert.ok(log.some(e=>e.type==='pursue'&&e.a===a));
 assert.deepEqual(hits.slice(0,4),['slash','bolt','slash','slash']);
 assert.ok(log.some(e=>e.type==='plunge'))
});
test('mixed strings scale, group pellets, respect protection and reset on respawn',()=>{
 const {s,a,b}=duel(2,30);
 const hit=k=>s.damage(a,b,15,k,centerOf(b));
 for(let i=0;i<7;i++)hit('pellet');
 assert.equal(b.string.count,1);
 for(const [i,k] of ['wheel','bolt','rail','bolt','wheel','bolt'].entries()){
    s.t+=.28;hit(k);
    if(i===2)assert.equal(b.string.scale,.9)
 }
 assert.ok(b.down&&b.inv);assert.equal(hit('bolt'),false);
 s.respawn(b);assert.equal(b.string,null);assert.equal(b.linkRest,0)
});
test('only the firing pilot can use the link and no missed hit grants extra reach',()=>{
 const {s,a,b,step}=duel(3,26);
 s.damage(a,b,80,'bolt',centerOf(b));a.target=null;
 const ally=s.spawn(3,0,0,0,true);ally.target=b;
 s.slash(ally,b,26,{});assert.ok(!ally.act.catch);
 for(let t=0;t<110;t++)step();
 assert.equal(b.string,null);s.slash(a,b,26,{});assert.ok(!a.act.catch)
});
test('room snapshots carry the same mixed chain after a perspective swap',()=>{
 const rooms=new Rooms(),{code}=rooms.change('alpha','create',{unit:3,map:0,capacity:2}).room;
 rooms.change('beta','join',{unit:1,code});
 for(const n of ['alpha','beta'])rooms.change(n,'ready',{code,ready:true});
 rooms.change('alpha','start',{code});const {sim}=rooms.rooms.get(code);
 sim.cd=0;sim.cover=[];sim.actors[0].p.z=0;sim.actors[1].p.z=12;
 rooms.sync('alpha',{code,input:{fire:true}});rooms.step();
 rooms.sync('alpha',{code,input:{melee:true}});
 for(let i=0;i<24;i++)rooms.step();
 for(const [i,n] of ['alpha','beta'].entries()){
    const view=new Battle(sim.cfg);
    applyFrame(view,JSON.parse(JSON.stringify(rooms.sync(n,{code,after:0}))),i+1,true);
    const mark=view.actors[1].string;
    assert.ok(mark?.mixed);assert.equal(mark.count,2);assert.equal(mark.source,1)
 }
});
test('a full gauge can cancel the finishing cut into support without hitting a downed target',()=>{
 const {a,b,hits,step,log}=duel(3,7);
 a.gauge=100;
 let pending=false,started=false;
 for(let t=0;t<440;t++){
    const x=!!b.down&&!pending;pending||=x;
    step({melee:!pending,ult:x});
    if(a.act?.support&&b.down)started=true;
    if(b.down)assert.ok(!hits.includes('ult'))
    if(hits.includes('ult'))break
 }
 assert.ok(started&&hits.includes('ult'));
 assert.equal(log.filter(e=>e.type==='ult').length,1)
});
test('no link on guard, armor or dash and no opening from automatic weapons',()=>{
 for(const state of [{guard:true,guardTime:.33},{brace:1},{dash:.18}]){
    const {s,a,b}=duel(3);
    Object.assign(b,state);s.damage(a,b,88,'bolt',centerOf(b));
    assert.ok(!b.string&&!b.stun)
 }
 const {s,a,b}=duel(3);
 for(const k of ['node','drone','vulcan','gatling']){
    s.damage(a,b,22,k,centerOf(b));assert.ok(!b.stun)
 }
});

test('30th rifle interrupts briefly at range, discs and twin guns sustain a follow-up',()=>{
 for(const [key,kind,count,min] of [['fire','bolt',1,.12],['sub','wheel',2,.17],['ex','gravity',2,.23]]){
    const {step,b,hits}=duel(6,44);
    for(let t=0;t<120&&hits.length<count;t++)step({[key]:!t});
    assert.equal(hits[count-1],kind);
    assert.ok(b.stun>=min,kind);
    if(key==='fire'){
       assert.ok(b.stun<.16&&!b.linkRest);
       for(let t=0;t<22;t++)step();
       assert.equal(b.stun,0)
    }
 }
});
test('30th missile swarm only flinches once and ordinary shots respect pressure grace',()=>{
 const {a,b,s,step}=duel(6,44);
 s.damage(a,b,18,'salvo30',centerOf(b));
 assert.ok(b.stun>0);
 for(let i=0;i<24;i++)step();
 s.damage(a,b,18,'salvo30',centerOf(b));
 assert.equal(b.stun,0);
 b.strainGrace=.3;b.linkRest=0;
 for(const k of ['bolt','wheel','gravity','overShot','salvo30']){
    s.damage(a,b,60,k,centerOf(b));assert.equal(b.stun,0)
 }
});
test('30th direct core holds through collapse in both seats, even after a missile break',()=>{
 for(const d of [20,44,95])for(const reverse of [false,true]){
    const {a,b,step,hits,log}=duel(6,d,0,reverse);
    a.gauge=100;
    let held=0;
    for(let t=0;t<260&&!b.down;t++){
       const caught=hits.includes('singularity');
       step({ult:!t},caught?{fire:true,x:1,dash:true}:{});
       if(hits.includes('singularity')&&!b.down){
          assert.ok(b.stun&&!b.act&&!b.dash);
          held++
       }
    }
    assert.ok(held>=100&&held<=104);
    assert.equal(log.filter(e=>e.type==='damage'&&e.kind==='singularity'&&e.finish).length,1);
    assert.ok(b.down&&b.fall>1);
    assert.ok(!log.some(e=>e.type==='shoot'&&e.a===b))
 }
});
test('30th overdrive opener stays within sword reach even against light frames at 32m',()=>{
 for(const d of [12,22,32])for(const foe of units.keys()){
    const {a,b,step,hits,log}=duel(6,d,foe);
    a.cutGauge=100;
    for(let t=0;t<195&&!b.down;t++){
       step({ult:!t,block:!t},hits.length?{fire:true,x:1}:{});
       if(hits.length)assert.ok(b.stun,[d,foe,t,hits].join())
    }
    assert.equal(hits[0],'overShot');
    assert.equal(hits.filter(k=>k==='slash').length,3);
    assert.ok(b.down&&!log.some(e=>e.type==='shoot'&&e.a===b))
 }
});
test('30th core and finish respect guard, parry, armor, dash and invulnerability',()=>{
 for(const state of [{guard:true,guardTime:.32},{guard:true,guardTime:.05},{brace:1},{dash:.2},{inv:.2}]){
    for(const finish of [false,true]){
       const {s,a,b}=duel(6,44);
       Object.assign(b,state);
       s.damage(a,b,113,'singularity',centerOf(b),finish);
       assert.ok(!b.down&&!b.stun)
    }
 }
});

test('a clean K beats held primary retaliation through the buffered string on either seat',()=>{
 for(const id of units.keys())for(const foe of units.keys())for(const swap of [false,true]){
    const {a,b,step,hits}=duel(id,7,foe,swap);
    for(let i=0;i<210&&!b.down;i++)step({melee:true},{fire:hits.length>0});
    const label=[id,foe,swap].join();
    assert.equal(hits.length,a.st.melee.length,label);
    assert.ok(b.down,label);
    assert.equal(b.shots,0,label);
    assert.equal(a.received,0,label)
 }
});

test('a single K releases the defender when no follow-up is made',()=>{
 for(const id of units.keys()){
    const {a,b,step,hits}=duel(id,7,0);
    for(let i=0;i<125&&!a.received;i++)step({meleeTap:!i},{fire:hits.length>0});
    assert.deepEqual(hits,['slash']);
    assert.ok(b.shots&&a.received,id)
 }
});

test('at 12 m a clean primary interrupts an unprotected K startup before contact',()=>{
 for(const id of units.keys())for(const foe of units.keys())for(const swap of [false,true]){
    const {a,b,step,hits}=duel(id,12,foe,swap);
    for(let i=0;i<28&&!hits.length;i++)step({fire:!i},{melee:true});
    const label=[id,foe,swap].join();
    assert.ok(hits.length&&b.stun>0&&!b.act,label);
    for(let i=0;i<18;i++)step({},{melee:true});
    assert.equal(a.received,0,label)
 }
});

test('rifle flinch decays with range, cannot stack across attackers or erase a live beam',()=>{
 for(const [range,time] of [[20,.30],[36,.14],[75,.10]]){
    const {s,a,b}=duel(0,range);
    const ally=s.spawn(0,0,0,0,true);
    s.damage(a,b,85,'bolt',centerOf(b));
    assert.equal(b.stun,time);
    s.damage(ally,b,85,'bolt',centerOf(b));
    assert.equal(b.stun,time)
 }
 for(const tick of [0,1]){
    const {s,a,b}=duel(0,36,4);
    const h=b.act={kind:'unibeam',tick};
    s.damage(a,b,85,'bolt',centerOf(b));
    assert.equal(b.act,tick?h:null);assert.equal(b.stun,tick?0:.14)
 }
});
