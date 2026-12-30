import { PERFECT } from '../pilotLevels.js';
import { SQUAD } from '../content/modes.js';
import { handlingFor } from '../content/roster.js';
import { centerOf, dist, active, boxHit, actorHit, forward, right, striking, facing } from './rules.js';
import { fieldHit } from '../axiom.js';
import { MARK42, V } from '../common.js';
import { aimError, focusPoint } from '../wear.js';
import { earn } from '../awakening.js';
import { recycle } from '../auxiliary.js';
import { contactPhase } from '../melee.js';

// Lock selection, cover tests, prediction and incoming threat detection.
export function areaTargets(sim, a, pos, radius, center = centerOf) {
  return sim.opponents(a).map((target) => ({ target, point: center(target) }));
}

export function findTarget(sim, a, cycle = false) {
  let choices = sim.opponents(a);
  if (!choices.length) {
    a.target = null;
    return;
  }
  if (cycle) {
    a.target = choices[(choices.indexOf(a.target) + 1) % choices.length];
    sim.emit('lock', { a, target: a.target });
    return;
  }
  let best = Infinity;
  for (const b of choices) {
    const cost =
      dist(a, b) +
      (b.inv > 0.4 ? 43 : 0) +
      (b === a.target ? -14 : 0) +
      (sim.mode === SQUAD &&
      sim.actors.some((friend) => friend.team === a.team && friend !== a && friend.target === b && active(friend))
        ? 21
        : 0);
    if (cost < best) {
      best = cost;
      a.target = b;
    }
  }
}

export function coverHit(sim, from, to, r = 0) {
  let cover = null,
    t = Infinity;
  for (const c of sim.cover)
    if (c.alive) {
      const x = boxHit(from, to, c, r);
      if (x < t) {
        t = x;
        cover = c;
      }
    }
  return { cover, t };
}

export function line(sim, a, b) {
  return !sim.coverHit(centerOf(a, 4.7), centerOf(b, 4.3), 0.16).cover;
}

export function collide(sim, from, to, team, r = 0, pass = false) {
  let { cover, t } = pass ? { cover: null, t: Infinity } : sim.coverHit(from, to, r),
    target = null;
  for (const a of sim.actors)
    if (a.team !== team && active(a)) {
      const u = Math.min(fieldHit(a, from, to, r), actorHit(from, to, a, r));
      if (u < t) {
        target = a;
        t = u;
        cover = null;
      }
    }
  if (!sim.fleet && to.y < 0 && from.y >= 0) {
    const floor = from.y / (from.y - to.y);
    if (floor < t) {
      t = floor;
      target = cover = null;
    }
  }
  return { cover, t, target, point: t <= 1 ? from.clone().lerp(to, t) : to };
}

export function muzzle(sim, a, side = a.gunSide) {
  const reach = handlingFor(a.id).muzzleReach,
    f = forward(a.yaw),
    r = right(a.yaw);
  return centerOf(a, 5.78 + Math.sin(a.pitch) * reach)
    .addScaledVector(f, Math.cos(a.pitch) * reach)
    .addScaledVector(r, -side * (a.id === MARK42 ? 1.06 : 1.58));
}

export function spread(sim, a, b) {
  const err =
    ((a.isPlayer ? 0.072 : [2.42, 1.27, 0.61, 0.072][a.aiLevel ?? sim.combatRank]) + aimError(a, dist(a, b))) *
    (a.st.aptitude?.scatter ?? 1);
  const x = (sim.rand() - 0.5) * err * 2,
    z = (sim.rand() - 0.5) * err * 2;
  return V(x, (sim.rand() - 0.5) * err * 1.55, z);
}

export function aimAt(sim, a, b, from, vel, lead = 1) {
  return sim.aimPoint(a, b, from, vel, lead).sub(from).normalize();
}

