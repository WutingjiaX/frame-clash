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

test('Ground turns move one planted sole at a time and release the anchors in flight', async () => {
  const { plantFoot } = await import('../src/swingMotion.js');
  const rig = {
    hip: new T.Group(),
    legs: [-1, 1].map((s) => ({ s, leg: new T.Group(), knee: new T.Group(), ankle: new T.Group() }))
  };
  rig.hip.position.y = 4;
  const actor = { v: new T.Vector3(), kick: new T.Vector3(), p: new T.Vector3(), yaw: 0 };
  const frame = () => {
    for (const l of rig.legs) {
      l.leg.position.x = l.s;
      l.knee.position.y = l.ankle.position.y = -2;
      plantFoot(rig, actor, l, 1, 1 / 60);
    }
  };
  frame();
  actor.p.z = 1.4;
  const first = rig.legs[0].anchor.clone();
  frame();
  assert.ok(first.distanceTo(rig.legs[0].anchor) < 0.18);
  for (let i = 0; i < 18; i++) {
    assert.ok(rig.legs.filter((l) => l.stepTime > 0).length <= 1);
    frame();
  }
  for (const l of rig.legs) assert.ok(Math.abs(l.anchor.z - actor.p.z - l.s * 0.98) < 1e-4);
  actor.airborne = true;
  frame();
  assert.ok(rig.legs.every((l) => !l.pinned && !l.stepTime && !l.planted));
});

test('Blade sweeps keep a narrow rim and break at a reversal without changing jet ribbons', async () => {
  const { Ribbon } = await import('../src/fx/ribbon.js');
  const root = new T.Group(),
    grip = new T.Group(),
    tip = new T.Group();
  tip.position.set(0, 4, 0);
  for (const blade of [true, false]) {
    const r = new Ribbon(root, grip, tip, 0xff2572, 40, 0.9, 0.25, blade);
    for (const x of [0, 0.25, 0.5, 0.75, 0.5]) {
      tip.position.x = x;
      r.update(true, 1 / 60);
    }
    assert.equal(r.nodes.length, blade ? 2 : 5);
    assert.equal(r.mesh.geometry.drawRange.count, blade ? 30 : 24);
    if (blade) assert.ok(r.C[4 * 4 + 3] > r.C[4 + 3] && r.C[3] === 0);
    r.update(false, 0.3);
    assert.equal(r.mesh.visible, false);
  }
});
