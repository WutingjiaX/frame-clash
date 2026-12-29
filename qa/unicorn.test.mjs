import { readFile } from 'node:fs/promises';
import { readRigid } from '../src/rigid.js';
import { installRig } from '../src/resources/library.js';
import { UnicornRig } from '../src/unicornRig.js';
import { emission, safeEmission } from '../src/rxMounts.js';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { RX0, SF, T, V } from '../src/common.js';
import { HINU } from '../src/content/roster.js';
import { commandArray } from '../src/axiom.js';
import { trailsFor } from '../src/fx/motion.js';
import { showcase } from '../src/showcase.js';

function sortie(enemy = 1) {
  const s = new Battle({ mode: 0, slot: RX0, enemy, map: 3 }, 94),
    a = s.player,
    b = a.target;
  s.cd = 0;
  s.brain = () => ({});
  a.p.set(0, 0, -10);
  b.p.set(0, 0, 22);
  a.gauge = a.resolve = 100;
  const tick = (n, cmd = {}) => {
    for (let i = 0; i < n; i++) s.step(1 / 120, cmd);
    return s.drain();
  };
  return { s, a, b, tick };
}

test('RX-0 magnum consumes one cartridge at ignition, recoils and has a weaker outer edge', () => {
  const fire = (x) => {
    const { s, a, b, tick } = sortie();
    const aim = s.aimAt.bind(s);
    s.aimAt = (...args) => {
      const dir = aim(...args);
      dir.x += x;
      return dir.normalize();
    };
    tick(7, { fire: true });
    assert.equal(a.mag, 5);
    const ev = tick(16);
    assert.equal(a.mag, 4);
    assert.ok(a.kick.z < -10);
    assert.equal(ev.filter((e) => e.type === 'shoot' && e.magnum).length, 1);
    assert.equal(ev.filter((e) => e.type === 'beam' && e.magnum).length, 1);
    return b.max - b.hp;
  };
  const direct = fire(0),
    graze = fire(0.115);
  assert.ok(direct > graze && graze > 0);
  assert.equal(fire(0.38), 0);
});

test('RX-0 showcase uses real input for all thirteen variants including seven tonfa hits', () => {
  const moves = showcase(RX0);
  assert.equal(moves.length, 13);
  for (const m of moves) {
    const { s, a, b } = sortie(m.jack ? HINU : 1);
    b.p.z = a.p.z + m.range;
    const events = [];
    for (let n = 0; n < m.frames; n++) {
      if (m.jack && n === 124) commandArray(s, b, { sub: true }, 1 / 120);
      s.step(1 / 120, m.input(n));
      events.push(...s.drain());
    }
    const hits = events.filter((e) => e.type === 'damage' && e.a === a);
    assert.ok(hits.length, m.name);
    if (m.variant) assert.equal(events.filter((e) => e.type === 'awaken').length, 1);
    if (m.key === 'K') assert.equal(hits.length, m.variant ? 7 : 3);
    if (m.key === 'O') {
      assert.equal(events.find((e) => e.type === 'ult')?.name, m.name);
      assert.equal(
        events.some((e) => e.magnum && e.final),
        !!m.variant
      );
      assert.equal(hits.filter((e) => e.kind === 'gatling').length, m.variant ? 6 : 0);
    }
  }
});

for (const [enemy, kind] of [
  [HINU, 'node'],
  [SF, 'dragoon']
])
  test('RX-0 temporarily reverses ' + kind + ' fire and assigns it to the hacker', () => {
    const { a, b, s, tick } = sortie(enemy);
    if (enemy === HINU) commandArray(s, b, { sub: true }, 1 / 120);
    else s.useSub(b, a);
    tick(1, { awaken: true });
    tick(23);
    tick(1, { sub: true });
    const ev = tick(405);
    assert.ok(ev.some((e) => e.type === 'damage' && e.a === a && e.b === b && e.kind === kind));
    assert.equal(a.received, 0);
    assert.ok(s.t < b.jackUntil);
    tick(70);
    assert.ok(s.t > b.jackUntil);
  });

test('RX-0 disrupts fire control briefly if there are no remote weapons', () => {
  const { a, b, s, tick } = sortie();
  tick(1, { awaken: true });
  tick(1, { sub: true });
  tick(40);
  assert.ok(b.jammed > s.t && a.awake > 24);
  tick(200);
  assert.ok(b.jammed < s.t);
});

