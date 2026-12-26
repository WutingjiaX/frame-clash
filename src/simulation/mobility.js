import { MARK42 } from '../content/roster.js';
import {
  active,
  bearing,
  forward,
  right,
  dist,
  boxHit,
  escapeCooldown,
  retreatTime,
  striking,
  centerOf,
  techCost,
  hori,
  facing
} from './rules.js';
import { PI, clamp } from '../common.js';
import { EDGE } from '../layout.js';
import { clearLinks } from '../links.js';
import { sweepCover, resolvePair } from '../collision.js';
import { lastPosition } from '../dynamics.js';

// Disengagement, aerial recovery and pairwise contact resolution.
export function retreatDirection(sim, a, threat, side) {
  const yaw = active(threat) ? bearing(a, threat) : a.yaw;
  const away = forward(yaw).negate(),
    lateral = right(yaw);
  const enemies = sim.actors.filter((q) => active(q) && q.team !== a.team && dist(a, q) < 34);
  const prefer = Math.sign(side) || 1;
  let best = away,
    bestScore = -Infinity;
  for (const offset of [0, 0.42, -0.42, 0.83, -0.83, 1.25, -1.25, PI / 2, -PI / 2, 1.98, -1.98, 2.42, -2.42, PI]) {
    const angle = prefer * offset;
    const dir = away.clone().multiplyScalar(Math.cos(angle)).addScaledVector(lateral, Math.sin(angle));
    const end = a.p.clone().addScaledVector(dir, 32);
    let clear = 1;
    for (const k of ['x', 'z'])
      if (Math.abs(end[k]) > EDGE) clear = Math.min(clear, (Math.sign(end[k]) * EDGE - a.p[k]) / (32 * dir[k]));
    for (const c of sim.cover) if (c.alive && a.p.y < c.h + 0.04) clear = Math.min(clear, boxHit(a.p, end, c, 1.639));
    end.lerpVectors(a.p, end, clear);
    let gap = 48;
    for (const q of enemies) {
      const delta = q.p.clone().sub(a.p);
      if (delta.addScaledVector(dir, -clamp(delta.dot(dir), 0, 32 * clear)).length() < 4.19) clear = 0;
      gap = Math.min(gap, end.distanceTo(q.p));
    }
    const score = 32 * clear + gap * 0.69 + 7 * Math.cos(angle - 0.79 * side);
    // Mirrored paths often tie under a straight knockback. Keep scan
    // order across engines even when the two distances differ by one ulp.
    if (score > bestScore + 1e-8) {
      bestScore = score;
      best = dir;
    }
  }
  return best;
}

export function startRetreat(sim, a, threat, side, emergency) {
  clearLinks(a);
  if (emergency) {
    a.escapeCD = escapeCooldown;
    a.down = null;
    a.launch = a.techDelay = a.guardBuffer = a.stun = a.broken = a.fall = a.reaction = a.counter = a.riposte = 0;
    a.kick.setScalar(0);
    a.inv = 0.22;
    a.evadeWindow = 0;
  } else {
    a.energy -= 19;
    a.evadeWindow = a.inv ? 0 : a.st.cancel;
    a.dodgeOrigin = { p: a.p.clone(), fall: 0 };
    a.inv = Math.max(a.inv, a.st.cancel);
  }
  a.escapeWindow = 0;
  a.request = '';
  a.meleeBuf = a.recovery = a.chain = a.comboWait = 0;
  a.act = null;
  a.guard = false;
  a.brake = 0;
  a.retreat = a.dash = retreatTime;
  a.dashCD = Math.max(a.dashCD, emergency ? 0.45 : 0.61 * (a.overdrive ? 0.6 : 1));
  a.regenWait = Math.max(0.48, a.regenWait);
  a.ddir.copy(sim.retreatDirection(a, threat, side));
  if (a.dashHold) {
    a.sprintX = a.ddir.dot(right(a.yaw));
    a.sprintZ = a.ddir.dot(forward(a.yaw));
  }
  // Break the lunge's homing, without cancelling an already committed swing.
  for (const q of sim.actors) if (striking(q) && q.act.target === a) q.act.catch = false;
  sim.emit('dash', { a, pos: centerOf(a, 3.54), dir: a.ddir.clone(), retreat: true, emergency });
}

