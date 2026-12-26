import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centerOf} from '../src/battle.js';
import {V} from '../src/common.js';
import {credit,fresh} from '../src/career.js';
import {campaigns,operations,campaignOf,chapterById,chapterNo,missionNo,missionById,recordOf,recommended,supportFor} from '../src/campaigns.js';
import {beginField} from '../src/chronicle/resonance.js';
import {controls} from '../src/chronicle/instruments.js';
import {replay} from '../server/verify.mjs';
import {run,sortie,guide} from './campaign-flight.mjs';

const tick=1/120;
function start(id,diff=1){
 const s=sortie(id,3,diff,1);
 s.step(tick,{skip:true});s.drain();return s
}
function until(s,stop,input=(s,i)=>guide(s,i),max=24000){
 for(let i=0;i<max&&!s.result&&!stop(s.story);i++){
    s.step(tick,input(s,i));s.drain()
 }
 assert.ok(stop(s.story),s.mission.id+' '+s.stage+' '+s.result?.reason);
 return s.story
}
const hit=(s,b,from=s.player,amount=30000)=>s.damage(from,b,amount,'bolt',centerOf(b),false,null,true);
const store=(p,id,stars,t=20)=>credit(p,'test',{mission:id,mode:0,diff:1},{win:!!stars,stars,t}).profile;
test('ten stable chapter routes, 30 independent records and 90 medal slots',()=>{
 assert.deepEqual(campaigns.map(c=>c.id),['uc0079','odessa','jaburo','solomon','abaoa','stardust','gryps','neozeon','axis','laplace']);
 assert.equal(new Set(operations.map(m=>m.id)).size,30);
 let p=fresh();
 for(const [i,c] of campaigns.entries()){
    assert.equal(c.missions.length,3);assert.equal(chapterById(c.id),c);
    assert.equal(chapterNo(c),String(i+1).padStart(2,'0'));
    for(const [j,m] of c.missions.entries()){
       assert.equal(missionById(m.id),m);assert.equal(campaignOf(m.id),c);
       assert.equal(missionNo(m),'0'+(j+1));assert.equal(recommended(p,c),m);
       assert.equal(m.medals.length,3);
       assert.equal(supportFor(p,m),j?c.missions[j-1].gift:null);
       if(i>=2)assert.ok(m.brief&&m.tip&&m.success&&m.steps.length===3);
       const bonus=sortie(m.id,0,1,1,'pilot',p).player.gauge;
       assert.equal(bonus,sortie(m.id).player.gauge+(j?25:0));
       p=store(p,m.id,3)
    }
 }
 assert.equal(Object.keys(p.campaigns).length,30);
 assert.equal(Object.values(p.campaigns).reduce((n,m)=>n+m.stars,0),90);
 const before=p.campaigns.luna2;
 p=store(store(p,'rainbow',1,11),'rainbow',0,1);
 assert.deepEqual(recordOf(p,missionById('rainbow')),{best:11000,stars:3,clears:2});
 assert.deepEqual(p.campaigns.luna2,before)
});
test('an old six-mission profile gets no unearned supplies in a new chapter',()=>{
 let p=fresh();
 for(const m of operations.slice(0,6))p=store(p,m.id,3);
 for(const c of campaigns.slice(2)){
    assert.equal(recommended(p,c),c.missions[0]);
    assert.equal(supportFor(p,c.missions[0]),null)
 }
 assert.equal(supportFor(store(p,'canopy',1),missionById('sonar')),null);
 assert.equal(supportFor(store(p,'canopy',2),missionById('sonar')),'防空队补给')
});
for(const m of operations.slice(6)){
 test(m.id+' can be cleared with pilot inputs, is reproducible and cannot clear unattended',()=>{
    const s=sortie(m.id,3,1,1),observed=new Set();
    const tape=run(s,'pilot',sim=>{
       const d=sim.story;
       observed.add(d.stage);
       if(d.nav)assert.ok(!sim.player.target);
       if(d.field)assert.ok(Number.isFinite(d.field.width+d.field.reach+d.field.pressure));
       assert.ok(Number.isFinite(sim.player.hp+sim.base.hp+sim.player.p.x))
    });
    assert.ok(s.result?.win,m.id+' '+s.result?.reason);
    assert.ok(observed.size>=2);
    assert.equal(s.result.mission,m.id);assert.equal(s.result.reason,m.success);
    assert.equal(s.result.stars,s.result.medals.filter(Boolean).length);
    assert.ok(s.result.report&&s.story.scene&&!s.result.timeout);
    const proof=replay({...s.cfg,intro:true,seed:1},tape.rows);
    assert.ok(proof?.win);assert.equal(proof.stars,s.result.stars);assert.equal(proof.t,s.result.t);
    const idle=sortie(m.id,3);
    run(idle,'idle');
    assert.equal(idle.result?.win,false);assert.equal(idle.result.stars,0)
 })
}