test('RX-0 live GLB keeps each muzzle on its own shot and the active blade on the correct arm', async () => {
  installRig(
    'unicorn',
    await readRigid(await readFile(new URL('../assets/foundry/unicorn.glb.gz', import.meta.url)))
  );
  const fired = new Set();
  for (const m of showcase(RX0)) {
    const { s, a, b } = sortie(m.jack ? HINU : 1);
    b.p.z = a.p.z + m.range;
    const rig = new UnicornRig(new T.Scene(), RX0, 0);
    let cuts = 0;
    const burst = [];
    for (let n = 0; n < m.frames; n++) {
      if (m.jack && n === 124) commandArray(s, b, { sub: true }, 1 / 120);
      s.step(1 / 120, m.input(n));
      rig.root.position.copy(a.p);
      rig.root.rotation.y = a.yaw;
      rig.pose(a, s.t, 1 / 120);
      if (m.key === 'K' && !a.airborne) {
        for (const blade of rig.blades) {
          if (blade.node.visible)
            assert.ok(rig.root.worldToLocal(blade.tip.getWorldPosition(V())).y >= 0.25, m.name + ' below deck');
        }
      }
      for (const link of rig.links)
        assert.ok(Math.abs(link.quaternion.lengthSq() - 1) < 1e-5, m.name + ' ' + link.name);
      for (const e of s.drain()) {
        if (e.a !== a) continue;
        if (e.type === 'beam' || e.type === 'shoot') {
          if (m.jack) {
            assert.equal(e.kind, 'node');
            assert.ok(
              b.nodes.some((node) => node.p.distanceTo(e.from) < 0.01),
              'stolen fire must come from a stolen funnel'
            );
            continue;
          }
          const tip = rig.socketWorld(e.socket, V());
          assert.ok(tip, m.name + ' missing muzzle ' + e.socket);
          const gap = tip.distanceTo(e.from || e.pos);
          // The simulation integrates knockback after emission on this tick.
          assert.ok(gap < 0.4, m.name + ' ' + e.socket + ' gap ' + gap);
          burst.push(e.socket);
          fired.add(e.socket);
        }
        if (e.type === 'damage' && m.key === 'K') {
          const left = m.variant && cuts % 2;
          const blade = rig.blades[left ? 1 : 0];
          assert.ok(blade.node.visible);
          assert.equal(blade.node.parent, m.variant ? rig.arms[left ? 1 : 0].elbow : rig.arms[0].wrist);
          assert.ok(!rig.parts.magnum.visible);
          cuts++;
        }
      }
    }
    if (m.key === 'K') assert.equal(cuts, m.variant ? 7 : 3);
    if (m.key === 'U' && !m.variant)
      assert.deepEqual(
        burst,
        Array.from({ length: 16 }, (_, i) => (i % 2 ? 'shieldR' : 'shieldL'))
      );
    if (m.key === 'O' && m.variant)
      assert.deepEqual(burst.slice(0, 6), ['pod0R', 'pod1R', 'pod2R', 'pod0L', 'pod1L', 'pod2L']);
    rig.destroy();
  }
  assert.equal(fired.size, 12);
  // Repose with a different heading, elevated target, and moving legs.
  // Test the pre-integration socket rather than subtracting frame travel.
  const { a, b } = sortie();
  const rig = new UnicornRig(new T.Scene(), RX0, 0);
  a.speed = 26;
  a.yaw = 1.18;
  b.p.set(34, 17, 5);
  rig.root.position.copy(a.p);
  rig.root.rotation.y = a.yaw;
  for (const [rx, t, key] of [
    [0, 0.15, 'magnum'],
    [5, 0.31, 'launcher'],
    [2, 0.44, 'shieldR']
  ]) {
    a.act = { kind: 'rx', rx, t, ignite: 0.15, len: 1.28, target: b };
    rig.pose(a, t, 0.25);
    const tip = rig.socketWorld(key, V());
    const expected = emission(a, key, b);
    assert.ok(tip.distanceTo(expected) < 0.08, key + ' raised target gap ' + tip.distanceTo(expected));
  }
  rig.destroy();
});
test('RX-0 protruding barrels cannot shoot through a wall or past a point-blank target', () => {
  const { s, a, b } = sortie();
  for (const key of ['magnum', 'launcher', 'shieldL']) {
    b.p.z = 22;
    const origin = a.p.clone().add(V(0, 5.7, 0));
    assert.ok(safeEmission(s, a, key, b).z > origin.z + 2);
    assert.deepEqual(safeEmission({ coverHit: () => ({ cover: true }) }, a, key, b), origin);
    b.p.z = a.p.z + 0.6;
    assert.deepEqual(safeEmission(s, a, key, b), origin);
  }
});

