import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T, V } from '../src/common.js';
import { Battle, centerOf } from '../src/battle.js';
import { Chase } from '../src/chase.js';

function rig() {
  const sim = new Battle({ mode: 3, slot: 3, enemy: 0 }, 43);
  sim.cd = 0;
  sim.cover = [];
  const [b, a] = sim.actors;
  const camera = new T.PerspectiveCamera(44, 16 / 9, 0.16, 1500);
  const chase = new Chase(camera, { shake: true, zoom: 1 });
  const step = (dt = 1 / 60) => chase.update(sim, null, dt);
  step();
  return { sim, a, b, camera, chase, step, hit: { type: 'damage', a, b, dir: V(0, 0, -1), power: 0.6 } };
}

test('real damage kicks the receiving camera, not the lock, and leaves no aim drift', () => {
  const { sim, a, b, chase, camera, step } = rig();
  const target = b.target;
  sim.damage(a, b, 160, 'bolt', centerOf(b));
  const event = sim.drain().find(e => e.type === 'damage');
  assert.equal(event.b, b);
  const steady = new Chase(camera.clone(), { shake: false, zoom: 1 });
  steady.update(sim, null, 1 / 60);
  chase.event(event);
  let peak = 0;
  for (let i = 0; i < 30; i++) {
    step();
    steady.update(sim, null, 1 / 60);
    peak = Math.max(peak, camera.quaternion.angleTo(steady.cam.quaternion));
    assert.ok(camera.position.distanceTo(steady.cam.position) < 1e-7);
    assert.equal(b.target, target);
  }
  assert.ok(peak > 0.005 && peak < 0.043);
  assert.ok(camera.quaternion.angleTo(steady.cam.quaternion) < 1e-6);
});

test('hits have directional pitch and roll, a light guard and a harder finisher at 30, 60 and 120 Hz', () => {
  function sample(fps, params) {
    const { chase, hit, step } = rig();
    chase.event({ ...hit, ...params });
    for (let i = 0; i < fps / 30; i++) step(1 / fps);
    return chase.impact.angle.clone();
  }
  const ref = sample(60, {});
  assert.ok(ref.x > 0);
  for (const fps of [30, 60, 120]) {
    assert.ok(ref.distanceTo(sample(fps, {})) < 1e-8);
    assert.ok(sample(fps, { dir: V(0, 0, 1) }).x < 0);
    const left = sample(fps, { dir: V(1, 0, 0) }),
      right = sample(fps, { dir: V(-1, 0, 0) });
    assert.ok(left.y * right.y < 0 && left.z * right.z < 0);
    const guard = sample(fps, { guard: true, heavy: true }),
      light = sample(fps, { power: 0.16 });
    const heavy = sample(fps, { power: 1.45, heavy: true });
    assert.ok(guard.length() < light.length() && light.length() < ref.length() && ref.length() < heavy.length());
  }
});

test('a volley is bounded, perspective changes and the shake toggle discard residual motion', () => {
  const { sim, a, b, chase, step, hit } = rig();
  for (let i = 0; i < 120; i++) {
    for (let j = 0; j < 20; j++) chase.event({ ...hit, power: 1.6, sweep: j % 2 ? 1 : -1, heavy: true });
    step(1 / 120);
    assert.ok(chase.impact.angle.length() <= 0.042001);
  }
  chase.config.shake = false;
  step();
  chase.event(hit);
  assert.equal(chase.impact.remaining, 0);
  chase.config.shake = true;
  chase.event({ ...hit, a: b, b: a });
  assert.equal(chase.impact.remaining, 0);
  chase.event(hit);
  sim.wide = true;
  step();
  assert.equal(chase.impact.remaining, 0);
  sim.wide = false;
  b.isPlayer = false;
  chase.event(hit);
  assert.equal(chase.impact.remaining, 0);
  chase.event(hit, b);
  step();
  assert.ok(chase.impact.remaining > 0);
  sim.player = a;
  step();
  assert.equal(chase.impact.remaining, 0);
  chase.event({ ...hit, type: 'storyHit', a }, a);
  step();
  assert.ok(chase.impact.angle.length() > 0);
  chase.resetMotion();
  assert.equal(chase.impact.remaining, 0);
});
