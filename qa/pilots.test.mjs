import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Accounts} from '../server/accounts.mjs';
import {createArena} from '../server/http.mjs';
import {Rooms} from '../server/matches.mjs';
import {Pilots} from '../server/pilots.mjs';
import {duration,replay} from '../server/verify.mjs';
import {fresh,earnings,credit,validBuild,rank,rated,earnsXP,maxLevel,levelCost} from '../src/career.js';
import {FlightTape,launchData} from '../src/flightTape.js';
import {Battle,centerOf} from '../src/battle.js';
import {Invasion} from '../src/invasion.js';
import {Relay} from '../src/relay.js';
import {Raid} from '../src/raid.js';
import {Armada} from '../src/armada.js';
import {units} from '../src/common.js';
import {tickRack} from '../src/auxiliary.js';
import {modules,stock} from '../src/modules.js';

const full=[10,10,10,10,10,10],blank=fresh().points,near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y);
test('XP rolls over, including multiple levels. A full career keeps counting XP and never overspends',()=>{
 let xp=0;
 for(let l=1;l<maxLevel;l++){
    assert.equal(rank(xp).level,l);assert.equal(rank(xp+levelCost(l)-1).level,l);xp+=levelCost(l)
 }
 assert.equal(rank(xp).budget,60);assert.equal(rank(xp*10).capped,true);
 assert.equal(validBuild([20,20,0,0,20,0],xp),true);
 for(const bad of [undefined,{},[],[1,2],[1,0,0,0,0,'1'],[-1,1,0,0,0,0],[21,0,0,0,0,0],[.5,0,0,0,0,0]])assert.equal(validBuild(bad,xp),false);
 const a=credit(fresh(),'won',{mode:0,diff:1},{win:true},1);
 assert.deepEqual([a.profile.xp,a.profile.wins,a.receipt.levels,rank(a.profile.xp).value],[150,1,1,50]);
 assert.equal(validBuild([3,0,0,0,0,0],120),false);
 const b=credit(a.profile,'rogue',{mode:8,diff:2},{win:true,cleared:7},2);
 assert.equal(b.receipt.levels,2);assert.equal(b.profile.battles,2);
 assert.ok(earnings({mode:0,online:true},{win:false}).xp>0);
 for(const mode of [0,1,4,6,7,8])for(const diff of [0,1,2]){
    const cfg={mode,diff},preview=earnings(cfg,{},true);
    assert.ok(preview.xp>=100);
    assert.equal(credit(fresh(),'start',cfg,{win:false,wave:1,cleared:0}).receipt.xp,preview.xp)
 }
 for(const mode of [0,1,4,6,7,8])assert.equal(earnsXP({mode}),true);
 for(const cfg of [{mode:2},{mode:3},{mode:0,previewFinish:true},{mode:1,watch:'2v2'},{mode:7,watch:'raid'},{mode:5},{mode:8,watch:'relay'}])assert.equal(earnsXP(cfg),false)
});
function strike(kind,attacker,defender,fair=false){
 const sim=new Battle({online:true,fair,diff:1,ratings:[attacker,defender]},7);
 const [a,b]=sim.actors;sim.damage(a,b,1000,kind,centerOf(b));
 assert.equal(a.dealt,b.max-b.hp);return a.dealt
}
test('melee, ranged and defense change actual HP and weapon totals with a reduced online effect',()=>{
 assert.equal(strike('slash',blank,blank),950);
 assert.equal(strike('slash',[20,0,0,0,0,0],blank),1093);
 assert.equal(strike('bolt',[20,0,0,0,0,0],blank),710);
 assert.equal(strike('bolt',[0,20,0,0,0,0],blank),795);
 assert.equal(strike('node',blank,[0,0,0,20,0,0]),639);
 assert.equal(strike('bolt',full,full,true),710);
 assert.equal(strike('thrust',full,full,true),950)
});
test('all pilots affect cruise, dash, steering, reload, cooling, movement and aim without changing enemy or stock data',()=>{
 for(const [slot,st] of units.entries()){
    const before=JSON.stringify(st),cfg={slot,enemy:slot,map:2,kits:['A00','000']};
    const normal=new Battle(cfg,42),s=new Battle({...cfg,ratings:[full]},42),p=s.player;
    assert.equal(s.actors[1].st,st);
    near(p.st.reload,st.reload*.9);near(p.st.subCD,st.subCD*.9);near(p.st.exCD,st.exCD*.9);
    near(p.st.speed,st.speed*1.1);near(p.st.dash,st.dash*1.1);near(p.st.turn,st.turn*1.15);
    near(s.spread(p,p.target).length(),normal.spread(normal.player,normal.player.target).length()*.75);
    p.target.p.z=0;tickRack(s,p,{aux1:true},1/120);near(p.rack.cells[0].cd,modules.A.cd*.9);
    for(const sim of [normal,s]){
      sim.cd=0;sim.cover=[];
      for(let i=0;i<195;i++){sim.step(1/120,{}, {1:{x:1},2:{}});sim.drain()}
    }
    assert.ok(s.player.p.distanceTo(s.actors[1].p)>0);
    assert.equal(JSON.stringify(st),before);
    assert.equal(rated(st,[0,0,0,0,0,0]),st)
 }
 const speeds=[null,full].map(points=>{
   const s=new Battle({map:2,slot:3,ratings:[points]},31);s.cd=0;s.cover=[];
   for(let i=0;i<100;i++)s.step(1/120,{}, {1:{z:1},2:{}});
   return s.player.speed
 });
 assert.ok(speeds[1]>speeds[0]*1.075)
});
test('AI transfer, next rogue wave, respawn and hull damage preserve the correct pilot only',()=>{
 const s=new Invasion({ratings:[full]},123);s.player.dead=true;s.checkResult(1/120);
 near(s.player.st.speed,units[s.player.id].speed*1.1);
 const q=new Relay({slot:3,ratings:[full]},42);q.choose('01');q.actors[1].dead=true;q.checkResult();q.choose('12');
 near(q.player.st.reload,units[3].reload*.9);
 const score=points=>{
   const u=new Armada({slot:3,ratings:[points]},37),a=u.player;
   u.respawn(a);assert.equal(!!a.st.aptitude,!!points);
   const b=u.nearestWing(a).ports[0];
   u.damage(a,b,100,'bolt',centerOf(b));return a.shipDamage
 };
 assert.ok(score(full)>score(null))
});

