import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { Armada } from '../src/armada.js';
import { Raid } from '../src/raid.js';
import { raidMap } from '../src/raidData.js';
import { planCommands } from '../src/simulation/perfect.js';
import { tickSeconds } from '../src/simulation/clock.js';
import { formation } from '../src/formation.js';
import { levelSummary } from '../src/pilotLevels.js';
import { SQUAD, TRAINING, ARMADA } from '../src/content/modes.js';
import { earnings, fresh } from '../src/career.js';
import { launchData } from '../src/flightTape.js';
import { stock } from '../src/modules.js';
import { Accounts } from '../server/accounts.mjs';
import { Rooms } from '../server/matches.mjs';
import { Pilots } from '../server/pilots.mjs';

const levels = s => s.actors.map(a => a.aiLevel);
const mixed = { slot:6, enemy:6, ally:6, other:6, ai_slot:3, ai_enemy:0, ai_ally:1, ai_other:2 };

test('levels follow seats through duplicate frames, uneven teams, respawn and manual takeover', () => {
  const cfg = {...mixed, mode:SQUAD, blue:2, red:3, ai_red3:3};
  const s = new Battle(cfg, 11);
  assert.deepEqual(levels(s), [undefined,0,1,2,3]);
  assert.equal(levelSummary(cfg), '混合难度');
  s.respawn(s.actors[4]);
  assert.equal(s.actors[4].aiLevel, 3);
  s.transferTo(s.actors[2]);
  assert.equal(s.player.aiLevel, undefined);
  assert.equal(earnings({...cfg, ai_ally:3}).difficulty, 10);
  assert.equal(earnings({...cfg, ai_enemy:3, ai_other:3}).difficulty, 40);
});

test('spectator ranks do not depend on camera or actor order, including fleet and raid', () => {
  const ffa = new Battle({...mixed, watch:'ffa'}, 31);
  ffa.player = ffa.actors[2];
  assert.deepEqual(levels(ffa), [3,0,1,2]);
  assert.deepEqual(levels(new Battle({...mixed, watch:'2v2'})), [3,1,0,2]);
  assert.deepEqual(levels(new Battle({...mixed, watch:'training'})), [3,0]);
  const fleet = {mode:ARMADA, watch:'fleet', blue:8, red:8};
  const slots = formation(fleet);
  for (const [i, {key}] of slots.entries()) fleet['ai_'+key] = i%4;
  assert.deepEqual(levels(new Armada(fleet, 51)), slots.map((_,i) => i%4));
  const raid = new Raid({...mixed, watch:'raid', blue:4, ai_blue3:0, ai_blue4:2, diff:0}, 2);
  assert.deepEqual(levels(raid), [3,1,0,2]);
  assert.equal(raid.cfg.diff, 0);
  raid.cd = 0;
  for (let i=0; i<600; i++) raid.step(tickSeconds);
  assert.ok(raid.actors.every(a=>Number.isFinite(a.hp+a.energy+a.p.x)));
});

function instant(overrides) {
  const s = new Battle({slot:6, enemy:0, ai_enemy:3, ...overrides}, 42);
  s.cd=0; s.cover=[]; s.t=2;
  s.actors[0].p.z=-15;
  s.actors[1].p.z=15;
  return s;
}
test('only perfect reacts to a same-tick instant shot, through legal inputs with no free resources', () => {
  const order = (s,input) => planCommands(s,tickSeconds,Object.freeze(input))?.orders.get(s.actors[1]);
  assert.notEqual(order(instant(),{}).block,true);
  const s=instant(), defender=s.actors[1];
  const state = () => [defender.hp,defender.energy,defender.inv,defender.dashCD,defender.p.toArray(),s.shots.length];
  const before=state();
  assert.deepEqual(order(s,{fire:true}),{block:true});
  assert.deepEqual(state(),before);
  const dry=instant();
  dry.actors[1].energy=0;
  const c=order(dry,{fire:true});
  assert.ok(!c.block && !c.dash);
  assert.equal(instant({ai_enemy:2}).readCommands,false);
  assert.equal(order(instant({mode:TRAINING}),{fire:true}),undefined);
});

