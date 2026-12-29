import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/common.js';
import { beginPerformance, finishPerformance } from '../src/rig/performance.js';

function fixture() {
  const bone = (parent) => {
    const o = new T.Group();
    parent?.add(o);
    return o;
  };
  const body = bone(),
    arm = bone(body),
    elbow = bone(arm),
    wrist = bone(elbow),
    gunRoot = bone(wrist);
  const rig = { id: 0, body, head: bone(body), arms: [{ arm, elbow, wrist, s: -1, gunRoot }] };
  const mesh = bone(gunRoot);
  const actor = { shots: 0 };
  function pose(dt, angle, park = false) {
    beginPerformance(rig, actor, dt, park);
    arm.rotation.x = angle;
    gunRoot.visible = actor.act?.kind !== 'slash';
    finishPerformance(rig, actor, dt, park);
  }
  return { rig, actor, pose, arm, mesh, gunRoot };
}

for (const hz of [30, 60, 120]) {
  test('Weapon handoff, contact and reset at ' + hz + ' Hz', () => {
    const { rig, actor, pose, arm, mesh, gunRoot } = fixture(),
      dt = 1 / hz;
    pose(dt, 0);
    actor.shots++;
    pose(dt, -1.5);
    assert.ok(arm.rotation.x < 0 && arm.rotation.x > -1.5);
    actor.act = { kind: 'slash', len: 0.5, t: dt, step: 0, contact: 0.4 };
    pose(dt, 0.8);
    assert.notEqual(mesh.parent, gunRoot);
    assert.equal(mesh.parent.parent, rig.body);
    for (let i = 2; i <= hz * 0.2; i++) {
      actor.act.t = i * dt;
      pose(dt, 0.8);
    }
    assert.ok(Math.abs(arm.rotation.x - 0.8) < 1e-5);
    actor.act = null;
    actor.fired = 0.1;
    actor.shots++;
    pose(dt, -1.5);
    assert.equal(mesh.parent, gunRoot);
    assert.equal(gunRoot.children.length, 1);
    const q = arm.quaternion.clone();
    pose(0, -1.5);
    assert.ok(q.angleTo(arm.quaternion) < 1e-6);
    pose(0.4, 0, true);
    assert.ok(!rig.performancePose);
    assert.equal(mesh.parent, gunRoot);
    assert.equal(rig.body.children.length, 2);
  });
}

test('Braking glows follow the two ankle mounts without pelvis beams', async () => {
  const { thrusters } = await import('../src/fx/motion.js');
  const ankles = [-1, 1].map((s) => {
    const ankle = new T.Group();
    ankle.position.set(s, 1, 5);
    return { s, ankle };
  });
  const jets = [];
  const fx = {
    glow: (p) => jets.push(p),
    beam: () => assert.fail('weapon beam used as brake'),
    particleCount: 600
  };
  const rec = { rig: { legs: ankles }, jets: [] };
  const pilot = {
    yaw: 0,
    st: { speed: 35 },
    speed: 0,
    v: new T.Vector3(),
    motion: { thrust: new T.Vector3(0, 0, -550) }
  };
  thrusters(fx, rec, pilot, 0xff4488, 0, 0.01, 0.01);
  assert.equal(jets.length, 4);
  assert.ok(jets.every((p) => p.y < 1.5 && p.z === 5));
  assert.ok(jets[0].x * jets[2].x < 0);
});
