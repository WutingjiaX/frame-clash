import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Accounts} from '../server/accounts.mjs';
import {Pilots} from '../server/pilots.mjs';
import {replay} from '../server/verify.mjs';
import {centerOf} from '../src/battle.js';
import {SI,V} from '../src/common.js';
import {hardpoint} from '../src/campaign.js';
import {credit,fresh} from '../src/career.js';
import {launchData} from '../src/flightTape.js';
import {entryState,descend} from '../src/entryPhysics.js';
import {campaigns,missionById,missionNo,recordOf,recommended,supportFor} from '../src/campaigns.js';
import {run,sortie} from './campaign-flight.mjs';

const [port,entry,america]=campaigns[0].missions;
const make=(profile,mission,stars,t)=>credit(profile,'flight',{mission,mode:0,diff:1},{win:!!stars,stars,t}).profile;
test('0079 follows the three TV episodes, with free mission choice and old pilot profiles',()=>{
 const legacy=fresh();delete legacy.campaigns;
 assert.deepEqual(campaigns[0].missions.map(m=>[missionNo(m),m.episode]),[['01',4],['02',5],['03',6]]);
 assert.equal(recommended(legacy),port);assert.equal(missionById('not-a-stage'),undefined);
 const p=make(legacy,'reentry',2,70);
 assert.equal(recommended(p),port);assert.equal(supportFor(p,america),entry.gift);
 assert.equal(supportFor(p,entry),null);
 assert.equal(recordOf({campaigns:{north:{stars:4,best:4,clears:1}}},america),null)
});
test('best time and best stars are independent and only the immediate predecessor awards supplies',()=>{
 let p=make(fresh(),'luna2',1,72);
 assert.equal(supportFor(p,entry),null);
 p=make(p,'luna2',3,67.1246);
 p=make(p,'luna2',1,60);
 p=make(p,'luna2',0,19);
 assert.deepEqual(recordOf(p,port),{stars:3,best:60000,clears:3});
 assert.equal(recommended(p),entry);assert.equal(supportFor(p,entry),port.gift);
 assert.equal(supportFor(p,america),null);
 const bonus=sortie('reentry',0,1,1,'pilot',p);
 assert.equal(bonus.player.gauge,sortie('reentry').player.gauge+25);
 assert.equal(launchData(bonus).support,true)
});
test('two separate structural targets open the passage, pursuit and a moving carrier follow',()=>{
 const s=sortie('luna2'),p=s.player,seen=new Set();
 assert.equal(p.target,s.parts[0]);
 let half=false,open=false;
 run(s,'pilot',g=>{
    seen.add(g.stage);
    if(g.parts.filter(b=>b.dead).length===1){
       half=true;assert.equal(g.stage,'gate');assert.equal(g.base.p.z,-68)
    }
    if(g.stage==='egress'&&g.base.p.z>0&&!g.result)open=true
 });
 assert.deepEqual([...seen],['gate','egress']);
 assert.ok(half&&open&&s.pursuit&&s.result.win);assert.equal(s.base.p.z,85);
 assert.ok(s.t-s.stageAt>=24);assert.equal(s.result.kills,6)
});
test('hitting a marked attacker interrupts its aim, but shots already fired survive a kill',()=>{
 const s=sortie('north'),enemy=s.front[0],hit=value=>s.damage(s.player,enemy,value,'bolt',centerOf(enemy));
 enemy.windup=2.8;enemy.suppression=0;
 hit(100);assert.equal(s.denied,0);hit(100);assert.equal(s.denied,1);
 assert.equal(enemy.windup,0);assert.ok(s.coverFireAt>0);
 enemy.windup=.01;s.siege(.02);
 assert.equal(s.salvos.length,1);assert.equal(s.base.hp,s.base.max);
 hit(5000);assert.equal(enemy.dead,true);
 s.t+=3;s.siege(.01);assert.equal(s.salvos.length,0);assert.equal(s.base.hp,s.base.max-285)
});
test('Tab picks the earliest carrier threat first and still cycles to all remaining targets',()=>{
 const s=sortie('north'),p=s.player;
 p.target=s.front[0];s.front[2].windup=1.6;s.front[3].windup=.8;
 s.findTarget(p,true);assert.equal(p.target,s.front[3]);
 const touched=new Set();
 for(const b of s.front){s.findTarget(p,true);touched.add(p.target)}
 assert.equal(touched.size,4);
 s.t+=1;s.front[3].windup=0;s.findTarget(p,true);
 assert.equal(p.target,s.front[2])
});
test('carrier loss, timeout and the last chance to intercept are terminal, even at full HP',()=>{
 for(const id of ['luna2','north','reentry']){
    const s=sortie(id);s.base.hp=0;s.checkResult(1/120);
    assert.equal(s.result.win,false);assert.match(s.result.reason,/被击沉/);assert.equal(s.result.stars,0)
 }
 const s=sortie('reentry');s.timeLeft=0;s.checkResult(1/120);
 assert.match(s.result.reason,/窗口关闭/);
 const e=sortie('reentry');e.entry.altitude=78;e.checkResult(1/120);
 assert.match(e.result.reason,/至少击退一架/)
});
test('Red SEED reduces campaign hazard and reentry damage by 45% before rounding',()=>{
 const s=sortie('breach',SI);
 s.step(1/120,{skip:true});
 const p=s.player,d=s.story;
 p.p.set(0,49,0);p.inv=p.dash=0;
 d.warn('fan',V(0,30,60),V(0,30,-60),6,1.7,515,true);
 const hit=awake=>{
    p.awake=awake;
    const hp=p.hp,e=entryState();
    d.impact(d.hazards.at(-1));
    e.heat=100;e.altitude=70;
    let heat=0;
    for(let i=0;i<4;i++)heat+=descend(e,p,{},1/120,2,true);
    return [hp-p.hp,heat]
 };
 assert.deepEqual(hit(12),[284,16]);
 assert.deepEqual(hit(0),[515,30])
});
test('thermal load scales with airflow, film, off-course flight and sustained boost',()=>{
 const s=sortie('reentry');
 function model(c){
    const e=entryState();let loss=0;
    for(let n=0;e.altitude>3.5&&n<9000;n++){
       if(e.altitude<=108)e.solo=true;
       const before=e.altitude;
       loss+=descend(e,s.player,c,1/120,1,true);assert.ok(e.altitude<before)
    }
    assert.ok(e.altitude<=3.5&&e.speed<.25&&e.speed>0&&e.heat<10);
    return {...e,loss}
 }
 const guarded=model({block:true}),outside=model({block:true,x:1});
 assert.ok(guarded.peak>40&&guarded.peak<100);assert.equal(guarded.loss,0);
 assert.ok(outside.loss>0&&outside.overheat);
 assert.ok(model({block:true,x:1,dashHeld:true}).loss>outside.loss);
 assert.ok(model({}).loss>s.player.max)
});
test('orbit, heat barrier, cloud and recovery share a single pilot, weapons and verified time',()=>{
 const profile={...fresh(),points:[1,2,3,4,5,6]};
 const s=sortie('reentry',4,1,1,'pilot',profile,'AJM',false),pilot=s.player,stages=new Set();
 const cfg={...launchData(s),ratings:[profile.points]};
 assert.deepEqual(cfg.kits,['AJM']);assert.ok(pilot.st.aptitude);
 const {rows}=run(s,'pilot',g=>{
   stages.add(g.stage);assert.equal(g.player,pilot);
   if(g.entry.solo)assert.equal(g.living(1).length,0)
 });
 assert.deepEqual([...stages],['intercept','heat','descent','cloud','recover']);
 assert.equal(s.entry.recovery,1);assert.ok(s.result.win&&s.player.p.y<=26);
 assert.equal(replay(cfg,rows).t,s.result.t);
 assert.equal(replay(cfg,rows.slice(0,-2)),null)
});
test('one kill is sufficient for the orbital objective and an incomplete intercept cannot earn three stars',()=>{
 const s=sortie('reentry');
 const b=s.bots[0];s.damage(s.player,b,5000,'bolt',centerOf(b));
 assert.equal(s.player.kills,1);
 s.entry.altitude=78;s.checkResult(1/120);
 assert.ok(s.entry.solo);assert.equal(s.living(1).length,0);
 run(s);
 assert.ok(s.result.win);assert.equal(s.result.stars,2);assert.equal(s.result.kills,1)
});
test('failing to use the thermal film costs the sortie, before ground recovery',()=>{
 const s=sortie('reentry',4);run(s,'burn');
 assert.ok(s.entry.overheat&&!s.entry.ground&&!s.result.win);
 assert.match(s.result.reason,/热防护/);assert.equal(s.result.stars,0)
});
test('recovery requires horizontal position, height and a continuous hold',()=>{
 const s=sortie('reentry'),e=s.entry,p=s.player;
 e.ground=e.solo=true;p.p.copy(e.center);p.p.y=30;
 s.reentry(1);assert.equal(e.recovery,0);p.p.y=25;
 s.reentry(.3);assert.ok(e.recovery>0&&!s.result);
 p.p.x+=e.radius+1;s.reentry(.1);assert.equal(e.recovery,0);
 p.p.copy(e.center);s.reentry(.43);assert.ok(s.result.win)
});
test('jets release guided weapons at wing pylons and tanks drive through breakable cover without stacking',()=>{
 const s=sortie('north'),jet=s.front[0];
 jet.nextShot=0;s.vehicle(jet,1/120);
 const missile=s.shots.at(-1);
 assert.ok(missile.track&&missile.type==='missile');assert.ok(missile.p.distanceTo(centerOf(jet))>3);
 assert.ok(missile.p.distanceTo(hardpoint(jet).from)<1e-5);
 s.startFront('armor');
 const tanks=s.front.slice(0,3);
 for(let i=0;i<4500;i++){
    s.t=i/120;
    for(const b of tanks)s.vehicle(b,1/120)
 }
 const shells=s.shots.filter(r=>r.type==='shell');
 assert.ok(shells.length>0);assert.ok(s.cover.some(c=>c.breakable&&!c.alive));
 for(const tank of tanks){
    const r=shells.findLast(r=>r.a===tank),muzzle=hardpoint(tank);
    assert.ok(r.p.distanceTo(muzzle.from)<.01);assert.ok(r.v.clone().normalize().dot(muzzle.barrel)>.999);
    for(const t of tanks)if(t!==tank)assert.ok(tank.p.distanceTo(t.p)>7.2)
 }
});
test('North America scrambles aircraft then a tank column and a final commander under air strikes',()=>{
 const s=sortie('north'),seen=new Set();let raid=false;
 run(s,'pilot',g=>{
    if(g.zones.length)raid=true;
    if(seen.has(g.stage))return;
    seen.add(g.stage);
    if(g.stage==='air')assert.equal(g.front.filter(b=>b.breed==='jet').length,4);
    if(g.stage==='armor')assert.equal(g.front.filter(b=>b.breed==='tank').length,3);
    if(g.stage==='breakout')assert.equal(g.front.filter(b=>b.ace).length,1)
 });
 assert.ok(raid&&s.result.win&&s.denied>0);
 assert.deepEqual([...seen],['air','armor','breakout']);assert.equal(s.result.kills,11)
});
for(const m of [port,entry,america]){
 test(m.id+' cannot be cleared by idling',()=>{
    const s=sortie(m.id);run(s,'idle');
    assert.ok(!s.result.win);assert.deepEqual(s.result.medals,[false,false,false])
 });
 test(m.id+' all seven released machines can win and replay on standard with stock gear',()=>{
    for(let i=0;i<7;i++){
       const s=sortie(m.id,i),cfg={...launchData(s),ratings:s.cfg.ratings};
       const tape=run(s);
       assert.equal(s.result.win,true,'slot '+i+' '+s.result.reason);
       const result=replay(cfg,tape.rows);
       assert.ok(result?.win);assert.equal(result.stars,s.result.stars);assert.equal(result.t,s.result.t)
    }
 })
}
test('campaign settlement is replayed, account-local, idempotent and rejects spoofed mission and supply',async t=>{
 let now=1000;
 const acc=new Accounts(':memory:'),pilots=new Pilots(acc.db,()=>now);
 t.after(()=>{pilots.close();acc.db.close()});
 for(const name of ['first','second'])acc.db.prepare('INSERT INTO users VALUES(?,?,?)').run(name,'fixture','fixture');
 const first=sortie('luna2'),body={...launchData(first),points:fresh().points};
 for(const fields of [{mission:'north'},{mission:'unknown'},{mode:4},{kits:['000','000']},{enemy:1},{support:1}]){
    assert.throws(()=>pilots.launch('first',{...body,...fields}),{status:400})
 }
 const next={...launchData(sortie('reentry')),points:fresh().points,support:true};
 assert.throws(()=>pilots.launch('first',next),{status:409});
 const {id}=pilots.launch('first',body),{rows}=run(first);now+=180000;
 const ticket={id,rows,stars:0,t:1,win:false,xp:10000};
 await assert.rejects(pilots.settle('second',ticket),{status:410});
 const {receipt,profile}=await pilots.settle('first',ticket);
 assert.equal(receipt.stars,3);assert.equal(receipt.stages,45);assert.equal(receipt.mission,'luna2');
 assert.deepEqual(profile.campaigns.luna2,{stars:3,clears:1,best:Math.round(first.result.t*1000)});
 assert.deepEqual((await pilots.settle('first',ticket)).profile,profile);
 assert.deepEqual(pilots.profile('second').campaigns,{});
 assert.throws(()=>pilots.launch('second',next),{status:409});
 const flight=pilots.launch('first',next),fail=sortie('reentry',0,1,1,'idle',profile);
 const tape=run(fail,'idle');now+=180000;
 const loss=await pilots.settle('first',{id:flight.id,rows:tape.rows,win:true,stars:3});
 assert.equal(loss.receipt.stars,0);assert.equal(loss.receipt.stages,0);
 assert.equal(loss.profile.battles,2);assert.equal(loss.profile.wins,1);
 assert.deepEqual(loss.profile.campaigns,profile.campaigns);
 assert.ok(loss.profile.xp>profile.xp&&loss.profile.xp<10000)
});

test('ace is available only on verified missions and grants the matching difficulty bonus',async t=>{
 let now=1000;
 const acc=new Accounts(':memory:'),pilots=new Pilots(acc.db,()=>now);
 t.after(()=>{pilots.close();acc.db.close()});
 acc.db.prepare('INSERT INTO users VALUES(?,?,?)').run('pilot','fixture','fixture');
 const s=sortie('sunpoint',3,3,101),body={...launchData(s),points:fresh().points};
 assert.throws(()=>pilots.launch('pilot',{...body,mission:undefined}),{status:400});
 assert.throws(()=>pilots.launch('pilot',{...body,diff:4}),{status:400});
 const {id}=pilots.launch('pilot',body),{rows}=run(s);
 now+=180000;
 const {receipt,profile}=await pilots.settle('pilot',{id,rows});
 assert.equal(receipt.difficulty,40);
 assert.equal(receipt.stars,s.result.stars);
 assert.equal(receipt.win,s.result.win);
 assert.equal(profile.xp,100+30+40+receipt.bonus+15*s.result.stars)
});
