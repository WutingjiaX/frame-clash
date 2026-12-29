import { SIEGE, SI, WATARU, RX0 } from '../content/roster.js';
import { rearEdge } from '../impulseForm.js';
import { clearTransfer, transferWeapons } from './transfer.js';
import { T, V, smoothstep as ease, damp, sat } from '../common.js';
import { sampleGesture } from './choreography.js';

const Q = () => new T.Quaternion();
const identity = Q(),
  delta = Q(),
  predicted = Q(),
  axis = V();
function link(node, role, side = 0) {
  return { node, role, side, raw: Q(), last: Q(), start: Q(), velocity: V(), incoming: V() };
}
function create(r) {
  const links = [link(r.body, 'body'), link(r.head, 'head')];
  for (const [i, l] of r.arms.entries()) {
    const s = l.s ?? (i ? 1 : -1);
    links.push(link(l.arm || l, 'arm', s));
    for (const key of ['elbow', 'wrist', 'pauldron', 'wing']) if (l[key]) links.push(link(l[key], key, s));
    if (l.blade && r.impulse) links.push(link(l.blade, 'grip', s));
    if (l.gunRoot && !r.sockets) links.push(link(l.gunRoot, 'gun', s));
  }
  for (const { hinge, side } of r.mounts || []) links.push(link(hinge, 'wing', side));
  return { links, poles: [V(), V()], timers: new Float64Array(10), age: 1, move: '', lag: 0, roll: 0 };
}

// Restore the unmodified procedural pose before sampling the next frame.
// This keeps carry, the locomotion springs and IK independent of render rate.
export function beginPerformance(r, a, dt, park) {
  const p = r.performancePose;
  if (!p) return;
  if (p.applied) for (const l of p.links) l.node.quaternion.copy(l.raw);
  p.applied = false;
  p.dt = dt;
  if (!a.act) for (const v of p.poles) v.setScalar(0);
  if (p.ignition) for (const edge of r.blades) ignite(edge, 1);
  if (park || dt > 0.2 || p.actor !== a || a.dead || a.down) {
    for (const leg of r.legs || []) {
      leg.planted = leg.stepTime = 0;
      leg.pinned = false;
    }
    clearTransfer(p);
    r.performancePose = null;
  }
}

// Cubic Hermite transition on SO(3). Carry the old angular velocity forward,
// dissipating it as the new pose gains authority. Resolve on the short arc,
// including for rotations which straddle the +/- pi Euler seam.
// Axial rotation is a free degree of freedom on a -Y arm segment.
// Route excess roll into the next link. This preserves the world position
// of the wrist and the full transform of a gripped sword at contact.
const twist = Q(),
  carry = Q();