// Seed 27 uses only the seven released chassis across the first nine waves
// on both the public roster and the expanded preview roster.
const run=(mode,ratings=[blank],seed=mode===8?27:45)=>{
 const Game=mode===4?Invasion:mode===8?Relay:mode===6?Armada:mode===7?Raid:Battle;
 const sim=new Game({mode,slot:3,enemy:1,diff:0,map:2,...(mode===7?{blue:4}:{}),kits:['AJM','000','000','000'],ratings},seed);
 sim.cd=0;
 const tape=new FlightTape(),data=launchData(sim);
 for(let t=0;!sim.result&&t<85000;t++){
   if(sim.phase==='refit'){assert.ok(sim.refit('save'));tape.action('save')}
   if(sim.phase==='draft'){
      const id='01';assert.ok(sim.choose(id));tape.action(id)
   }
   const c={dummy:mode===8&&t%121===0,fire:true,melee:true,ex:t%123===0,sub:t%177===0,ult:t%341===0,aux1:t%142===0,
      x:t%400<9?-.352:0,z:t%700<160?.95:0,board:mode===6};
   sim.step(1/120,tape.frame(c));sim.drain()
 }
 assert.ok(sim.result,'match did not finish');
 return {data,rows:tape.rows,result:sim.result}
};
for(const mode of [0,1,4,6,7,8])test('verified command playback gives the same result in mode '+mode,()=>{
 const {data,rows,result}=run(mode,[full]),verified=replay({...data,ratings:[full]},rows);
 assert.ok(duration(rows)>0);assert.equal(verified?.win,result.win);assert.equal(verified?.cleared,result.cleared);
 assert.equal(verified.wave,result.wave)
});
test('straight flight picks the same orbit on browser and server, while lateral controls still win',()=>{
 for(const [residual,x,side] of [[-2.6914497566670462e-17,0,1],[0,0,1],[-.1,0,-1],[-.2,1,1],[.2,-1,-1]]){
    const game=new Battle({mode:0,slot:2,enemy:1,ratings:[blank]},3);
    game.cd=0;game.cover=[];const a=game.player;a.target.p.z=a.p.z+22;a.strafe=residual;
    game.step(1/120,{x,z:.65,ex:true});
    assert.equal(a.act.kind,'orbit');assert.equal(a.orbitSide,side)
 }
});
test('a support cannon knockback in cover chooses one route for tied mirrored exits',()=>{
 const game=new Battle({slot:4,enemy:3,map:1},66),[a,b]=game.actors;
 b.p.set(4.405375,.063114,-34.961984);
 for(let i=-8;i<=8;i++){
    a.p.set(7.671152899943908+i*1e-12,4.911438362025384,-38.12495043861775);
    const dir=game.retreatDirection(a,b,0);
    near(dir.x,-.02860683279);near(dir.z,-.999590740812)
 }
});
test('malformed or unfinished tapes cannot grant XP',()=>{
 for(const v of [null,[],[2],[0,12],[0,'fake'],[-1,0],[120,false],[2,2**53],[432001,0],[432000,1,1,1]])assert.equal(duration(v),0);
 assert.equal(replay({mode:0,intro:false},[1,0]),null)
});


