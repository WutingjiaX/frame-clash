import { magnumDelay } from '../rxTiming.js';
import { rxPulse } from './rxTactics.js';
import { impactAt } from '../dragon.js';
import { startupWindow } from './ultimate.js';
import { fireAt, releaseAt } from '../support.js';
import { duel } from './duel.js';
import { missilePairs, rifleAt, coreAt, coreTick, bladeRifleAt } from '../thirtyTiming.js';
import { ignition } from '../beamClash.js';
import { PERFECT } from '../pilotLevels.js';
import { EDGE } from '../layout.js';
import { active, canAim, canTech, centerOf, forward, right, facing, striking, rushBlock } from './rules.js';

// A missing network input means idle for humans, AI control for fill-ins.
export function pilotInput(sim, a, input, pilots) {
  if (!pilots) return a.isPlayer ? input : null;
  return pilots[a.key] ?? ((sim.armada || sim.raid) && !a.isPlayer ? null : {});
}

// Simultaneous intent round. Only the proposed controls for this tick are
// visible. A counter cannot become input to a later seat's counter.
export function planCommands(sim, dt, input, pilots) {
  if (sim.training && sim.dummy !== 2) return null;
  const intents = new Map(), orders = new Map();
  for (const a of sim.actors) {
    if (a.dead || a.hitStop > 0) continue;
    if (!active(a.target)) sim.findTarget(a);
    const external = pilotInput(sim, a, input, pilots);
    const order = external ?? sim.brain(a, dt);
    const intent = a.contactInput ? { ...order, ...a.contactInput } : order;
    intents.set(a, intent);
    if (!external || (sim.mission && sim.watching && a === sim.player)) orders.set(a, order);
  }
  for (const [a, cmd] of orders) {
    if (a.aiLevel !== PERFECT) continue;
    if (sim.mission && (sim.story?.scene || sim.story?.field || sim.story?.nav ||
        sim.story?.scanning || sim.entry?.solo || sim.odessa?.locked || cmd.block)) continue;
    orders.set(a, counter(sim, a, cmd, intents));
  }
  // Resolve committed defence first for every pilot, humans included.
  // Otherwise a hitscan shot from seat 1 can stun seat 2 before it guards.
  // Preserve roster order for targeting, snapshots and replay seat keys.
  // A shield rifle combines guard and hitscan fire in the same input.
  const defence = [], armed = [], rest = [];
  for (const a of sim.actors) {
    const c = orders.get(a) ?? intents.get(a);
    if (c?.block && (c.fire || c.ex || c.ult)) armed.push(a);
    else if (c?.block || c?.dash) defence.push(a);
    else rest.push(a);
  }
  return { orders, actors: defence.length || armed.length ? defence.concat(armed, rest) : sim.actors };
}

// Scheduled pulses are observable wind-ups. Dodge at release, not at the
// first animation frame, which may be over a second before the actual hit.
function pulse(b) {
  const {kind, tick:i, t} = b.act;
  if (b.act.rx != null) return rxPulse(b);
  switch (kind) {
    case 'cannon': return i ? Infinity : .735 - t;
    case 'dragon': return i ? Infinity : (b.awake && b.act.dragon === 3 ? .36 : .32) - t;
    case 'gravity': return (i < 2 ? ignition.gravity + .189*i : i === 2 ? 1.016 : Infinity) - t;
    case 'overdriveCut': return i < 2 ? bladeRifleAt[i] - t : Infinity;
    case 'collapse': return i > coreTick ? Infinity :
      (i === coreTick ? coreAt : rifleAt[Math.max(0, i - missilePairs)]) - t;
    case 'xiphias': return i < 2 ? .29 + .117*i - t : Infinity;
    case 'calidus': return i < 8 ? ignition.calidus + .119*i - t : Infinity;
    case 'unibeam': return i < 5 ? ignition.unibeam + .105*i - t : Infinity;
    case 'ult':
      if (b.act.support) return Infinity;
      return b.st.sf ? (i < 7 ? ignition.burst + .295*i - t : Infinity)
        : (i < 8 ? ignition.ult + .115*i - t : Infinity);
    default: return Infinity;
  }
}