function unwind(q, last, dt, wrist) {
  delta.copy(q).invert().multiply(last);
  if (wrist) twist.copy(delta);
  else twist.set(0, delta.y, 0, delta.w).normalize();
  const angle = twist.angleTo(identity);
  const step = dt * (wrist ? 45 : 31);
  carry.identity();
  if (angle <= step) return;
  twist.slerp(identity, step / angle);
  q.multiply(twist);
  carry.copy(twist).invert();
}
function blend(l, p, dt, weight) {
  const q = l.node.quaternion;
  if (p.changed) {
    l.start.copy(l.last);
    l.incoming.copy(l.velocity).clampLength(0, p.move === 'K' ? 3.2 : 9);
  }
  const trim = l.role === 'pauldron' || l.role === 'wing';
  const duration = p.len * (trim ? 1.45 : l.role === 'head' ? 0.78 : 1);
  const f = sat(p.elapsed / duration);
  if (f < 1 && weight) {
    const rate = l.incoming.length();
    predicted.copy(l.start);
    if (rate > 0.001) {
      axis.copy(l.incoming).multiplyScalar(1 / rate);
      // Hermite tangent divided by the weight of the source orientation.
      predicted.multiply(delta.setFromAxisAngle(axis, (rate * duration * f) / (1 + 2 * f)));
    }
    q.slerp(predicted, (1 - ease(f, 0, 1)) * weight);
  }
  // IK branch switches inside a single action also need a finite travel time.
  const max = (trim ? 15 : l.role === 'body' ? 18 : l.role === 'wrist' ? 44 : 32) * dt;
  const dist = l.last.angleTo(q);
  if (dist > max && weight) q.slerp(l.last, (1 - max / dist) * weight);
  // A released off hand can catch up to a spinning shaft over several
  // samples. The hand carrying the blade must keep its exact hit path.
  if (p.freeHand && dist > dt * 49) q.rotateTowards(l.last, Math.max(0, q.angleTo(l.last) - dt * 49));
  if (p.twist && (l.role === 'arm' || l.role === 'elbow' || l.role === 'wrist'))
    unwind(q, l.last, dt, l.role === 'wrist');
  // During a fast draw the elbow solver can switch branches. Ease the
  // shoulder and elbow through the turn, but release the hand to the
  // authored pose for contact. Spinning blades need the full path.
  if (p.catchTurn && (l.role === 'arm' || l.role === 'elbow' || l.role === 'wrist')) {
    const limit = dt * 61;
    const travel = q.angleTo(l.last);
    if (travel > limit) q.slerp(l.last, (1 - limit / travel) * p.catchTurn);
  }
  delta.copy(l.last).invert().multiply(q);
  const scale = Math.hypot(delta.x, delta.y, delta.z);
  if (scale > 1e-6 && dt > 0) {
    const angle = 2 * Math.atan2(scale, Math.abs(delta.w));
    l.velocity.set(delta.x, delta.y, delta.z).multiplyScalar(((delta.w < 0 ? -1 : 1) * angle) / (scale * dt));
  } else l.velocity.setScalar(0);
  l.last.copy(q);
}
function accent(l, p, r, a) {
  const { node, role, side: s } = l;
  const { open, curl, yaw, pitch, lag, roll, move, style } = p;
  const off = s !== (a.gunSide === 1 && move === 'J' ? 1 : -1);
  const head = style === 'head';
  const kick = p.follow;
  const constrained =
    (r.id === RX0 && a.act) ||
    r.id === WATARU ||
    (r.impulse && r.drawn) ||
    r.pole?.draw ||
    (r.pt && a.act) ||
    (r.sf && a.act?.kind === 'ult') ||
    a.act?.support;
  const gain = constrained ? 0.28 : 1;
  switch (role) {
    case 'body':
      node.rotateY(yaw * gain);
      node.rotateX(pitch * gain);
      node.rotateZ(gain * (roll - 0.32 * yaw + 0.14 * lag));
      break;
    case 'head':
      node.rotateY(-0.73 * yaw * gain);
      node.rotateX(-0.61 * pitch * gain - (head && r.id !== SI ? kick * 1.36 : 0));
      node.rotateZ(-0.67 * roll + 0.18 * yaw);
      break;
    case 'wing':
    case 'pauldron':
      node.rotateX(-0.49 * lag);
      node.rotateZ(s * (0.48 * lag + 0.18 * open));
      break;
    case 'arm':
    case 'elbow': {
      if (constrained || head) return;
      const signal = style === 'signal' || style === 'command';
      const cast = style === 'cast';
      const both =
        signal || cast || style === 'salvo' || style === 'summon' || style === 'rails' || style === 'chest';
      const shield = style === 'shield' || move === 'missiles' || move === 'barrier';
      const lead = shield ? s > 0 : both || off;
      const flex = lead ? 1 : 0.26;
      if (role === 'elbow') node.rotateX(-curl * flex);
      else {
        node.rotateZ(s * open * flex);
        node.rotateY((cast ? 1.48 : 0.39) * yaw * flex);
        node.rotateX(flex * ((signal || cast ? -1.4 : shield ? -0.87 : 0.43) * open - 0.31 * lag));
      }
      break;
    }
  }
}