test('a parachute can land only once, creates a ground threat and damages the gate',()=>{
 const s=start('canopy'),d=s.story,a=d.living[0];
 const hp=s.base.hp;
 s.t=a.drop;d.move(a,tick);assert.equal(s.base.hp,hp-495);
 assert.equal(a.drop,0);assert.equal(a.airborne,false);assert.ok(a.attackAt>s.t);
 hit(s,a);assert.equal(d.airKills,0);
 hit(s,d.living[0]);assert.equal(d.airKills,1)
});
test('submerged enemies require two separate scans and a partial scan decays',()=>{
 const s=start('sonar'),d=s.story;
 for(let i=0;i<70;i++)s.step(tick,{fire:true,block:true});
 const before=d.pulse;
 for(let i=0;i<20;i++)s.step(tick,{fire:true});
 assert.ok(before>d.pulse&&d.pulse>0);assert.ok(d.done&&d.scanning);
 until(s,d=>d.group===1);assert.equal(d.living.length,2);
 until(s,d=>d.group===1&&d.scanning);
 assert.equal(d.pulse,0);assert.equal(s.player.target,null);
 until(s,d=>d.group===2);assert.equal(d.living.length,2)
});
test('defusing requires remaining inside the beacon. Leaving resets the fuse, expiry fails',()=>{
 const s=start('lifeline'),d=until(s,d=>!!d.nav);
 const n=d.nav;
 s.player.p.copy(n.at);s.flight={block:true};
 d.follow(.89);assert.ok(n.hold>0&&!d.visited);
 s.player.p.x+=40;d.follow(tick);assert.equal(n.hold,0);
 d.until=s.t;d.update(tick);
 assert.ok(!s.result.win&&s.result.reason.includes('引信'))
});
test('the solar focus caps a lethal hit and does not accept damage on the next locked socket',()=>{
 const s=start('sunpoint'),d=s.story,[a,b]=d.guns;
 hit(s,b);assert.equal(b.hp,b.max);
 hit(s,a);assert.equal(a.hp,a.max);assert.ok(!a.lit);
 s.player.p.copy(a.p);s.player.p.z-=44;
 hit(s,a);assert.equal(a.hp,a.max-470);assert.ok(a.lit&&!a.dead);
 hit(s,a);assert.equal(a.hp,a.max-470);
 s.t=1.95;d.update(tick);assert.ok(b.sealed&&!a.dead);
 s.t=1.97;d.update(tick);assert.ok(!b.sealed&&a.dead);assert.equal(s.player.target,b)
});
test('the fortress core reflects distant hits, lets in a nearby hit and stops a melee dash at the hull',()=>{
 const s=start('ironwall'),d=s.story;
 for(const arm of d.arms)hit(s,arm);
 d.update(tick);const b=d.core;
 assert.ok(b.bubble);hit(s,b);assert.equal(b.hp,b.max);
 s.player.p.copy(b.p);s.player.v.z=110;s.separate();
 assert.ok(s.player.p.z<=28&&s.player.v.z<=0&&s.player.p.distanceTo(b.p)<32);
 hit(s,b);assert.ok(b.dead)
});

