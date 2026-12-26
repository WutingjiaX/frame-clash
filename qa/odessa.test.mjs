import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V,units} from '../src/common.js';
import {centerOf} from '../src/battle.js';
import {campaigns,operations,missionNo,campaignOf,missionById,recommended,supportFor} from '../src/campaigns.js';
import {credit,fresh} from '../src/career.js';
import {launchData} from '../src/flightTape.js';
import {interceptionRange,scanRadius} from '../src/odessa.js';
import {replay} from '../server/verify.mjs';
import {run,sortie} from './campaign-flight.mjs';

const chapter=campaigns.find(c=>c.id==='odessa');
const [escort,stars,offense]=chapter.missions;
const result=(p,mission,n,t)=>credit(p,'sortie',{mission,mode:0,diff:1},{win:!!n,stars:n,t}).profile;
const dt=1/120;
function advance(s,seconds,cmd={}){
 for(let i=0;i<Math.round(seconds*120)&&!s.result;i++){s.step(dt,cmd);s.drain()}
}
function intercept(slot=0,diff=1){
 const s=sortie(offense.id,slot,diff);s.cd=0;
 s.odessa.launch(s);s.drain();return s
}

test('Odessa is independently selectable and keeps the order of episodes 23 through 25',()=>{
 assert.deepEqual(chapter.missions.map(m=>[missionNo(m),m.id,m.episode]),[
    ['01','medea',23],['02','trinity',24],['03','odessa-final',25]
 ]);
 assert.equal(new Set(operations.map(m=>m.id)).size,operations.length);
 for(const m of chapter.missions){
    assert.equal(campaignOf(m.id),chapter);
    assert.equal(missionById(m.id),m);
    assert.equal(m.medals.length,3);
    assert.equal(m.steps.length,3);
    assert.equal(sortie(m.id).mission,m)
 }
});
test('supplies, stars, records and suggestions are independent across the chapter boundary',()=>{
 let p=result(fresh(),'north',3,47);
 const old=p.campaigns.north;
 assert.equal(supportFor(p,escort),null);
 assert.equal(recommended(p,chapter),escort);
 p=result(p,escort.id,1,24);assert.equal(supportFor(p,stars),null);
 p=result(p,escort.id,2,43);
 assert.equal(supportFor(p,offense),null);assert.equal(supportFor(p,stars),escort.gift);
 assert.equal(recommended(p,chapter),stars);
 const plus=sortie('trinity',3,1,1,'pilot',p);
 assert.equal(plus.player.gauge-sortie('trinity',3).player.gauge,25);
 assert.ok(launchData(plus).support);
 p=result(p,stars.id,3,17);assert.equal(supportFor(p,offense),stars.gift);
 assert.equal(recommended(p,chapter),offense);assert.equal(recommended(p).id,'luna2');
 assert.deepEqual(p.campaigns.medea,{best:24000,clears:2,stars:2});
 assert.deepEqual(p.campaigns.north,old)
});
test('fronts install different cover and leave the centre open',()=>{
 const layouts=chapter.missions.map(m=>sortie(m.id).cover);
 for(const list of layouts)for(const [i,c] of list.entries()){
    assert.equal(i,c.id);assert.ok(c.w>0&&c.h>0&&c.d>0);
    assert.ok(c.left>12||c.right< -12);
    assert.equal(c.w,c.right-c.left);assert.equal(c.d,c.far-c.near)
 }
 assert.notDeepEqual(layouts[0],layouts[1]);assert.notDeepEqual(layouts[2],layouts[0])
});
test('a disabled flight platform drops only its own machine into normal combat',()=>{
 const s=sortie('medea');s.cd=0;
 const [first,second]=s.bots;
 assert.equal(first.platform,true);first.hp=Math.floor(first.max*.61);
 advance(s,.08);
 assert.equal(first.platform,false);assert.ok(first.airborne&&first.v.y<0);
 assert.ok(second.platform);assert.equal(s.odessa.count,3)
});
test('an incoming salvo tracks the intended transport even after its attacker is destroyed',()=>{
 const s=sortie('medea');s.cd=0;
 advance(s,6.43);assert.equal(s.salvos.length,1);
 const {target}=s.salvos[0];const z=target.p.z;
 assert.ok(s.odessa.planes.includes(target));
 const gun=s.bots[0];gun.dead=true;gun.hp=0;
 advance(s,1);
 assert.ok(target.hp<target.max&&target.p.z<z);
 assert.equal(s.base.max-s.base.hp,target.max-target.hp);
 assert.ok(s.odessa.planes.every(a=>a===target||a.hp===a.max))
});
test('switching lock prioritizes the transport under threat and repeated fire breaks the lock',()=>{
 const s=sortie('medea');s.cd=0;
 advance(s,4.2);const b=s.urgentTarget();
 assert.equal(b,s.bots[0]);assert.equal(b.mark.index,0);
 s.player.target=s.bots[1];s.step(dt,{lock:true});assert.equal(s.player.target,b);
 const hit=()=>s.damage(s.player,b,160,'beam',centerOf(b));
 hit();assert.ok(b.windup>0&&b.suppression>0&&b.suppression<125);assert.equal(s.denied,0);
 hit();assert.equal(b.windup,0);assert.equal(s.denied,1);
 advance(s,3.2);assert.equal(s.salvos.length,0);
 assert.ok(s.base.hp===s.base.max)
});
test('an already lost transport neither consumes the next lock nor awards a second loss',()=>{
 const s=sortie('medea');s.cd=0;
 advance(s,4);const b=s.urgentTarget();
 const lost=b.mark;lost.hp=0;
 advance(s,.02);assert.equal(b.windup,0);assert.equal(s.odessa.count,2);
 advance(s,1.3);assert.ok(b.windup>0);assert.notEqual(b.mark,lost);
 s.odessa.planes.forEach(plane=>{plane.hp=0});
 advance(s,.02);
 assert.equal(s.result.win,false);assert.equal(s.result.carrier,0);
 assert.match(s.result.reason,/运输队全灭/)
});
test('one transport can deliver the engines, but not the survival bonuses',()=>{
 const s=sortie('medea');s.cd=0;
 const o=s.odessa;o.progress=.9999;
 o.planes[0].hp=o.planes[2].hp=0;
 advance(s,.05);assert.equal(s.result.win,true);
 assert.equal(o.count,1);assert.equal(o.progress,1);assert.deepEqual(s.result.medals,[true,false,false]);
 assert.match(s.result.report,/1 \/ 3/)
});
test('the escort has one pursuit wave, a live approach and independent aggregate health',()=>{
 const s=sortie('medea',3),stages=new Set();
 run(s,'pilot',g=>{
    stages.add(g.stage);
    assert.equal(g.base.hp,g.odessa.planes.reduce((n,b)=>n+b.hp,0))
 });
 assert.deepEqual([...stages],['ambush','pursuit','landing']);
 assert.equal(s.bots.filter(b=>b.breed==='jet').length,3);
 assert.ok(s.odessa.planes.every(b=>b.p.z< -70&&b.p.y===3.5));
 assert.equal(s.result.stars,3)
});
test('three contacts share a committed line and arrive in order with three distinct damage windows',()=>{
 const s=sortie('trinity');s.cd=0;
 const o=s.odessa,q=o.train,times=[];
 assert.deepEqual(o.wing.map(a=>a.run.at),[q.ready,q.ready+q.gap,q.ready+q.gap*2]);
 let last=0;
 while(s.stage!=='break'&&s.t<8){
    advance(s,dt);
    if(o.strikes!==last){times.push(s.t);last=o.strikes}
 }
 assert.equal(s.stage,'break');assert.equal(times.length,3);
 assert.ok(times[1]-times[0]>.31&&times[2]-times[1]>.31);
 assert.equal(o.evaded,0);assert.ok(s.player.hp<s.player.max);
 assert.ok(o.wing.every(a=>!a.run&&a.exposed>0));
 assert.equal(o.train,null)
});
test('a single lateral boost after the lock spoils the whole attack',()=>{
 const s=sortie('trinity',3);s.cd=0;
 const q=s.odessa.train,aim=q.aim.clone();
 advance(s,q.ready-.6);
 advance(s,dt,{dash:true,x:1});advance(s,.6,{x:1});
 assert.deepEqual(q.aim,aim);assert.ok(Math.abs(s.player.p.x-aim.x)>8.2);
 advance(s,3.24);assert.equal(s.stage,'break');
 assert.equal(s.odessa.evaded,3);assert.equal(s.odessa.strikes,0);
 assert.equal(s.player.hp,s.player.max)
});
test('destroying a single member ends the night battle and does not require chasing the survivors',()=>{
 const s=sortie('trinity',3);
 run(s);assert.equal(s.result.stars,3);
 assert.equal(s.player.kills,1);assert.equal(s.living(1).length,2);
 assert.match(s.result.report,/被命中 0 次/)
});
test('the courier requires proximity and dwell time and grants a documented advantage',()=>{
 const s=sortie('odessa-final',1);s.cd=0;
 const o=s.odessa;
 advance(s,1.2);assert.ok(o.distance>scanRadius&&o.trace===0);
 while(!o.trace&&s.t<8)advance(s,dt,{z:1});
 assert.ok(o.trace>0&&o.trace<.01);assert.ok(o.distance<=scanRadius);
 advance(s,2,{z:1});assert.equal(s.stage,'trace');
 const charge=s.player.gauge;
 advance(s,1.45,{z:1});assert.ok(s.player.gauge>=charge+22);
 assert.equal(o.scanned,true);assert.equal(s.stage,'offense');assert.equal(s.living(1).length,2)
});
test('missing the courier adds a tank but does not force an automatic loss',()=>{
 const s=sortie('odessa-final',3);let tank=false;
 run(s,'blind',g=>{if(g.stage==='offense')tank||=g.living(1).some(b=>b.breed==='tank')});
 assert.equal(s.odessa.scanned,false);assert.ok(tank);
 assert.deepEqual(s.result.medals,[true,false,true])
});
test('the alert forces a missile lock and ordinary ordnance cannot trigger a successful cut',()=>{
 const s=intercept(3),o=s.odessa;
 assert.equal(s.player.target,o.missile);
 assert.ok(s.player.p.distanceTo(o.missile.p)>90);
 assert.equal(s.damage(s.player,o.missile,99000,'rail',centerOf(o.missile)),false);
 advance(s,.68,{fire:true,melee:true,lock:true,ex:true,ult:true});
 assert.equal(s.player.act,null);assert.ok(!o.cut&&!o.missile.dead);
 assert.equal(s.player.target,o.missile);assert.ok(o.flight>0);
 advance(s,o.window,{fire:true,z:1,dashHeld:true});
 assert.equal(s.result.stars,0);assert.match(s.result.reason,/截断导弹/);
 assert.equal(o.left,0);assert.equal(s.base.hp,0)
});
test('a cut requires a physical approach, contact and separate follow-through before scoring',()=>{
 const s=intercept(1),o=s.odessa;
 let begun=false,gap=Infinity;
 while(!o.cut&&!s.result){
    const d=s.player.p.distanceTo(o.missile.p);
    advance(s,dt,{z:1,dashHeld:true,melee:true});
    if(!begun&&s.player.act){begun=true;gap=d}
 }
 assert.ok(begun&&gap<=interceptionRange&&gap>10);
 assert.ok(!s.result&&o.cut);assert.equal(s.stage,'clear');
 assert.ok(centerOf(s.player).distanceTo(o.cut.point)<9.75);
 assert.ok(o.missile.dead&&!s.player.target);assert.ok(o.margin>=6);
 s.timeLeft=.25;
 advance(s,2.4);assert.ok(s.result.win);assert.equal(s.result.timeout,false)
});
test('a late save earns the clear but loses the early-interception star',()=>{
 const s=intercept(2),o=s.odessa;
 advance(s,o.window-4.8,{z:1,dashHeld:true});
 assert.ok(!o.cut&&!s.result);
 advance(s,3.51,{z:1,melee:true});
 assert.ok(o.cut&&o.margin<6);assert.deepEqual(s.result.medals,[true,false,false])
});
test('all difficulty windows and both launch sides work with a heavy machine, even from the far corner',()=>{
 for(const [i,budget] of [21,17,13].entries())for(const side of [-1,1]){
    const s=sortie(offense.id,1,i);
    s.cd=0;s.player.p.copy(V(99*side,0,-99));s.odessa.launch(s);
    assert.equal(s.odessa.window,budget);assert.equal(s.odessa.silo,-94*side);
    advance(s,12.98,{melee:true,z:1,dashHeld:true});assert.ok(s.odessa.cut);
    assert.ok(s.player.p.toArray().every(Number.isFinite))
 }
});
for(const m of chapter.missions){
 test(m.id+' never awards a clear to an idle pilot',()=>{
    const s=sortie(m.id);run(s,'idle');
    assert.equal(s.result.stars,0);assert.deepEqual(s.result.medals,[false,false,false])
 });
 test(m.id+' all seven stock machines can win on standard and replay to the exact same result',()=>{
    // Match the seven shipped pilots in the first campaign and the two
    // cross-runtime recordings. Development builds also contain prototypes.
    for(const [i,code] of [...'ABCDEFG'].entries()){
       assert.equal(units[i].code,code);
       const s=sortie(m.id,i),cfg={...launchData(s),ratings:s.cfg.ratings};
       const tape=run(s);
       assert.ok(s.result.win,units[i].name+' '+s.result.reason);
       const actual=replay(cfg,tape.rows);
       assert.ok(actual?.win);assert.equal(actual.stars,s.result.stars);assert.equal(actual.t,s.result.t)
    }
 })
}
