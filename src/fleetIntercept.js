import { PI, V } from './common.js';
import { actorHit } from './simulation/rules.js';
import { fieldHit } from './axiom.js';

const passTime = 2.65;
const reach = 105;

// Interceptors still belong to the patrol. A bounded offset takes them
// across the pilot's path and rejoins the formation with zero relative speed.
export function intercept(fleet, sim, u) {
  if (sim.cd || sim.t < 1.2 || u.run) return null;
  let target = null, best = Infinity;
  for (const a of sim.actors) {
    if (a.team === u.team || a.dead || a.down || a.inv > 0.32 || a.hp <= 0) continue;
    const d = a.p.distanceTo(u.p);
    if (d < 12 || d > reach) continue;
    let count = 0;
    for (const q of fleet.fighters) if (q.run?.key === a.key) count++;
    const score = d + count * 42;
    if (count >= 2 || score >= best) continue;
    target = a;
    best = score;
  }
  if (!target) return null;
  const offset = target.p.clone().sub(u.p);
  // Opposite banks keep the escorts from piling onto the same aim point.
  const bank = V(-offset.z, 0, offset.x).setLength(u.index % 2 ? 13 : -13);
  offset.y += 4.1;
  offset.add(bank).addScaledVector(target.v, 0.35).addScaledVector(u.v, -passTime / 2).clampLength(0, 54);
  u.run = { key: target.key, start: fleet.time, offset };
  u.cool = 0.65;
  return target;
}

export function bankPass(u, time) {
  const phase = (time - u.run.start) / passTime;
  if (phase < 0 || phase >= 1) {
    u.run = null;
    return;
  }
  const bend = Math.sin(phase * PI);
  u.p.addScaledVector(u.run.offset, bend * bend);
  u.v.addScaledVector(u.run.offset, Math.sin(phase * 2 * PI) * PI / passTime);
}

// Test only the new portion of the visible shot. A crossing pilot or
// a deployed field can absorb one salvo. The luminous tail never hits twice.
const start = V(), end = V();
export function crossfire(fleet, sim, r, age) {
  start.lerpVectors(r.from, r.to, r.age / r.travel);
  end.lerpVectors(r.from, r.to, Math.min(1, age / r.travel));
  const width = r.source.ship ? 1.6 : 0.52;
  let first = Infinity, hit;
  for (const a of sim.actors) {
    if (a.team === r.source.team || a.dead || a.down) continue;
    const body = actorHit(start, end, a, width);
    const t = a.field || a.nodes && a.awake ? Math.min(body, fieldHit(a, start, end, width)) : body;
    if (t < first) {
      first = t;
      hit = a;
    }
  }
  if (!hit) return false;
  const pos = start.clone().lerp(end, first);
  // The opposing fleet can provide cover, even when the original target
  // was a ship or a patrolling wingman on the far side of a hull.
  const wall = fleet.collide(r.from, pos, r.source.team, 0.18, { t: Infinity });
  if (wall.target) return false;
  fleet.hitPilot(sim, r, hit, pos);
  return true;
}