// Stretch only the emissive tubes. Tip markers remain full-length inputs
// to IK and contact queries even during ignition and retraction.
function ignite(edge, amount) {
  for (const tube of edge.base.children) {
    if (!tube.userData.beamLength) continue;
    tube.scale.y = tube.userData.beamLength * amount;
    tube.position.y = tube.scale.y * 0.5;
  }
}
export function finishPerformance(r, a, dt, park = false) {
  if (park || a.down || a.dead) return;
  const p = (r.performancePose ??= create(r));
  const fresh = !p.actor;
  p.actor = a;
  sampleGesture(p, r.id, a, dt);
  if (fresh || p.changed) {
    p.elapsed = fresh ? 1 : 0;
    p.len = p.hurt
      ? 0.04
      : p.move === 'J'
        ? 0.058
        : p.move === 'guard'
          ? 0.067
          : p.move
            ? r.id === SIEGE
              ? 0.145
              : 0.103
            : 0.149;
  }
  p.elapsed += dt;
  const lean = sat((a.speed || 0) / 28) * (a.strafe || 0);
  p.roll = damp(p.roll, -lean * 0.079 * (1 - p.lock), 13, dt);
  p.lag = damp(p.lag, p.follow, 19, dt);
  const slash = a.act?.kind === 'slash' || a.act?.kind === 'thrust';
  const fixed = r.id === RX0 && a.act?.rx != null;
  const action = a.act;
  // Preserve exact grip and barrel transforms during the firing interval.
  const socket =
    fixed &&
    ((action.rx === 0 && action.t >= action.ignite - 0.012) ||
      (action.rx === 5 && !action.nt && action.t >= 0.265 && action.t < 0.51) ||
      (action.rx === 2 && !action.nt && action.t >= 0.145) ||
      (action.rx === 4 && action.nt && action.t > 2.94));
  // RX-0 already blends the two tonfa arms across its rapid strike chain.
  const tonfa = r.id === RX0 && slash && action.tonfa;
  const contact = slash
    ? action.spin
      ? ease(p.phase, 0, 0.15)
      : 1 - ease(Math.abs(p.phase - p.beat - 0.05), 0.15, 0.27)
    : 0;
  p.twist = !!(r.impulse && slash && (action.form || action.knife || action.assault || action.spin));
  p.catchTurn = slash && !action.spin && (r.impulse || r.id === WATARU)
    ? ease(Math.abs(p.phase - p.beat), 0.012, 0.042)
    : 0;
  const counter = (p.counter ??= Q()),
    spine = (p.spine ??= Q());
  for (const l of p.links) {
    const { node, role } = l;
    if (role !== 'elbow' && role !== 'wrist') p.freeHand = false;
    l.raw.copy(node.quaternion);
    if (role === 'arm') {
      p.freeHand = p.twist && !!(action.form || action.spin) && l.side !== (rearEdge(action) ? 1 : -1);
      carry.identity();
      counter.copy(spine);
    }
    if (p.twist && (role === 'elbow' || role === 'wrist' || role === 'grip'))
      node.quaternion.premultiply(carry);
    if (role === 'grip') continue;
    if (role === 'gun') {
      // Preserve the authored bore direction while the shoulder catches up.
      if (node.visible && r.firing > 0) node.quaternion.premultiply(counter.slerp(identity, 1 - r.firing));
      continue;
    }
    const armor = role === 'wing' || role === 'pauldron' || role === 'head';
    // Dragon's chest-space sword solver owns the floor limit and the
    // thunder ray. Do not tilt its reference plane after solving the tip.
    const planted = r.id === WATARU && r.arms[0].blade.visible && role === 'body';
    const protect = armor ? 0 : socket || planted || tonfa ? 1 : contact;
    if (!p.hurt && protect < 1) {
      const prior = p.twist ? delta.copy(node.quaternion) : l.raw;
      accent(l, p, r, a);
      if (protect) node.quaternion.slerp(prior, protect);
    }
    if (!fresh) blend(l, p, dt, 1 - protect);
    else l.last.copy(node.quaternion);
    if (role === 'body') spine.copy(node.quaternion).invert().multiply(l.raw);
    if (role === 'arm' || role === 'elbow' || role === 'wrist')
      counter.premultiply(delta.copy(node.quaternion).invert()).multiply(l.raw);
  }
  // Only generic emitters telescope. The physical swords, fist rigs,
  // pile driver and tonfas each have their own authored draw mechanism.
  if (r.layout && !r.impulse && !r.reactor && !r.custom && r.id !== SIEGE) {
    p.ignition = true;
    for (const edge of r.blades) {
      if (!edge.node.visible) continue;
      const rise = slash ? ease(p.phase, 0, Math.min(0.18, p.beat * 0.6)) : 1;
      const keep = a.comboWait > 0 || action?.queued || action?.over;
      const fall = slash && !keep ? ease(p.phase, 0.81, 1) : 0;
      ignite(edge, contact === 1 ? 1 : 0.03 + 0.97 * rise * (1 - fall));
    }
  }
  transferWeapons(r, p, a, dt);
  p.applied = true;
}
