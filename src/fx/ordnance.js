import { SIEGE, HINU, RAPTOR } from '../content/roster.js';
import { drawWheel } from '../thirtyRig.js';
import * as rocket from '../bazooka.js';
import { T, V, sides, sat, UP } from '../common.js';
import { metal, asset } from '../foundry.js';
import { centerOf } from '../simulation/rules.js';
const q = new T.Quaternion();

import { white, enemy, colorOf } from './palette.js';
export function zones(fx, sim, t, dt) {
  let wellCount = 0;
  fx.wells ??= [];
  for (const z of sim.zones) {
    if (z.kind === 'well') {
      let core = fx.wells[wellCount++];
      if (!core) {
        core = new T.Mesh(new T.SphereGeometry(1, 44, 26), new T.MeshBasicMaterial({ color: 0x070310 }));
        fx.root.add(core);
        fx.wells.push(core);
      }
      const age = 0.85 - z.left,
        size = 7.82 * sat(age / 0.215) * sat(z.left / 0.247) ** 1.68;
      core.visible = true;
      core.position.copy(z.p);
      core.scale.setScalar(size);
      for (let j = 0; j < 7; j++) {
        const r = size * (1.014 + j * 0.032);
        fx.wheel.add(z.p, r, r, r, j < 3 ? 0xffffff : 0x8533ff, fx.cameraQ, 1.43 - j * 0.14);
      }
      for (let j = 0; j < 4; j++) {
        const r = size * (1.4 + j * 0.18),
          axis = V(0.32 + 0.17 * Math.sin(t * 7 + j), 1, 0.26).normalize();
        fx.wheel.add(z.p, r, r, r, j % 2 ? 0xce28ff : 0x8152ff, q.setFromUnitVectors(V(0, 0, 1), axis), 1.28);
      }
      for (let j = 0; j < 34; j++) {
        const ang = j * 2.39 + t * 6,
          rad = size * (1 + (1 - ((age * 2 + j * 0.134) % 1)) * 1.49);
        const p = z.p.clone().add(V(Math.cos(ang), 0.39 * Math.sin(ang * 3 + j), Math.sin(ang)).multiplyScalar(rad));
        const end = p
          .clone()
          .lerp(z.p, 0.28)
          .add(V(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(size * 0.18));
        fx.beam(p, end, 0.069, 0x982bff);
      }
      if (z.left < 0.102) fx.glow(z.p, 11, white);
      continue;
    }
    if (z.left > 1.05) continue;
    const p = z.p.clone();
    if (!sim.fleet) p.y = 0.26;
    const up = q.setFromUnitVectors(V(0, 0, 1), UP);
    const color = z.a.team ? enemy : 0xff9239;
    fx.wheel.add(p, z.r, z.r, z.r, color, up, 1.31);
    const radius = z.r * sat(z.left);
    fx.wheel.add(p, radius, radius, radius, white, up, 1.36);
    if (z.left < 0.23) {
      const top = p.clone();
      top.y += z.left * 290;
      fx.beam(top, top.clone().add(V(0, 12, 0)), 0.64, color);
      fx.glow(top, 5, color);
    }
  }
  for (let i = wellCount; i < fx.wells.length; i++) fx.wells[i].visible = false;
}
export function drones(fx, sim, t, dt) {
  const keep = new Set();
  for (const d of sim.drones) {
    if (d.age < 0) continue;
    const c = colorOf(d.a);
    keep.add(d.key);
    let m = fx.bits.get(d.key);
    if (d.kind === 'wheel' && d.a.st.sword) {
      if (!m) {
        const blade = fx.rigs.get(d.a.key)?.rig.studio?.links[d.wing < 0 ? 'boomerangR' : 'boomerangL'];
        if (!blade) continue;
        m = new T.Group();
        const part = blade.clone();
        part.visible = true;
        part.rotation.set(0, 0, 0);
        part.position.set(-1.58 * d.wing, -1.28, 0);
        m.add(part);
        fx.root.add(m);
        fx.bits.set(d.key, m);
      }
      m.position.copy(d.p);
      m.rotation.set(1.34, 0, d.age * 27 * d.wing);
      fx.beam(m.localToWorld(V(-1.25 * d.wing, -1, 0)), m.localToWorld(V(1.93 * d.wing, 1.51, 0)), 0.19, 0xff42b1);
      continue;
    }
    if (!m) {
      const geo =
        d.kind === 'legion'
          ? asset('pilot_comet', 'Outrider')
          : asset('arsenal', d.kind === 'wheel' ? 'GravityWheel' : 'Escort');
      m = new T.Mesh(geo, metal());
      if (d.kind === 'wheel') {
        const wheel = new T.Group();
        wheel.add(m);
        m = wheel;
      }
      fx.root.add(m);
      fx.bits.set(d.key, m);
    }
    if (d.kind === 'wheel') {
      drawWheel(fx, d, m, t);
      continue;
    }
    if (d.kind === 'legion') {
      m.position.copy(d.p);
      m.lookAt(d.axis ? d.p.clone().add(d.axis) : centerOf(d.b));
      m.rotateX(d.axis ? 1.14 : d.age < 0.78 ? 0.59 : 0.13);
      m.rotateZ(0.12 * Math.sin(t * 4 + d.i));
      m.scale.setScalar(0.86);
      for (const side of sides) {
        const boot = m.localToWorld(V(side * 0.653, -1.422, -1.317));
        const trail = V(0, -1.43, -0.34).applyQuaternion(m.quaternion).add(boot);
        fx.beam(boot, trail, 0.17, c);
        fx.glow(boot, 1.28, c);
      }
      if (d.time > 0) fx.glow(d.p, 2.1, c);
      continue;
    }
    m.position.copy(d.p);
    m.lookAt(centerOf(d.back ? d.a : d.b));
    m.rotateZ(d.theta + t * 0.48);
    m.scale.setScalar(d.big ? 1.48 : 1.076);
    const jet = d.p.clone().add(V(0, 0, -1.14).applyQuaternion(m.quaternion));
    fx.glow(jet, 1.91, c, 1.22);
    if (d.time > 0) fx.glow(d.p, 4.2, c);
    if (dt > 0 && d.age < 0.73) fx.chunk(jet, V(), c, 0.521, 0.21, 'flash');
  }
  for (const [id, mesh] of fx.bits)
    if (!keep.has(id)) {
      mesh.removeFromParent();
      fx.bits.delete(id);
    }
}
export function shots(fx, sim, t, dt, poseDT) {
  for (const key of fx.rocketAge.keys()) if (!sim.shots.some((s) => s.key === key)) fx.rocketAge.delete(key);
  rocket.updateBursts(fx, dt);
  for (const s of sim.shots) {
    if (s.a.desk && s.port == null) continue;
    const dir = s.v.clone().normalize(),
      missile = s.type === 'missile',
      r = missile ? 0.308 : s.a.id === SIEGE ? 0.356 : 0.241;
    const c = missile ? 0xff9038 : colorOf(s.a);
    if (s.type === 'shell' && s.a.id === HINU) {
      rocket.fly(fx, s, dir, poseDT);
      continue;
    }
    if (s.gravity || (s.type === 'shell' && (s.a.id === SIEGE || s.a.st.unicorn))) {
      fx.grenades.add(s.p, 0.92, 1.11, 0.92, 0xffffff, q.setFromUnitVectors(UP, dir));
      fx.lightPaths.tracer(s, dir, 0xff7526, 0.32, 15, 0.38);
      fx.glow(s.p, 3.45, 0xff922c);
      if (dt > 0) fx.chunk(s.p, V(), 0xb9afa7, 1.05, 0.53, 'smoke', -0.46);
      continue;
    }
    if (s.type === 'pellet') {
      if (s.a.id === RAPTOR) fx.lightPaths.tracer(s, dir, 0xffae39, 0.15, 9, 0.215);
      else fx.beam(s.p, s.p.clone().addScaledVector(dir, -Math.min(3, s.age * s.v.length())), 0.116, 0xffae39);
      fx.glow(s.p, 0.84, 0xffc035);
      continue;
    }
    if (s.type === 'iceShard') {
      const tip = s.p.clone();
      const rig = fx.rigs.get(s.a.key)?.rig;
      // Spawn the visual at the hand socket, but collide all the way from
      // the chest so a thin wall directly in front still stops every shard.
      if (s.age < .057 && rig && s.a.act?.dragon === 7) {
        const palm = rig.arms[0].wrist.getWorldPosition(V()).lerp(rig.arms[1].wrist.getWorldPosition(V()), .5);
        tip.lerp(palm, 1 - sat((s.age - .026) / .031));
      }
      const width = .32 + .081 * Math.sin(s.key * 7.2);
      const length = Math.min(5.6 + 1.8 * Math.sin(s.key), Math.max(0, (s.age - .026) * s.v.length()));
      q.setFromUnitVectors(UP, dir);
      fx.ice.add(tip, width, 1.16, width, s.key % 3 ? 0x8beaff : 0xcdeaff, q);
      fx.glow(tip, 1.54, 0x65f1ff, .87);
      if (length > 0) {
        const mid = tip.clone().addScaledVector(dir, -.5 * length);
        fx.iceWake.add(mid, width * .77, length, width * .77, 0x3bbdff, q.setFromUnitVectors(UP, dir.negate()));
        if (poseDT > 0 && Math.random() < poseDT * 6)
          fx.chunk(mid, V(0, .54, 0), 0xbafdff, .082, .17, 'spark');
      }
      continue;
    }
    if (s.damageKind === 'fireOrb') {
      // Keep all five spheres distinct. A normal rifle trace would leave
      // a bright unbroken line between consecutive shots.
      const age = s.age, core = s.p.clone();
      const rig = fx.rigs.get(s.a.key)?.rig;
      if (age < .031 && rig?.form === 'phoenix') {
        const gem = rig.reactor.getWorldPosition(V());
        if (gem.distanceToSquared(core) < 16) core.lerp(gem, 1 - age / .031);
      }
      const size = 4.09 + .35 * Math.cos(51 * age);
      fx.fireballs.add(core, size, size, 1, new T.Color(.09 + .053 * Math.sin(age * 25), 0, 0), fx.cameraQ);
      fx.glow(core, 4.88, 0xff5208, .91);
      if (poseDT > 0 && Math.random() < poseDT * 75)
        fx.chunk(core, dir.clone().multiplyScalar(-9), 0xff5204, .92, .079, 'flame');
      continue;
    }
    if (s.type === 'bolt') {
      fx.lightPaths.bolt(fx, s, dir, c);
      continue;
    }
    let spot = s.p;
    if (missile) {
      q.setFromUnitVectors(UP, dir);
      const pods = s.port != null && fx.rigs.get(s.a.key)?.pods;
      if (pods) spot = pods.missile(s, dir, q, fx.missiles.mesh.geometry, sim);
      fx.missiles.add(spot, 0.706, 0.714, 0.706, 0xffffff, q);
    }
    const tail = missile ? spot.clone().addScaledVector(dir, -0.77) : s.p;
    fx.beam(
      tail,
      tail.clone().addScaledVector(dir, -Math.min(s.age * s.v.length(), missile ? 6.4 : 12.6)),
      missile ? 0.155 : r,
      c
    );
    fx.glow(spot, r * 9.24, c, 1.14);
    if (missile && dt > 0) fx.chunk(spot, V(), 0xc5cbd2, 0.673, 0.35, 'smoke', -0.3);
  }
}
