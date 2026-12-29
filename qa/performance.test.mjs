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
