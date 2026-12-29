import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIELD } from '../src/wear.js';
import { HINU, RX0, SF, SI } from '../src/content/roster.js';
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

function lockedFinisher(
  attacker,
  defender,
  { auto = false, full = false, broken = false, swap = false, nt = false, reply } = {}
) {
  const sim = new Battle(
    {
      watch: 'free',
      slot: swap ? defender : attacker,
      enemy: swap ? attacker : defender,
      ai_slot: auto && swap ? 3 : 2,
      ai_enemy: auto && !swap ? 3 : 2,
      map: 3
    },
    42
  );
  sim.cd = 0;
  sim.t = 2;
  sim.cover = [];
  const a = sim.actors[+swap],
    b = sim.actors[1 - Number(swap)];
  a.gauge = 100;
  b.gauge = full ? 100 : 0;
  if (nt) b.awake = 10;
  if (broken) b.wear[SHIELD] = 1000;
  const hits = [];
  let fired = false,
    stopped = false;
  const brain = sim.brain.bind(sim);
  sim.brain = (q, dt) => (q === a ? { ult: !fired } : auto ? brain(q, dt) : (reply?.(a, b) ?? {}));
  for (let i = 0; i < 400; i++) {
    sim.step(tickSeconds);
    fired = true;
    for (const e of sim.drain()) {
      if (e.type === 'damage' && e.b === b && e.kind === 'ult') hits.push(e);
      if (e.type === 'arrayInfo' && e.a === b && e.name.includes('抵消')) stopped = true;
    }
    if (a.act?.tick === (attacker === 3 ? 11 : 1)) break;
  }
  assert.equal(a.act?.tick, attacker === 3 ? 11 : 1);
  return { hits, b, stopped, loss: b.received };
}

test('locked finishers pierce parry, but a front guard absorbs damage and spends energy on each hit', () => {
  for (const id of [3, 10]) {
    const guard = { reply: () => ({ block: true }) };
    const normal = lockedFinisher(id, 0);
    const manual = lockedFinisher(id, 0, guard);
    const damaged = lockedFinisher(id, 0, { ...guard, broken: true });
    const cpu = lockedFinisher(id, 0, { auto: true });
    assert.equal(manual.hits.length, id === 3 ? 11 : 1);
    assert.ok(manual.hits.every((e) => e.guard && e.amount > 0));
    assert.equal(cpu.loss, manual.loss);
    assert.ok(manual.loss < damaged.loss && damaged.loss < normal.loss);
    assert.ok(manual.b.down && manual.b.energy < manual.b.st.boost);
    assert.equal(manual.b.deflects, 0);
  }
});

test('perfect guard into ultimate covers the real startup window, with no borrowed i-frames from armor', () => {
  for (const swap of [true, false]) {
    const opts = { auto: true, full: true, swap };
    const single = lockedFinisher(10, 8, opts);
    assert.ok(single.stopped && single.loss === 0 && single.b.gauge < 10);
    const beam = lockedFinisher(3, 8, opts);
    assert.ok(beam.stopped && beam.hits.length > 0 && beam.hits.length < 11);
    assert.ok(beam.hits.every((e) => e.guard && !e.finish));
    const charge = lockedFinisher(3, 10, opts);
    assert.ok(charge.stopped && charge.loss === 0);
    const armor = lockedFinisher(10, 6, opts);
    assert.ok(!armor.stopped && armor.hits[0].guard && armor.loss > 0);
    const late = lockedFinisher(10, 8, { full: true, swap, reply: (a) => ({ ult: a.act?.t >= 1.77 }) });
    assert.ok(late.stopped && late.loss === 0);
  }
});

test('the perfect pilot parries a shield rifle from either seat before its own armed guard fires', () => {
  for (const swap of [false, true]) {
    const s = instant({ watch: 'free', slot: 3, enemy: 3, ai_slot: swap ? 3 : 2, ai_enemy: swap ? 2 : 3 });
    const attacker = s.actors[+swap],
      ace = s.actors[1 - Number(swap)];
    s.brain = () => ({ block: true, fire: true });
    s.step(tickSeconds);
    assert.equal(ace.deflects, 1);
    assert.equal(ace.hp, ace.max);
    assert.ok(attacker.guardBeam > 0);
  }
});

test('rear hits and depleted shields cannot get the full locked-attack reduction', () => {
  function loss(energy, yaw) {
    const s = instant({ slot: 10 }),
      [a, b] = s.actors;
    Object.assign(b, { yaw, energy, guard: true, guardTime: 0, inv: 0.15 });
    s.damage(a, b, 1000, 'ult', b.p.clone(), true, null, true, true);
    return b.received;
  }
  const bare = loss(100, 0);
  assert.equal(loss(100, Math.PI), Math.round(bare * 0.5));
  assert.equal(loss(15, Math.PI), Math.round(bare * 0.75));
  assert.equal(loss(0, Math.PI), bare);
});

