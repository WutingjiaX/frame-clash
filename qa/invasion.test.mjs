import assert from 'node:assert/strict';
import test from 'node:test';
import {Battle,centerOf} from '../src/battle.js';
import {units} from '../src/common.js';
import {Invasion,repairAmount} from '../src/invasion.js';

const step=1/120;
const mission=(config={})=>{const sim=new Invasion(config,17);sim.cd=0;return sim};
const destroy=(sim,actor,attacker=sim.player)=>sim.damage(attacker,actor,100000,'bolt',centerOf(actor));
const clearWave=sim=>{
 while(sim.sent<sim.plan.length)sim.sendEnemy();
 for(const enemy of sim.living(1))destroy(sim,enemy);
 sim.step(step);assert.equal(sim.phase,'refit')
};

test('uses the selected loadout and a dedicated sector, without changing other modes',()=>{
 const config={slot:1,ally:5,map:3},sim=mission(config);
 assert.deepEqual(sim.living(0).map(ally=>ally.id),[1,5]);assert.equal(sim.cfg.map,2);
 assert.equal(sim.fleet,null);assert.equal(sim.reserves[0],0);assert.equal(config.map,3);
 for(const mode of [0,1,2,3]){const old=new Battle({...config,mode},17);assert.ok(old.fleet);assert.equal(old.core,undefined)}
});

test('an empty gate between spawns is not a clear; kill drops attract and credit exactly once',()=>{
 const sim=mission();const foe=sim.living(1)[0];destroy(sim,foe);
 assert.equal(sim.drops.length,1);assert.equal(sim.parts,0);assert.equal(destroy(sim,foe),false);
 for(let tick=0;tick<210;tick++)sim.step(step);
 assert.equal(sim.phase,'assault');assert.equal(sim.result,null);assert.equal(sim.wave,1);
 assert.equal(sim.drops.length,0);assert.equal(sim.parts,1)
});

test('refit freezes the fight; choices are exclusive, bounded, paid and reset on replay',()=>{
 const sim=mission();clearWave(sim);const time=sim.t;
 sim.step(10,{fire:true});assert.equal(sim.t,time);assert.equal(sim.parts,4);
 assert.equal(sim.refit('repair'),false);assert.equal(sim.refit('invalid'),false);
 const cost=sim.fireCost;assert.ok(sim.refit('fire'));assert.equal(sim.fireLevel,1);assert.equal(sim.parts,4-cost);
 assert.equal(sim.refit('fire'),false);const target=sim.living(1)[0],before=target.hp;
 sim.damage(sim.player,target,100,'bolt',centerOf(target));assert.equal(before-target.hp,87);
 clearWave(sim);sim.hitCore(600);const hurt=sim.core.hp,parts=sim.parts;
 assert.ok(sim.refit('repair'));assert.equal(sim.core.hp,hurt+repairAmount);assert.equal(sim.parts,parts-2);
 clearWave(sim);sim.parts=0;assert.equal(sim.refit('fire'),false);assert.equal(sim.refit('repair'),false);assert.ok(sim.refit('save'));
 sim.reset(17);assert.deepEqual([sim.wave,sim.core.hp,sim.parts,sim.fireLevel,sim.drops.length,sim.mother],[1,1800,0,0,0,null])
});

test('runner commits to a dodgeable lane; heavy passes a defender to attack the core',()=>{
 const sim=mission(),runner=sim.living(1)[0],pilot=sim.player;
 pilot.p.set(20,0,15);runner.p.set(20,0,32);runner.target=pilot;runner.readyAt=0;
 sim.updateActor(runner,{},step);assert.ok(runner.windup>0);pilot.p.x+=16;
 for(let tick=0;tick<105;tick++)sim.updateActor(runner,{},step);
 assert.equal(pilot.hp,pilot.max);assert.ok(runner.p.z<12);
 sim.sendEnemy();const heavy=sim.sendEnemy();heavy.p.set(34,0,0);pilot.p.set(36,0,0);heavy.target=pilot;
 for(let tick=0;tick<540;tick++){sim.t+=step;sim.updateActor(heavy,{},step)}
 assert.ok(heavy.p.x<10&&sim.core.hp<sim.core.max);assert.equal(pilot.hp,pilot.max)
});

test('bomb warns before damage, allows escape or interception, and does not pay for self-destruction',()=>{
 for(const intercept of [false,true]){
    const sim=mission();sim.beginWave(2);const bomb=sim.sendEnemy(),pilot=sim.player;
    assert.equal(bomb.breed,'bomb');bomb.p.set(20,0,0);pilot.p.set(21,0,0);bomb.target=pilot;
    sim.updateActor(bomb,{},step);assert.equal(bomb.fuse,1.8);assert.ok(sim.drain().some(event=>event.type==='warning'));
    for(let tick=0;tick<170;tick++)sim.updateActor(bomb,{},step);
    assert.equal(pilot.hp,pilot.max);assert.equal(bomb.dead,false);
    if(intercept)destroy(sim,bomb);else{pilot.p.x+=25;for(let tick=0;!bomb.dead&&tick<60;tick++)sim.updateActor(bomb,{},step)}
    assert.ok(bomb.dead);assert.equal(pilot.hp,pilot.max);assert.equal(sim.drops.length,intercept?1:0);
    assert.equal(sim.drain().some(event=>event.type==='blast'),!intercept)
 }
});

test('mother must fall AND the final sector must be clear; simultaneous core loss takes precedence',()=>{
 for(const lose of [false,true]){
    const sim=mission();sim.beginWave(5);const boss=sim.mother;
    while(sim.sent<sim.plan.length)sim.sendEnemy();destroy(sim,boss);sim.step(step);assert.equal(sim.result,null);
    for(const foe of sim.living(1))destroy(sim,foe);
    if(lose)sim.hitCore(5000);sim.step(step);assert.equal(sim.result.win,!lose);
    assert.match(sim.result.reason,lose?/核心被毁/:/母体已击破/)
 }
});

test('last pilot takes over; a squad wipe loses even with a healthy core',()=>{
 const sim=mission(),source=sim.living(1)[0],first=sim.player;
 destroy(sim,first,source);sim.step(step);assert.notEqual(sim.player,first);assert.ok(sim.player.isPlayer);assert.equal(sim.result,null);
 while(sim.player.inv>0)sim.step(step);
 assert.ok(destroy(sim,sim.player,source));sim.step(step);assert.match(sim.result.reason,/全员阵亡/);assert.equal(sim.result.win,false);assert.equal(sim.core.hp,1800)
});

test('every existing pilot can win five waves using regular controls on standard',()=>{
 const before=JSON.stringify(units);
 for(const slot of units.keys()){
    const sim=mission({slot});const waves=[];
    for(let tick=0;!sim.result&&tick<180/step;tick++){
       const pilot=sim.player,target=pilot.target,distance=target?.p.distanceTo(pilot.p)??0;
       sim.step(step,{fire:true,melee:distance<21,sub:tick%90===0,ex:tick%100===0,ult:pilot.gauge>=100,z:distance>48?.65:0,x:target?.fuse>0?.82:0});sim.drain();
       if(sim.phase==='refit'){waves.push(sim.wave);if(!sim.refit(sim.core.hp<1400?'repair':'fire'))sim.refit('save')}
    }
    assert.deepEqual(waves,[1,2,3,4]);assert.ok(sim.result?.win,units[slot].name);assert.ok(sim.mother.dead);assert.equal(sim.remaining,0)
 }
 assert.equal(JSON.stringify(units),before)
});
