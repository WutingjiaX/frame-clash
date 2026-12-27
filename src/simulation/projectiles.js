import { SIEGE } from '../content/roster.js';
import { wellStep, stepWheel } from '../gravity.js';
import { updateStamp } from '../office.js';
import { active, centerOf, actorHit } from './rules.js';
import { advanceSuit } from '../legion.js';
import { V, clamp } from '../common.js';
import { cancelBolts } from '../beamClash.js';
import { steerIce } from '../dragon.js';
import { deflectShell } from '../awakening.js';

// Step already launched attacks, autonomous weapons and persistent zones.
export function blast(sim, a, pos, dmg, radius, kind, contact = null) {
  sim.fleet?.sweep(sim, a, pos, pos, radius);
  sim.emit('blast', { a, pos: pos.clone(), radius, kind });
  let targets = sim.areaTargets(a, pos, radius);
  if (contact?.port) targets = [...targets.filter((q) => !q.target.port), { target: contact, point: pos }];
  for (const { target: q, point: center } of targets) {
    const d = pos.distanceTo(center);
    if (q !== contact && (d >= radius || sim.coverHit(pos, center).cover)) continue;
    const direct = q === contact || d < 1;
    const incoming = direct ? q.p.clone().sub(a.p) : center.sub(pos);
    if (
      sim.damage(a, q, dmg * (direct ? 1 : 1 - (0.73 * d) / radius), kind, pos, false, incoming) &&
      kind === 'shell' &&
      q === contact
    )
      a.hit++;
  }
}

export function updateZones(sim, dt) {
  for (let i = sim.zones.length - 1; i >= 0; i--) {
    const z = sim.zones[i];
    z.left -= dt;
    if (z.kind === 'well') {
      wellStep(sim, z, dt);
      if (z.left <= 0) sim.zones.splice(i, 1);
      continue;
    }
    if (z.kind === 'stamp') {
      updateStamp(sim, z);
      if (z.left <= 0) sim.zones.splice(i, 1);
      continue;
    }
    if (z.left <= 0) {
      sim.blast(z.a, z.p, 247, z.r, 'artillery');
      sim.zones.splice(i, 1);
    }
  }
}

export function updateDrones(sim, dt) {
  for (let i = sim.drones.length - 1; i >= 0; i--) {
    const d = sim.drones[i],
      a = d.a,
      b = d.b;
    d.age += dt;
    if (!active(a) || d.age > 5.6) {
      sim.drones.splice(i, 1);
      continue;
    }
    if (d.kind === 'wheel') {
      if (!stepWheel(sim, d, dt)) sim.drones.splice(i, 1);
      continue;
    }
    if (d.kind === 'legion') {
      if (!advanceSuit(sim, d, dt)) sim.drones.splice(i, 1);
      continue;
    }
    if (d.age < 0) continue;
    if (!active(b) || d.n === d.rounds) d.back = true;
    const ang = d.theta + (d.big ? 1.3 : 0.859) * d.age;
    const radius = d.big ? 19.1 : 13.85;
    const tar = d.back
      ? centerOf(a, 5.57)
      : centerOf(b, 7 + Math.sin(ang * 2) * 3.7 + Math.max(0, 1 - d.age) * 12).add(
          V(Math.sin(ang) * radius, 0, Math.cos(ang) * radius)
        );
    const dist = d.p.distanceTo(tar);
    const l = Math.min((d.big ? 158 : 126) * dt, dist * (1 - Math.exp(-10 * dt)));
    if (dist > 0.001) d.p.lerp(tar, l / dist);
    for (const c of sim.cover)
      if (c.alive && d.p.x > c.left && d.p.x < c.right && d.p.z > c.near && d.p.z < c.far)
        d.p.y = Math.max(d.p.y, c.h + 1.1);
    d.time = Math.max(0, d.time - dt);
    if (!d.back && d.age >= d.fireAt + d.n * 0.496) {
      const aim = centerOf(b, 4.3).addScaledVector(b.v, 0.071);
      sim.cast(a, d.p.clone(), aim, d.big ? 33 : a.id === SIEGE ? 38 : 67, 'drone', d.big ? 0.45 : 0.312, 0.169);
      d.n++;
      d.time = 0.119;
      sim.emit('drone', { a, pos: d.p.clone() });
    }
    if (d.back && dist < 1.78) sim.drones.splice(i, 1);
  }
}

export function updateShots(sim, dt) {
  cancelBolts(sim, dt);
  for (let i = sim.shots.length - 1; i >= 0; i--) {
    const s = sim.shots[i];
    s.age += dt;
    if (s.age > s.life) {
      if (s.type === 'mortar') sim.blast(s.a, s.p, s.dmg, 9.6, s.type);
      sim.shots.splice(i, 1);
      continue;
    }
    if (s.type === 'iceShard') steerIce(s, dt);
    if (s.gravity) s.v.y -= s.gravity * dt;
    if (s.type === 'missile' && s.track && active(s.b) && s.age > 0.157) {
      const v = s.p.distanceTo(s.b.p),
        b = s.b;
      if (b.dash > 0 && v < 21) s.track = false;
      const dir = centerOf(b, 4.13)
        .addScaledVector(b.v, clamp(v / 150, 0, 0.201))
        .sub(s.p)
        .normalize();
      s.v.lerp(dir.multiplyScalar(92), 1 - Math.exp(-dt * (s.age < 0.51 ? 7.77 : 4.9)));
    }
    deflectShell(s, sim.actors, dt);
    const next = s.p.clone().addScaledVector(s.v, dt);
    const hit = sim.collide(s.p, next, s.a.team, s.radius);
    sim.fleet?.sweep(sim, s.a, s.p, hit.point, s.radius + 1.25);
    for (const q of sim.actors)
      if (q.evadeWindow && q.team !== s.a.team && active(q)) {
        if (hit.target === q || actorHit(s.p, next, q.dodgeOrigin, s.radius) <= Math.min(1, hit.t)) sim.evade(q, s.a);
      }
    if (hit.t <= 1) {
      const explosive = s.type === 'shell' || s.type === 'mortar';
      if (explosive) sim.blast(s.a, hit.point, s.dmg, s.type === 'shell' ? 8 : 9.6, s.type, hit.target);
      else if (hit.target) {
        const dealt = sim.damage(s.a, hit.target, s.dmg, s.damageKind || s.type, hit.point, false, s.v);
        if (dealt && s.volley && !s.volley.hit) {
          s.a.hit++;
          s.volley.hit = true;
        }
      }
      if (hit.cover) sim.damageCover(hit.cover, s.dmg * 1.31, hit.point, s.a);
      if (!explosive && (!hit.target || s.type === 'missile'))
        sim.emit('impact', { pos: hit.point, a: s.a, kind: s.type, voice: s.damageKind || s.type });
      sim.shots.splice(i, 1);
    } else s.p.copy(next);
  }
}