test('PvP room snapshots trusted stat builds, grants both results once, keeps fair rooms level and excludes instant forfeits',t=>{
 const accounts=new Accounts(':memory:'),pilots=new Pilots(accounts.db,()=>1500);
 t.after(()=>{pilots.close();accounts.db.close()});
 const rooms=new Rooms(()=>1500,pilots),names=['alpha','beta','gamma','delta'];
 for(const n of names){
    accounts.db.prepare('INSERT INTO users VALUES(?,?,?)').run(n,'fixture','fixture');
    pilots.profile(n)
 }
 const earned=pilots.transaction(()=>pilots.award('alpha','first',{online:true,mode:0,slot:0},{win:true}));
 assert.equal(earned.xp,165);
 const points=[0,0,0,0,2,0];
 pilots.save('alpha',{revision:1,points});
 const begin=(fair=false,armada=false)=>{
    const {code}=rooms.change('alpha','create',{capacity:4,map:armada?3:0,armada,unit:3,points:full,fair}).room;
    for(const n of names.slice(1))rooms.change(n,'join',{unit:3,code,ratings:[full],fair:!fair});
    for(const n of names)rooms.change(n,'ready',{ready:true,code});
    rooms.change('alpha','start',{code,ratings:[full]});return rooms.rooms.get(code)
 };
 const close=code=>{for(const n of names)if(rooms.byUser.has(n))rooms.change(n,'leave',{code})};
 const first=begin(),code=first.code;
 near(first.sim.actors[0].st.speed,units[3].speed*1.01);assert.equal(first.sim.actors[1].st.aptitude,undefined);
 const packet=rooms.sync('alpha',{code});assert.deepEqual(packet.ratings[0],points);
 pilots.save('alpha',{revision:2,points:blank});near(first.sim.actors[0].st.speed,units[3].speed*1.01);
 first.sim.cd=0;first.sim.timeLeft=.001;first.sim.actors[1].hp-=300;
 rooms.step();
 for(const [i,n] of names.entries()){
    const initial=rooms.sync(n,{code}),again=rooms.sync(n,{code});
    assert.equal(initial.result.win,i%2===0);
    assert.deepEqual(initial.result.receipt,again.result.receipt);
    assert.equal(initial.profile.battles,i===0?2:1);
    assert.equal(initial.result.receipt.xp,95+(i%2?0:40)+(i?30:0));
 }
 close(code);
 const p=pilots.profile('alpha');pilots.save('alpha',{points,revision:p.revision});
 const fair=begin(true,true);assert.equal(fair.sim.actors[0].st,units[3]);
 assert.ok(fair.sim.actors.slice(4).every(a=>!a.st.aptitude));
 const xp=p.xp;
 rooms.change('beta','leave',{code:fair.code});
 assert.equal(rooms.sync('alpha',{code:fair.code}).result.receipt,undefined);
 assert.equal(pilots.profile('alpha').xp,xp);close(fair.code);
 const last=begin(true);last.sim.cd=0;last.sim.timeLeft=.001;rooms.step();
 const draw=rooms.sync('alpha',{code:last.code}).result;
 assert.ok(draw.draw&&draw.receipt.xp>0);
 close(last.code)
});