test('hazards honour guard, dash and invulnerability, and use the marked horizontal lane on every flight level',()=>{
 const s=start('breach'),d=s.story,p=s.player;
 p.p.set(0,49,0);p.inv=p.dash=0;
 d.warn('fan',V(0,30,60),V(0,30,-60),6,1.7,515,true);
 const h=d.hazards.at(-1),startHP=p.hp;
 p.p.x=7;d.impact(h);assert.equal(p.hp,startHP);
 p.p.x=4;p.inv=.1;d.impact(h);assert.equal(p.hp,startHP);
 p.inv=0;p.dash=.2;d.impact(h);assert.equal(p.hp,startHP);
 p.dash=0;p.guard=true;d.impact(h);const guarded=startHP-p.hp;
 p.guard=false;d.impact(h);
 assert.ok(guarded>0&&p.hp<startHP-4*guarded);assert.equal(d.hitLog.fan,2);
 assert.equal(s.drain().filter(e=>e.type==='storyHit').length,2)
});
test('holding outside the shelter cannot bypass the nuclear shock. Losing cover also fails',()=>{
 const late=start('nightmare'),a=late.story;
 a.until=late.t;a.update(tick);assert.equal(late.result.win,false);
 const s=start('nightmare'),d=s.story;
 s.player.p.copy(d.nav.at);s.flight={block:true};d.until=0;d.update(tick);
 assert.deepEqual(s.drain().find(e=>e.type==='nova')?.pos,d.blastPos);
 assert.ok(d.blastPos.isVector3);
 assert.equal(d.stage,1);s.flight={};
 for(let i=0;i<190&&!s.result;i++){s.t+=tick;d.update(tick)}
 assert.equal(s.result?.win,false);assert.match(s.result.reason,/崩溃/)
});
test('unintercepted debris damages the recovery ship even when the pilot is safe',()=>{
 const s=start('tempest'),d=s.story;
 assert.ok(d.priority().fallPath);s.t=14;d.update(tick);
 assert.equal(d.lost,1);assert.equal(s.base.hp,s.base.max-930);
 assert.equal(d.stage,1)
});
test('broadcast time pauses for each jammer, including the one behind the antenna',()=>{
 const s=start('dakar'),d=s.story;
 d.update(1);assert.equal(d.airtime,0);
 for(const b of d.living.filter(a=>a.model==='jam'))hit(s,b);
 d.update(11.2);assert.equal(d.stage,2);
 const elapsed=d.airtime;d.update(tick);
 assert.equal(d.airtime,elapsed);assert.equal(s.player.target.model,'jam')
});
test('a third faction cannot finish the commander for you, even with a lethal hit',()=>{
 const s=start('crossfire'),d=s.story;
 const b=d.lead;
 hit(s,b,d.rivals[0],500000);
 assert.equal(b.hp,Math.ceil(b.max*.45));assert.ok(!b.dead);
 hit(s,b);assert.ok(b.dead);s.findTarget(s.player);assert.equal(s.player.target.team,1);
 for(const a of d.living.filter(b=>b.team===1))hit(s,a);
 d.update(tick);assert.ok(!d.scene);
 d.until=s.t;d.update(tick);assert.equal(d.scene.key,'laser');assert.equal(d.purpleKills,0)
});
test('the duel shield survives splash damage and is removed only after all emitters fall',()=>{
 const s=start('farewell'),d=s.story,b=d.lead;
 hit(s,b);assert.ok(b.hp>0&&b.hp===b.stopAt);
 d.update(tick);assert.ok(b.sealed);const hp=b.hp;
 for(const a of d.bits.slice(0,2))hit(s,a);
 d.update(tick);hit(s,b);assert.equal(b.hp,hp);
 hit(s,d.bits[2]);d.update(tick);
 assert.ok(!b.sealed&&b.exposed>0);hit(s,b);assert.ok(b.dead)
});
test('pressure loss falls after the first airlock and a pilot who waits too long loses',()=>{
 const s=start('industrial'),d=until(s,d=>!!d.nav);
 const first=d.pressure;d.update(.5);const rate=first-d.pressure;
 s.player.p.copy(d.nav.at);s.flight={block:true};d.update(1.6);
 assert.equal(d.leaks,2);const next=d.pressure;
 d.update(.5);assert.ok(next-d.pressure<rate);
 d.update(50);assert.equal(s.result?.win,false)
});
test('an intact coastal cannon fires on timeout, including after the pontoons were destroyed',()=>{
 const s=start('torrington'),d=until(s,d=>!!d.cannon);
 assert.equal(d.stage,2);assert.ok(d.left>0);
 d.until=s.t;d.update(tick);
 assert.ok(!s.result.win&&s.result.reason.includes('充能'))
});
function exercise(id,diff,input){
 const s=start(id,diff),d=s.story;
 beginField(d,id==='rainbow');const f=d.field;
 for(let i=0;i<5000&&!d.scene&&!s.result;i++){
    s.t+=tick;s.flight=input(f,i);d.steer(s.player,s.flight,tick);d.update(tick)
 }
 return {f,s,d}
}
test('equal thrust in shorter boosts avoids overheating. Idle, stuck boost or ignoring lateral drift costs the objective or a medal',()=>{
 const idle=exercise('miracle',1,()=>({}));
 assert.equal(idle.s.result.win,false);
 const hot=exercise('miracle',1,f=>({z:1,x:-f.cursor*6,dashHeld:true}));
 assert.ok(hot.f.overheated&&!hot.d.bonus[0]);
 const gentle=exercise('miracle',1,f=>({z:1,x:-f.cursor*6,dashHeld:f.heat<.8&&f.elapsed%4<2.4}));
 assert.ok(!gentle.f.overheated&&gentle.d.scene&&gentle.d.bonus.every(Boolean));
 const straight=exercise('miracle',1,()=>({z:1}));
 assert.equal(straight.s.result?.win,false)
});
test('the shield requires one or two peaks on standard or elite, and can be cleared by holding guard on easy',()=>{
 for(const diff of [0,1,2]){
    const {f,d,s}=exercise('rainbow',diff,()=>({block:true}));
    assert.equal(f.peaks,3);assert.equal(f.aligned,diff?0:1);
    if(!diff)assert.equal(d.scene.key,'rainbow');else assert.equal(s.result.win,false)
 }
 for(const diff of [1,2]){
    const one=exercise('rainbow',diff,f=>({block:true,x:f.elapsed<5?5.4*(f.goal-f.cursor):-f.cursor*5}));
    assert.equal(one.f.aligned,1);
    if(diff===1)assert.ok(one.d.scene);else assert.equal(one.s.result.win,false)
 }
 const {f,d}=exercise('rainbow',2,f=>({block:true,x:5.4*(f.goal-f.cursor)}));
 assert.equal(f.aligned,3);assert.ok(d.scene&&d.bonus.every(Boolean));
 const {s}=exercise('rainbow',0,()=>({}));
 assert.ok(!s.result.win&&s.result.reason.includes('屏障崩溃'))
});
test('the first frame carries finite telemetry, progress uses screen-right input and input prompts follow the pad',()=>{
 const s=start('rainbow'),d=s.story;
 beginField(d,true);
 const f=d.field;
 assert.equal(f.reach,4);assert.ok(f.inBand&&f.width>0);
 for(let i=0;i<12;i++){s.flight={block:true,x:1};d.update(tick);d.steer(d.p,s.flight,tick)}
 assert.ok(f.cursor>0&&d.p.p.x<f.origin.x);
 assert.equal(controls({app:{input:{usingPad:true}}},'F　W + Shift　A / D　Tab'),'LT　左摇杆 + LS　左摇杆左右　RS')
});

