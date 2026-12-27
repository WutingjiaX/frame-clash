import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BattleRadio } from '../src/radio/channel.js';
import { cues } from '../src/radio/cues.js';
import { callFor, objective, opening, threat, urgent, combat } from '../src/radio/orders.js';
import { operations } from '../src/campaigns.js';
import { createMatch } from '../src/simulation/create.js';
import { Rooms } from '../server/matches.mjs';
import { applyFrame } from '../src/protocol/playback.js';

const settings = { volume: 54, radio: 75 };
function station(mode = 'comms') {
  const calls = [], ducks = [], clips = [];
  const bed = { value: .72, cancelScheduledValues() {}, setTargetAtTime(value, time) { ducks.push({ value, time }); } };
  const node = () => ({
    gain: { setTargetAtTime() {}, cancelScheduledValues() {} },
    connect(out) { return out; }, disconnect() {},
    start(when, offset, duration) { clips.push({ when, offset, duration }); },
    stop(when) { this.stopped = when; }
  });
  const ctx = {
    currentTime: 0, createGain: node, createBufferSource: node,
    createBiquadFilter: () => ({ ...node(), Q: {}, frequency: {} }),
    async decodeAudioData(data) { calls.push(data); return { duration: 100 }; }
  };
  const files = {
    comms: Uint8Array.of(1), mission: Uint8Array.of(2), ops: Uint8Array.of(3),
    dispatch: Uint8Array.of(4), raid: Uint8Array.of(5), escort: Uint8Array.of(6)
  };
  const radio = new BattleRadio(ctx, node(), { ...node(), gain: bed }, files);
  radio.select(mode);
  const sim = createMatch({ slot: 0, enemy: 1, mode: 0 }, 24);
  sim.cd = 0;
  return {
    ctx, radio, sim, calls, clips, ducks,
    async ready() {
      radio.update(true, settings, false);
      await Promise.all([...radio.cache.values()].map(x => x.ready));
    },
    tick(t) {
      ctx.currentTime = t;
      if (radio.voice && t >= radio.voice.end) radio.voice.source.onended();
      radio.drive(sim);
    }
  };
}

test('radio sprites are ordered, individually bounded, and have text for both roles', () => {
  for (const bank of new Set(Object.values(cues).map(cue => cue.bank))) {
    const bytes = readFileSync(new URL('../assets/battle/radio-' + bank + '.mp3', import.meta.url));
    const rows = Object.values(cues).filter(q => q.bank === bank);
    assert.ok(rows.length > 0);
    let end = 0;
    for (const c of rows) {
      assert.ok(c.text && c.length > .3 && c.at - end > .1);
      end = c.at + c.length;
    }
    assert.ok(Math.abs(bytes.length / 8000 - end) < 1, '64 kbit/s, including handles');
    if (['dispatch', 'raid', 'escort'].includes(bank)) assert.ok(bytes.length < 60 * 1024, bank);
  }
  assert.equal(cues.launch.pilot, false);
  assert.equal(cues.copy.pilot, true);
});

test('every real campaign opens with a valid radio call and all Director phases map to playable cues', () => {
  assert.ok(operations.length >= 30);
  for (const mission of operations) {
    const sim = createMatch({ slot: 0, map: mission.map, mission: mission.id, diff: 1 }, 19);
    assert.ok(cues[objective(sim)], mission.id);
    if (sim.story) {
      for (let stage = 0; stage < mission.steps.length; stage++) {
        sim.story.stage = stage;
        const id = objective(sim);
        assert.ok(cues[id] && cues[id].bank !== 'ops', mission.id + ' step ' + stage);
        assert.equal(callFor({ type: 'objective' }, sim)[0], id);
      }
    }
  }
});

test('campaign alerts follow the actual hazard and repeated locks leave the channel clear', async () => {
  const mission = createMatch({ slot: 0, mission: 'luna2', mode: 0, diff: 1, map: 3 }, 1);
  mission.cd = 0;
  mission.drain();
  for (const [alarm, id] of Object.entries({
    assetLock: 'target', transportLost: 'help', bombing: 'hurry', heatSource: 'enemyUlt', overheat: 'cool'
  })) {
    mission.say('警报', '警报', 2, alarm);
    const event = mission.drain().find(e => e.type === 'comms');
    assert.deepEqual(callFor(event, mission), [id, urgent]);
  }
  const { radio, ctx, ready } = station('mission');
  await ready();
  radio.drive(mission);
  const warn = time => {
    ctx.currentTime = time;
    if (radio.voice && time >= radio.voice.end) radio.voice.source.onended();
    radio.event({ type: 'comms', urgent: true, alarm: 'assetLock' }, mission);
    radio.drive(mission);
    return radio.voice?.id;
  };
  assert.equal(warn(6), 'target');
  assert.equal(warn(12), undefined);
  assert.equal(warn(22), undefined);
  assert.equal(warn(28), 'target');
});

