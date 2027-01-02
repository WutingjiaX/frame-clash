import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle, centerOf } from '../src/battle.js';
import { ZETA } from '../src/content/roster.js';
import { V } from '../src/common.js';
import { actorHit } from '../src/physics/queries.js';
import { snapshot } from '../src/protocol/snapshot.js';
import { showcase } from '../src/showcase.js';

function battle(range = 40) {
  const sim = new Battle({ mode: 0, slot: ZETA, enemy: 1, map: 3 }, 94);
  sim.cd = 0;
  sim.brain = () => ({});
  const a = sim.player,
    b = a.target;
  a.p.set(0, 0, -10);
  b.p.set(0, 0, range - 10);
  a.gauge = a.resolve = 100;
  const step = (n, cmd = {}) => {
    for (let i = 0; i < n; i++) sim.step(1 / 120, typeof cmd === 'function' ? cmd(i) : cmd);
    return sim.drain();
  };
  return { sim, a, b, step };
}
test('Zeta / play all 16 takes with the normal input resolver and damage ledger', () => {
  const moves = showcase(ZETA);
  assert.equal(moves.length, 16);
  for (const m of moves) {
    const { a, step } = battle(m.range);
    const events = step(m.frames, m.input);
    if (m.key === 'L') {
      assert.equal(a.wr, !m.variant);
      assert.equal(a.dealt, 0);
    } else {
      assert.ok(a.weaponDamage[m.name] > 0, m.name);
      if (m.key === 'O') {
        assert.ok(a.awake > 0);
        assert.equal(events.find((e) => e.type === 'ult')?.name, m.name);
        assert.ok(a.gauge < 20);
      }
      if (m.key === 'I') assert.equal(events.filter((e) => e.type === 'beam' && e.kind === 'calidus').length, 12);
      if (m.key === 'K') assert.ok(a.weaponDamage[a.st.moves[1]] > 0);
    }
  }
});
test('Zeta / moving fold conserves momentum, timers and flight hull, spends energy and reverts', () => {
  const { sim, a, step } = battle(75);
  step(30, { x: 1, fire: true });
  const speed = a.v.length(),
    mag = a.mag;
  a.ex = 4;
  step(1, { rail: true, x: 1 });
  assert.ok(a.v.length() > speed * 0.9);
  step(80);
  assert.ok(a.wr && a.ex > 3 && a.mag === mag);
  assert.ok(snapshot(sim).actors[0].wr);
  const x = a.p.x,
    y = a.p.y,
    z = a.p.z;
  assert.equal(actorHit(V(x - 9, y + 6.9, z), V(x + 9, y + 6.9, z), a), Infinity);
  assert.ok(actorHit(V(x - 9, y + 3.8, z), V(x + 9, y + 3.8, z), a) < 1);
  step(15, { block: true });
  assert.ok(!a.guard && a.energy < a.st.boost);
  a.energy = 0.4;
  step(85);
  assert.equal(a.wr, false);
  sim.respawn(a);
  assert.ok(!a.wr && !a.rail && !a.wire && !a.zPull);
});
test('Zeta / Bio-Sensor only deflects a beam once per three seconds', () => {
  const { a, b, sim, step } = battle();
  step(1, { awaken: true });
  const shoot = () => sim.damage(b, a, 91, 'bolt', centerOf(a));
  assert.ok(a.awake > 14);
  assert.equal(shoot(), false);
  assert.equal(shoot(), true);
  step(380);
  assert.equal(shoot(), false);
  step(1, { rail: true });
  step(40);
  assert.ok(a.wr && !a.act);
});
test('Zeta / wire pulls a suit into K range without firing grenades or changing guard', () => {
  const { a, b, step } = battle();
  step(1, { assist: true, sub: true });
  step(72);
  assert.ok(a.wire > 0 && !a.sub && a.p.distanceTo(b.p) < 14);
  step(86, { melee: true });
  assert.ok(a.weaponDamage[a.st.moves[1]] > 0);
});
test('Zeta / a missed shockwave cannot reach a distant target or pass through cover', () => {
  for (const range of [48, 165]) {
    const { sim, a, b, step } = battle(range);
    // Keep both pilots inside the arena so boundary clamping cannot shorten the dash.
    a.p.z = -range / 2;
    b.p.z = range / 2;
    if (range === 48) sim.cover.push({ alive: true, left: -8, right: 8, near: 4, far: 9, h: 24 });
    step(1, { ult: true });
    step(246);
    assert.equal(a.dealt, 0, String(range));
    if (range === 48) assert.ok(a.p.z < 4);
    else assert.ok(a.p.distanceTo(b.p) > 40);
  }
});
