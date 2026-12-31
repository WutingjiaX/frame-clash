import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T, V, units } from '../src/common.js';
import { Battle, centerOf } from '../src/battle.js';
import { Chase } from '../src/chase.js';

function rig(slot = 0, aspect = 16 / 9) {
  const sim = new Battle({ mode: 3, slot, enemy: 0, map: 2 }, 531);
  sim.cd = 0;
  const [a, b] = sim.actors;
  const lens = amount =>
    new Chase(new T.PerspectiveCamera(44, aspect, 0.1, 1500), { zoom: 1, shake: true, combatMotion: amount });
  const live = lens(100),
    base = lens(0);
  const frame = (cmd = {}, enemy = {}) => {
    for (let j = 0; j < 2; j++) {
      sim.step(1 / 120, cmd, { [a.key]: cmd, [b.key]: enemy });
      for (const e of sim.drain()) {
        live.event(e);
        base.event(e);
      }
    }
    live.update(sim, null, 1 / 60);
    base.update(sim, null, 1 / 60);
  };
  return { sim, a, b, live, base, frame };
}

test('only closing speed pulls back, with room to return before contact', () => {
  const { a, b, live, base, frame } = rig();
  a.p.z = -60;
  b.p.z = 55;
  frame();
  for (let i = 0; i < 48; i++) frame({ dash: i === 0, dashHeld: true, z: 1 });
  const distance = c => c.cam.position.distanceTo(centerOf(a));
  assert.ok(distance(live) > distance(base) + 4);
  assert.ok(live.cam.fov > base.cam.fov + 2);
  for (let i = 0; i < 84; i++) frame({ dashHeld: true, z: 1 });
  assert.ok(live.motion.pull < 0.06);
  for (let i = 0; i < 40; i++) frame({ dashHeld: true, z: -1 });
  assert.ok(live.motion.pull < 0.02);
});

test('side dolly follows real strikes and the finishing hit punches in then releases', () => {
  const { a, b, frame, live, base } = rig();
  a.p.z = -5;
  b.p.z = 4;
  frame();
  let zoom = 0;
  for (let i = 0; i < 125; i++) {
    frame({ melee: i < 80 });
    if (i === 22) {
      assert.ok(live.cam.position.y < base.cam.position.y - 1.8);
      assert.ok(live.cam.position.z > base.cam.position.z + 3);
    }
    zoom = Math.max(zoom, base.cam.fov - live.cam.fov);
  }
  assert.ok(zoom > 4.6 && zoom < 6.5);
  assert.ok(Math.abs(live.cam.fov - base.cam.fov) < 0.1);
});

test('traversed enemy shots and beams kick away from their side, with no false positives or recoil stacking', () => {
  const { sim, a, b, frame, live } = rig();
  frame();
  const beam = (x, owner = b, end = -15) => ({
    type: 'beam',
    a: owner,
    from: a.p.clone().add(V(x, 4, 16)),
    to: a.p.clone().add(V(x, 4, end)),
    width: 0.32
  });
  const advance = () => live.update(sim, null, 1 / 60);
  for (const ray of [beam(0), beam(3, a), beam(3, b, 6), beam(9)]) live.event(ray);
  advance();
  assert.equal(Math.abs(live.motion.roll), 0);
  live.event(beam(3));
  advance();
  advance();
  advance();
  const left = live.motion.roll;
  assert.ok(left < -0.02);
  for (let i = 0; i < 22; i++) {
    live.event(beam(-3));
    advance();
  }
  assert.equal(Math.abs(live.motion.roll), 0);
  for (let i = 0; i < 22; i++) advance();
  live.event(beam(-3));
  advance();
  advance();
  advance();
  assert.ok(Math.abs(left + live.motion.roll) < 1e-6);
  live.config.shake = false;
  advance();
  assert.equal(live.motion.roll, 0);
  live.config.shake = true;
  sim.shots.push({ a: b, p: a.p.clone().add(V(-3, 4, -1)), v: V(0, 0, -200), age: 0.3, radius: 0.41 });
  sim.t += 0.05;
  advance();
  advance();
  advance();
  assert.ok(live.motion.roll > 0.02);
  for (let i = 0; i < 40; i++) advance();
  assert.equal(Math.abs(live.motion.roll), 0);
});

test('follow shots ignore other combatants, guard, wide view, dedicated sequences and old targets', () => {
  const { sim, a, b, live, frame } = rig();
  sim.watching = true;
  a.isPlayer = false;
  frame();
  const hit = { type: 'damage', a, b, heavy: true, power: 1.2, dir: V(0, 0, 1) };
  const update = () => live.update(sim, null, 1 / 60);
  live.event({ ...hit, guard: true });
  live.event({ ...hit, a: b, b: {} });
  update();
  assert.equal(live.motion.zoom, 0);
  live.event(hit);
  update();
  assert.ok(live.motion.zoom > 0);
  sim.wide = true;
  update();
  assert.equal(live.motion.zoom, 0);
  sim.wide = false;
  update();
  live.event(hit);
  a.act = { kind: 'gravity', t: 0.1 };
  update();
  assert.equal(live.motion.zoom, 0);
  a.act = null;
  live.event(hit);
  update();
  assert.ok(live.motion.zoom > 0);
  sim.player = b;
  update();
  assert.equal(live.motion.zoom, 0);
});

test('all roster slots keep both centres visible throughout the approach and slash on wide and narrow screens', () => {
  for (const aspect of [16 / 9, 0.56])
    for (const slot of units.keys()) {
      const { frame, live, a, b } = rig(slot, aspect);
      a.p.z = -60;
      b.p.z = 55;
      live.config.combatMotion = 125;
      for (let i = 0; i < 230; i++) {
        frame(i < 115 ? { z: i >= 9 ? 1 : 0, dash: i === 9, dashHeld: i >= 9 } : { melee: true });
        for (const actor of [a, b]) {
          const p = centerOf(actor).project(live.cam);
          assert.ok(
            Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1,
            `slot ${slot}, frame ${i}, aspect ${aspect}`
          );
        }
      }
    }
});
