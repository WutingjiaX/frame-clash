// Compare two simulation trees in the same JS runtime. The first mismatch
// identifies a specific 120 Hz tick rather than only a different final score.
// Pass an extracted, trusted version of this repository with dependencies.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createMatch } from '../src/simulation/create.js';
import { ARMADA, RAID } from '../src/content/modes.js';
import { snapshot, pack } from '../src/protocol/snapshot.js';
import { operations } from '../src/campaigns.js';
import { units } from '../src/common.js';

async function engines(tree) {
  const parts = await Promise.all(
    ['battle', 'armada', 'raid', 'campaign'].map((name) => import(pathToFileURL(resolve(tree, 'src', name + '.js'))))
  );
  return Object.assign({}, ...parts);
}
if (!process.argv[2] || resolve(process.argv[2]) === resolve('.'))
  throw Error('Expected another checkout as argument');
const old = await engines(process.argv[2]);
let steps = 0,
  events = 0,
  cases = 0;
function state(s) {
  const queue = s.drain();
  const record = {
    raw: s.actors.map((a) => [
      a.hp,
      a.stun,
      a.p.x,
      a.p.y,
      a.p.z,
      a.v.x,
      a.v.y,
      a.v.z,
      a.yaw,
      a.target?.key,
      a.weaponDamage
    ]),
    events: queue.map((e) => pack(e)),
    result: s.result,
    world: snapshot(s)
  };
  return record;
}
function trial(type, cfg, ticks) {
  const seed = 417203 + cases++;
  const before = new old[type]({ ...cfg }, seed),
    after = createMatch({ ...cfg }, seed);
  for (let t = 0; t <= ticks; t++) {
    const input = {
      skip: true,
      z: t % 300 < 160 ? 1 : -0.28,
      x: Math.sin(t * 0.023),
      dash: t % 183 === 0,
      dashHeld: t % 310 < 55,
      fire: t % 399 < 180,
      melee: t % 399 >= 180,
      sub: t % 213 === 0,
      ex: t % 317 === 0,
      block: t % 380 > 325,
      part: t % 227 === 0,
      rail: t % 348 === 0,
      awaken: t % 198 === 0,
      ult: t % 179 === 0,
      up: t % 220 < 60,
      lock: t % 510 === 0
    };
    if (t) {
      before.step(1 / 120, { ...input });
      after.step(1 / 120, { ...input });
      steps++;
    }
    const a = state(before),
      b = state(after);
    events += b.events.length;
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      console.error('Diverged at', type, JSON.stringify(cfg), 'seed', seed, 'tick', t);
      assert.deepEqual(b, a);
    }
    if (before.result) break;
  }
}
for (const [slot] of units.entries())
  trial('Battle', { slot, enemy: (slot + 3) % units.length, map: slot % 4, diff: 2 }, 1720);
trial('Battle', { watch: 'ffa', slot: 8, enemy: 9, ally: 6, other: 3, map: 3, diff: 2 }, 2350);
trial('Battle', { watch: 'free', mode: 1, blue: 4, red: 4, slot: 9, enemy: 10, ally: 8, other: 5, diff: 2 }, 1800);
trial('Battle', { mode: 3, slot: 9, enemy: 9, drill: 0, clashDrill: { slot: 9, map: 0, far: false } }, 1420);
trial('Armada', { mode: ARMADA, watch: 'fleet', slot: 6, ally: 3, enemy: 9, other: 8 }, 1650);
for (const boss of [0, 1]) trial('Raid', { mode: RAID, boss, slot: 3, blue: 4, ally: 10, blue3: 9, blue4: 8 }, 1300);
for (const m of operations) trial('Campaign', { mission: m.id, slot: 6, diff: 2 }, 318);
console.log('PASS', cases, 'scenarios,', steps, 'simulation ticks,', events, 'events');
