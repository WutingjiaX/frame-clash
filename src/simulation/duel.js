import { rxDuel } from './rxTactics.js';
import { MARK42, RAPTOR, RANGER, XFRAME } from '../content/roster.js';
import { EDGE } from '../layout.js';
import { clamp } from '../common.js';
import { actorHit, canAim, centerOf, facing, right, striking } from './rules.js';
import { spinWindow } from '../impulseForm.js';
import { contactPhase } from '../melee.js';
import { wheelPoint } from '../gravity.js';
import { nodeDelay } from '../axiom.js';
import { tickSeconds as dt } from './clock.js';

// A duel has a single opponent, but their detached weapons still shoot
// independently, even while the pilot is stunned or facing away.
function readDuel(s, a, b, c, pulse) {
  const at = centerOf(a);
  let danger = null;
  function warn(p, eta, flank = false) {
    if (eta > 0.5 || eta < -dt) return;
    if (!danger || eta < danger.eta || (flank && eta < dt && !danger.flank)) danger = { p, eta, flank };
  }
  for (const q of s.shots) {
    if (q.a === a || q.a.team === a.team) continue;
    const v = q.v.clone().sub(a.v);
    const speed = v.length();
    const delta = at.clone().sub(q.p);
    const t = delta.dot(v) / Math.max(1, speed * speed);
    const splash = q.type === 'mortar' || q.type === 'shell';
    if (splash && q.age + 0.05 >= q.life && delta.lengthSq() < 180) warn(q.p, q.life - q.age, true);
    if (splash && delta.lengthSq() < 100) {
      const hit = s.collide(q.p, q.p.clone().addScaledVector(q.v, dt * 1.4), q.a.team, q.radius);
      if (hit.t <= 1) warn(hit.target === a ? b.p : hit.point, 0, hit.target !== a);
    }
    if (t < -0.01 || t > 0.53) continue;
    const miss = delta.addScaledVector(v, -t).length();
    if (miss < (splash ? 12 : 6) + q.radius) {
      const eta = Math.max(0, t - (4.7 + q.radius) / Math.max(1, speed));
      if (q.type !== 'mortar' || miss < 5) warn(splash ? b.p : at.clone().sub(q.v), eta);
    }
  }
  for (const d of s.drones) {
    if (d.a !== b || d.back) continue;
    if (d.kind === 'wheel') {
      if (!d.hit && d.travel && !d.struck[d.n] && at.distanceToSquared(d.p) < 144) {
        const next = d.p.clone();
        wheelPoint(d, d.travel + dt, next);
        if (actorHit(d.p, next, a, 1.95) <= 1) warn(at.clone().add(d.p).sub(next), 0);
      }
    } else if (d.kind === 'legion') {
      if (d.n < 2) warn(d.p, 1.02 + 0.57 * d.n - d.age);
      if (d.dive && !d.struck && at.distanceToSquared(d.p) < 121) warn(d.p, 0);
    } else if (d.n < d.rounds) warn(d.p, d.fireAt + d.n * 0.496 - d.age);
  }
  const hijacked = b.jackKey === a.key && s.t < b.jackUntil;
  if (!hijacked && b.nodes) for (const n of b.nodes) if (n.state === 'hunt') warn(n.p, nodeDelay(n, s.t));
  if (!hijacked && b.pods && b.wings > 0.45 && !b.fullBurst)
    for (const p of b.pods) warn(p.p, c.sub && b.wings < 9.42 ? 0 : Math.max(0, p.clock) / (b.awake ? 1.4 : 1));
  for (const z of s.zones) if (z.a === b && z.p && at.distanceTo(z.p) < z.r + 4) warn(z.p, z.left, true);
  const h = b.act,
    d = a.p.distanceTo(b.p);
  if (h) {
    if (striking(b) && !h.connected && d < b.st.reach + 15)
      warn(b.p, Math.max(0, (contactPhase(h) + (h.spin ? spinWindow.start : 0)) * h.len - h.t));
    else warn(b.p, pulse(b));
  } else if (c && b.stun <= dt && !b.down && b.fall <= dt) {
    const fire = c.fire || c.fireTap || b.fireBuf;
    if (
      (b.nodes && fire && (((c.block || b.guardBuffer) && b.guardBeam <= dt) || b.charge > 0.68)) ||
      (b.st.sf && (c.vulcan || (fire && b.join > 0.7))) ||
      ((b.st.sword || b.st.unicorn) && c.vulcan && b.headGun <= dt && d < 70 && b.energy >= 2) ||
      (b.desk && (c.ex || b.request === 'ex') && !b.ex) ||
      (fire && b.mag && !b.reload && b.cd <= dt && (b.st.pt30 || b.st.dragon || (!b.st.unicorn && d < 12)))
    )
      warn(b.p, 0);
  }
  return danger;
}