test('a pre-existing account and session survive an additive migration, restart and idempotent settlement',async t=>{
 const dataDir=await mkdtemp(join(tmpdir(),'pilot-migration-')),file=join(dataDir,'accounts.sqlite');
 let now=11000,server,base;
 const legacy=new Accounts(file);
 const credentials={name:'星海飞行员',password:'test-only-401'};
 const token=(await legacy.auth('register',credentials,'localhost')).token;legacy.db.close();
 const cookie='arena_sid='+token,origin='http://127.0.0.1:8080';
 const shutdown=()=>new Promise(ok=>server.close(ok));
 const boot=async()=>{
    server=createArena({dataDir,clock:()=>now,staticOrigin:origin,htmlFile:'src/index.html'});
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));base='http://127.0.0.1:'+server.address().port;
 };
 const rpc=async(action,payload,status=200,session=cookie,source=origin)=>{
    const res=await fetch(base+'/api/'+action,{method:payload?'POST':'GET',headers:{cookie:session,origin:source,'Content-Type':'application/json'},
       ...(payload?{body:JSON.stringify({account:credentials.name,...payload})}:{})});
    const result=await res.json();assert.equal(res.status,status,action+' '+(result.error||''));
    if(source===origin&&status!==403){
       assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);assert.equal(res.headers.get('Access-Control-Allow-Credentials'),'true')
    }
    return result
 };
 t.after(async()=>{if(server?.listening)await shutdown();await rm(dataDir,{recursive:true,force:true})});
 await boot();
 assert.equal((await rpc('pilot')).profile.xp,0);
 await rpc('pilot',null,403,cookie,'http://not-allowed.invalid');
 await rpc('lobby',null,403);
 await rpc('pilot/save',{points:full,revision:0},401,'');
 await rpc('pilot/save',{account:'Other',points:blank,revision:0},409);
 await rpc('pilot/save',{points:full,revision:0},400);
 const ready=await fetch(base+'/api/pilot/settle',{method:'OPTIONS',headers:{origin}});
 assert.equal(ready.status,204);
 const {data,rows,result}=run(0);
 for(const mode of [2,3,4,5])await rpc('pilot/launch',{...data,points:blank,mode},400);
 await rpc('pilot/launch',{...data,points:blank,kits:['!!!']},400);
 const squad={...data,mode:1,blue:1,red:3,red3:3,points:blank,kits:['000','000','000','000']};
 await rpc('pilot/launch',{...squad,red:5},400);
 await rpc('pilot/launch',{...squad,kits:['000']},400);
 assert.ok((await rpc('pilot/launch',squad)).id);
 const {id}=await rpc('pilot/launch',{...data,points:blank,xp:99999});
 await rpc('pilot/settle',{id,rows:[1,0],win:true,xp:9999},422);
 await rpc('pilot/settle',{id,rows},425);
 const other=await fetch(base+'/api/register',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({...credentials,name:'同队飞行员'})});
 await rpc('pilot/settle',{id,rows,account:'同队飞行员'},410,other.headers.get('set-cookie').split(';')[0]);
 now+=600000;await shutdown();await boot();
 const [r1,r2]=await Promise.all([rpc('pilot/settle',{id,rows,xp:50000,win:!result.win}),rpc('pilot/settle',{id,rows})]);
 const expected=earnings(data,result).xp+30;
 assert.equal(r1.receipt.xp,expected);assert.equal(r1.receipt.win,result.win);
 assert.equal(r1.profile.xp,expected);assert.equal(r1.profile.battles,1);assert.deepEqual(r1,r2);
 const points=[0,0,0,1,0,1];
 const updated=await rpc('pilot/save',{points,revision:1});
 assert.deepEqual(updated.profile.points,points);
 await rpc('pilot/save',{points:blank,revision:1},409);
 await shutdown();await boot();
 const after=await rpc('pilot/settle',{id,rows});
 assert.equal(after.profile.battles,1);assert.equal(after.profile.xp,expected);
 assert.deepEqual(after.profile.points,points);
 await rpc('logout',{});
 assert.equal((await rpc('pilot')).name,null);
 const logged=await rpc('login',credentials,200,'');
 assert.equal(logged.profile.revision,2);assert.deepEqual(logged.profile.history[0],r1.receipt);
 assert.equal(logged.profile.name,credentials.name)
});

