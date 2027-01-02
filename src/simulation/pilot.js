import { zetaStep } from '../zeta/combat.js';
import { tickRate } from './clock.js';
import {
  active,
  dist,
  hori,
  timers,
  bearing,
  striking,
  canAim,
  forward,
  right,
  facing,
  sprintThreshold,
  sprintRefill,
  centerOf,
  canTech,
  nearbyThreat,
  forwardBoost,
  pursue
} from './rules.js';
import { stepAwakening, canPilot } from '../awakening.js';
import { resonate } from '../axiom.js';
import { updateDown } from '../knockdown.js';
import { sat, clamp, gainBurst, wrap, damp } from '../common.js';
import { clearLinks, follow } from '../links.js';
import { contactPhase, meleeFacing } from '../melee.js';
import { supporting } from '../support.js';
import { steer } from '../dynamics.js';
import { dispatchWeapons } from './intent.js';
import { integrate } from './flight.js';

// A step is local to this actor and tick. Earlier decisions may consume input
// before the weapon system and acceleration are evaluated. Never store it.
export function updateActor(sim, a, c, dt) {
  const st = a.st,
    b = a.target,
    hasTarget = active(b);
  // Use the sixth weapon tap for the sword. Preserve the keyboard/touch
  // chord in old replays even if guard is released during input buffering.
  if (st.pt30 && c.block && c.ult) c = { ...c, block: false, ult: false, rail: true };
  const d = hasTarget ? dist(a, b) : 1e4,
    dxy = hasTarget ? hori(a, b) : 1e4;
  const prevReload = a.reload,
    wasAir = a.airborne;
  if (prevReload && a.rack?.code.includes('Q')) a.reload -= 0.35 * dt;
  for (const key of timers) a[key] = Math.max(0, a[key] - dt);
  if (stepAwakening(sim, a, c.awaken, dt)) resonate(a);
  if (a.down) updateDown(sim, a, c);
  if (!a.tech && a.techDown) a.techDown = null;
  a.recoil = sat(a.recoilTime / 0.148);
  a.flash = sat(a.flashTime / 0.113);
  if (prevReload && !a.reload) {
    if (a.desk) a.desk.version = 1;
    a.mag = st.mag;
    sim.emit('reload', { a });
  }
  if (!a.comboWait || a.comboEnemy !== b) {
    a.chain = 0;
    a.comboWait = 0;
  }
  if (!a.strainHold) a.heat = Math.max(0, a.heat - dt * st.strainDecay);
  if (!a.pressureWait) a.pressure = 0;
  if (canPilot(a) && c.block && (a.stun || a.fall)) {
    const window = a.escapeWindow && !a.down ? 0.57 : 0.34;
    a.guardBuffer = clamp(a.stun + 0.075, 0.21, window);
  }
  if (a.string && a.string.until <= sim.t) clearLinks(a);
  const link = follow(a, b, sim.t);
  if(st.zeta)zetaStep(sim,a,dt);
  if (st.zeta || st.sword || st.unicorn || st.dragon) {
    for (const k of ['rail', 'headGun', 'gatling']) a[k] = Math.max(0, (a[k] || 0) - dt);
    if (c.assist) a.fireBuf = 0;
  }
  if (c.fireTap && !((st.zeta || st.sword || (st.dragon && !a.awake)) && c.assist) && !(a.nodes && (c.block || c.assist))) a.fireBuf = link ? 0.26 : 0.14;
  gainBurst(a, dt * (sim.training ? 35 : 1.18));
  if (
    sim.training &&
    (sim.watching || a.isPlayer || sim.dummy === 4) &&
    !sim.cfg.recoveryDrill &&
    sim.cfg.meleeDrill == null &&
    !sim.cfg.driveTest
  ) {
    a.energy = st.boost;
    a.hot = 0;
    a.sub = Math.max(0, a.sub - 2.2 * dt);
    a.ex = Math.max(0, a.ex - 2.2 * dt);
  }
  if (hasTarget) {
    // The camera can keep its lock even while the chassis is still braking into a turn.
    const h = a.act,
      trackingCut = st.sword && h?.over && h.catch && active(h.target) && h.t / h.len < contactPhase(h) - 0.06;
    const error = wrap(bearing(a, trackingCut ? h.target : b) - a.yaw);
    // Passing transversely at high speed is harder to track for every chassis.
    const sightRate =
      Math.abs((b.p.z - a.p.z) * (b.v.x - a.v.x) - (b.p.x - a.p.x) * (b.v.z - a.v.z)) / Math.max(4, dxy * dxy);
    const tracking = clamp(1 - (sightRate - 1.9) * 0.16, 0.52, 1);
    const authority =
      a.stun || a.fall
        ? 0
        : a.dash
          ? 0.32
          : striking(a)
            ? a.act.t / a.act.len < 0.2
              ? 0.44
              : a.act.connected && a.act.t / a.act.len > 0.45
                ? 0.55
                : 0.08
            : a.act?.kind === 'cannon'
              ? 0.15
              : supporting(a)
                ? 1
                : a.act?.kind === 'ult'
                  ? 0.24
                  : a.guard
                    ? 0.56
                    : 1;
    if (trackingCut) {
      // Turn the chassis with its locked target, then commit the edge.
      a.spin = clamp(error * 32, -10, 10);
      a.yaw = wrap(a.yaw + a.spin * dt);
      h.heading = a.yaw;
    } else steer(a, error, authority * tracking, dt);
    const pitch = Math.atan2(b.p.y - a.p.y - 1.22, dxy);
    a.pitch += clamp(pitch - a.pitch, -3.4 * dt, 3.4 * dt);
  } else {
    a.spin = 0;
    a.pitch = damp(a.pitch, 0, 5, dt);
  }
  const aligned = !(a.jammed > sim.t) && hasTarget && canAim(a, b);
  const f = forward(a.yaw),
    r = right(a.yaw);
  const x = c.x || 0,
    z = c.z || 0,
    dir = f.clone().multiplyScalar(z).addScaledVector(r, x).clampLength(0, 1);
  const frame = {
    sim,
    a,
    c,
    dt,
    st,
    b,
    d,
    hasTarget,
    aligned,
    link,
    x,
    z,
    dir,
    f,
    r,
    wasAir,
    locked: false,
    defendCut: false
  };
  queueIntent(frame);
  if (a.act?.kind === 'orbit') {
    sim.orbitStep(a, dt);
    return;
  }
  applyDodge(frame);
  if (dispatchWeapons(frame)) return;
  if (a.act?.kind === 'orbit') {
    sim.orbitStep(a, dt);
    return;
  }
  const act = a.act;
  if (act) sim.updateAction(a, b, act, dt, frame.c);
  integrate(frame, act);
}
function queueIntent({ sim, a, c, dt, st, b, d, hasTarget, dir, x, z }) {
  const tap = c.meleeTap || (c.melee && !a.meleeHeld);
  a.meleeHeld = !!c.melee;
  if (a.bindTime && (a.stun || a.fall || a.dash || a.guard)) a.bindTime = 0;
  // Holding K resumes the regular combo. A deliberate re-press beats that
  // recovery but commits boost, leaving less for the following escape.
  if (
    a.bindTime &&
    tap &&
    canPilot(a) &&
    !c.dash &&
    !c.block &&
    a.sprint >= 0.15 &&
    hasTarget &&
    d < st.reach &&
    facing(a, b) < meleeFacing(a, 0)
  ) {
    a.sprint -= 0.15;
    a.bindTime = a.recovery = 0;
    sim.slash(a, b, d, c, 0, 'rebound');
  }
  // A held input is read live at every link, never copied to a future swing.
  // Explicit taps queue within this string, plus a late re-tap on the finisher.
  else if (tap && canPilot(a) && (a.act?.kind === 'slash' || a.act?.assault)) {
    const h = a.act;
    if (!h.over && !h.blocked && h.target === b) {
      const limit = h.assault || h.knife ? 1 : h.heavy ? Number(h.t / h.len >= 0.55) : (h.series || st.melee).length - h.step - 1;
      h.queued = Math.min((h.queued || 0) + 1, limit);
    }
  } else if (tap && (!a.act || a.act.kind === 'orbit' || (striking(a) && a.act.t / a.act.len > 0.24))) {
    // A heavy chassis needs time to turn back after a lateral dodge.
    a.meleeBuf = a.riposte ? Math.min(a.riposte, 0.57) : 0.26;
  }
  if (a.riposte && (c.fire || c.fireTap || c.block || c.ex || c.sub || c.ult || (st.pt30 && c.rail))) a.meleeBuf = 0;
  // A held button never repeats a dash, a perfect dodge or an emergency escape.
  a.sprinting = false;
  if (c.dashHeld) {
    if (!a.dashHold) {
      a.sprintX = 0;
      a.sprintZ = 1;
    }
    a.dashHold = Math.min(sprintThreshold, a.dashHold + dt);
    // Keep the last stick direction during a hold, including a neutral retreat.
    if (dir.lengthSq() > 0.08) {
      a.sprintX = x;
      a.sprintZ = z;
    }
  } else {
    a.dashHold = 0;
    a.sprint += (dt / sprintRefill) * (a.rack?.code.includes('P') ? 1.3 : 1);
    if (a.sprint > 1 - 1e-8) a.sprint = 1;
  }
}
function applyDodge(frame) {
  const { sim, a, st, x, z, hasTarget, b, d, dir, f, r } = frame;
  let { c } = frame;
  if (canPilot(a)) {
    // A buffered shield command must never become a bazooka or funnel
    // attack when the player releases guard during hitstun.
    const shieldCommand = a.nodes && c.block && (c.ex || c.sub || c.fire);
    if (shieldCommand && (a.request === 'ex' || a.request === 'sub')) a.request = '';
    // Save the chord as a weapon, even when both keys are released during hitstop.
    const chord = (st.sword || (st.dragon && !a.awake)) && c.assist && (c.fire || c.fireTap) && !a.gatling;
    const queue =
      c.dash && (!a.down || a.launch)
        ? 'dash'
        : st.pt30 && c.rail
          ? 'rail'
          : c.ult
            ? 'ult'
            : st.zeta && c.assist && (c.sub || c.meleeTap || c.fireTap)
            ? (c.sub?'wire':c.meleeTap?'confuse':'bayonet')
            : chord
              ? (st.sword ? 'knife' : 'iceFan')
              : c.rail && (st.zeta || st.sf || st.sword || st.unicorn || st.dragon)
                ? 'rail'
                : shieldCommand
                  ? ''
                  : c.ex
                    ? 'ex'
                    : c.sub
                      ? 'sub'
                      : '';
    if (queue) {
      a.request = queue;
      a.inputGrace = queue === 'dash' ? (a.stun || a.fall ? 0.32 : 0.134) : st.sword && striking(a) ? 0.39 : 0.283;
      if (queue === 'dash') {
        a.dashX = x;
        a.dashZ = z;
      }
    }
    // The last sword stroke passes through the target. Keep a charged
    // cannon tap until the chassis turns back, without snapping its yaw.
    if (a.request === 'ult' && st.pt30 && a.gauge >= 99.99 && sim.t < a.cutTurnUntil) {
      a.inputGrace = Math.max(a.inputGrace, a.cutTurnUntil - sim.t);
    }
    if (!a.inputGrace) a.request = '';
    if (a.request === 'iceFan' && a.awake) a.request = '';
    if (st.zeta && ['wire','confuse','bayonet'].includes(a.request)) {
      c={...c,assist:true,sub:a.request==='wire',melee:a.request==='confuse',fire:a.request==='bayonet'};
    } else if (a.request === 'knife' || a.request === 'iceFan') {
      if (c.block || !hasTarget || a.gatling) a.request = '';
      else {
        c = { ...c, assist: true, fire: true };
        a.fireBuf = 0;
      }
    } else if (a.request) c = { ...c, [a.request]: true };
  }
  if (
    a.pursueTime &&
    (!hasTarget ||
      a.comboEnemy !== b ||
      !b.launch ||
      b.tech ||
      b.down ||
      b.retreat ||
      a.down ||
      a.stun ||
      a.fall ||
      a.dash ||
      (a.act && a.act.style !== 'lift'))
  )
    a.pursueTime = 0;
  if (
    a.pursueTime &&
    c.dash &&
    canPilot(a) &&
    a.sprint >= 0.2 &&
    !c.block &&
    Math.abs(x) < 0.5 &&
    d < Math.min(st.reach, 23) &&
    facing(a, b) < 0.65 &&
    sim.line(a, b) &&
    !a.pursuitLock
  ) {
    a.request = '';
    a.pursueTime = 0;
    a.sprint -= 0.2;
    c = { ...c, dash: false };
    sim.slash(a, b, d, c, 0, 'pursuit');
    sim.emit('pursue', { a, b, pos: centerOf(a) });
  }
  const emergency = canPilot(a) && !a.impulseHold && a.escapeWindow > 0 && !a.escapeCD && !a.act && !a.dash;
  if (c.dash && !a.techDelay) {
    if (canPilot(a) && canTech(a) && Math.hypot(a.dashX, a.dashZ) > 0.28) sim.airTech(a);
    else if (emergency) sim.startRetreat(a, a.meleeSource, a.dashX, true);
  }
  const locked = a.stun > 0 || a.fall > 0 || a.dead;
  // A normal cut gives shield and dodge eleven ticks of priority over
  // weapons. Only a successful defense ends the remaining hitstun.
  const defendCut =
    a.stun > 0 &&
    a.stun <= 11 / tickRate &&
    a.escapeWindow > 0 &&
    !a.impulseHold &&
    !a.broken &&
    !a.launch &&
    !a.fall &&
    !a.act &&
    !a.dash;
  const canDash =
    (!locked || defendCut) &&
    !a.dash &&
    !a.dashCD &&
    a.energy >= 19 &&
    !a.hot &&
    (!a.act ||
      (striking(a) &&
        a.act.t / a.act.len > (a.act.connected && !a.act.blocked ? 0.47 : a.act.blocked ? 0.94 : 0.69)));
  if (c.dash && canDash) a.stun = 0;
  if (c.dash && canDash && canPilot(a)) {
    const near = nearbyThreat(a, sim.actors);
    const neutral = Math.hypot(a.dashX, a.dashZ) < 0.28;
    if (near && (a.dashZ < -0.48 || (neutral && dist(a, near) <= 12))) sim.startRetreat(a, near, a.dashX, false);
  }
  if (c.dash && canDash && !a.retreat) {
    if (canPilot(a) && dir.lengthSq() < 0.08) dir.copy(f).multiplyScalar(a.dashZ).addScaledVector(r, a.dashX);
    a.request = '';
    a.dash = st.dashTime;
    a.dashCD = st.dashCD * (a.overdrive ? 0.5 : 1);
    a.ddir.copy(dir.lengthSq() > 0.08 ? dir : f).normalize();
    a.dashYaw = a.yaw;
    a.lockRush = !!hasTarget && forwardBoost(canPilot(a) ? a.dashX : x, canPilot(a) ? a.dashZ : z);
    if (a.lockRush && !c.up && !c.down) pursue(a, b, a.ddir, 1).normalize();
    a.dodgeOrigin = { p: a.p.clone(), fall: 0 };
    a.evadeWindow = a.inv > 0 ? 0 : st.cancel;
    a.inv = Math.max(a.inv, st.cancel);
    a.energy -= 19;
    a.regenWait = 0.481;
    a.act = null;
    a.meleeBuf = 0;
    a.guard = false;
    clearLinks(a);
    a.recovery = 0;
    a.chain = a.comboWait = 0;
    sim.emit('dash', { a, pos: centerOf(a, 3.54), dir: a.ddir.clone() });
  }
  frame.c = c;
  frame.locked = locked;
  frame.defendCut = defendCut;
}