test('defensive read follows detached fire even with the owner disabled', () => {
  const s = instant({ slot: 0 }),
    [a, b] = s.actors;
  a.stun = 0.6;
  const drone = { a, b, p: b.p.clone(), n: 0, rounds: 1, age: 0.7, fireAt: 0.705 };
  s.drones.push(drone);
  const order = () => planCommands(s, tickSeconds, {}).orders.get(b);
  drone.p.z -= 12;
  assert.equal(order().block, true);
  drone.p.z += 24;
  assert.equal(order().dash, true);
  drone.back = true;
  assert.ok(!order().dash);
});

test('RX-0 chooses the right U for the form and leaves an unsafe gatling proposal alone', () => {
  const s = instant({ slot: SF, enemy: RX0 });
  const [foe, ace] = s.actors;
  s.brain = () => ({ sub: true });
  const order = () => planCommands(s, tickSeconds, {}).orders.get(ace);
  foe.p.z = -45;
  assert.ok(order().fire && !order().sub);
  ace.cd = 0.5;
  ace.rail = 1;
  foe.stun = 0.9;
  assert.ok(order().sub);
  foe.stun = 0;
  ace.awake = 5;
  assert.ok(!order().sub);
  foe.wings = 4;
  foe.pods = [{ clock: 1, p: foe.p }];
  assert.ok(order().sub);
  foe.pods[0].clock = 0.01;
  assert.ok(order().block);
  foe.jackKey = ace.key;
  foe.jackUntil = s.t + 2;
  ace.sub = 1;
  assert.ok(!order().block);
});

test('perfect pilots guard the magnum and successive shield gatling shots, not NT-D hijack', () => {
  for (const cfg of [{}, { mode: SQUAD, blue: 2, red: 1 }]) {
    const s = instant({ slot: RX0, enemy: RX0, ...cfg });
    const [foe, ace] = s.actors;
    s.brain = () => ({});
    const order = () => planCommands(s, tickSeconds, {}).orders.get(ace);
    foe.act = { kind: 'rx', rx: 0, target: ace, tick: 0, t: 0.14, ignite: 0.15 };
    assert.ok(order().block);
    foe.act.tick = 1;
    assert.ok(!order().block);
    for (const tick of [0, 1, 15]) {
      foe.act = { kind: 'rx', rx: 2, target: ace, tick, t: 0.16 + tick * 0.062 };
      assert.ok(order().block);
    }
    foe.act.nt = true;
    assert.ok(!order().block);
  }
});

test('NT-D keeps the tonfa chain held after contact but does not auto-repeat a blocked slash', () => {
  const s = instant({ slot: SI, enemy: RX0 });
  const [foe, ace] = s.actors;
  foe.p.z = 8;
  foe.stun = 0.2;
  ace.awake = 5;
  ace.act = { kind: 'slash', tonfa: true, connected: true, heavy: false };
  s.brain = () => ({});
  const order = () => planCommands(s, tickSeconds, {}).orders.get(ace);
  assert.ok(order().melee);
  ace.act.blocked = true;
  assert.ok(!order().melee);
});

test('RX-0 times its finisher after the cannon landing and covers every beam pulse from either seat', () => {
  for (const swap of [false, true]) {
    for (const nt of [false, true]) {
      const { stopped, loss, b } = lockedFinisher(HINU, RX0, { auto: true, full: true, swap, nt });
      assert.ok(stopped && loss === 0 && b.gauge < 10);
      assert.equal(b.act?.rx, 4);
      assert.equal(b.act.nt, nt);
    }
  }
});

test('perfect RX-0 can cover a rush and fight back from either seat in a live duel', () => {
  for (const swap of [false, true]) {
    const s = new Battle({
      watch: 'free', map: 0, diff: 2, slot: swap ? SI : RX0, enemy: swap ? RX0 : SI,
      ai_slot: swap ? 2 : 3, ai_enemy: swap ? 3 : 2
    }, 591484);
    s.cd = 0;
    const ace = s.actors[+swap];
    let guarded = false;
    const attacks = new Set();
    for (let i = 0; i < 1200 && !s.result; i++) {
      s.step(tickSeconds);
      s.drain();
      if (ace.act) attacks.add(ace.act.rx ?? ace.act.kind);
      guarded ||= ace.guard || ace.dash > 0;
    }
    assert.notEqual([...attacks][0], 2);
    assert.ok(guarded && attacks.size >= 2);
    assert.ok(ace.hp > 0 && s.actors[1 - Number(swap)].received > 0);
  }
});