export function duel(s, a, b, cmd, foe, pulse) {
  const t = readDuel(s, a, b, foe || {}, pulse);
  const near = t && t.eta <= 0.022 && a.inv <= t.eta + dt * 1.1;
  // Drop a queued follow-up only after contact. The input resolver
  // still enforces the cancel window and the heavier whiff recovery.
  if (near && a.act && !a.act.over && striking(a)) {
    if (a.act.connected && !a.act.blocked && !a.act.heavy && !t.flank && facing(a, t) < 1.3) return { block: true };
    if (!a.dashCD && a.energy >= 19) return { dash: true, x: a.bot.direction };
  }
  if (near && !a.act) {
    const block = !a.wr && !t.flank && facing(a, t) < 1.27 && !a.guardLock && a.energy > 1 && !a.recovery;
    if (block && (!a.guard || a.guardTime < 0.155)) return { block: true };
    if ((!block || t.eta <= dt) && !a.dashCD && a.energy >= 19) return { dash: true, x: a.bot.direction };
    if (!a.wr && !block && !a.guardLock && !t.flank && facing(a, t) < 1.35 && a.energy > 1) return { block: true };
    if (!block && !a.dash && canAim(a, b) && !a.recovery) {
      if (a.gauge >= 100 && (a.st.unicorn || a.st.dragon || a.nodes || a.st.sword)) return { ult: true };
      if (
        a.dashCD &&
        a.p.distanceTo(b.p) <= 34 &&
        !a.ex &&
        a.energy >= a.st.cost &&
        (a.id === RANGER || a.id === MARK42 || a.id === XFRAME || a.id === RAPTOR || a.st.sword)
      )
        return { ex: true };
    }
  }
  if (a.act) {
    if (
      a.st.unicorn && a.act.connected && !a.act.blocked && !a.act.heavy &&
      !t && !b.guard && !b.down && !b.inv && !b.retreat && a.p.distanceTo(b.p) < a.st.reach
    ) return { melee: true };
    if (a.act.connected && !a.act.blocked && !t && (cmd.ult || cmd.assist || cmd.rail)) return cmd;
    if (a.act.connected && !a.act.blocked && !a.act.heavy && b.stun > 0.44 && !t && a.p.distanceTo(b.p) < 12)
      return { meleeTap: true };
    return {};
  }
  const d = a.p.distanceTo(b.p),
    clear = s.line(a, b);
  const side = right(a.yaw),
    limit = s.edge || EDGE;
  const dir =
    Math.max(Math.abs(a.p.x), Math.abs(a.p.z)) > limit * 0.79 ? (side.dot(a.p) > 0 ? -1 : 1) : a.bot.direction;
  const goal = a.id === RAPTOR ? 26 : b.st.sword ? 50 : 40;
  const z = clear ? clamp((d - goal) / 14, -1, 1) : 1;
  const steer = {
    x: dir * (clear ? 0.86 : 0.53),
    z,
    up: (!clear && a.energy > 55) || (s.fleet && b.p.y > a.p.y + 7 && a.energy > 40),
    down: a.p.y > b.p.y + 8
  };
  steer.dashHeld = a.sprint > 0.12 && (d > goal + 17 || (!!t && d > 30));
  if (!clear || !canAim(a, b) || b.down || b.fall || b.inv > 0.03) return steer;
  const fire = !a.cd && !a.reload && a.mag > 0;
  if (cmd.awaken || (a.resolve >= 100 && !a.awake && !a.fatigue)) steer.awaken = true;
  if(a.st.zeta&&!t&&(cmd.rail||cmd.ult||cmd.assist||cmd.melee||cmd.ex||cmd.sub))return {...steer,...cmd};
  if (a.st.unicorn) return rxDuel(a, b, steer, foe, t, d);
  if (!t && !b.guard && !foe?.block && (b.stun > 0.26 || b.recovery > 0.3 || b.reload > 0.7)) {
    if (cmd.ult && a.gauge >= 100 && b.hp < 860 && (!b.st.sword || b.stun)) return { ...steer, ult: true };
    if ((a.st.dragon || a.st.sword) && b.stun > 0.3 && (cmd.ex || cmd.sub || cmd.assist || cmd.vulcan || cmd.rail))
      return cmd;
  }
  // Raise pressure against a defensive opponent. Avoid endless mirrored
  // volleys, using the pilot's own combos and cooldowns to break a stalemate.
  const stalled = s.t > 12 && b.hp / b.max > Math.max(0.35, 1 - s.t / 115) && b.hp / b.max >= a.hp / a.max - 0.1;
  const trading = a.hp / a.max < 0.87 && (b.stun > 0.24 || b.recovery > 0.3 || b.hp < 800 || a.hp < a.max * 0.5);
  if (!t && !b.guard && !foe?.block && (stalled || trading)) {
    if (a.gauge >= 100 && (!b.st.sword || b.stun || b.recovery || d > 60 || a.st.sword))
      return { ...steer, ult: true };
    if (cmd.ex || cmd.sub || cmd.rail || cmd.assist || cmd.vulcan || cmd.melee || (cmd.ult && !b.st.sword))
      return cmd;
  }
  if (a.nodes && !a.guardBeam && a.energy > 36 && !a.guard && !b.guard) return { ...steer, block: true, fire: true };
  if (a.nodes && !a.sub && a.bank > 36 && a.nodes.every((n) => n.state === 'dock')) return { ...steer, sub: true };
  if (a.desk && !a.ex) return { ...steer, ex: true };
  if (!a.sub && !a.nodes && !a.st.dragon && a.id !== MARK42 && (!a.st.sf || a.wings < 0.45))
    return { ...steer, sub: true };
  if (a.st.sf && a.wings > 0.45 && a.wings < 6 && !b.guard) steer.sub = true;
  if (a.st.sf || a.st.sword) steer.vulcan = a.energy > 50;
  if (a.gauge >= 100 && (a.nodes || a.id === RAPTOR || a.st.dragon)) return { ...steer, ult: true };
  if ((a.counter || a.riposte) && !a.chain && !b.st.sword && b.stun > 0.4 && d < 12 && !b.guard && !foe?.block && !t)
    return { z: 1, meleeTap: true };
  return { ...steer, fire };
}