export function airTech(sim, a) {
  clearLinks(a);
  const dir = forward(a.yaw).multiplyScalar(a.dashZ).addScaledVector(right(a.yaw), a.dashX).normalize();
  a.energy -= techCost;
  a.regenWait = 0.44;
  a.techFromFall = a.fall;
  a.techDown = a.down;
  a.down = null;
  a.launch = a.techDelay = a.stun = a.fall = a.broken = a.reaction = a.guardBuffer = 0;
  a.strainGrace = 0.21;
  a.escapeWindow = a.meleeBuf = a.recovery = a.evadeWindow = a.counter = a.riposte = 0;
  a.request = '';
  a.kick.setScalar(0);
  a.v.y = sim.fleet ? 0 : 3.2;
  a.dash = a.tech = a.techDuration = a.id === MARK42 ? 0.145 : 0.17;
  a.ddir.copy(dir);
  a.techSide = Math.sign(a.dashX) || Math.sign(a.dashZ) || 1;
  a.dashCD = Math.max(0.39, a.dashCD);
  a.inv = 0.18;
  for (const q of sim.actors) if (striking(q) && q.act.target === a) q.act.catch = false;
  sim.emit('dash', { a, pos: centerOf(a, 3.6), dir, tech: true });
}

export function constrain(sim, a, prev = a.p) {
  sweepCover(a, prev, sim.cover);
}

export function separate(sim) {
  const u = sim.actors;
  for (let i = 0; i < u.length; i++)
    for (let j = i + 1; j < u.length; j++) {
      const a = u[i],
        b = u[j];
      if (!active(a) || !active(b)) continue;
      resolvePair(sim, a, b);
      if (a.target !== b || b.target !== a || a.team === b.team || a.hitStop || b.hitStop) continue;
      const gap = hori(a, b);
      if (
        a.crossTime &&
        b.crossTime &&
        !a.crossCam &&
        !b.crossCam &&
        gap < 14 &&
        forward(a.crossHeading).dot(b.p.clone().sub(a.p)) < 0
      ) {
        a.crossCam = b.crossCam = 0.38;
        sim.emit('cross', { a, b, pos: centerOf(a).lerp(centerOf(b), 0.5) });
      }
      // A single diagonal boost can also skim past a stationary lock.
      // Observe the actual swept positions without steering either pilot.
      if (!a.crossCD && !b.crossCD && gap < 12.5 && Math.abs(a.p.y - b.p.y) < 4) {
        for (const runner of [a, b]) {
          const foe = runner.target;
          if (
            !runner.dash ||
            runner.lockRush ||
            runner.retreat ||
            runner.tech ||
            runner.speed < 55 ||
            facing(runner, foe) < 1.1 ||
            !sim.line(runner, foe)
          )
            continue;
          const dir = forward(runner.dashYaw);
          if (runner.ddir.dot(dir) < 0.36) continue;
          if (lastPosition(foe).dot(dir) <= lastPosition(runner).dot(dir) || foe.p.dot(dir) > runner.p.dot(dir))
            continue;
          runner.crossHeading = runner.dashYaw;
          foe.crossHeading = runner.crossHeading + Math.PI;
          a.crossCam = b.crossCam = 0.38;
          a.crossCD = b.crossCD = 1.4;
          sim.emit('cross', { a: runner, b: foe, pos: centerOf(a).lerp(centerOf(b), 0.5) });
          break;
        }
      }
      if (
        !a.closing ||
        !b.closing ||
        a.crossCD ||
        b.crossCD ||
        gap < 7 ||
        gap > 18 ||
        Math.abs(a.p.y - b.p.y) > 4 ||
        facing(a, b) > 0.52 ||
        facing(b, a) > 0.52 ||
        forward(a.yaw).dot(a.v) < 30 ||
        forward(b.yaw).dot(b.v) < 30 ||
        !sim.line(a, b)
      )
        continue;
      for (const actor of [a, b]) {
        actor.crossTime = 0.246;
        actor.crossCD = 1.4;
        actor.crossHeading = bearing(actor, actor.target);
        actor.crossTarget = actor.target.key;
      }
    }
}
