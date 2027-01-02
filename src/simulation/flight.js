import { RAPTOR, handlingFor } from '../content/roster.js';
import {
  sprintThreshold,
  sprintDuration,
  forwardBoost,
  pursue,
  forward,
  right,
  retreatTime,
  centerOf,
  active,
  hori,
  bearing
} from './rules.js';
import { propulsion, broken as failed, LEGS } from '../wear.js';
import { CEILING } from '../layout.js';
import { damp, clamp, wrap } from '../common.js';
import { vertical, drive, loadLanding } from '../dynamics.js';
import { gravity, wakeVelocity, inFlight, touchDown } from '../knockdown.js';
import { contactPhase } from '../melee.js';

// Integrate movement after the action has updated pose and thrust.
export function integrate(frame, act) {
  const { sim, a, locked, dt, st, dir, f, r, c, x, z, hasTarget, b, wasAir } = frame;
  const strike = a.act && (a.act.kind === 'slash' || a.act.kind === 'thrust');
  // The backpack arm works while the pilot keeps strafing and flying.
  const bracing = a.act && a.act.kind !== 'bazooka' && !(a.wr && a.act.z==='dorsal');
  if (a.dashHold >= sprintThreshold && a.sprint > 0 && !locked && !a.dash && !bracing && !a.guard && !a.recovery) {
    a.sprinting = true;
    a.sprint -=
      (dt *
        propulsion(a) *
        (a.wr ? .68 : st.unicorn && a.awake ? .7 : st.sf || st.sword ? (a.awake ? 0.6 : a.wings ? 0.8 : 1) : a.awake && a.id === RAPTOR ? 0.5 : 1)) /
      sprintDuration;
    if (a.sprint < 1e-8) a.sprint = 0;
    dir.copy(f).multiplyScalar(a.sprintZ).addScaledVector(r, a.sprintX).normalize();
  }
  const jump = !!(c.up && !locked && !a.hot && a.energy > 1 && !a.guard && !bracing && a.p.y < CEILING - 0.09);
  const following = !!c.dashHeld && forwardBoost(x, z);
  if (
    a.crossTime &&
    (!hasTarget ||
      a.crossTarget !== b.key ||
      locked ||
      a.act ||
      c.up ||
      c.down ||
      a.guard ||
      !(a.dash || (a.sprinting && following)))
  )
    a.crossTime = 0;
  const guided =
    !a.crossTime &&
    !!hasTarget &&
    !locked &&
    !a.tech &&
    !a.retreat &&
    !c.up &&
    !c.down &&
    (a.dash > 0 ? a.lockRush || following : a.sprinting && following);
  const mobility =
    st.zeta ? (a.awake?1.2:1)*(a.wr?(a.dash||a.sprinting?1.35:1.45):1) : st.unicorn && a.awake ? 1.35 : st.dragon && a.awake
      ? 1.14
      : st.sf && a.awake
        ? 1.25
        : a.nodes && a.awake
          ? 1.16
          : a.awake && a.id === RAPTOR
            ? 1.22
            : a.fatigue
              ? 0.78
              : 1;
  const boostSpeed =
    mobility *
    (st.sf && a.wings && !a.awake ? 1.2 : 1) *
    (a.dash ? st.dash * (1.47 - 0.95 * (1 - a.dash / st.dashTime)) : st.speed * 2.12);
  const goal = dir.clone();
  a.closing = !!guided && !a.act && !a.guard;
  if (a.crossTime) {
    a.v.y = damp(a.v.y, 0, 24, dt);
  } else if (guided) {
    // Use a single 3D speed budget and the same boost curve as a flat dash.
    pursue(a, b, goal, boostSpeed);
    if (a.dash) {
      a.ddir.copy(goal).normalize();
      a.v.y = damp(a.v.y, goal.y, 104, dt);
    } else vertical(a, goal.y, dt);
    if (!wasAir && goal.y > 0) sim.emit('launch', { a, pos: a.p.clone() });
  } else if ((sim.fleet || a.wr) && !strike) {
    const down = c.down && !locked && !bracing && !a.guard && a.p.y > 0;
    if (locked) a.v.y = damp(a.v.y, 0, 3.7, dt);
    else vertical(a, jump ? 36 : down ? -36 : 0, dt, !jump && !down);
    if (jump) {
      a.energy -= dt * 15 * propulsion(a);
      a.regenWait = 0.28;
    }
  } else if (jump) {
    if (!wasAir && a.v.y <= 0) {
      a.v.y = st.speed * 0.67 + 8;
      sim.emit('launch', { a, pos: a.p.clone() });
    }
    vertical(a, st.speed * 0.78 + 16, dt);
    a.energy -= dt * 27 * propulsion(a);
    a.regenWait = 0.41;
  } else if (!strike) {
    if (c.down && !locked && !bracing) vertical(a, -59, dt);
    else if ((a.dash || bracing || a.guard) && !locked) a.v.y = damp(a.v.y, 0, 21, dt);
    else if (a.airborne || a.v.y > 0.01) a.v.y = Math.max(a.down ? -59 : -31, a.v.y - (a.down ? gravity : 53) * dt);
    else a.v.y = 0;
  }
  a.rising = jump || (guided && goal.y > 0);
  if (!guided)
    goal.multiplyScalar(mobility * st.speed * (a.guard ? 0.36 : bracing ? 0.24 : 1) * (a.airborne ? 1.13 : 1));
  let ease = st.drive * (wasAir ? 0.71 : 1);
  const stopping = a.speed > st.speed * 0.74 && dir.lengthSq() < 0.01;
  if (!locked && !strike && !a.dash && !a.brake && !a.airborne && stopping) {
    a.brake = 0.17;
    sim.emit('brake', { a, pos: a.p.clone(), dir: a.v.clone().normalize() });
  }
  if (stopping) ease = st.drive * (wasAir ? 0.45 : 0.68);
  if (a.v.dot(goal) < 0) ease = st.drive * 1.25;
  if (locked) {
    goal.setScalar(0);
    ease = 8;
    if (a.down?.move) {
      wakeVelocity(a, goal);
      ease = 49;
    }
  } else if (a.crossTime) {
    // Reciprocal right slips, driven through the normal collision solver.
    const slip = clamp((a.crossTime - 0.155) * 12, 0, 1);
    goal
      .copy(forward(a.crossHeading))
      .addScaledVector(right(a.crossHeading), slip * 0.52)
      .normalize()
      .multiplyScalar(Math.max(68, boostSpeed));
    ease = 76;
  } else if (a.retreat > 0) {
    const u = 1 - a.retreat / retreatTime;
    goal.copy(a.ddir).multiplyScalar(handlingFor(a.id).retreatSpeed * (1.43 - 0.86 * u));
    ease = 104;
  } else if (a.tech > 0) {
    goal.copy(a.ddir).multiplyScalar(st.dash * 0.81);
    ease = 78;
  } else if (a.dash > 0 || a.sprinting) {
    if (!guided) goal.copy(a.dash ? a.ddir : dir).multiplyScalar(boostSpeed);
    ease = a.dash ? 104 : st.drive * 0.65;
  } else if (strike) {
    ease = meleeDrive(frame, goal);
  }
  if (a.act?.kind === 'gravity' && a.act.t < 0.45 && !a.fall) {
    goal.addScaledVector(r, (a.orbitSide || 1) * 24);
    ease = 31;
  }
  if (
    strike &&
    a.act.over &&
    a.act.heavy &&
    !st.sword &&
    a.act.connected &&
    !a.act.blocked &&
    a.act.t / a.act.len < 0.88
  ) {
    // Carry the crossing cut beyond the target even through its landing skid.
    const u = a.act.t / a.act.len - contactPhase(a.act);
    // Break out past the flank instead of tunnelling through the body.
    goal
      .copy(forward(a.act.heading))
      .multiplyScalar(u < 0.123 ? 111 : 157)
      .addScaledVector(right(a.act.heading), u < 0.138 ? 101 : u < 0.26 ? 0 : -47);
    ease = 69;
  }
  if (act?.support) {
    // Hold the launch position through the last release tick, even when
    // updateAction has just cleared a.act. The cannon itself absorbs recoil.
    goal.setScalar(0);
    a.v.setScalar(0);
    a.kick.setScalar(0);
  }
  if (failed(a, LEGS) && !a.airborne && !a.dash && !strike) goal.multiplyScalar(0.84);
  drive(a, goal, dt, ease, locked, strike, !!sim.fleet || guided);
  if (!a.regenWait && !a.dash && !jump && !a.guard) a.energy += dt * (sim.fleet ? 30 : a.airborne ? 6 : 37);
  if (a.energy < 0.05 && !a.hot) {
    a.hot = 1.31;
    a.regenWait = 0.43;
    sim.emit('empty', { a });
  }
  a.energy = clamp(a.energy, 0, st.boost);
  if (a.act?.velocity?.isVector3 && (a.act.rx != null || a.act.z) && !locked) a.v.copy(a.act.velocity);
  const p = a.p,
    prev = p.clone(),
    fallV = a.v.y + a.kick.y;
  p.addScaledVector(a.v, dt).addScaledVector(a.kick, dt);
  a.kick.multiplyScalar(Math.exp(-dt * 6.57));
  p.y = Math.min(CEILING, p.y);
  if (p.y === CEILING && a.v.y > 0) a.v.y = 0;
  sim.constrain(a, prev, dt);
  if (sim.fleet) {
    if (p.y <= 0) {
      p.y = 0;
      a.v.y = Math.max(0, a.v.y);
      a.kick.y = Math.max(0, a.kick.y);
    }
    a.airborne = true;
  } else if (p.y <= a.ground + 0.004) {
    p.y = a.ground;
    if (wasAir && inFlight(a) && fallV < 0) {
      touchDown(sim, a, -fallV);
    } else if (wasAir && fallV < -6) {
      loadLanding(a, -fallV);
      sim.emit('landing', { a, pos: p.clone(), speed: -fallV });
    }
    a.v.y = Math.max(0, a.v.y);
    a.kick.y = Math.max(0, a.kick.y);
    a.airborne = false;
  } else a.airborne = true;
  a.alt = p.y - a.ground;
  a.speed = Math.hypot(a.v.x, a.v.z);
  if (!sim.fleet) {
    const speed = a.v.length();
    if (speed < 41) a.sonic = false;
    if (!a.sonic && speed > 83 && (a.dash || strike || a.sprinting)) {
      a.sonic = true;
      sim.emit('pressureWave', { a, pos: centerOf(a), dir: a.v.clone().normalize() });
    }
  }
  a.strafe = clamp(a.v.dot(r) / st.speed, -1, 1);
  a.forward = clamp(a.v.dot(f) / st.speed, -1, 1);
}
function meleeDrive({ sim, a, dir, st, dt, r }, goal) {
  const tar = a.act.target;
  const u = a.act.t / a.act.len;
  goal.set(0, 0, 0);
  let ease = 54;
  if (a.act.connected && u > 0.51) {
    // A short skating follow-through keeps the feet moving between cuts.
    goal.copy(dir).multiplyScalar(st.speed * (a.act.heavy ? 0.22 : 0.52));
  }
  if (!active(tar)) {
    goal.copy(dir).multiplyScalar(st.speed * 0.62);
  } else if (st.sword && a.act.over) {
    const h = a.act;
    if (h.catch && !tar.down && (h.chaseLeft || (!tar.retreat && !tar.tech)) && u < contactPhase(h) - 0.06) {
      // Match the target's velocity at blade distance, including altitude.
      // Lead from the live bearing, never by relocating either body.
      const gap = h.form ? 6.25 : 5.25;
      const heading = hori(a, tar) > 0.1 ? bearing(a, tar) : a.yaw;
      goal.subVectors(tar.p, a.p).addScaledVector(forward(heading), -gap).multiplyScalar(24);
      if (tar.v) goal.add(tar.v);
      goal.clampLength(0, 194);
    }
    a.v.y = damp(a.v.y, goal.y, 54, dt);
  } else {
    const toward = tar.p.clone().sub(a.p),
      distance = toward.length();
    const fast = a.act.kind === 'thrust';
    const error = wrap(bearing(a, tar) - a.act.heading);
    const vcap = a.act.assault ? 176 : fast ? 156 : a.act.velocity || 95;
    // Brake at the weapon's cutting distance. Closing all the way
    // to the hull puts the hand, instead of the edge, inside it.
    const stop = a.act.spin ? 8.3 : a.act.knife ? 4.95 : a.act.assault ? 7.38 : a.act.form ? 6.25 : 4.6;
    const until = a.act.spin ? 0.24 : a.act.knife ? contactPhase(a.act) : 0.5;
    if (
      u < until &&
      distance > stop + 0.28 &&
      a.act.catch &&
      !tar.retreat &&
      !tar.down &&
      Math.abs(error) < (a.act.step ? 0.96 : 0.85)
    ) {
      // Commit to the approach line. A sidestep can beat the swing.
      const horizontal = Math.hypot(toward.x, toward.z);
      const commit = a.act.assault && !a.act.step && u < 0.24 && !tar.dash;
      const limit = commit ? 0.29 : fast || tar.dash ? 0.14 : a.act.step ? 0.32 : 0.22;
      const steer = a.act.heading + clamp(error, -limit, limit);
      toward.set(Math.sin(steer) * horizontal, toward.y, Math.cos(steer) * horizontal).normalize();
      const v = Math.min(vcap, Math.max(0, (distance - stop) * 26));
      goal.copy(toward).multiplyScalar(v);
      if (a.act.style === 'flank' && u < 0.22) {
        goal.addScaledVector(r, a.act.side * (u < 0.05 ? 14 : -5));
        a.inv = Math.max(a.inv, 0.032);
      }
      a.v.y = damp(a.v.y, goal.y, 54, dt);
    } else {
      if (a.act.catch || sim.fleet) a.v.y = damp(a.v.y, 0, 38, dt);
      // Out of thrust range, let the pilot step freely. A missed
      // swing must never pull the user back after a successful escape.
      if (!a.act.catch && !a.act.connected) goal.copy(dir).multiplyScalar(st.speed * (u < 0.5 ? 0.52 : 0.78));
    }
  }
  // Follow an already launched opponent down during the long windup.
  // Never move the victim, or magnetize a whiff to a fresh target.
  if (
    st.sword &&
    a.act.catch &&
    active(tar) &&
    tar.impulseHold &&
    tar.meleeSource === a &&
    !tar.tech &&
    !tar.retreat &&
    !tar.down &&
    tar.v.y < 0 &&
    u < contactPhase(a.act) &&
    a.p.y > tar.p.y
  ) {
    a.v.y = damp(a.v.y, clamp(tar.v.y + (tar.p.y - a.p.y) * 12, -48, 0), 52, dt);
  } else if (a.act.pursuit && u < 0.56 && active(tar) && !tar.tech && !tar.retreat && !tar.down) {
    a.v.y = damp(a.v.y, clamp(tar.v.y + (tar.p.y - a.p.y) * 15, -19, 48), 49, dt);
  }
  if (!a.act.catch || !active(tar)) {
    // An endless series of missed cuts must not grant free hover.
    if (!sim.fleet && a.airborne) a.v.y = Math.max(-31, a.v.y - 53 * dt);
    else if (!active(tar)) a.v.y = damp(a.v.y, 0, 38, dt);
  }
  return ease;
}