test('RX-0 shoulder launcher, shield ram, paired hilts and elbow thrust use separate mounts', async () => {
  installRig(
    'unicorn',
    await readRigid(await readFile(new URL('../assets/foundry/unicorn.glb.gz', import.meta.url)))
  );
  const { a, b } = sortie();
  const rig = new UnicornRig(new T.Scene(), RX0, 0);
  function pose(rx, nt, t) {
    a.awake = nt ? 25 : 0;
    a.act = { kind: 'rx', rx, nt, t, len: 0.72, target: b };
    rig.pose(a, t, 0.25);
    return rig.blades.filter((e) => e.node.visible).map((e) => e.node.parent.name);
  }
  assert.deepEqual(pose(5, false, 0.31), []);
  const grip = rig.parts.handR.getWorldPosition(V());
  const tube = rig.socketWorld('launcher', V());
  const barrel = rig.launcher.localToWorld(V(0, 0, -0.94));
  assert.ok(grip.distanceTo(rig.launcher.getWorldPosition(V())) < 0.16);
  assert.ok(barrel.y > grip.y + 0.73);
  assert.ok(Math.abs(barrel.distanceTo(tube) - 4) < 0.01);
  assert.equal(rig.stowed.visible, false);
  pose(5, false, 0.38);
  assert.ok(rig.slide.position.y < -0.25);
  assert.deepEqual(pose(3, false, 0.25), []);
  assert.equal(rig.parts.magnum.visible, false);
  assert.equal(rig.stowed.visible, true);
  const guardZ = rig.shield.getWorldPosition(V()).z;
  b.p.z = a.p.z + 5.7;
  pose(3, false, 0.25);
  assert.ok(rig.shield.getWorldPosition(V()).z > 3);
  assert.ok(rig.shield.getWorldPosition(V()).z - guardZ > 1.4);
  b.p.z = a.p.z + 34;
  pose(3, true, 0.22);
  const chamber = rig.parts.handR.getWorldPosition(V()).z;
  b.p.z = a.p.z + 8;
  pose(3, true, 0.22);
  assert.ok(rig.parts.handR.getWorldPosition(V()).z - chamber > 3);
  b.p.z = a.p.z + 34;
  b.meleeRadius = 26;
  pose(3, true, 0.22);
  assert.ok(rig.parts.handR.getWorldPosition(V()).z - chamber > 3);
  b.meleeRadius = 0;
  assert.deepEqual(pose(5, true, 0.22), ['handR', 'handL']);
  assert.deepEqual(pose(3, true, 0.22), ['forearmR']);
  rig.destroy();
});

test('RX-0 fifth strike loads both elbows, then drops or spreads before the magnum', async () => {
  installRig(
    'unicorn',
    await readRigid(await readFile(new URL('../assets/foundry/unicorn.glb.gz', import.meta.url)))
  );
  const { a, b } = sortie();
  for (const nt of [false, true]) {
    const rig = new UnicornRig(new T.Scene(), RX0, 0);
    function sample(phase) {
      const t = (nt ? 1.18 : 0.68) + (4 + phase) * 0.274;
      a.act = { kind: 'ult', rx: 4, t, nt, len: nt ? 3.65 : 2.68, target: b };
      rig.pose(a, t, 0.25);
      assert.ok(rig.blades.every((blade) => blade.node.visible));
      return rig.blades.map((blade) => blade.tip.getWorldPosition(V()));
    }
    const loaded = sample(-0.33);
    const contact = sample(0);
    const release = sample(0.37);
    assert.ok(loaded.every((p) => p.y > 10));
    assert.ok(contact.every((p) => p.z > 6 && p.y < 4));
    if (nt) assert.ok(release[1].x - release[0].x > 12);
    else assert.ok(release.every((p) => p.y < 4));
    rig.destroy();
  }
});

test('RX-0 catches short parries and banks with the dash at different render rates', async () => {
  installRig(
    'unicorn',
    await readRigid(await readFile(new URL('../assets/foundry/unicorn.glb.gz', import.meta.url)))
  );
  for (const hz of [30, 60, 120]) {
    const { a } = sortie();
    a.yaw = 0;
    const rig = new UnicornRig(new T.Scene(), RX0, 0);
    let frame = 0;
    const pose = (seconds) => {
      for (let n = 0; n < seconds * hz; n++) rig.pose(a, ++frame / hz, 1 / hz);
    };
    pose(0.5);
    const rest = rig.hip.position.clone();
    a.counter = 0.86;
    pose(0.1);
    assert.ok(rig.drive.guard > 0.9);
    assert.ok(rig.shield.getWorldPosition(V()).z > 1.55);
    assert.ok(rest.y - rig.hip.position.y > 0.33);
    a.counter = 0;
    pose(0.5);
    assert.ok(rig.hip.position.distanceTo(rest) < 0.06);
    for (const sign of [-1, 1]) {
      a.dash = 0.18;
      a.ddir = V(sign, 0, 0);
      pose(0.1);
      assert.ok((rig.hip.position.x - rest.x) * sign > 0.4);
      assert.ok(rig.body.rotation.z * sign < -0.25);
      a.dash = 0;
      pose(0.5);
      assert.ok(rig.hip.position.distanceTo(rest) < 0.06);
    }
    rig.destroy();
  }
});

test('RX-0 ultimate keeps a continuous ribbon across contact and splits at the next draw', () => {
  const { a } = sortie();
  a.act = { rx: 4, t: 0.4, len: 3, cuts: 0 };
  const rig = { blades: [{ node: { visible: true }, tip: new T.Group() }], cutIndex: 0 };
  const trail = { nodes: [], update() {} };
  const draw = () => trailsFor({ glow() {} }, { rig, trails: [trail] }, a, 0, 0, 1 / 60);
  draw();
  trail.nodes.push({});
  a.act.cuts++;
  draw();
  assert.equal(trail.nodes.length, 1);
  rig.cutIndex++;
  draw();
  assert.equal(trail.nodes.length, 0);
});