test('formation tickets preserve full teams and reject invalid teams, kits or maps before replay',t=>{
 const accounts=new Accounts(':memory:'),pilots=new Pilots(accounts.db,()=>1500);
 t.after(()=>{pilots.close();accounts.db.close()});
 accounts.db.prepare('INSERT INTO users VALUES(?,?,?)').run('wing','fixture','fixture');
 const sim=new Armada({blue:8,red:8,blue7:10,red8:9,kits:Array(16).fill(stock)},352);
 const body={...launchData(sim),points:blank},{id}=pilots.launch('wing',body);
 const stored=JSON.parse(accounts.db.prepare('SELECT config FROM pilot_flights WHERE id=?').get(id).config);
 const restored=new Armada(stored,stored.seed);
 assert.equal(stored.kits.length,16);
 assert.deepEqual(restored.actors.map(q=>[q.id,q.team]),sim.actors.map(q=>[q.id,q.team]));
 for(const altered of [{blue:9},{red:0},{red8:units.length},{blue5:undefined},{map:2},{kits:body.kits.slice(1)},{mode:1,blue:9}])
   assert.throws(()=>pilots.launch('wing',{...body,...altered}),/无效/);
 const arena=pilots.launch('wing',{...body,mode:1});
 const roster=JSON.parse(accounts.db.prepare('SELECT config FROM pilot_flights WHERE id=?').get(arena.id).config);
 assert.equal(new Battle(roster,roster.seed).actors.length,16);
 const raid=new Raid({blue:8,blue8:6,ai_blue8:3,kits:Array(8).fill(stock)},418);
 const ticket=pilots.launch('wing',{...launchData(raid),points:blank});
 const party=JSON.parse(accounts.db.prepare('SELECT config FROM pilot_flights WHERE id=?').get(ticket.id).config);
 const replayed=new Raid(party,party.seed);
 assert.equal(replayed.actors.length,8);
 assert.deepEqual(replayed.actors.map(a=>[a.id,a.aiLevel]),raid.actors.map(a=>[a.id,a.aiLevel]));
 const old=launchData(new Armada({kits:Array(4).fill(stock)},453));
 delete old.blue;delete old.red;old.points=blank;
 assert.ok(pilots.launch('wing',old).id)
});

test('seven-wave draft choices are re-simulated before granting the per-wave XP',async t=>{
 let now=1500;
 const accounts=new Accounts(':memory:'),pilots=new Pilots(accounts.db,()=>now);
 t.after(()=>{pilots.close();accounts.db.close()});
 accounts.db.prepare('INSERT INTO users VALUES(?,?,?)').run('relay','fixture','fixture');
 const {data,rows,result}=run(8);
 assert.ok(result.cleared>0);
 const {id}=pilots.launch('relay',{...data,points:blank});
 now+=900000;
 await assert.rejects(pilots.settle('relay',{id,rows:[0,'00',...rows.slice(2)]}),/未发放经验/);
 const {receipt}=await pilots.settle('relay',{id,rows});
 assert.equal(receipt.stages,12*result.cleared);
 assert.equal(receipt.win,result.win);
 assert.equal(receipt.xp,earnings(data,result,true).xp);
});
