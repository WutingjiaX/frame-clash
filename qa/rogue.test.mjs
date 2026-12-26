import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle,centerOf,modes} from '../src/battle.js';
import {units,V} from '../src/common.js';
import {RogueBattle,ROGUE,planWave,goal,cardFor} from '../src/rogue.js';
import {directRun} from '../src/rogueUI.js';
import {exercise} from './rogue-balance.mjs';

const dt=1/120;
function start(slot=0,seed=4087,map=2,diff=1){
 const s=new RogueBattle({slot,map,diff},seed);s.cd=0;return s
}
function clear(s){
 for(const b of s.living(1))s.damage(s.player,b,1e6,'bolt',centerOf(b),false,null,true);
 s.halt=0;s.step(dt);s.drain();
 assert.equal(s.phase,'draft');assert.equal(s.cleared,s.wave)
}
const ids=s=>s.offer.map(c=>c.id);
test('retired modes retain tape IDs and historical challenge parsing',()=>{
 const cfg={slot:2,map:2,diff:2},parse=q=>directRun(new URLSearchParams(q),cfg);
 assert.equal(modes[ROGUE].retired,true);
 assert.equal(modes[2].retired,true);assert.equal(modes[4].retired,true);
 assert.equal(parse('run=0-3-0-1'),undefined);
 assert.equal(parse('mode=rogue&run=0-3-0-1'),0);
 assert.deepEqual(cfg,{mode:ROGUE,slot:3,map:0,diff:1});
 for(const v of ['x','1-0-0-3','23-'+units.length+'-0-0','23-2-4-0','-1-0-0-0','4294967296-1-1-1','1-1-2-0-2']){
    assert.equal(parse('mode=rogue&run='+v),undefined);assert.equal(cfg.slot,3)
 }
 const s=new RogueBattle({online:true,watch:'ffa',slot:3});
 assert.ok(!s.cfg.online&&!s.watching&&s.rogue&&!s.training);
 assert.equal(s.timeLeft,Infinity);assert.equal(s.actors.length,2)
});
test('enemy lineups and draft streams are reproducible, independent of combat random consumption',()=>{
 const a=start(1,0),b=start(1,0),all=new Set();
 for(let i=1;i<=13;i++){
    assert.deepEqual(a.lineup,b.lineup);
    assert.equal(a.lineup.ids.length,new Set(a.lineup.ids).size);
    assert.equal(a.boss?.pilot,planWave(a.seed,i).boss?.name);
    for(let j=0;j<i*5;j++)b.rand();
    clear(a);clear(b);
    assert.deepEqual(a.offer,b.offer);assert.equal(new Set(ids(a)).size,3);
    if(i===1){
       assert.equal(a.offer[0].id,'signature');
       const orig=ids(a);assert.ok(a.reroll()&&b.reroll());
       assert.ok(ids(a).every(id=>!orig.includes(id)));assert.ok(a.reroll()&&b.reroll());
       assert.ok(!a.reroll()&&!b.reroll())
    }
    if(i===3)assert.equal(a.rerolls,1);
    if(i%3===0)assert.ok(a.offer.some(c=>c.group==='传说'));
    assert.deepEqual(ids(a),ids(b));
    all.add(a.lineup.ids.join(''));
    assert.ok(a.choose(ids(a)[0])&&b.choose(ids(b)[0]))
 }
 assert.ok(all.size>=8);
 assert.notDeepEqual(planWave(12,8),planWave(44,8))
});
test('draft stops the game and consumes one valid pick; the next wave clears effects and conserves statistics',()=>{
 const s=start(5,35,3);const p=s.player;
 assert.ok(!s.reroll()&&!s.bank()&&!s.choose('power'));
 p.hp=1200;p.escortKills=3;p.energy=0;p.mag=0;p.desk.level=1;
 clear(s);const t=s.t,ft=s.fleet.time;
 for(let i=0;i<100;i++)s.step(dt,{fire:true,ult:true,sub:true});
 assert.equal(s.t,t);assert.equal(s.fleet.time,ft);assert.equal(s.cleared,1);
 assert.ok(!s.bank()&&!s.choose('bogus'));
 for(const k of ['fields','shots','drones','wings','scheduled','zones'])s[k].push({});
 const hp=p.hp+s.waveHeal;assert.ok(s.choose('signature'));
 assert.ok(!s.choose('signature'));assert.equal(s.wave,2);assert.equal(s.remaining,2);
 const a=s.player;
 assert.equal(a.hp,hp);assert.equal(a.energy,a.st.boost);assert.equal(a.mag,a.st.mag);
 for(const k of ['dealt','kills','escortKills','highCombo','gauge'])assert.equal(a[k],p[k]);
 assert.equal(a.desk.level,1);assert.ok(a.inv>0);
 for(const k of ['fields','shots','drones','wings','scheduled','zones'])assert.equal(s[k].length,0,k)
});
test('per-run attribute changes and a one-time repair do not alter shared unit definitions',()=>{
 const base={...units[2]},s=start(2);s.levels={salvo:2,flow:1,plate:1,edge:3};
 s.enterWave(2);const a=s.player;
 assert.equal(a.st.reach,base.reach+12);assert.equal(a.st.boost,base.boost+20);
 assert.equal(a.st.stability,base.stability+50);assert.ok(a.st.mag>base.mag&&a.st.rate<base.rate);
 clear(s);const old=a.max;a.hp=350;
 s.offer=[cardFor(2,'shield')];assert.ok(s.choose('shield'));
 assert.equal(s.player.max,old+650);assert.equal(s.player.hp,350+Math.round(old*.175)+650);
 clear(s);s.player.hp=80;s.offer=[cardFor(2,'repair')];assert.ok(s.choose('repair'));
 assert.equal(s.player.gauge,100);assert.equal(s.player.hp,80+Math.round(s.player.max*.175)+Math.round(s.player.max*.42));
 s.reset(72);
 assert.deepEqual(s.levels,{});assert.equal(s.rerolls,2);assert.equal(s.player.max,base.hp);
 assert.deepEqual(units[2],base);assert.deepEqual(new Battle({slot:2,mode:2}).player.st,base)
});
test('three commanders use different telegraphs, enter rage at half health and can be dodged',()=>{
 for(const [i,name] of ['铁幕','裂爪','天蚀'].entries()){
    const s=start();s.enterWave((i+1)*3);const b=s.boss,a=s.player;
    assert.equal(b.pilot,name);a.inv=0;
    s.elapsed=2.68;s.updateZones(.01);assert.equal(s.fields.length,0);
    s.updateZones(.02);assert.equal(s.fields.length,i===1?3:1);
    assert.equal(s.fields[0].pull,i===2);assert.equal(a.hp,a.max);
    a.p.x+=48;for(let j=0;j<215;j++)s.updateZones(dt);
    assert.equal(a.hp,a.max);assert.equal(s.fields.length,0);
    b.hp=b.max*.5;s.updateZones(dt);assert.ok(b.enraged);
    s.elapsed=b.nextStrike;s.updateZones(dt);assert.equal(s.fields.length,i===2?5:3);
    for(let j=0;j<176;j++)s.updateZones(dt);
    assert.ok(a.hp<a.max);
    assert.equal(s.drain().filter(e=>e.type==='rage').length,1)
 }
});
test('ninth clear is an explicit choice between banking and endless play; all damage is accounted for',()=>{
 for(const n of [9,12,40,88]){
    const s=start(0,44);
    while(s.wave<=n){
       clear(s);
       if(s.wave===goal&&!s.result)assert.equal(s.phase,'draft');
       if(s.wave===n)break;
       if(s.wave<goal)assert.ok(!s.bank());
       assert.equal(new Set(ids(s)).size,3);
       assert.ok(s.offer.every(c=>c.rank<=c.limit));assert.ok(s.choose(ids(s)[0]))
    }
    assert.ok(s.bank());assert.ok(!s.bank());assert.ok(s.result.win);
    assert.equal(s.result.wave,n);assert.equal(s.result.cleared,n);assert.equal(s.result.seed,44);
    assert.equal(s.result.weapons.reduce((v,w)=>v+w.damage,0),s.result.damage);
    assert.equal(s.result.build.reduce((v,c)=>v+c.rank,0),n-1);
    if(n===12)assert.ok(s.boss.max>2550&&s.boss.strength>.84)
 }
});
test('a loss ends the run without granting an unfinished wave or further picks',()=>{
 const s=start();clear(s);s.choose('signature');
 const a=s.player;s.damage(a.target,a,1e6,'bolt',centerOf(a),false,null,true);
 s.halt=0;s.step(dt);
 assert.equal(s.phase,'end');assert.ok(!s.result.win);assert.equal(s.result.cleared,1);
 assert.ok(!s.reroll()&&!s.choose('signature')&&!s.bank());
 s.reset(4);assert.equal(s.cleared,0);assert.equal(s.result,null);assert.deepEqual(s.equipped,[])
});
test('all unit evolutions have distinct damage attribution and can clear real matches with commands only',()=>{
 const names=new Set();
 for(let slot=0;slot<units.length;slot++){
    const s=exercise(slot,3,0,7);
    assert.equal(s.result.win,true,units[slot].name);
    const name=cardFor(slot,'signature').name;names.add(name);
    assert.ok(s.player.weaponDamage[name]>0,name);
    assert.equal(s.levels.signature,3);assert.equal(s.cleared,goal);
    assert.ok(s.player.hp>0&&s.player.hp<=s.player.max);
    assert.ok(s.result.t>10&&s.result.t<600)
 }
 assert.equal(names.size,units.length)
});
test('36 funnels actually fly and fire, switch cleanly to defense, and never replace the normal six',()=>{
 const s=start(3),a=s.player,b=a.target;
 b.max=b.hp=50000;s.levels.signature=3;s.brain=()=>({});
 for(let i=0;i<43;i++)s.step(dt,{sub:i===0,subHeld:true});
 const count=()=>a.nodes.filter(n=>n.state==='hunt').length+s.wings.filter(w=>w.type==='fin').length;
 assert.equal(count(),36);assert.equal(a.nodes.length,6);
 for(let i=0;i<202;i++)s.step(dt,{});
 assert.ok(s.wings.every(w=>w.fired>=1));assert.ok(s.drain().filter(e=>e.type==='beam'&&e.kind==='signature').length>=30);
 assert.ok(a.weaponDamage['星环扩列']>0);
 s.step(dt,{block:true,sub:true});
 assert.equal(count(),0);assert.ok(a.nodes.every(n=>n.state==='guard'))
});
test('six colleagues launch eighteen extra proposals and report damage under their upgrade',()=>{
 const s=start(5),a=s.player,b=a.target;s.levels.signature=3;b.max=b.hp=15000;
 s.useSub(a,b);assert.equal(s.wings.length,6);
 for(let i=0;i<150;i++)s.updateWings(dt);
 assert.equal(s.shots.length,21);assert.equal(s.shots.filter(q=>q.damageKind==='signature').length,18);
 for(let i=0;i<165;i++)s.updateShots(dt);
 assert.ok(a.weaponDamage['拉个项目群']>0);
 for(let i=0;i<200;i++)s.updateWings(dt);
 assert.equal(s.wings.length,0)
});
test('legendary modules return gauge once, drain actual lost HP and protect only once per wave',()=>{
 const s=start(),a=s.player,b=a.target;Object.assign(s.levels,{recycle:1,blood:1,aegis:1});
 a.gauge=100;s.step(dt,{ult:true});assert.equal(a.gauge,50);
 a.inv=0;a.act=null;a.brace=0;a.hp=1000;
 s.damage(b,a,200,'bolt',centerOf(a),false,null,true);
 assert.ok(a.hp>1500&&a.inv===2&&!s.insurance);
 a.hp=850;a.inv=0;s.damage(b,a,200,'bolt',centerOf(a),false,null,true);
 assert.ok(a.hp<850&&!a.inv);
 const old=a.hp;b.hp=100;s.damage(a,b,50000,'bolt',centerOf(b),false,null,true);
 assert.equal(a.hp,old+9);
 s.checkResult(dt);s.choose(ids(s)[0]);assert.equal(s.insurance,true)
});
test('dodge procs emit one shockwave and three missiles; non-damaging procs never chain recursively',()=>{
 const s=start(0),a=s.player,b=a.target;
 s.brain=()=>({});b.p.copy(a.p).add(V(0,0,21));s.levels={warp:1,rocket:1,arc:1};
 s.step(dt,{dash:true,x:1});assert.ok(a.inv>=.44);assert.equal(s.scheduled.length,4);
 for(let i=0;i<13;i++)s.step(dt,{});
 assert.equal(s.shots.filter(q=>q.damageKind==='pursuit').length,3);assert.ok(a.weaponDamage['相位突袭']>0);
 s.emit('evade',{a});for(let i=0;i<11;i++)s.step(dt,{});
 assert.ok(a.weaponDamage['雷暴线圈']>0);
 const before=b.hp;b.guard=true;b.inv=0;b.guardTime=0;
 b.yaw=Math.atan2(a.p.x-b.p.x,a.p.z-b.p.z);
 s.damage(a,b,300,'discharge',centerOf(b),false,b.p.clone().sub(a.p));
 assert.equal(b.hp,before);assert.ok(s.drain().some(e=>e.type==='parry'&&e.b===b))
});
test('risk modules before a boss respect distance, incoming damage and wave repair trade-offs',()=>{
 const s=start();s.enterWave(2);clear(s);
 assert.equal(s.offer.filter(c=>c.group==='超限').length,1);
 const hit=(L,d)=>{
   s.levels=L;s.enterWave(5);const a=s.player,b=a.target;
   b.p.copy(a.p).add(V(0,0,d));s.damage(a,b,100,'bolt',centerOf(b),false,null,true);
   a.inv=0;s.damage(b,a,400,'bolt',centerOf(a),false,null,true);return [b.received,a.max-a.hp]
 };
 const [base,received]=hit({},20);
 assert.ok(hit({close:1},25)[0]>base&&hit({close:1},26)[0]<base);
 assert.ok(hit({sniper:1},45)[0]<base&&hit({sniper:1},46)[0]>base);
 assert.ok(hit({glass:1},45)[1]>received);
 assert.ok(hit({drain:1},22)[0]>base&&s.waveHeal===0);
 s.levels={sniper:1,drain:1,glass:1};s.redraw=0;s.draft();
 assert.ok(!ids(s).includes('close'))
});