test('the same room event yields a pilot call for one seat and a threat report for the other', () => {
  const names = ['alpha', 'beta'];
  for (const active of [0, 1]) {
    const rooms = new Rooms();
    const { code } = rooms.change(names[0], 'create', { unit: 3, map: 0, capacity: 2 }).room;
    rooms.change(names[1], 'join', { unit: 1, code });
    for (const name of names) rooms.change(name, 'ready', { code, ready: true });
    rooms.change(names[0], 'start', { code });
    const { sim } = rooms.rooms.get(code);
    sim.cd = 0;
    rooms.step();
    sim.actors[active].resolve = 100;
    rooms.sync(names[active], { code, input: { awaken: true } });
    rooms.step();
    for (const [index, name] of names.entries()) {
      const view = createMatch(sim.cfg);
      const packet = JSON.parse(JSON.stringify(rooms.sync(name, { code, after: 0 })));
      const events = applyFrame(view, packet, index + 1, true);
      const [id] = callFor(events.find(e => e.type === 'awaken'), view);
      assert.equal(id, active === index ? 'burst' : 'power');
      assert.equal(cues[id].pilot, active === index);
      assert.equal(rooms.sync(name, { code, after: packet.cursor }).events.length, 0);
    }
  }
});

test('no hangar downloads, browser preview cancellation, mode-specific decode and stale reply suppression', async () => {
  const { radio, calls, clips, ready, tick } = station(null);
  radio.update(false, settings, false);
  assert.equal(radio.cache.size, 0);
  const request = radio.preview();
  radio.stop();
  await request;
  assert.equal(clips.length, 0);
  assert.ok(await radio.preview());
  const old = radio.voice.source;
  assert.equal(radio.voice.id, 'launch');
  radio.select('mission');
  await ready();
  old.onended();
  assert.equal(radio.voice, null);
  assert.deepEqual(calls.map(x => new Uint8Array(x)[0]), [4, 2, 1, 6]);
  radio.select('raid');
  await ready();
  assert.deepEqual([...radio.cache.keys()].sort(), ['comms', 'dispatch', 'ops', 'raid']);
  tick(0);
  assert.equal(radio.voice.id, 'launch');
});

test('prime starts on sortie without playing, reuses the decoded banks and respects mute', async () => {
  const { radio, calls, ready, clips } = station(null);
  radio.update(false, { ...settings, radio: 0 }, false);
  radio.prime('raid');
  assert.equal(radio.cache.size, 0);
  radio.update(false, settings, false);
  radio.prime('raid');
  await Promise.all([...radio.cache.values()].map(x => x.ready));
  assert.deepEqual([...radio.cache.keys()], ['raid', 'ops', 'comms']);
  assert.equal(radio.active, false);
  assert.equal(clips.length, 0);
  radio.select('raid');
  await ready();
  assert.equal(calls.length, 3);
  assert.equal(clips.length, 0);
});

test('a warm raid or fleet scene plays both opening voices before the other recordings arrive', async () => {
  for (const [mode, flag, command, answer] of [
    ['raid', 'raid', 'raid', 'big'], ['escort', 'armada', 'contact', 'copyTwo']
  ]) {
    const { radio, ctx, sim, tick } = station(mode);
    sim[flag] = true;
    const { promise, resolve } = Promise.withResolvers();
    const decode = ctx.decodeAudioData;
    ctx.decodeAudioData = async data => {
      if (new Uint8Array(data)[0] !== (mode === 'raid' ? 5 : 1)) await promise;
      return decode(data);
    };
    radio.update(true, settings, false);
    await radio.cache.get(cues[command].bank).ready;
    assert.equal(radio.cache.get('ops').buffer, undefined);
    tick(0);
    assert.equal(radio.voice.id, command);
    tick(radio.voice.end + .25);
    assert.equal(radio.voice.id, answer);
    resolve();
    await Promise.all([...radio.cache.values()].map(x => x.ready));
    tick(12);
    assert.equal(radio.voice, null);
  }
});