export function aimPoint(sim, a, b, from, vel, lead = 1, reach = 0, spread = sim.spread(a, b)) {
  const aim = focusPoint(a, b, b.port ? 4.1 : 4.45),
    diff = a.aiLevel ?? sim.combatRank;
  let predict = b.v.clone();
  predict.y *= b.airborne ? 0.68 : 0.18;
  predict.clampLength(0, 26);
  if (!a.isPlayer) lead *= [0.31, 0.65, 0.89, 1][diff];
  if (b.dash) lead *= 0.24;
  const target = aim.clone();
  for (let n = 0; n < 2; n++)
    target
      .copy(aim)
      .addScaledVector(predict, Math.min(Math.max(0, target.distanceTo(from) - reach) / vel, 0.94) * lead);
  if (!sim.fleet && b.airborne && b.v.y <= 0)
    target.y = Math.max(4.1 + b.ground, target.y - 6 * (dist(a, b) / vel) ** 2);
  return target.add(spread);
}

export function evade(sim, a, attacker) {
  if (!a.evadeWindow || !a.inv || !a.dash) return;
  a.evadeWindow = 0;
  a.riposte = 0.85;
  earn(a, 16);
  a.energy = Math.min(a.st.boost, a.energy + 11);
  a.dashCD = Math.max(0, a.dashCD - 0.12);
  a.cd = Math.min(a.cd, 0.08);
  if (a.rack) recycle(sim, a);
  a.defense.dodges++;
  sim.emit('evade', { a, b: attacker, pos: centerOf(a.dodgeOrigin), to: centerOf(a) });
}

export function incoming(sim, a) {
  if (!active(a) || a.inv || a.fall) return null;
  let next = null;
  const warn = (eta, origin, label) => {
    if (eta > 0 && eta < 0.49 && (!next || eta < next.eta)) next = { eta, origin, label };
  };
  for (const b of sim.actors) {
    if (b.team === a.team || !active(b)) continue;
    const h = b.act;
    if (h?.kind === 'cannon' && !h.tick) {
      const from = sim.muzzle(b),
        end = from.clone().addScaledVector(h.lock.clone().sub(from).normalize(), 218);
      const t = actorHit(from, end, a, 1.1);
      if (t <= 1 && t < sim.coverHit(from, end, 0.55).t) warn(0.735 - h.t, from, '轨道炮');
    } else if (
      striking(b) &&
      !h.connected &&
      h.target === a &&
      dist(a, b) < (h.catch ? b.st.reach + 11 : 9) &&
      facing(b, a) < 1 &&
      sim.line(b, a)
    ) {
      warn(contactPhase(h) * h.len - h.t, b.p, '近战');
    }
  }
  const center = centerOf(a);
  if (sim.armada) {
    for (const r of sim.fleet.rounds) {
      const eta = r.travel - r.age;
      if (r.threat !== a.key || eta > 0.49 || r.source.team === a.team) continue;
      const projected = center.clone().addScaledVector(a.v, eta);
      if (projected.distanceTo(r.to) < (r.source.ship ? 14 : 6)) {
        warn(eta, r.from, r.source.ship ? '舰炮' : '量产机');
      }
    }
  }
  for (const s of sim.shots) {
    if (s.a.team === a.team || (s.type === 'pellet' && a.aiLevel !== PERFECT)) continue;
    const relative = s.v.clone().sub(a.v),
      eta = center.clone().sub(s.p).dot(relative) / Math.max(1, relative.lengthSq());
    if (eta <= 0 || eta > 0.49 || eta > s.life - s.age || (next && eta >= next.eta)) continue;
    const end = s.p.clone().addScaledVector(s.v, eta);
    end.y -= 0.5 * (s.gravity || 0) * eta * eta;
    const target = { p: a.p.clone().addScaledVector(a.v, eta) };
    if (
      actorHit(end, end, target, s.radius + (s.type === 'shell' || s.type === 'mortar' ? 3 : 0.36)) > 1 ||
      sim.coverHit(s.p, end, s.radius).cover
    )
      continue;
    warn(eta, s.p, s.type === 'missile' ? '导弹' : s.type === 'shell' || s.type === 'mortar' ? '炮弹' : '射击');
  }
  return next;
}