function threats(s, a, intents) {
  const alerts = [];
  const shot = s.incoming(a);
  if (shot) alerts.push({ p: shot.origin, eta: shot.eta, melee: shot.label === '近战' });
  for (const [b, c] of intents) {
    if (b.team === a.team || b.stun || b.fall || b.down || b.dash) continue;
    if (b.act) {
      const eta = pulse(b);
      if (b.act.target === a && eta >= 0 && eta < .38 && s.line(b,a))
        alerts.push({p:b.p, eta, blast:b.act.kind === 'collapse' && b.act.tick === coreTick});
      continue;
    }
    if (b.target !== a) continue;
    const d = b.p.distanceTo(a.p);
    const melee = (c.melee || c.meleeTap || (b.st.sword && c.ex && !b.ex)) &&
      d < (b.st.sword && c.ex ? 62 : b.st.reach + 3);
    const instant = b.st.pt30 || b.st.dragon;
    const gun = (c.fire || c.fireTap || b.fireBuf) && b.mag && !b.reload &&
      b.cd <= (instant ? .05 : .009) && d <= b.st.range;
    if (b.st.unicorn && !melee) {
      // Read the delayed shot from its charge. Other RX actions expose
      // a timed pulse or a projectile after the pilot actually commits.
      const head = c.vulcan && b.headGun <= .009 && d < 70 && b.energy >= 2;
      if ((head || gun) && canAim(b, a) && s.line(b, a))
        alerts.push({ p: b.p, eta:head ? 0 : magnumDelay(b.awake, d), intent:true });
      continue;
    }
    const heavy = (c.ult && b.gauge >= 99.99) || (c.ex && !b.ex && !melee) || (c.rail && !b.rail);
    const windup = heavy && (b.st.pt30 || b.st.sf || b.nodes);
    if ((!gun && !melee && !heavy) || !canAim(b, a) || !s.line(b, a)) continue;
    const eta = melee ? .23 : heavy ? (windup ? .29 : .15) : instant ? b.cd : d / b.st.vel;
    alerts.push({ p: b.p, melee, heavy:heavy && !windup, eta, intent:true });
  }
  for (const z of s.zones)
    if (z.a?.team !== a.team && z.left < .46 && z.p && a.p.distanceTo(z.p) < z.r + 3)
      alerts.push({ p: z.p, eta: z.left, blast: true });
  if (s.raid) {
    const at = centerOf(a);
    for (const q of s.pattern) {
      const eta = q.fire - s.t;
      if (eta > 0 && eta < .48 && s.inBlast(q, at))
        alerts.push({ p: q.from, eta, blast: true, ray: q });
    }
  }
  return alerts;
}

// Compare escape lanes in world space. Avoid the firing line, nearby
// pilots and cover, including crossfire from units outside the current lock.
function escape(s, a, alerts) {
  const r = right(a.yaw), f = forward(a.yaw), at = centerOf(a);
  const edge = (s.edge || EDGE) - 2;
  let best = -Infinity, move = { x: a.bot.direction, z: 0 };
  for (const [x, z] of [[1,0],[-1,0],[.8,.6],[-.8,.6],[.8,-.6],[-.8,-.6],[0,-1]]) {
    const end = at.clone().addScaledVector(r, x * 10).addScaledVector(f, z * 10);
    const margin = edge - Math.max(Math.abs(end.x), Math.abs(end.z));
    let score = Math.min(0, margin - 2) * 5 + (x * a.bot.direction > 0 ? .3 : 0);
    if (s.coverHit(at, end, 1.7).cover) score -= 80;
    for (const b of s.actors)
      if (a !== b && !b.dead && centerOf(b).distanceToSquared(end) < 25) score -= 16;
    for (const t of alerts) {
      const dx = at.x - t.p.x, dz = at.z - t.p.z;
      const len = Math.max(.01, Math.hypot(dx, dz));
      const across = Math.abs(dx * (end.z - at.z) - dz * (end.x - at.x)) / len;
      const away = Math.hypot(end.x - t.p.x, end.z - t.p.z) - len;
      if (t.ray && s.inBlast(t.ray, end)) score -= 30;
      score += (t.melee || (t.blast && !t.ray) ? away : across) / (1 + 3 * t.eta);
    }
    if (score > best) { best = score; move = {x, z}; }
  }
  return move;
}