test('opening exchange respects the audio clock and temporary ducking, even at spectator time scales', async () => {
  const { radio, sim, ready, tick, clips, ducks } = station();
  await ready();
  sim.cd = 2.25;
  tick(0);
  assert.equal(clips.length, 0);
  sim.cd = 1;
  tick(.6);
  assert.equal(radio.voice.id, 'launch');
  const end = radio.voice.end;
  assert.ok(ducks.at(-2).value < .72 && ducks.at(-1).value === .72);
  sim.cd = 0;
  sim.t = 12;
  tick(end + .04);
  assert.equal(radio.voice, null);
  tick(end + .24);
  assert.equal(radio.voice.id, 'copy');
  assert.equal(clips.length, 2);
  sim.result = { win: true };
  tick(end + .5);
  assert.equal(radio.voice, null);
  assert.equal(radio.pending, null);
});

test('a missile warning cuts the reply, suppresses repeats and expires if the pack was late', async () => {
  const { radio, sim, ready, tick, clips } = station();
  await ready();
  tick(0);
  const first = radio.voice.source;
  const [a, b] = sim.actors;
  sim.shots.push({ a: b, b: a, type: 'missile', track: true, age: .1 });
  tick(.32);
  assert.equal(radio.voice.id, 'missile');
  assert.ok(first.stopped < radio.voice.start);
  first.onended();
  assert.equal(radio.voice.id, 'missile');
  tick(3);
  tick(9);
  assert.equal(clips.length, 2);
  radio.offer('danger', urgent);
  tick(10);
  assert.equal(radio.voice, null);
  sim.shots.length = 0;
  a.yaw = 0;
  b.p.copy(a.p);
  b.p.z -= 12;
  b.act = { kind: 'thrust', target: a };
  assert.equal(threat(sim), 'danger');
  b.p.z += 24;
  assert.equal(threat(sim), undefined);
});

test('master, radio mute, pause, hidden tab and listener switch clear current and pending speech', async () => {
  for (const flag of ['volume', 'radio', 'pause', 'hidden', 'switch']) {
    const { radio, ready, tick, sim } = station();
    await ready();
    tick(0);
    assert.ok(radio.voice && radio.pending);
    if (flag === 'switch') sim.player = sim.actors[1];
    else radio.update(flag !== 'pause', { ...settings, [flag]: 0 }, flag === 'hidden');
    tick(.6);
    assert.equal(radio.voice, null, flag);
    assert.equal(radio.pending, null, flag);
    radio.update(true, settings, false);
    tick(2);
    assert.equal(radio.voice, null, flag);
  }
});

test('enemy and friendly fleet calls follow the selected team, raid warnings take precedence over damage', async () => {
  const sim = createMatch({ mode: 6, slot: 0, watch: 'fleet' }, 40);
  const foe = sim.actors.find(x => x.team !== sim.player.team);
  assert.deepEqual(opening(sim, 0), ['contact', 'copyTwo']);
  assert.deepEqual(callFor({ type: 'kill', a: sim.player, b: foe }, sim, 0), ['armada', combat]);
  const own = sim.fleet.ships.find(x => x.team === sim.player.team && !x.flag);
  const event = { type: 'sunk', ship: own.index };
  assert.equal(callFor(event, sim)[0], 'lostShip');
  sim.player = sim.actors.find(x => x.team !== own.team);
  assert.equal(callFor(event, sim)[0], 'enemySunk');
  const { radio, ctx, ready } = station('raid');
  await ready();
  const raid = createMatch({ mode: 7, boss: 0, slot: 0, blue: 1 }, 2);
  raid.cd = 0;
  assert.equal(opening(raid)[0], 'raid');
  radio.drive(raid);
  ctx.currentTime = 1;
  radio.offer('broken', combat);
  radio.event({ type: 'bossStrike' }, raid);
  radio.event({ type: 'systemDown', raidPart: 'arm' }, raid);
  radio.drive(raid);
  assert.equal(radio.voice.id, 'raidStrike');
  ctx.currentTime = 16;
  radio.event({ type: 'bossStrike' }, raid);
  radio.drive(raid);
  assert.equal(radio.voice.id, 'enemyUlt');
});

test('failed decode stays silent, leaves other audio alone and can recover on a new sortie', async () => {
  const { radio, ready, ctx, tick, clips, ducks } = station();
  const decode = ctx.decodeAudioData;
  ctx.decodeAudioData = async () => { throw Error('bad pack'); };
  const warn = console.warn;
  try {
    console.warn = () => {};
    await ready();
    tick(0);
    assert.equal(clips.length, 0);
    assert.ok(ducks.every(d => d.value === .72));
  } finally {
    console.warn = warn;
  }
  ctx.decodeAudioData = decode;
  radio.select('comms');
  await ready();
  tick(1);
  assert.equal(clips.length, 1);
});