test('same-tick parries resolve before hitscan fire from either seat', () => {
  for (const flip of [false,true]) {
    const sim = instant({watch:'free', slot:flip?0:6, enemy:flip?6:0, ai_slot:flip?3:2, ai_enemy:flip?2:3});
    const shooter=sim.actors[+flip], defender=sim.actors[1-flip];
    sim.brain=a=>a===shooter?{fire:true}:{};
    sim.step(tickSeconds);
    assert.equal(defender.deflects,1);
    assert.equal(defender.hp,defender.max);
    assert.equal(sim.actors[+flip],shooter);
  }
});

test('two perfect pilots counter the same proposal without recursively reading each other', () => {
  const s=instant({watch:'free',enemy:6,ai_slot:3});
  let calls=0;
  s.brain=()=>{calls++;return Object.freeze({fire:true})};
  const plans=planCommands(s,tickSeconds,{});
  assert.equal(calls,2);
  assert.deepEqual(s.actors.map(a=>plans.orders.get(a)),[{block:true},{block:true}]);
});

test('a perfect pilot evades a rear attack from outside its own lock', () => {
  const s=instant({mode:SQUAD,blue:2,red:1,ally:6});
  const [front,ace,back]=s.actors;
  back.p.set(0,front.p.y,34);
  back.yaw=Math.PI;
  back.target=ace;
  s.brain=a=>a===back?{fire:true}:{};
  const c=planCommands(s,tickSeconds,{}).orders.get(ace);
  assert.equal(c.dash,true);
  assert.ok(Math.abs(c.x)>.5);
});

test('pilot tickets preserve per-seat levels, rejecting human, invalid and absent slots', t => {
  const accounts=new Accounts(':memory:'), pilots=new Pilots(accounts.db,()=>1500);
  t.after(()=>{pilots.close();accounts.db.close()});
  accounts.db.prepare('INSERT INTO users VALUES(?,?,?)').run('wing','fixture','fixture');
  const s=new Battle({...mixed, mode:SQUAD, blue:2, red:2, ai_other:3, ratings:[fresh().points], kits:Array(4).fill(stock)},352);
  const body={...launchData(s),points:fresh().points};
  assert.ok(!('ai_slot' in body));
  const {id}=pilots.launch('wing',body);
  const cfg=JSON.parse(accounts.db.prepare('SELECT config FROM pilot_flights WHERE id=?').get(id).config);
  const replay=new Battle(cfg,cfg.seed);
  assert.deepEqual(levels(replay),levels(s));
  for(const sim of [s,replay]){
    sim.cd=0;
    for(let i=0;i<600;i++)sim.step(tickSeconds,{fire:true});
  }
  const outcome=sim=>sim.actors.map(a=>[a.hp,a.energy,a.p.toArray()]);
  assert.deepEqual(outcome(replay),outcome(s));
  for(const bad of [{ai_slot:0},{ai_red8:1},{ai_enemy:-1},{ai_enemy:4},{ai_enemy:'3'}])
    assert.throws(()=>pilots.launch('wing',{...body,...bad}),/难度无效/);
});

test('room owner sets both fleet escorts or remaining raid seats, never human pilots', () => {
  for (const raid of [false,true]) {
    const rooms=new Rooms(()=>123);
    const spec=raid?{raid,blue:4,red:0,capacity:4,map:raidMap,cpuRanks:[1,3,0]}:
      {armada:true,capacity:2,map:3,cpuRanks:[3,0]};
    for (const cpuRanks of [[0],[4,1],['3',1,0]])
      assert.throws(()=>rooms.change('a','create',{...spec,unit:6,cpuRanks}),/难度无效/);
    rooms.change('a','create',{...spec,unit:6});
    const room=rooms.byUser.get('a'), {code}=room;
    rooms.change('b','join',{code,unit:1,cpuRanks:[2,2]});
    for(const name of ['a','b']) rooms.change(name,'ready',{code,ready:true});
    rooms.change('a','start',{code});
    assert.deepEqual(levels(room.sim),[undefined,undefined,3,0]);
    room.sim.cd=0;
    for(let i=0;i<120;i++) rooms.step();
    assert.ok(room.sim.t>0);
  }
});