function counter(s, a, cmd, intents) {
  const single = s.actors.length === 2 && !s.armada && !s.raid && !s.mission;
  if (a.deck >= 0 || a.down || a.fall || a.hot || a.bladeBind) return cmd;
  // A normal dodge or parry cannot stop a locked finisher. Reserve the
  // startup window of our own finisher or hold a frontal shield.
  if (!a.act) {
    let reserve = false;
    for (const enemy of s.actors) {
      const h = enemy.act;
      if (enemy.team === a.team || h?.target !== a || h.kind !== 'ult') continue;
      const beam = h.support && h.tick < 11;
      const eta = beam ? fireAt - h.t : h.dragon === 4 && !h.tick ? impactAt - h.t : Infinity;
      if (eta > .65) continue;
      // RX-0 can safely commit as soon as the cannon landing stagger clears.
      if (eta > (a.st.unicorn ? .56 : .13)) {
        if (single) reserve = true;
        continue;
      }
      // With a short startup, guard the early pulses and spend the
      // gauge only when it covers the last (heaviest) pulse too.
      const remaining = beam ? releaseAt - h.t : eta;
      if (a.gauge >= 99.99 && !a.dash && !a.stun && !a.recovery && !a.overdrive &&
          startupWindow(a) > remaining + .025 && active(a.target) &&
          (a.st.sword ? !rushBlock(s,a,a.target) : a.nodes || a.st.dragon || canAim(a,a.target)))
        return {ult:true};
      if (!a.guardLock && a.energy > 1 && facing(a, enemy) < 1.36) return {block:true};
    }
    if (reserve) return { x: a.bot.direction };
  }
  if (!single && (a.dash || a.bindTime)) return cmd;
  if (!a.techDelay && !a.impulseHold && (canTech(a) || (a.escapeWindow && !a.escapeCD && !a.act)))
    return { dash:true, x:a.bot.direction, z:-1 };
  if (a.stun || (a.act && !striking(a))) return single ? {} : cmd;
  const b = a.target, foe = intents.get(b);
  if (!active(b)) return cmd;
  // Don't spend the gauge on the same tick as the opponent. The
  // proposal can still fail, so wait for the actual windup next tick.
  if (single && !a.act && foe?.ult && b.gauge >= 99.99 && (b.nodes || b.st.dragon) &&
      a.gauge >= 99.99 && startupWindow(a) && !b.act && !b.stun && !b.recovery && !b.dash)
    return { x: a.bot.direction };
  if (single) return duel(s, a, b, cmd, foe, pulse);
  const close = a.p.distanceTo(b.p) < a.st.reach;
  if (a.inv < .025) {
    const alerts = threats(s, a, intents);
    if (alerts.length) {
      const t = alerts.reduce((first, q) => q.eta < first.eta ? q : first);
      const front = facing(a, t) < 1.24;
      const canGuard = front && !t.blast && !a.guardLock && a.energy > 5 && !a.act;
      const canDash = !a.dashCD && a.energy >= 19 && !a.techDelay;
      // Time the shield inside the parry window. Turn to the escape lane
      // instead for rear attacks, multiple guns and unguardable blasts.
      if (canGuard && t.eta <= .105 && (t.melee || (!t.heavy && alerts.length === 1) || !canDash))
        return { block:true };
      if (canDash && (t.eta <= Math.max(.125, a.st.cancel * .87) || (t.blast && t.eta < .26) || t.heavy))
        return { ...escape(s, a, alerts), dash:true };
      if (canGuard && t.eta < .09) return { block:true };
      if (a.st.dragon && a.awake && !a.rail && !a.act && t.eta < .17) return { rail:true };
      if (a.nodes && !a.field && !a.act && a.bank > 42 && !t.melee && !t.blast && !canDash && !a.guardLock)
        return { block:true, sub:true };
      if (!a.act && (t.eta < .36 || t.intent || t.blast)) {
        const lane = escape(s, a, alerts);
        // Do not commit a long action while a blade or shell is inbound.
        if (t.melee || t.blast || t.eta < .22)
          return { ...lane, fire:!t.melee && !t.blast && t.eta > .11 && !a.cd && !a.nodes && !a.st.sf && !a.st.unicorn };
        return { ...cmd, ...lane, dashHeld:false };
      }
    }
  }
  if (!a.act && !b.inv && !b.down && !b.fall && canAim(a,b) && s.line(a,b)) {
    if (close && (a.counter || a.riposte || b.stun || b.recovery || foe?.reload) &&
        !b.guard && !foe?.block && !a.pursuitLock && a.energy >= a.st.cost)
      return { melee:true, meleeTap:true, z:1 };
    if ((foe?.block || b.guard) && !a.counter && !cmd.ult && (cmd.melee || cmd.fire) && !cmd.assist)
      return { x:a.bot.direction, z:close ? -.15 : .45, up:!a.airborne && a.energy > 50 };
    if (foe?.dash && !a.counter && !cmd.awaken && !cmd.ult)
      return { x:cmd.x, z:cmd.z, up:cmd.up, down:cmd.down };
  }
  return cmd;
}