test('stationary fire no longer paints a distant gun, novice keeps its original long-range lock',()=>{
 for(const diff of [0,1,2,3]){
    const s=start('sunpoint',diff),g=s.story.guns[0];
    assert.equal(g.markRange,[Infinity,66,54,45][diff]);
    hit(s,g);
    if(diff){
       assert.equal(g.hp,g.max);assert.equal(s.story.hazards.length,0);
       s.player.p.copy(g.p);s.player.p.z-=g.markRange;
       hit(s,g)
    }
    assert.ok(g.lit);assert.equal(g.hp,g.max-[340,470,620,760][diff])
 }
});

test('counter-battery fire commits to the marked spot and stands down during interactions',()=>{
 const s=start('lifeline',2),d=s.story,p=s.player;
 d.counterBattery();s.t+=3.31;d.counterBattery();
 const salvo=d.hazards.find(h=>h.kind==='salvo');
 assert.ok(salvo&&salvo.end>s.t+1.5);
 const hp=p.hp;
 p.p.x+=20;s.t=salvo.end;d.update(tick);
 assert.ok(salvo.fired);assert.equal(p.hp,hp);
 d.route('fuse',[[0,0]],'引信',1.5);
 for(let i=0;i<8;i++){s.t++;d.counterBattery()}
 assert.ok(!d.hazards.some(h=>h.kind==='salvo'));
 const easy=start('lifeline',0);
 easy.story.counterBattery();easy.t+=30;easy.story.counterBattery();
 assert.equal(easy.story.hazards.length,0)
});

test('campaign commanders can spend awakening and ultimate while regular pilots keep fighting',()=>{
 for(const diff of [1,2,3]){
    const s=start('miracle',diff),a=s.story.lead;
    s.t=5;a.target=s.player;a.p.copy(s.player.p);a.p.z+=27;a.yaw=Math.PI;
    s.brain(a,tick);
    assert.ok(a.bot.pilot);
    a.bot.think=a.bot.skill=0;a.resolve=a.gauge=100;
    const cmd=s.brain(a,tick);
    assert.equal(!!cmd.awaken,diff>=2);
    assert.equal(!!cmd.ult,diff>=2);
    const wing=s.story.deploy(0,'Wing',5,24,920);
    wing.target=s.player;wing.resolve=wing.gauge=100;
    const cover=s.brain(wing,tick);
    assert.ok(!cover.ult&&!cover.awaken)
 }
});

test('ace supports all thirty objectives on the replay clock without invalid difficulty indices',()=>{
 for(const m of operations){
    const s=sortie(m.id,3,3,101),limit=s.timeLeft;
    assert.ok(limit>0&&limit<=m.seconds);
    const tape=run(s);
    assert.ok(s.result&&Number.isFinite(s.t+s.player.hp+s.base.hp),m.id);
    assert.ok(s.actors.every(a=>Number.isFinite(a.hp+a.p.x+a.p.y+a.p.z)),m.id);
    assert.equal(s.cfg.diff,3);
    const proof=replay({...s.cfg,intro:true,seed:101},tape.rows);
    assert.equal(proof?.t,s.result.t,m.id);
    assert.equal(proof?.win,s.result.win,m.id);
    assert.equal(proof?.stars,s.result.stars,m.id)
 }
});
